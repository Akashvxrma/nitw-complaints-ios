// Short-lived signed evidence links, so <img>/<video> load without a bearer token. Each names the person it was made for;
// the read then checks that person's hostel in the database, so a link stops working when they move out.
import { ForbiddenError } from '@complaints/shared';
import type { Config } from './config';
import { subkey } from './escrow';

export const MEDIA_URL_TTL_S = 15 * 60;
/** Links made within one step are the same, so a reloaded page finds its pictures in the browser's cache. */
const STEP_S = 5 * 60;
const SKEW_S = 60;
const enc = new TextEncoder();
const b64url = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

const signingKey = (config: Config, usage: 'sign' | 'verify') => subkey(config.ESCROW_ENCRYPTION_KEY, 'media-url', { name: 'HMAC', hash: 'SHA-256' }, [usage]);
/** Bound to the key, the viewer and the expiry, so a signature cannot be moved, handed on as someone else's, or extended. */
const message = (storageKey: string, viewerId: string, exp: number) => enc.encode(`evidence:${storageKey}:${viewerId}:${exp}`);

export const evidencePath = (storageKey: string) => `/api/evidence/${storageKey}`;

/** Expiry is floored to the step, so a link lasts 10 to 15 minutes. */
export async function mediaUrl(config: Config, viewerId: string, storageKey: string, now = Date.now()): Promise<string> {
  const exp = Math.floor((now / 1000 + MEDIA_URL_TTL_S) / STEP_S) * STEP_S;
  const sig = await crypto.subtle.sign('HMAC', await signingKey(config, 'sign'), message(storageKey, viewerId, exp));
  return `${evidencePath(storageKey)}?u=${viewerId}&exp=${exp}&sig=${b64url(sig)}`;
}

/** Throws 403 for a forged, expired, over-long or malformed signature. crypto.subtle.verify is constant-time. */
export async function verifyEvidenceSignature(config: Config, storageKey: string, viewerId: string, exp: string, sig: string, now = Date.now()) {
  const expiry = /^\d{1,12}$/.test(exp) ? Number(exp) : NaN;
  const nowS = now / 1000;
  if (!(expiry > nowS) || expiry > nowS + MEDIA_URL_TTL_S + SKEW_S || !/^[A-Za-z0-9_-]{43}$/.test(sig)) {
    throw new ForbiddenError('Media link expired or invalid');
  }
  const ok = await crypto.subtle.verify('HMAC', await signingKey(config, 'verify'), unb64url(sig), message(storageKey, viewerId, expiry));
  if (!ok) throw new ForbiddenError('Media link expired or invalid');
}
