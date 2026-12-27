// fetch over the phone's own HTTP stack: no CORS, and the refresh cookie lives in the native cookie store.
import { CapacitorHttp, type HttpResponse } from '@capacitor/core';

/** The plugin cannot cancel a request, so this bounds one the app has given up on. No shorter than the slowest upload's own limit. */
const TIMEOUT_MS = 90_000;
const NULL_BODY = [204, 205, 304];

/** Same contract as fetch: resolves for any HTTP status, TypeError when unreachable, the signal's own reason when aborted. */
export async function nativeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const signal = init?.signal ?? (input instanceof Request ? input.signal : null);
  signal?.throwIfAborted();
  // Request settles every way of naming a URL, headers and a body, exactly as fetch would.
  const request = new Request(input, { ...init, signal: null });
  const headers = Object.fromEntries(request.headers);
  delete headers.origin; // the API refuses origins it does not know, and accepts none
  const body = ['GET', 'HEAD'].includes(request.method) ? null : new Uint8Array(await request.arrayBuffer());
  if (body?.length) headers['content-type'] ??= 'application/octet-stream'; // without one, both platforms drop the body
  signal?.throwIfAborted();
  const sent = CapacitorHttp.request({
    url: wireUrl(request.url),
    method: request.method,
    headers,
    // 'file' means "base64, write the raw bytes". Used for text too, so neither platform reinterprets a JSON body.
    ...(body?.length ? { data: toBase64(body), dataType: 'file' as const } : {}),
    responseType: 'blob',
    connectTimeout: TIMEOUT_MS,
    readTimeout: TIMEOUT_MS,
  }).catch((cause: unknown) => {
    throw new TypeError('Could not reach the server', { cause });
  });
  return toResponse(await orAborted(sent, signal), request.method);
}

function orAborted<T>(work: Promise<T>, signal: AbortSignal | null): Promise<T> {
  if (!signal) return work;
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
    void work.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

/**
 * iOS percent-encodes a URL only when it holds no escapes at all, and may refuse one that mixes escapes with characters
 * such as "|". Escaping those here leaves it nothing to change. It would also send a fragment as part of the path.
 */
function wireUrl(url: string): string {
  const { origin, pathname, search } = new URL(url);
  return origin + (pathname + search).replace(/[|^`{}[\]\\"<>]/g, encodeURIComponent);
}

function toResponse(result: HttpResponse, method: string): Response {
  const { status } = result;
  if (!(status >= 200 && status <= 599)) throw new TypeError('The server sent an unreadable reply');
  const headers = new Headers();
  for (const [name, value] of Object.entries(result.headers ?? {})) {
    // Browsers hide Set-Cookie from scripts. The native store already has it.
    if (!/^set-cookie2?$/i.test(name)) headers.set(name, String(value));
  }
  const body = method === 'HEAD' || NULL_BODY.includes(status) ? null : bodyOf(result, headers);
  return new Response(body, { status, headers });
}

/** Undoes what the plugin did to the body. Bytes are exact, except that JSON is parsed natively and written again here. */
function bodyOf(result: HttpResponse, headers: Headers): string | Uint8Array<ArrayBuffer> | null {
  const { data } = result as { data: unknown };
  if (data === undefined) return null;
  // null, true and numbers are JSON too.
  if (typeof data !== 'string') return JSON.stringify(data);
  // A string here is JSON the phone could not parse: the raw text on Android, a parser message on iOS. Left as it is, json()
  // rejects as it does in a browser. The API never answers with a bare JSON string, which would look the same.
  if (headers.get('content-type')?.toLowerCase().includes('application/json')) return data;
  // Android gives the text of a failed request as text, and marks it; everything else is base64.
  return (result as { error?: boolean }).error ? data : fromBase64(data);
}

function toBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000; // below the engines' limit on arguments
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(binary);
}

/** atob skips the line breaks Android adds. */
function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
