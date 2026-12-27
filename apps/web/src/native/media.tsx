// Evidence from the API. A browser loads the signed link itself. In the app the API's same-site resource policy blocks
// that, so the bytes come through nativeFetch and are shown from memory as a blob URL.
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { apiBaseUrl } from '../lib/api-client';
import { nativeFetch } from './http';
import { isNative } from './platform';

type ImageProps = Omit<ComponentProps<'img'>, 'src' | 'ref'> & { /** As the API gives it, e.g. item.thumbnailUrl. */ path: string };
type VideoProps = Omit<ComponentProps<'video'>, 'src' | 'ref'> & { path: string };
type Kind = 'image' | 'video';

const href = (path: string) => new URL(path, apiBaseUrl).href;
/** Every read signs the link again; without the signature it names the same file. Also the key to list evidence by. */
export const fileOf = (path: string) => path.split('?')[0]!;

export const ApiImage = ({ path, ...props }: ImageProps) => (isNative ? <NativeImage path={path} {...props} /> : <img src={href(path)} {...props} />);
export const ApiVideo = ({ path, ...props }: VideoProps) => (isNative ? <NativeVideo path={path} {...props} /> : <video src={href(path)} {...props} />);

function NativeImage({ path, ...props }: ImageProps) {
  const { element, src, failed, fail } = useMedia<HTMLImageElement>(path, 'image', props.loading === 'lazy');
  const alt = failed && props.alt ? `${props.alt} (could not be loaded)` : props.alt;
  return <img {...props} ref={element} src={src ?? placeholder(props, failed)} alt={alt} aria-busy={!src && !failed} onError={fail} />;
}

/** The whole clip is fetched, since a blob has no byte ranges, so it always waits until it is nearly in view. */
function NativeVideo({ path, ...props }: VideoProps) {
  const { element, src, failed, fail } = useMedia<HTMLVideoElement>(path, 'video', true);
  const label = props['aria-label'] ?? 'Video';
  return (
    <video
      {...props} ref={element} src={src} poster={src ? props.poster : placeholder(props, failed)}
      aria-label={failed ? `${label} (could not be loaded)` : props['aria-label']} aria-busy={!src && !failed} onError={fail}
    />
  );
}

function useMedia<T extends Element>(path: string, kind: Kind, lazy: boolean) {
  const element = useRef<T>(null);
  const [near, setNear] = useState(!lazy);
  /** The last answer; src is null when it failed. */
  const [answer, setAnswer] = useState<{ path: string; src: string | null } | null>(null);
  const src = answer?.src && fileOf(answer.path) === fileOf(path) ? answer.src : undefined;
  // A failure stands until the link is signed again, which is also what mends an expired one.
  const failed = !src && answer?.src === null && answer.path === path;
  const settled = failed || src !== undefined;

  useEffect(() => {
    if (near || !element.current) return;
    const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), { rootMargin: '400px' });
    observer.observe(element.current);
    return () => observer.disconnect();
  }, [near]);

  useEffect(() => {
    if (!near || settled) return;
    const stale = new AbortController();
    load(path, kind, stale.signal).then(
      (blob) => !stale.signal.aborted && setAnswer({ path, src: URL.createObjectURL(blob) }),
      () => !stale.signal.aborted && setAnswer({ path, src: null }),
    );
    return () => stale.abort();
  }, [near, settled, path, kind]);

  const held = answer?.src;
  useEffect(() => () => {
    if (held) URL.revokeObjectURL(held);
  }, [held]);

  /** The bytes arrived but do not decode. */
  const fail = () => src && setAnswer({ path, src: null });
  return { element, src, failed, fail };
}

/** The signed link is the permission, so no bearer token goes with it. */
async function load(path: string, kind: Kind, signal: AbortSignal): Promise<Blob> {
  const res = await nativeFetch(href(path), { signal });
  const type = res.headers.get('Content-Type') ?? '';
  if (!res.ok || !type.startsWith(`${kind}/`)) throw new Error(`No ${kind} in the reply`);
  return new Blob([await res.arrayBuffer()], { type });
}

/** An empty picture of the right shape, so the page does not move when the real one arrives; crossed out if it never will. */
function placeholder({ width = 400, height = 300 }: { width?: number | string; height?: number | string }, failed: boolean) {
  const mark = '<svg x="35%" y="35%" width="30%" height="30%" viewBox="0 0 24 24" fill="none" stroke="#808890" stroke-width="2" stroke-linecap="round"><path d="M3 5h18v14H3zM3 3l18 18"/></svg>';
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${failed ? mark : ''}</svg>`)}`;
}
