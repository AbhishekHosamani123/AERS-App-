import { createClient } from '@supabase/supabase-js';

// In development, with no settings, the app talks to the local test backend (npm run dev:backend).
const url: string = import.meta.env.VITE_SUPABASE_URL || (import.meta.env.DEV ? 'http://127.0.0.1:54321' : '');
const key: string = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || (import.meta.env.DEV ? 'local' : '');

export const isConfigured = Boolean(url && key);

const make = (persist: boolean) =>
  createClient(url || 'http://unset.invalid', key || 'unset', {
    auth: {
      // Email links are handled on their own pages, so opening one never signs this device in.
      detectSessionInUrl: false,
      persistSession: persist,
      autoRefreshToken: persist,
      storageKey: persist ? 'aers-auth' : 'aers-recovery',
    },
  });

export const supabase = make(true);
/** Throwaway client for the "set a new password" page. Never touches the saved session. */
export const recoveryClient = () => make(false);

/* ------------------------------------------------------------------ device */

declare global {
  interface Window {
    /** Set by the Android app before the page loads. Survives a reinstall. */
    __AERS_DEVICE__?: { id: string; label: string };
  }
}

export function getDevice(): { id: string; label: string } {
  if (window.__AERS_DEVICE__?.id) return window.__AERS_DEVICE__;
  let id = localStorage.getItem('aers-device');
  if (!id) {
    // randomUUID needs https; a phone testing over the local network has only http.
    id = crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem('aers-device', id);
  }
  const ua = navigator.userAgent;
  const os = /Android/.test(ua) ? 'Android phone' : /iPhone|iPad/.test(ua) ? 'iPhone' : /Windows/.test(ua) ? 'Windows computer' : /Mac/.test(ua) ? 'Mac' : 'Computer';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'browser';
  return { id, label: `${os} (${browser})` };
}

/* ------------------------------------------------------------------ errors */

const MESSAGES: Record<string, string> = {
  CONSENT_INCOMPLETE: 'Please answer every item before you agree.',
  CONSENT_REQUIRED: 'Consent is needed first. Open Profile, then Consent.',
  BASELINE_INCOMPLETE: 'Some baseline answers are still empty.',
  BASELINE_CLOSED: 'Your baseline is already submitted.',
  PATHWAY_NOT_READY: 'This learner is not ready for a pathway decision yet.',
  PATHWAY_INCOMPLETE: 'Add the main strength and the priority gap.',
  LESSON_LOCKED: 'This lesson is not open yet.',
  NO_ATTEMPTS_LEFT: 'No attempts left. Your facilitator can open another one.',
  QUIZ_INCOMPLETE: 'Answer every question first.',
  DECLARATION_REQUIRED: 'Confirm the two declarations before you submit.',
  AI_NOTE_REQUIRED: 'Say briefly how you used AI.',
  EVIDENCE_EMPTY: 'Add your work or attach a file first.',
  FILE_NOT_FOUND: 'The file did not upload. Please attach it again.',
  ALREADY_SUBMITTED: 'This is already with a reviewer.',
  ALREADY_DECIDED: 'This version already has a decision.',
  SCORE_TOO_LOW: 'Evidence needs at least 6 out of 10 to be verified.',
  FEEDBACK_REQUIRED: 'Write clear feedback (at least 10 characters).',
  DUE_DATE_REQUIRED: 'Choose a date for the correction.',
  REASON_REQUIRED: 'Add a short reason.',
  QUIZ_NOT_PASSED: 'A quiz in this module is not passed yet.',
  EVIDENCE_NOT_VERIFIED: 'Some evidence in this module is not verified yet.',
  REVISION_OPEN: 'A correction is still open. Close it as conditional, or wait for the new version.',
  FEEDBACK_NOT_ACKNOWLEDGED: 'The learner has not acknowledged all feedback yet.',
  MODULE_LOCKED: 'The module before this one is not closed yet.',
  NOT_ELIGIBLE: 'All six modules and the final demonstration must be verified first.',
  NOT_ALLOWED: 'Your account cannot do this.',
  BAD_CODE: 'That code does not match a cohort. Check it with your college.',
  ALREADY_JOINED: 'You are already in a cohort.',
  MESSAGE_TOO_SHORT: 'Please add a little more detail.',
  TOO_MANY_REQUESTS: 'You have sent many requests today. Please wait for a reply.',
  LINK_REQUIRED: 'Add a meeting link that starts with https://',
  TITLE_REQUIRED: 'Add a title.',
  NAME_REQUIRED: 'Enter a name.',
  USER_NOT_FOUND: 'No account uses that email.',
  ATTEMPTS_REMAIN: 'This learner still has attempts left.',
  TOO_LONG: 'This is too long to save. Please shorten it.',
  FILES_REMAIN: 'Some files could not be removed. Please try again.',
  AI_NOT_CONFIGURED: 'The study assistant is not switched on yet.',
  AI_LIMIT: 'You have reached today’s limit. It resets tomorrow.',
};

export class AppError extends Error {
  code: string;
  constructor(code: string, message?: string) {
    super(message ?? MESSAGES[code] ?? 'Something went wrong. Please try again.');
    this.code = code;
  }
}

export const isOffline = (e: unknown) => e instanceof AppError && e.code === 'OFFLINE';
export const errorText = (e: unknown) => (e instanceof AppError ? e.message : 'Something went wrong. Please try again.');

export function toAppError(message: string): AppError {
  if (/fetch|network|load failed/i.test(message)) return new AppError('OFFLINE', 'No connection. Check your internet and try again.');
  const code = /\b[A-Z]+(?:_[A-Z]+)+\b/.exec(message)?.[0] ?? 'UNKNOWN';
  return new AppError(code);
}

let onDeviceLost: () => void = () => {};
export const setDeviceLostHandler = (fn: () => void) => { onDeviceLost = fn; };

/** Every read and write goes through a database function, which checks the device first. */
export async function rpc<T = void>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(`aers_${name}`, args);
  if (error) {
    const err = toAppError(error.message);
    if (err.code === 'DEVICE_NOT_ACTIVE' || err.code === 'NOT_SIGNED_IN' || /jwt/i.test(error.message)) onDeviceLost();
    throw err;
  }
  return data as T;
}

/* ------------------------------------------------------------------- files */

const TYPES: Record<string, string> = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'video/mp4', webm: 'video/webm',
};
export const FILE_ACCEPT = Object.keys(TYPES).map((x) => `.${x}`).join(',');

export async function uploadEvidence(userId: string, lesson: number, file: File): Promise<string> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!TYPES[ext]) throw new AppError('FILE_TYPE', 'Use a PDF, Word (.docx), image, audio or video file.');
  if (file.size > 25 * 1024 * 1024) throw new AppError('FILE_SIZE', 'The file must be smaller than 25 MB.');
  const path = `${userId}/${lesson}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from('evidence').upload(path, file, { contentType: TYPES[ext] });
  if (error) throw new AppError('UPLOAD', 'The file did not upload. Check your connection and try again.');
  return path;
}

/** A private link that stops working after five minutes. */
export async function evidenceLink(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from('evidence').createSignedUrl(path, 300);
  if (error) throw new AppError('FILE', 'This file could not be opened.');
  return data.signedUrl;
}

export async function deleteAccount(): Promise<void> {
  const files = await rpc<string[]>('begin_account_deletion');
  for (let i = 0; i < files.length; i += 100) {
    const { error } = await supabase.storage.from('evidence').remove(files.slice(i, i + 100));
    if (error) throw new AppError('FILES_REMAIN');
  }
  await rpc('delete_my_account');
}
