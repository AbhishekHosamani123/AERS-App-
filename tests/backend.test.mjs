// Runs the real migrations in Postgres and checks the rules that matter. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackend, seedDemo } from '../scripts/local-backend.mjs';

const CONSENT = { participation: true, data_use: true, human_review: true, institution_reporting: true, responsible_ai: true, support_route: true, recording: false, passport_sharing: false };
const BASELINE = Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`q${i}`, 'my honest answer']));
const fails = (p, code) => assert.rejects(p, (e) => e.message.includes(code) || assert.fail(`expected ${code}, got ${e.message}`));

async function setup() {
  const be = await createBackend();
  const ids = await seedDemo(be);
  const login = async (id, device = `device-of-${id}`) => {
    const c = be.newSession(id);
    const r = await be.rpc(c, 'aers_claim_device', { p_device_id: device, p_label: device });
    return { c, r, call: (n, a) => be.rpc(c, n, a) };
  };
  return { be, ids, login };
}

async function activate(learner, staff, learnerId) {
  await learner.call('aers_record_consent', { p_items: CONSENT, p_decision: 'agreed' });
  await learner.call('aers_complete_orientation', { p_answers: [true, true, false, true, true] });
  await learner.call('aers_save_baseline', { p_answers: BASELINE, p_submit: true });
  await staff.call('aers_decide_pathway', { p_learner: learnerId, p_decision: 'approved', p_strength: 'Teamwork', p_gap: 'Speaking', p_focus: '', p_note: '' });
  await learner.call('aers_acknowledge_pathway');
}

const answers = async (be, lesson, right) => {
  const { rows } = await be.db.query('select question_id q, correct_index c from quiz_keys where lesson_id = $1 order by 1 limit 5', [lesson]);
  return Object.fromEntries(rows.map((r, i) => [r.q, i < right ? r.c : (r.c + 1) % 3]));
};
const evidence = (lesson, extra = {}) => ({
  p_lesson: lesson, p_response: { a: 'my work' }, p_file_path: null, p_file_name: null,
  p_ai_used: false, p_ai_note: '', p_authentic: true, ...extra,
});

test('one account works on one device only', async () => {
  const { be, ids, login } = await setup();
  const a = await login(ids.learner, 'phone-A-0001');
  assert.equal(a.r.ok, true);
  const b = await login(ids.learner, 'phone-B-0001');
  assert.equal(b.r.ok, false);
  assert.equal(b.r.device_label, 'phone-A-0001');
  await fails(b.call('aers_me'), 'DEVICE_NOT_ACTIVE');
  await fails(b.call('aers_release_device'), 'DEVICE_NOT_ACTIVE');
  assert.equal((await a.call('aers_me')).full_name, 'Test Learner');

  // Signing in again on the same phone is fine and replaces the old session.
  const a2 = await login(ids.learner, 'phone-A-0001');
  assert.equal(a2.r.ok, true);
  await fails(a.call('aers_me'), 'DEVICE_NOT_ACTIVE');

  // Signing out frees the account.
  await a2.call('aers_release_device');
  assert.equal((await login(ids.learner, 'phone-B-0001')).r.ok, true);

  // Lost phone: staff can release it, with a reason.
  const rev = await login(ids.rev);
  await fails(rev.call('aers_release_learner_device', { p_learner: ids.learner, p_reason: '' }), 'REASON_REQUIRED');
  await rev.call('aers_release_learner_device', { p_learner: ids.learner, p_reason: 'Phone was lost' });
  assert.equal((await login(ids.learner, 'phone-C-0001')).r.ok, true);

  // Exempt account (Google Play review) may use several phones.
  await be.db.query('update profiles set device_exempt = true where id = $1', [ids.learner]);
  const x = await login(ids.learner, 'phone-X-0001');
  const y = await login(ids.learner, 'phone-Y-0001');
  await x.call('aers_me');
  await y.call('aers_me');
});

test('tables and helpers cannot be reached directly', async () => {
  const { be, ids, login } = await setup();
  const a = await login(ids.learner);
  const { rows } = await be.db.query(`select tablename from pg_tables where schemaname = 'public'`);
  assert.ok(rows.length > 20);
  for (const { tablename } of rows)
    await fails(be.asUser(a.c, (tx) => tx.query(`select * from public.${tablename}`)), 'permission denied');
  await fails(be.asUser(a.c, (tx) => tx.query(`select private.audit(null,'x','x','x','x')`)), 'permission denied');
  await fails(be.rpc(null, 'aers_me'), 'permission denied');
});

test('role cannot be chosen at sign-up', async () => {
  const { be, login } = await setup();
  const id = await be.signUp('x@aers.test', 'p', { full_name: 'X', role: 'admin' });
  const u = await login(id);
  assert.equal((await u.call('aers_me')).role, 'learner');
  await fails(u.call('aers_staff_overview'), 'NOT_ALLOWED');
  await fails(u.call('aers_create_cohort', { p_institution: 'Aa', p_name: 'Bb' }), 'NOT_ALLOWED');
});

test('entry steps must happen in order', async () => {
  const { be, ids, login } = await setup();
  const l = await login(ids.learner);
  const r = await login(ids.rev);
  await fails(l.call('aers_save_baseline', { p_answers: BASELINE, p_submit: true }), 'BASELINE_CLOSED');
  await fails(l.call('aers_record_consent', { p_items: { ...CONSENT, data_use: false }, p_decision: 'agreed' }), 'CONSENT_INCOMPLETE');
  await l.call('aers_record_consent', { p_items: CONSENT, p_decision: 'agreed' });
  const bad = await l.call('aers_complete_orientation', { p_answers: [true, true, true, true, true] });
  assert.deepEqual(bad, { ok: false, wrong: [3] });
  await l.call('aers_complete_orientation', { p_answers: [true, true, false, true, true] });
  await fails(l.call('aers_save_baseline', { p_answers: { a: 'x' }, p_submit: true }), 'BASELINE_INCOMPLETE');
  await l.call('aers_save_baseline', { p_answers: BASELINE, p_submit: true });
  await fails(l.call('aers_acknowledge_pathway'), 'PATHWAY_NOT_READY');
  await fails(l.call('aers_submit_evidence', evidence(1)), 'LESSON_LOCKED');
  await fails(r.call('aers_decide_pathway', { p_learner: ids.learner, p_decision: 'approved', p_strength: '', p_gap: '', p_focus: '', p_note: '' }), 'PATHWAY_INCOMPLETE');
  await r.call('aers_decide_pathway', { p_learner: ids.learner, p_decision: 'approved', p_strength: 'Teamwork', p_gap: 'Speaking', p_focus: '', p_note: '' });
  await l.call('aers_acknowledge_pathway');
  const me = await l.call('aers_me');
  assert.equal(me.stage, 'active');
  assert.equal(me.modules[0].state, 'active');
  assert.equal(me.modules[1].state, 'locked');
  // Withdrawing consent puts the learner on hold and blocks approval until consent is given again.
  await l.call('aers_record_consent', { p_items: {}, p_decision: 'withdrawn' });
  await fails(l.call('aers_submit_evidence', evidence(1)), 'LESSON_LOCKED');
  await fails(r.call('aers_decide_pathway', { p_learner: ids.learner, p_decision: 'action_required', p_strength: '', p_gap: '', p_focus: '', p_note: 'please retry' }), 'CONSENT_REQUIRED');
});

test('quiz: 60% passes, 40% does not, attempts are limited', async () => {
  const { be, ids, login } = await setup();
  const l = await login(ids.learner);
  const r = await login(ids.rev);
  await activate(l, r, ids.learner);
  const q = (a) => l.call('aers_submit_quiz', { p_lesson: 1, p_answers: a });
  await fails(q({ 1: 0 }), 'QUIZ_INCOMPLETE');
  assert.deepEqual(await q(await answers(be, 1, 2)), { score: 40, passed: false, left: 1 });
  assert.deepEqual(await q(await answers(be, 1, 3)), { score: 60, passed: true, left: 0 });
  await fails(q(await answers(be, 1, 5)), 'NO_ATTEMPTS_LEFT');
  await r.call('aers_grant_quiz_attempt', { p_learner: ids.learner, p_lesson: 1 });
  assert.equal((await q(await answers(be, 1, 5))).score, 100);
});

test('evidence, review, revision and module gate', async () => {
  const { be, ids, login } = await setup();
  const l = await login(ids.learner);
  const r = await login(ids.rev);
  await activate(l, r, ids.learner);
  const review = (id, decision, score, extra = {}) =>
    r.call('aers_review', { p_id: id, p_scores: [score, score, score, score, score], p_decision: decision, p_feedback: 'Clear and specific feedback', p_due: null, ...extra });

  await fails(l.call('aers_submit_evidence', evidence(1, { p_authentic: false })), 'DECLARATION_REQUIRED');
  await fails(l.call('aers_submit_evidence', evidence(1, { p_ai_used: true })), 'AI_NOTE_REQUIRED');
  await fails(l.call('aers_submit_evidence', evidence(1, { p_file_path: `${ids.rev}/x.pdf` })), 'FILE_NOT_FOUND');
  await fails(l.call('aers_submit_evidence', evidence(2)), 'LESSON_LOCKED');
  const v1 = await l.call('aers_submit_evidence', evidence(1));
  await fails(l.call('aers_submit_evidence', evidence(1)), 'ALREADY_SUBMITTED');

  await fails(l.call('aers_review', { p_id: v1, p_scores: [2, 2, 2, 2, 2], p_decision: 'verified', p_feedback: 'I approve myself', p_due: null }), 'NOT_ALLOWED');
  await fails(review(v1, 'verified', 1), 'SCORE_TOO_LOW');
  await fails(review(v1, 'evidence_pending', 1), 'DUE_DATE_REQUIRED');
  await review(v1, 'evidence_pending', 1, { p_due: '2027-01-10' });
  await fails(review(v1, 'verified', 2), 'ALREADY_DECIDED');

  const v2 = await l.call('aers_submit_evidence', evidence(1));
  await review(v2, 'verified', 2);
  const hist = (await l.call('aers_get_lesson', { p_lesson: 1 })).submissions;
  assert.deepEqual(hist.map((s) => [s.version, s.status]), [[2, 'verified'], [1, 'evidence_pending']]);

  for (const n of [2, 3, 4]) await review(await l.call('aers_submit_evidence', evidence(n)), 'verified', 2);
  const close = () => r.call('aers_close_module', { p_learner: ids.learner, p_module: 1, p_decision: 'verified', p_note: '' });
  await fails(close(), 'QUIZ_NOT_PASSED');
  for (const n of [1, 2, 3, 4]) await l.call('aers_submit_quiz', { p_lesson: n, p_answers: await answers(be, n, 5) });
  await fails(close(), 'FEEDBACK_NOT_ACKNOWLEDGED');
  for (const s of await l.call('aers_my_submissions')) for (const x of s.reviews) await l.call('aers_acknowledge_review', { p_review: x.id });
  assert.equal((await l.call('aers_me')).modules[1].state, 'locked');
  await close();
  const me = await l.call('aers_me');
  assert.equal(me.modules[0].state, 'verified');
  assert.equal(me.modules[1].state, 'active');
  assert.equal(me.modules[1].lessons[0].open, true);

  const ad = await login(ids.admin);
  await fails(ad.call('aers_decide_passport', { p_learner: ids.learner, p_status: 'issued', p_note: '' }), 'NOT_ELIGIBLE');
  await fails(r.call('aers_decide_passport', { p_learner: ids.learner, p_status: 'issued', p_note: '' }), 'NOT_ALLOWED');
});

test('reviewers only see their own institution; files are private', async () => {
  const { be, ids, login } = await setup();
  await be.db.query(`insert into institutions(name) values ('Other College')`);
  const other = await be.signUp('other@aers.test', 'p', { full_name: 'Other Reviewer' });
  await be.db.query(`update profiles set role='reviewer', institution_id=(select id from institutions where name='Other College') where id=$1`, [other]);
  const o = await login(other);
  const l = await login(ids.learner);
  const r = await login(ids.rev);
  await activate(l, r, ids.learner);
  const path = `${ids.learner}/1/cv.pdf`;
  const put = (who, p) => be.asUser(who.c, (tx) => tx.query(`insert into storage.objects(bucket_id,name) values ('evidence',$1)`, [p]));
  const see = async (who) => (await be.asUser(who.c, (tx) => tx.query(`select name from storage.objects`))).rows.length;
  await put(l, path);
  await fails(put(o, `${ids.learner}/1/evil.pdf`), 'row-level security');
  const id = await l.call('aers_submit_evidence', evidence(1, { p_file_path: path, p_file_name: 'cv.pdf' }));
  assert.deepEqual([await see(l), await see(r), await see(o)], [1, 1, 0]);
  assert.equal((await o.call('aers_staff_overview')).learners.length, 0);
  await fails(o.call('aers_staff_learner', { p_learner: ids.learner }), 'NOT_ALLOWED');
  await fails(o.call('aers_staff_submission', { p_id: id }), 'NOT_ALLOWED');
  assert.equal((await r.call('aers_staff_overview')).queue.length, 1);

  // Evidence cannot be deleted, except as part of deleting the account.
  const del = () => be.asUser(l.c, (tx) => tx.query(`delete from storage.objects where name=$1`, [path]));
  await del();
  assert.equal(await see(l), 1);
  await fails(l.call('aers_delete_my_account'), 'DELETE_NOT_STARTED');
  assert.deepEqual(await l.call('aers_begin_account_deletion'), [path]);
  await fails(l.call('aers_delete_my_account'), 'FILES_REMAIN');
  await del();
  await l.call('aers_delete_my_account');
  const { rows } = await be.db.query('select (select count(*)::int from profiles where id=$1) p, (select count(*)::int from submissions where user_id=$1) s', [ids.learner]);
  assert.deepEqual(rows[0], { p: 0, s: 0 });
});

test('sessions, attendance and support', async () => {
  const { ids, login } = await setup();
  const l = await login(ids.learner);
  const r = await login(ids.rev);
  const cohort = (await r.call('aers_staff_overview')).cohorts[0].id;
  const mk = (over) => r.call('aers_save_session', { p_cohort: cohort, p_week: 3, p_title: 'Explore careers', p_starts: '2030-01-01T10:00:00Z', p_mode: 'online', p_location: 'https://meet.example.com/a', ...over });
  await fails(mk({ p_location: 'javascript:alert(1)' }), 'LINK_REQUIRED');
  const s = await mk({});
  assert.equal((await l.call('aers_me')).next_session.title, 'Explore careers');
  await r.call('aers_mark_attendance', { p_session: s, p_learner: ids.learner, p_status: 'present', p_commitment: 'Finish lesson 1' });
  assert.equal((await l.call('aers_my_sessions'))[0].attendance, 'present');
  await l.call('aers_support', { p_kind: 'technical', p_message: 'The video does not play' });
  assert.equal((await r.call('aers_staff_overview')).support.length, 1);
});

test('whole programme: six modules, final panel review, then Passport', async () => {
  const { be, ids, login } = await setup();
  const l = await login(ids.learner);
  const r = await login(ids.rev);
  const ad = await login(ids.admin);
  await activate(l, r, ids.learner);
  await fails(l.call('aers_submit_evidence', evidence(25)), 'LESSON_LOCKED');
  for (let m = 1; m <= 6; m++) {
    for (let n = (m - 1) * 4 + 1; n <= m * 4; n++) {
      const id = await l.call('aers_submit_evidence', evidence(n));
      await l.call('aers_submit_quiz', { p_lesson: n, p_answers: await answers(be, n, 5) });
      await r.call('aers_review', { p_id: id, p_scores: [2, 1, 1, 1, 1], p_decision: 'verified', p_feedback: 'Clear and specific feedback', p_due: null });
    }
    for (const s of await l.call('aers_my_submissions')) for (const x of s.reviews) await l.call('aers_acknowledge_review', { p_review: x.id });
    await r.call('aers_close_module', { p_learner: ids.learner, p_module: m, p_decision: 'verified', p_note: '' });
  }
  assert.equal((await l.call('aers_me')).final_open, true);
  const f = await l.call('aers_submit_evidence', evidence(25));
  const rev = (scores) => r.call('aers_review', { p_id: f, p_scores: scores, p_decision: 'verified', p_feedback: 'Strong final interview', p_due: null });
  await fails(rev([2, 2, 2, 2, 2]), 'BAD_SCORES');
  await fails(ad.call('aers_decide_passport', { p_learner: ids.learner, p_status: 'issued', p_note: '' }), 'NOT_ELIGIBLE');
  await rev([4, 3, 3, 3, 3, 3, 4]);
  assert.equal((await l.call('aers_my_submissions')).find((s) => s.lesson_id === 25).reviews[0].total, 80);
  await ad.call('aers_decide_passport', { p_learner: ids.learner, p_status: 'issued', p_note: '' });
  const pass = (await l.call('aers_me')).passport;
  assert.equal(pass.status, 'issued');
  assert.match(pass.passport_no, /^AERS-\d{4}-[0-9A-F]{8}$/);
});
