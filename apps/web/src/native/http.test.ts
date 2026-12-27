import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAuthFetch, sessionStore, setSession } from '../lib/session';
import { nativeFetch } from './http';

type Sent = { url: string; method: string; headers: Record<string, string>; data?: string; dataType?: string; responseType: string };
const request = vi.hoisted(() => vi.fn());
vi.mock('@capacitor/core', () => ({ CapacitorHttp: { request }, Capacitor: { isNativePlatform: () => true } }));

const URL_ = 'https://api.test/api/feed';
const reply = (status: number, data: unknown, headers: Record<string, string> = { 'content-type': 'application/json' }, extra = {}) => ({ status, data, headers, url: URL_, ...extra });
const sent = (call = 0) => request.mock.calls[call]![0] as Sent;
const everyByte = Uint8Array.from({ length: 70_000 }, (_, i) => i % 256);
const base64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64');
const decoded = (text: string | undefined) => new Uint8Array(Buffer.from(text!, 'base64'));

beforeEach(() => {
  request.mockReset();
  request.mockResolvedValue(reply(200, { ok: true }));
});

describe('the request', () => {
  it('is the same from a string, a URL and a Request', async () => {
    const init = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"a":"é"}' };
    await nativeFetch(URL_, init);
    await nativeFetch(new URL(URL_), { ...init, headers: new Headers(init.headers) });
    await nativeFetch(new Request(URL_, init));
    expect(sent(0)).toMatchObject({ url: URL_, method: 'POST', headers: { 'content-type': 'application/json' }, dataType: 'file', responseType: 'blob' });
    expect(new TextDecoder().decode(decoded(sent(0).data))).toBe(init.body);
    expect(sent(1)).toEqual(sent(0));
    expect(sent(2)).toEqual(sent(0));
  });

  it.each([
    ['typed array', everyByte],
    ['view into a larger buffer', new Uint8Array(everyByte.buffer, 0, everyByte.length)],
    ['ArrayBuffer', everyByte.buffer],
    ['Blob', new Blob([everyByte])],
  ])('sends a %s byte for byte', async (_name, body) => {
    await nativeFetch(URL_, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body });
    expect(sent().headers['content-type']).toBe('image/jpeg');
    expect(decoded(sent().data)).toEqual(everyByte);
  });

  it('names a type for bytes without one, because the phone drops such a body', async () => {
    await nativeFetch(URL_, { method: 'PUT', body: everyByte });
    expect(sent().headers['content-type']).toBe('application/octet-stream');
  });

  it('sends no body field when there is none, and never an Origin', async () => {
    await nativeFetch(URL_, { method: 'POST', headers: { Origin: 'https://localhost' } });
    expect(sent()).not.toHaveProperty('data');
    expect(sent().headers).toEqual({});
  });

  it('leaves the phone nothing to re-encode in the URL', async () => {
    await nativeFetch('https://api.test/api/feed?q=a b|c&d=[1]&e=%2F#part');
    expect(sent().url).toBe('https://api.test/api/feed?q=a%20b%7Cc&d=%5B1%5D&e=%2F');
  });
});

describe('the reply', () => {
  it('keeps every byte, through the line breaks Android adds', async () => {
    request.mockResolvedValue(reply(200, base64(everyByte).replace(/.{76}/g, '$&\n'), { 'Content-Type': 'image/jpeg' }));
    const res = await nativeFetch(URL_);
    expect(res.headers.get('content-type')).toBe('image/jpeg');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(everyByte);
  });

  it.each([[{ a: [1, null, 'x'] }], [[]], [null], [true], [12.5]])('gives back the JSON the phone parsed: %j', async (data) => {
    request.mockResolvedValue(reply(200, data));
    expect(await (await nativeFetch(URL_)).json()).toEqual(data);
  });

  it('rejects in json() when the phone could not parse the body', async () => {
    request.mockResolvedValue(reply(200, '{"publicId":"NITW'));
    await expect((await nativeFetch(URL_)).json()).rejects.toThrow(SyntaxError);
  });

  it.each([204, 304])('has a null body for %s', async (status) => {
    request.mockResolvedValue(reply(status, '', {}));
    const res = await nativeFetch(URL_);
    expect([res.status, res.body]).toEqual([status, null]);
  });

  it('reads a failure as JSON, as Android text and as iOS base64', async () => {
    request.mockResolvedValueOnce(reply(409, { error: { code: 'CONFLICT' } }, undefined, { error: true }));
    request.mockResolvedValueOnce(reply(502, 'Bad gateway', { 'Content-Type': 'text/html' }, { error: true }));
    request.mockResolvedValueOnce(reply(502, btoa('Bad gateway'), { 'content-type': 'text/html' }));
    const refused = await nativeFetch(URL_);
    expect([refused.ok, refused.status, await refused.json()]).toEqual([false, 409, { error: { code: 'CONFLICT' } }]);
    expect(await (await nativeFetch(URL_)).text()).toBe('Bad gateway');
    expect(await (await nativeFetch(URL_)).text()).toBe('Bad gateway');
  });

  it('never shows the refresh cookie', async () => {
    request.mockResolvedValue(reply(200, {}, { 'Set-Cookie': 'nitw_rt=secret; HttpOnly', 'X-Request-Id': 'r1' }));
    const { headers } = await nativeFetch(URL_);
    expect([headers.get('x-request-id'), headers.has('set-cookie')]).toEqual(['r1', false]);
  });
});

describe('failures', () => {
  it('are a TypeError when the network is, or the status makes no sense', async () => {
    request.mockRejectedValueOnce(new Error('Unable to resolve host'));
    await expect(nativeFetch(URL_)).rejects.toThrow(TypeError);
    request.mockResolvedValueOnce(reply(-1, ''));
    await expect(nativeFetch(URL_)).rejects.toThrow(TypeError);
  });

  it('have the names fetch uses for an abort and a timeout', async () => {
    request.mockReturnValue(new Promise(() => {}));
    const user = new AbortController();
    const pending = nativeFetch(URL_, { signal: user.signal });
    await vi.waitFor(() => expect(request).toHaveBeenCalled());
    user.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    const late = nativeFetch(URL_, { signal: AbortSignal.timeout(5) });
    await expect(late).rejects.toBeInstanceOf(DOMException);
    await expect(late).rejects.toMatchObject({ name: 'TimeoutError' });
  });

  it('send nothing once aborted, also through a Request', async () => {
    await expect(nativeFetch(URL_, { signal: AbortSignal.abort() })).rejects.toMatchObject({ name: 'AbortError' });
    await expect(nativeFetch(new Request(URL_, { signal: AbortSignal.abort() }))).rejects.toMatchObject({ name: 'AbortError' });
    expect(request).not.toHaveBeenCalled();
  });
});

it('refreshes an expired session once and sends the same bytes again', async () => {
  const user = { id: 'u1', displayName: 'Dev', role: 'STUDENT' as const, assignedHostels: [], assignedCategories: [], residence: null };
  setSession({ accessToken: 'old', user });
  request.mockImplementation(async ({ url, headers }: Sent) => {
    if (url.endsWith('/api/auth/refresh')) return reply(200, { accessToken: 'new', user });
    return headers.authorization === 'Bearer new' ? reply(201, { stored: true }) : reply(401, { error: {} }, undefined, { error: true });
  });
  const { authFetch } = createAuthFetch('https://api.test', nativeFetch);
  const res = await authFetch('https://api.test/api/uploads/object', { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: everyByte });
  expect([res.status, await res.json()]).toEqual([201, { stored: true }]);
  expect(request.mock.calls.map(([o]) => (o as Sent).method)).toEqual(['PUT', 'POST', 'PUT']);
  expect(decoded(sent(2).data)).toEqual(everyByte);
  expect(sessionStore.get().token).toBe('new');
});
