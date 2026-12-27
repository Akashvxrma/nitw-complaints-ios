// @vitest-environment happy-dom
import type { EvidenceItem } from '@complaints/shared';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EvidencePanel } from '../features/issue/Evidence';
import { settle } from '../test-dom';
import { ApiImage, ApiVideo } from './media';

const native = vi.hoisted(() => ({ on: true }));
const nativeFetch = vi.hoisted(() => vi.fn());
vi.mock('../lib/api-client', () => ({ apiBaseUrl: 'http://api.test' }));
vi.mock('./platform', () => ({ get isNative() { return native.on; } }));
vi.mock('./http', () => ({ nativeFetch }));

const PATH = '/api/evidence/abc.jpg?exp=1&sig=a';
const picture = (type = 'image/jpeg', status = 200) => new Response('bytes', { status, headers: { 'Content-Type': type } });
const create = vi.fn();
const revoke = vi.fn();
let scrollTo: () => void;
let root: Root;
let host: HTMLElement;
const show = async (node: React.ReactNode) => {
  await act(async () => root.render(node));
  await settle();
};
const img = () => host.querySelector('img')!;

beforeEach(() => {
  native.on = true;
  let n = 0;
  nativeFetch.mockReset().mockImplementation(async () => picture());
  create.mockReset().mockImplementation(() => `blob:app/${++n}`);
  revoke.mockReset();
  vi.spyOn(URL, 'createObjectURL').mockImplementation(create);
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(revoke);
  vi.stubGlobal('IntersectionObserver', class {
    constructor(seen: (entries: { isIntersecting: boolean }[]) => void) {
      scrollTo = () => seen([{ isIntersecting: true }]);
    }
    observe() {}
    disconnect() {}
  });
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

it('is the plain element with the API link in a browser', async () => {
  native.on = false;
  await show(<><ApiImage path={PATH} alt="" width={76} height={76} loading="lazy" /><ApiVideo path="/v.mp4" controls /></>);
  expect(host.innerHTML).toBe(`<img alt="" width="76" height="76" loading="lazy" src="http://api.test${PATH.replace('&', '&amp;')}"><video src="http://api.test/v.mp4" controls=""></video>`);
  expect(nativeFetch).not.toHaveBeenCalled();
});

describe('in the app', () => {
  it('shows the bytes from memory, asks without a token, and frees them on leaving', async () => {
    await show(<ApiImage path={PATH} alt="Before" />);
    expect(nativeFetch).toHaveBeenCalledExactlyOnceWith(`http://api.test${PATH}`, { signal: expect.any(AbortSignal) });
    expect(img().src).toBe('blob:app/1');
    expect((create.mock.calls[0]![0] as Blob).type).toBe('image/jpeg');
    await show(null);
    expect(revoke).toHaveBeenCalledExactlyOnceWith('blob:app/1');
  });

  it('holds its place and waits until it is nearly in view', async () => {
    await show(<ApiImage path={PATH} alt="" width={76} height={50} loading="lazy" />);
    expect(nativeFetch).not.toHaveBeenCalled();
    expect(decodeURIComponent(img().src)).toContain('viewBox="0 0 76 50"');
    await act(async () => scrollTo());
    await settle();
    expect(img().src).toBe('blob:app/1');
  });

  it('keeps the picture when only the signature changes, and frees it when the file does', async () => {
    await show(<ApiImage path={PATH} alt="" />);
    await show(<ApiImage path={PATH.replace('sig=a', 'sig=b')} alt="" />);
    expect(nativeFetch).toHaveBeenCalledTimes(1);
    await show(<ApiImage path="/api/evidence/other.jpg?sig=c" alt="" />);
    expect(img().src).toBe('blob:app/2');
    expect(revoke).toHaveBeenCalledExactlyOnceWith('blob:app/1');
  });

  it('ignores an answer that comes after the path has changed', async () => {
    let first!: (res: Response) => void;
    nativeFetch.mockReturnValueOnce(new Promise((done) => (first = done)));
    await show(<ApiImage path={PATH} alt="" />);
    await show(<ApiImage path="/api/evidence/other.jpg" alt="" />);
    first(picture());
    await settle();
    expect(create).toHaveBeenCalledTimes(1);
    expect(img().src).toBe('blob:app/1');
    expect((nativeFetch.mock.calls[0]![1] as RequestInit).signal!.aborted).toBe(true);
  });

  it.each([['another type', () => picture('text/html')], ['a refusal', () => picture('image/jpeg', 403)]])('says so after %s, then tries a newly signed link', async (_name, answer) => {
    nativeFetch.mockImplementationOnce(async () => answer());
    await show(<ApiImage path={PATH} alt="Before" />);
    expect(img().alt).toBe('Before (could not be loaded)');
    expect(create).not.toHaveBeenCalled();
    await show(<ApiImage path={PATH.replace('sig=a', 'sig=b')} alt="Before" />);
    expect([img().alt, img().src]).toEqual(['Before', 'blob:app/1']);
  });

  it('does not fetch again when the bytes are not a picture after all', async () => {
    await show(<ApiImage path={PATH} alt="Before" />);
    await act(async () => void img().dispatchEvent(new Event('error')));
    await settle();
    expect(img().alt).toBe('Before (could not be loaded)');
    expect(revoke).toHaveBeenCalledWith('blob:app/1');
    expect(nativeFetch).toHaveBeenCalledTimes(1);
  });

  it('fetches a video only when it is nearly in view, and takes nothing but a video', async () => {
    nativeFetch.mockImplementation(async () => picture('video/mp4'));
    await show(<ApiVideo path="/v.mp4" controls aria-label="Clip" />);
    expect(nativeFetch).not.toHaveBeenCalled();
    await act(async () => scrollTo());
    await settle();
    expect(host.querySelector('video')!.getAttribute('src')).toBe('blob:app/1');
  });

  it('opens evidence full screen in a dialog, not a link', async () => {
    const item = { url: PATH, phase: 'BEFORE', mediaType: 'image/jpeg', width: 30, height: 40 } as EvidenceItem;
    await show(<EvidencePanel evidence={[item]} />);
    const open = host.querySelector<HTMLButtonElement>('button[aria-haspopup=dialog]')!;
    await act(async () => open.click());
    expect(host.querySelector('dialog')).toBeNull(); // not loaded yet
    await act(async () => scrollTo());
    await settle();
    await act(async () => open.click());
    const dialog = host.querySelector('dialog')!;
    expect(host.querySelector('a')).toBeNull();
    expect([dialog.open, dialog.getAttribute('aria-label'), dialog.querySelector('img')!.src]).toEqual([true, 'Before evidence', 'blob:app/1']);
    await act(async () => dialog.querySelector('button')!.click());
    await settle();
    expect(host.querySelector('dialog')).toBeNull();
  });
});
