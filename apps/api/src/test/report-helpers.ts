// Signed-in test client plus tiny media fixtures with real magic bytes.
import type { UserRole } from '@complaints/shared';
import { app } from '../app';
import { post } from './auth-helpers';

export type Env = Record<string, unknown>;

const text = (s: string) => [...s].map((c) => c.charCodeAt(0));
const pad = (head: number[]) => new Uint8Array([...head, ...new Array<number>(48).fill(1)]);

export const FILES = {
  webp: pad([...text('RIFF'), 40, 0, 0, 0, ...text('WEBPVP8 ')]),
  jpeg: pad([0xff, 0xd8, 0xff, 0xdb, 0, 4, 1, 1, 0xff, 0xda]),
  mp4: pad([0, 0, 0, 24, ...text('ftypisom'), 0, 0, 2, 0, ...text('isommp41')]),
  svg: pad(text('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)">')),
  exe: pad([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0]),
};

export async function signIn(env: Env, role: UserRole, registered = false) {
  const res = await app.request(post('/api/auth/dev-login', { json: { role, registered } }), {}, env);
  return (await res.json()) as { accessToken: string; user: { id: string } };
}

/** One request, returned once its `waitUntil` work has settled too, so tests can assert on background sends. */
export async function call(env: Env, token: string | null, method: string, path: string, init: { json?: unknown; body?: Uint8Array; headers?: Record<string, string> } = {}) {
  const background: Promise<unknown>[] = [];
  const res = await app.request(
    path,
    {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.json ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
      body: init.json ? JSON.stringify(init.json) : (init.body as BodyInit | undefined),
    },
    env,
    { waitUntil: (work: Promise<unknown>) => void background.push(work), passThroughOnException: () => {}, props: {} },
  );
  await Promise.all(background);
  return res;
}

export async function upload(env: Env, token: string, contentType: string, body: Uint8Array, phase: 'BEFORE' | 'OBSERVATION' | 'AFTER' = 'BEFORE') {
  const presign = await call(env, token, 'POST', '/api/uploads/presign', { json: { filename: 'x', contentType, bytes: body.length, phase } });
  const signed = (await presign.json()) as { token: string; storageKey: string };
  const put = await call(env, token, 'PUT', '/api/uploads/object', { body, headers: { 'X-Upload-Token': signed.token } });
  return { status: put.status, storageKey: signed.storageKey };
}

/** The place most fixtures report on: a washroom in Zone A of 1.8K, floor 3. */
export const WASHROOM = 'K18-A-03-W1';
export const MEGA_WASHROOM = 'MEGA-A-03-W1';

export const report = (overrides: Record<string, unknown> = {}) => ({
  draftId: crypto.randomUUID(),
  placeId: WASHROOM,
  category: 'WIFI_NETWORK',
  title: 'Router down near the washroom',
  description: '',
  severity: 'medium',
  isPseudonymous: false,
  spotNote: '',
  media: [] as { storageKey: string; width?: number; height?: number }[],
  ...overrides,
});
