import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../lib/errors';
import { listDrafts, MAX_DRAFTS, saveDraft, type Draft } from './outbox/db';
import { createOutbox } from './outbox/outbox';
import { AcceptedError, isOffline } from './outbox/send';

// Most tests inject their own sender; the regression tests below drive the real sendDraft through this mock.
const post = vi.hoisted(() => vi.fn());
const turnstile = vi.hoisted(() => vi.fn(async () => 'turnstile-token'));
vi.mock('../../lib/api-client', () => ({ api: { api: { issues: { $post: post } } }, apiBaseUrl: 'http://api.test', authFetch: vi.fn() }));
vi.mock('./outbox/turnstile', () => ({ getTurnstileToken: turnstile }));

const draft = (patch: Partial<Draft> = {}): Draft => ({
  draftId: crypto.randomUUID(),
  userId: 'u1',
  createdAt: Date.now(),
  fields: {
    placeId: 'MEGA-A-02-W1', category: 'WIFI_NETWORK', title: 'No signal', description: '', severity: 'low',
    isPseudonymous: false, spotNote: '',
  },
  files: [{ data: new Uint8Array([1, 2, 3]).buffer, type: 'image/webp' }],
  ...patch,
});
const sent = { publicId: 'NITW-MEGA-ABC123', evidence: [] };

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

describe('offline outbox', () => {
  it('queues while offline and flushes on reconnect, keeping the media bytes', async () => {
    let online = false;
    const send = vi.fn<(d: Draft) => Promise<typeof sent>>(async () => sent);
    const box = createOutbox({ send, online: () => online });
    await expect(box.submit(draft())).resolves.toEqual({ status: 'queued' });
    expect(box.snapshot()).toHaveLength(1);
    expect(send).not.toHaveBeenCalled();

    online = true;
    await Promise.all([box.flush('u1'), box.flush('u1')]);
    expect(send).toHaveBeenCalledTimes(1);
    expect([...new Uint8Array(send.mock.calls[0]![0].files[0]!.data)]).toEqual([1, 2, 3]);
    expect(await listDrafts()).toEqual([]);
  });

  it('queues on a timeout but hands a refusal back to the form', async () => {
    const timeout = createOutbox({ online: () => true, send: () => Promise.reject(new DOMException('slow', 'TimeoutError')) });
    await expect(timeout.submit(draft())).resolves.toEqual({ status: 'queued' });
    const refused = createOutbox({ online: () => true, send: () => Promise.reject(new ApiError(422)) });
    await expect(refused.submit(draft())).rejects.toThrow(ApiError);
    expect(await listDrafts()).toHaveLength(1);
  });

  it('never sends another account’s draft, and parks a rejected one', async () => {
    await saveDraft(draft({ userId: 'someone-else' }));
    await saveDraft(draft());
    const send = vi.fn(() => Promise.reject(new ApiError(422)));
    const box = createOutbox({ send, online: () => true });
    await box.flush('u1');
    await box.flush('u1');
    expect(send).toHaveBeenCalledTimes(1);
    expect((await listDrafts()).filter((d) => d.error)).toHaveLength(1);
  });

  it('keeps a draft whose bot check failed, and drops one the server already has', async () => {
    await saveDraft(draft());
    await createOutbox({ send: () => Promise.reject(new Error('Bot check timed out')), online: () => true }).flush('u1');
    expect(await listDrafts()).toMatchObject([{ userId: 'u1' }]);
    expect((await listDrafts())[0]).not.toHaveProperty('error');
    await createOutbox({ send: () => Promise.reject(new AcceptedError()), online: () => true }).flush('u1');
    expect(await listDrafts()).toEqual([]);
  });

  it('sends a refused draft again when asked', async () => {
    const d = draft();
    await saveDraft(d);
    const send = vi.fn<() => Promise<typeof sent>>().mockRejectedValueOnce(new ApiError(422)).mockResolvedValueOnce(sent);
    const box = createOutbox({ send, online: () => true });
    await box.flush('u1');
    await box.retry(d.draftId);
    await box.flush('u1');
    expect(send).toHaveBeenCalledTimes(2);
    expect(await listDrafts()).toEqual([]);
  });

  it('keeps drafts when rate limited', async () => {
    await saveDraft(draft());
    await createOutbox({ send: () => Promise.reject(new ApiError(429)), online: () => true }).flush('u1');
    expect((await listDrafts())[0]?.error).toBeUndefined();
  });

  it(`holds at most ${MAX_DRAFTS} drafts`, async () => {
    for (let i = 0; i < MAX_DRAFTS; i++) await saveDraft(draft());
    await expect(saveDraft(draft())).rejects.toThrow(/full/);
  });
});

describe('"Saved on this device" after an accepted report (audit R34)', () => {
  const created = (json: () => Promise<unknown>) => ({ ok: true, status: 201, json });
  const noFiles = () => draft({ files: [] });

  it('a 201 whose body read times out replays the same draft and is sent, never queued', async () => {
    post.mockReset();
    post
      .mockResolvedValueOnce(created(() => Promise.reject(new DOMException('body read', 'TimeoutError'))))
      .mockResolvedValueOnce(created(async () => sent));
    const d = noFiles();
    await expect(createOutbox({ online: () => true }).submit(d)).resolves.toEqual({ status: 'sent', issue: sent });
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls.map(([body]) => body.json.draftId)).toEqual([d.draftId, d.draftId]);
    expect(await listDrafts()).toEqual([]);
  });

  it('a 201 that stays unreadable is reported as received, not queued', async () => {
    post.mockReset();
    post.mockResolvedValue(created(() => Promise.reject(new SyntaxError('Unexpected token'))));
    await expect(createOutbox({ online: () => true }).submit(noFiles())).rejects.toBeInstanceOf(AcceptedError);
    expect(await listDrafts()).toEqual([]);
  });

  it.each([
    ['the bot check fails', () => void turnstile.mockResolvedValueOnce('first').mockRejectedValueOnce(new Error('Bot check timed out'))],
    ['the network drops', () => void post.mockRejectedValueOnce(new TypeError('Failed to fetch'))],
    ['the server answers 503', () => void post.mockResolvedValueOnce(Response.json({}, { status: 503 }))],
    ['the server answers 429', () => void post.mockResolvedValueOnce(Response.json({}, { status: 429 }))],
  ])('stays received when %s on the replay', async (_name, breakReplay) => {
    post.mockReset();
    post.mockResolvedValueOnce(created(() => Promise.reject(new SyntaxError('Unexpected end of input'))));
    breakReplay();
    await expect(createOutbox({ online: () => true }).submit(noFiles())).rejects.toBeInstanceOf(AcceptedError);
    expect(await listDrafts()).toEqual([]);
  });

  it('queues only real connectivity failures and 5xx', () => {
    expect(isOffline(new TypeError('Failed to fetch'))).toBe(true);
    expect(isOffline(new DOMException('slow', 'TimeoutError'))).toBe(true);
    expect(isOffline(new ApiError(503))).toBe(true);
    expect(isOffline(new SyntaxError('bad json'))).toBe(false);
    expect(isOffline(new Error('bug'))).toBe(false);
    expect(isOffline(new AcceptedError())).toBe(false);
    expect(isOffline(new ApiError(422))).toBe(false);
  });
});
