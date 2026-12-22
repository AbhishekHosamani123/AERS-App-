// Study assistant. Keeps the Groq key on the server, and only answers the signed-in device.
// Secret needed: GROQ_API_KEY (Supabase dashboard > Edge Functions > Secrets).
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'];
const SYSTEM = `You are the AERS study assistant for adult students in a 16-week employability programme in India.
Explain ideas simply, in short paragraphs. Use a small example. Answer in the language the learner writes in (English or Kannada).
Help with career clarity, resumes, communication, aptitude, workplace skills and interviews.
Never invent projects, certificates, experience or results for the learner, and never write assessed evidence for them. Ask questions that help them write it themselves.
Never promise a job and never judge whether the learner is ready: people decide that.
Do not ask for personal information. If someone may be in danger, tell them to call 112 and speak to someone they trust.
Refuse harmful, sexual or hateful requests politely.`;

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const key = Deno.env.get('GROQ_API_KEY');
  if (!key) return reply(503, { error: 'AI_NOT_CONFIGURED' });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const body = await req.json().catch(() => null);
  const raw = Array.isArray(body?.messages) ? body.messages.slice(-10) : [];
  const messages = raw
    .filter((m: { role?: string; content?: unknown }) => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string')
    .map((m: { role: string; content: string }) => ({ role: m.role, content: m.content.slice(0, 4000) }));
  if (!messages.length) return reply(400, { error: 'AI' });

  // Checks the one-device rule and counts today's use, as the learner.
  const { data: allowed, error } = await db.rpc('aers_ai_allow');
  if (error) return reply(401, { error: 'NOT_ALLOWED' });
  if (!allowed) return reply(429, { error: 'AI_LIMIT' });

  for (const model of MODELS) {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages: [{ role: 'system', content: SYSTEM }, ...messages], temperature: 0.5, max_tokens: 1200 }),
      signal: AbortSignal.timeout(30000),
    }).catch(() => null);
    const text = res?.ok ? (await res.json()).choices?.[0]?.message?.content?.trim() : '';
    if (text) return reply(200, { reply: text });
  }
  return reply(502, { error: 'AI' });
});
