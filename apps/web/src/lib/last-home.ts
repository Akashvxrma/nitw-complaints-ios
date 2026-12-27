// The room of whoever used this browser last, so a report can still be written after a reload without a network.
// A room identifies a person: it goes at sign-out and when the session dies.
import type { Residence } from '@complaints/shared';

const KEY = 'hostel-last-home';

export const rememberHome = (residence: Residence) => window.localStorage.setItem(KEY, JSON.stringify(residence));

export function lastHome(): Residence | null {
  try {
    const value = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Partial<Residence> | null;
    return typeof value?.placeId === 'string' && typeof value.hostelCode === 'string' ? (value as Residence) : null;
  } catch {
    return null; // a hand-edited or truncated value counts as none
  }
}

// Optional access: the session store also calls this where there is no window (tests, workers).
export const clearHome = () => globalThis.window?.localStorage?.removeItem(KEY);
