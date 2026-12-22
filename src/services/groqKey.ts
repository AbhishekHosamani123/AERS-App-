/** The student's own Groq key. It stays on this device: it is never saved to the AERS database. */
const KEY = 'aers_groq_key';

export const readGroqKey = () => localStorage.getItem(KEY) ?? '';
export const removeGroqKey = () => localStorage.removeItem(KEY);

/** Asks Groq whether the key works, and keeps it only if it does. */
export async function saveGroqKey(input: string) {
  const key = input.replace(/\s/g, '');
  if (!/^gsk_\w{20,}$/.test(key)) throw new Error('That does not look like a Groq key. It starts with gsk_ and is about 56 characters long.');
  const r = await fetch('https://api.groq.com/openai/v1/models', { headers: { Authorization: `Bearer ${key}` } }).catch(() => null);
  if (!r) throw new Error('Could not reach Groq. Check your internet and try again.');
  if (r.status === 401) throw new Error('Groq did not accept this key. Copy the whole key again, or create a new one.');
  if (!r.ok) throw new Error('Groq is busy right now. Please try again in a minute.');
  localStorage.setItem(KEY, key);
}
