/**
 * Keeps the app's saved data (journey, lessons, quizzes, onboarding, settings) in the student's account.
 * The screens keep using localStorage. This copies it from Supabase before they open, and back after each change.
 */
import { rpc, supabase } from './backend';
import type { Me } from './types';
import { newJourney } from './progress';

const SAVED = /^(aers_journey_progress_v4|aers_lesson_\d+_state_v2|aers_onboarding_v1|aers_week15_demo_v1|aers_study_chat_v2|busgo\.(bookings|settings)\.v1|aers\.notifications\.v2)$/;
const JOURNEY = 'aers_journey_progress_v4';
const OWNER = 'aers-owner';
const UNSAVED = 'aers-unsaved';
const PROFILE = 'busgo.auth.v1';

const keys = () => Object.keys(localStorage).filter((k) => SAVED.test(k));
const snapshot = () => JSON.stringify(Object.fromEntries(keys().sort().map((k) => [k, localStorage.getItem(k)])));

let saved = '';
let timer = 0;
let saving: Promise<void> | null = null;

/** Removes the student's data from this device. */
export function clearLocal() {
  window.clearInterval(timer);
  timer = 0;
  [...keys(), OWNER, UNSAVED, PROFILE, 'aers_groq_key'].forEach((k) => localStorage.removeItem(k));
}

/** Empties the student's saved data, here and in their account. */
export async function clearSaved() {
  keys().forEach((k) => localStorage.removeItem(k));
  await saveNow();
}

export const hasLocalCopy = () => localStorage.getItem(OWNER) !== null;

async function push() {
  const now = snapshot();
  if (now === saved) return;
  localStorage.setItem(UNSAVED, '1');
  await rpc('save_state', { p_data: JSON.parse(now) });
  saved = now;
  if (snapshot() === now) localStorage.removeItem(UNSAVED);
}

/** One save at a time, so an older save can never land after a newer one. */
export async function saveNow() {
  while (saving) await saving.catch(() => {});
  saving = push().finally(() => { saving = null; });
  return saving;
}

const quiet = () => { if (!saving) void saveNow().catch(() => {}); };

export function startSaving() {
  if (!timer) timer = window.setInterval(quiet, 2000);
}

document.addEventListener('visibilitychange', () => { if (document.hidden && timer) quiet(); });

/** Run after sign-in, before any screen opens. */
export async function load(me: Me) {
  const { data } = await supabase.auth.getSession();
  if (localStorage.getItem(OWNER) !== me.id) clearLocal();
  if (localStorage.getItem(UNSAVED)) {
    // Work done offline on this device has not reached the account yet.
    saved = '';
    await saveNow();
  } else {
    const cloud = await rpc<Record<string, string>>('get_state');
    keys().forEach((k) => localStorage.removeItem(k));
    for (const [k, v] of Object.entries(cloud)) if (SAVED.test(k)) localStorage.setItem(k, v);
    saved = snapshot();
  }
  // The journey and the Passport show the student's own name.
  const journey = JSON.parse(localStorage.getItem(JOURNEY) ?? '{}');
  localStorage.setItem(JOURNEY, JSON.stringify({ ...newJourney(), ...journey, learnerName: me.full_name }));
  localStorage.setItem(OWNER, me.id);
  localStorage.setItem(PROFILE, JSON.stringify({ phone: me.phone, name: me.full_name, email: data.session?.user.email ?? '' }));
}
