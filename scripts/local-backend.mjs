// A small local stand-in for Supabase, for development and tests only.
// It runs the REAL migrations in an in-memory Postgres and answers the same
// HTTP calls supabase-js makes (auth, rpc, storage). Never deploy this.
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const STUBS = `
  create role anon; create role authenticated;
  create schema auth; create schema storage;
  create table auth.users (id uuid primary key, email text unique, password text, raw_user_meta_data jsonb);
  create function auth.jwt() returns jsonb language sql stable as
    $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, unique (bucket_id, name));
  alter table storage.objects enable row level security;
  grant usage on schema auth, storage, public to anon, authenticated;
  grant execute on all functions in schema auth to anon, authenticated;
  grant select, insert, delete on storage.objects to authenticated;
`;

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

export async function createBackend() {
  const db = new PGlite();
  await db.exec(STUBS);
  const dir = new URL('../supabase/migrations/', import.meta.url);
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));

  const sessions = new Map(); // session id -> user id
  const codes = new Map(); // email -> sign-up code, until the address is confirmed
  const files = new Map(); // path -> { body, type }

  /** Run SQL exactly as a signed-in app user would: role + JWT claims. */
  const asUser = (claims, fn) =>
    db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [claims ? JSON.stringify(claims) : '']);
      await tx.exec(`set local role ${claims ? 'authenticated' : 'anon'}`);
      return fn(tx);
    });

  const signUp = async (email, password, meta = {}) => {
    const id = randomUUID();
    await db.query('insert into auth.users(id, email, password, raw_user_meta_data) values ($1,$2,$3,$4)', [
      id, email.toLowerCase(), password, JSON.stringify(meta),
    ]);
    return id;
  };

  const newSession = (userId) => {
    const session_id = randomUUID();
    sessions.set(session_id, userId);
    return { sub: userId, session_id, role: 'authenticated' };
  };

  const rpc = async (claims, name, args = {}) => {
    if (!/^aers_[a-z_]+$/.test(name)) throw new Error('unknown function');
    const keys = Object.keys(args);
    const { rows: sig } = await db.query(
      `select proargnames as names, array(select format_type(t, null) from unnest(proargtypes) t) as types from pg_proc where proname = $1`,
      [name]
    );
    if (!sig.length) throw new Error('unknown function');
    const params = [];
    const list = keys.map((k) => {
      const type = sig[0].types[(sig[0].names ?? []).indexOf(k)];
      if (!type) throw new Error(`unknown argument ${k}`);
      const v = args[k];
      params.push(type === 'jsonb' && v !== null ? JSON.stringify(v) : v);
      return `${k} => $${params.length}::${type}`;
    });
    const { rows } = await asUser(claims, (tx) => tx.query(`select ${name}(${list.join(', ')}) as out`, params));
    return rows[0]?.out ?? null;
  };

  return { db, asUser, signUp, newSession, rpc, sessions, codes, files };
}

export async function startServer(port = 54321) {
  const be = await createBackend();
  const token = (claims) => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    return `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ ...claims, exp, aud: 'authenticated' })}.local`;
  };
  const userJson = async (id) => {
    const { rows } = await be.db.query('select * from auth.users where id = $1', [id]);
    return rows[0] && { id, email: rows[0].email, aud: 'authenticated', role: 'authenticated', user_metadata: rows[0].raw_user_meta_data, app_metadata: {}, created_at: new Date().toISOString() };
  };
  const sessionJson = async (claims) => ({
    access_token: token(claims), token_type: 'bearer', expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: claims.session_id, user: await userJson(claims.sub),
  });

  const newCode = (email) => {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    be.codes.set(String(email).toLowerCase(), code);
    if (process.env.SHOW_CODES) console.log(`Code for ${email}: ${code}`);
  };

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://local');
    const send = (code, body, type = 'application/json') => {
      res.writeHead(code, {
        'Content-Type': type, 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*',
        'Access-Control-Allow-Methods': '*',
      });
      res.end(type === 'application/json' ? JSON.stringify(body) : body);
    };
    if (req.method === 'OPTIONS') return send(200, {});
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks);
    const body = () => (raw.length ? JSON.parse(raw.toString()) : {});
    let claims = null;
    try {
      const c = JSON.parse(Buffer.from((req.headers.authorization ?? '').split('.')[1], 'base64url').toString());
      if (be.sessions.get(c.session_id) === c.sub) claims = { sub: c.sub, session_id: c.session_id, role: 'authenticated' };
    } catch { /* anonymous */ }

    try {
      const p = url.pathname;
      if (p === '/auth/v1/signup') {
        const b = body();
        const id = await be.signUp(b.email, b.password, b.data).catch(() => null);
        if (!id) return send(422, { code: 'user_already_exists', error_code: 'user_already_exists', msg: 'User already registered' });
        newCode(b.email);
        return send(200, await userJson(id));
      }
      if (p === '/auth/v1/resend') { newCode(body().email); return send(200, {}); }
      if (p === '/auth/v1/verify') {
        const b = body();
        const email = String(b.email).toLowerCase();
        if (!b.token || be.codes.get(email) !== b.token) return send(403, { error_code: 'otp_expired', msg: 'Token has expired or is invalid' });
        be.codes.delete(email);
        const { rows } = await be.db.query('select id from auth.users where email = $1', [email]);
        return send(200, await sessionJson(be.newSession(rows[0].id)));
      }
      if (p === '/auth/v1/token') {
        const b = body();
        if (url.searchParams.get('grant_type') === 'refresh_token') {
          const uid = be.sessions.get(b.refresh_token);
          if (!uid) return send(400, { error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' });
          return send(200, await sessionJson({ sub: uid, session_id: b.refresh_token, role: 'authenticated' }));
        }
        const { rows } = await be.db.query('select id from auth.users where email = $1 and password = $2', [String(b.email).toLowerCase(), b.password]);
        if (!rows.length) return send(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
        if (be.codes.has(String(b.email).toLowerCase())) return send(400, { error_code: 'email_not_confirmed', msg: 'Email not confirmed' });
        return send(200, await sessionJson(be.newSession(rows[0].id)));
      }
      if (p === '/auth/v1/recover') return send(200, {});
      if (p === '/auth/v1/logout') { if (claims) be.sessions.delete(claims.session_id); return send(204, {}); }
      if (p === '/auth/v1/user') return claims ? send(200, await userJson(claims.sub)) : send(401, { msg: 'no session' });
      if (p.startsWith('/rest/v1/rpc/')) return send(200, await be.rpc(claims, p.slice(13), body()));
      if (p.startsWith('/storage/v1/object/sign/evidence/')) {
        const name = decodeURIComponent(p.slice(33));
        const { rows } = await be.asUser(claims, (tx) => tx.query('select 1 from storage.objects where name = $1', [name]));
        return rows.length ? send(200, { signedURL: `/object/local/${encodeURIComponent(name)}` }) : send(404, { message: 'not found' });
      }
      if (p.startsWith('/storage/v1/object/local/')) {
        const f = be.files.get(decodeURIComponent(p.slice(25)));
        return f ? send(200, f, 'application/octet-stream') : send(404, {});
      }
      if (p.startsWith('/storage/v1/object/evidence')) {
        if (req.method === 'DELETE') {
          for (const n of body().prefixes) {
            await be.asUser(claims, (tx) => tx.query('delete from storage.objects where name = $1', [n]));
            be.files.delete(n);
          }
          return send(200, []);
        }
        const name = decodeURIComponent(p.slice(28));
        await be.asUser(claims, (tx) => tx.query(`insert into storage.objects(bucket_id, name) values ('evidence', $1)`, [name]));
        be.files.set(name, raw);
        return send(200, { Key: `evidence/${name}`, Id: randomUUID() });
      }
      if (p === '/functions/v1/study-chat') return send(503, { error: 'AI_NOT_CONFIGURED' });
      return send(404, { message: 'not found' });
    } catch (e) {
      return send(400, { message: e.message, code: e.code ?? 'P0001' });
    }
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  return { ...be, server };
}

/** Demo accounts for local development only. */
export async function seedDemo(be) {
  const password = 'local-demo-1';
  const admin = await be.signUp('admin@aers.test', password, { full_name: 'Local Admin' });
  await be.db.query(`update profiles set role = 'admin' where id = $1`, [admin]);
  await be.db.query(`insert into institutions(name) values ('ABC College of BCA')`);
  await be.db.query(`insert into cohorts(institution_id, name, join_code) select id, 'BCA 2027', 'DEMO2027' from institutions`);
  const rev = await be.signUp('reviewer@aers.test', password, { full_name: 'Local Reviewer' });
  await be.db.query(`update profiles set role = 'reviewer', institution_id = (select id from institutions) where id = $1`, [rev]);
  const learner = await be.signUp('learner@aers.test', password, { full_name: 'Test Learner', join_code: 'DEMO2027' });
  return { admin, rev, learner, password };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const be = await startServer(Number(process.env.PORT ?? 54321));
  await seedDemo(be);
  process.env.SHOW_CODES = '1';
  console.log('Local AERS backend on http://127.0.0.1:54321 (accounts: learner/reviewer/admin@aers.test)');
}
