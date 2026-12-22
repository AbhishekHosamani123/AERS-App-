import { createStore } from '../state/createStore';
import { AppError, getDevice, isConfigured, isOffline, rpc, setDeviceLostHandler, supabase, toAppError } from './backend';
import type { Me } from './types';

interface State {
  status: 'loading' | 'out' | 'in' | 'offline' | 'unconfigured';
  me: Me | null;
  /** Shown on the login screen: the account is in use on this other device. */
  blockedBy: { label: string; lastSeen: string } | null;
  notice: string | null;
}

const store = createStore<State>({ status: 'loading', me: null, blockedBy: null, notice: null });
export const useSession = store.useValue;
export const clearBlocked = () => store.setState((s) => ({ ...s, blockedBy: null, notice: null }));

/** Only for screens shown after login, where `me` always exists. */
export function useMe(): Me {
  const { me } = useSession();
  if (!me) throw new Error('useMe outside a signed-in screen');
  return me;
}

async function leave(next: Partial<State> = {}) {
  // scope 'local' ends only this device's session. The default would sign out every device.
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
  store.setState({ status: 'out', me: null, blockedBy: null, notice: null, ...next });
}

/** Ask the database for the one device slot, then load the account. */
async function enter(): Promise<boolean> {
  const d = getDevice();
  const r = await rpc<{ ok: boolean; device_label?: string; last_seen?: string }>('claim_device', { p_device_id: d.id, p_label: d.label });
  if (!r.ok) {
    await leave({ blockedBy: { label: r.device_label ?? 'Another device', lastSeen: r.last_seen ?? '' } });
    return false;
  }
  store.setState({ status: 'in', me: await rpc<Me>('me'), blockedBy: null, notice: null });
  return true;
}

export async function start() {
  if (!isConfigured) return store.setState((s) => ({ ...s, status: 'unconfigured' }));
  store.setState((s) => ({ ...s, status: 'loading' }));
  const { data, error } = await supabase.auth.getSession();
  if (!data.session) {
    return store.setState((s) => ({ ...s, status: error && toAppError(error.message).code === 'OFFLINE' ? 'offline' : 'out' }));
  }
  try {
    await enter();
  } catch (e) {
    if (isOffline(e)) store.setState((s) => ({ ...s, status: 'offline' }));
    else await leave();
  }
}

export async function refreshMe() {
  const me = await rpc<Me>('me');
  store.setState((s) => (s.status === 'in' ? { ...s, me } : s));
}

const authError = (message: string, code?: string): AppError => {
  if (code === 'invalid_credentials') return new AppError('LOGIN', 'That email and password do not match.');
  if (code === 'email_not_confirmed') return new AppError('UNCONFIRMED', 'Confirm your email first.');
  if (code === 'otp_expired') return new AppError('CODE', 'That code is wrong or has expired. Check it, or send a new one.');
  if (code === 'user_already_exists') return new AppError('SIGNUP', 'An account already uses this email. Sign in instead.');
  if (code === 'weak_password') return new AppError('SIGNUP', 'Choose a stronger password with at least 8 characters.');
  if (code?.startsWith('over_')) return new AppError('LIMIT', 'Too many tries. Please wait a few minutes.');
  return toAppError(message);
};

export async function signIn(email: string, password: string): Promise<boolean> {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw authError(error.message, error.code);
  return enter();
}

/** Returns 'confirm' when the person must first enter the code we emailed. */
export async function signUp(f: { name: string; email: string; password: string; code: string }): Promise<'in' | 'confirm'> {
  const { data, error } = await supabase.auth.signUp({
    email: f.email.trim(),
    password: f.password,
    options: { data: { full_name: f.name.trim(), join_code: f.code.trim() } },
  });
  if (error) throw authError(error.message, error.code);
  if (!data.session) return 'confirm';
  await enter();
  return 'in';
}

/** The emailed code confirms the address and signs in. False means another device holds the account. */
export async function verifyCode(email: string, token: string): Promise<boolean> {
  const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: 'email' });
  if (error) throw authError(error.message, error.code);
  try {
    return await enter();
  } catch (e) {
    // The code is used up but the sign-in is saved, so the offline screen can carry on from here.
    if (!isOffline(e)) throw e;
    store.setState((s) => ({ ...s, status: 'offline' }));
    return false;
  }
}

export async function resendCode(email: string) {
  const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim() });
  if (error) throw authError(error.message, error.code);
}

export async function sendReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/reset` });
  if (error) throw authError(error.message, error.code);
}

/** Frees the account, so the person can sign in on another device. */
export async function signOut() {
  await rpc('release_device');
  await leave();
}

export const afterDeletion = () => leave({ notice: 'Your account and files were deleted.' });

setDeviceLostHandler(() => {
  if (store.getState().status === 'in') void leave({ notice: 'You were signed out because this device no longer holds the account. Please sign in again.' });
});
