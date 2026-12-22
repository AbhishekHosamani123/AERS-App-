/** The logged-in student's name and email. lib/cloud.ts writes it after login, before any screen opens. */

import { rpc } from '../lib/backend';
import { persistence } from '../services/api';
import type { AuthSession, UserProfile } from '../types';
import { createStore } from './createStore';

const KEY = persistence.authKey;

const load = () => persistence.read<AuthSession | null>(KEY, null);

export const authStore = createStore<AuthSession | null>(load());

export function setSession(s: AuthSession | null) {
  authStore.setState(s);
  if (s) persistence.write(KEY, s);
  else localStorage.removeItem(KEY);
}

export function updateProfile(patch: Partial<UserProfile>) {
  const cur = authStore.getState();
  if (!cur) return;
  const next = { ...cur, ...patch };
  authStore.setState(next);
  persistence.write(KEY, next);
  if (patch.name) void rpc('update_profile', { p: { full_name: patch.name } }).catch(() => {});
}

export function useAuth() {
  return authStore.useValue();
}
