// How data stays in step with other people without spending the daily request allowance.
import { focusManager, MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError } from './errors';

/** After this long without a touch, key or scroll nobody is reading, so polling stops as it does in a hidden tab. */
export const IDLE_MS = 10 * 60_000;
/** Several parts of a page ask for the same thing within moments; only a write or a later look asks again. */
const FRESH_MS = 15_000;
const RETRIES = 2;

/** A refusal (any 4xx, a 429 above all) does not change by asking again at once. A dropped connection or a 5xx may. */
export const shouldRetry = (failures: number, error: unknown) => failures < RETRIES && !(error instanceof ApiError && error.status < 500);
/** About 1 s, then 2 s. Spread out, so a server that comes back is not met by everyone at once. */
export const retryDelay = (attempt: number) => 1000 * 2 ** attempt * (0.5 + Math.random());

export function createQueryClient(onError: (error: unknown) => void) {
  return new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: { queries: { staleTime: FRESH_MS, retry: shouldRetry, retryDelay } },
  });
}

const SIGNS_OF_LIFE = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;

/** Tells React Query whether someone is looking: the page is visible and was used lately. Coming back refetches what is stale. */
export function watchAttention(idleMs = IDLE_MS) {
  focusManager.setEventListener((setFocused) => {
    let last = Date.now();
    let idle = false;
    let timer: ReturnType<typeof setTimeout>;
    const tell = () => setFocused(document.visibilityState !== 'hidden' && !idle);
    const check = () => {
      const left = last + idleMs - Date.now();
      if (left > 0) {
        timer = setTimeout(check, left);
        return;
      }
      idle = true;
      tell();
    };
    const used = () => {
      last = Date.now();
      if (!idle) return;
      idle = false;
      timer = setTimeout(check, idleMs);
      tell();
    };
    const visibility = () => {
      if (document.visibilityState !== 'hidden') used();
      tell();
    };
    timer = setTimeout(check, idleMs);
    document.addEventListener('visibilitychange', visibility);
    for (const sign of SIGNS_OF_LIFE) window.addEventListener(sign, used, { capture: true, passive: true });
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', visibility);
      for (const sign of SIGNS_OF_LIFE) window.removeEventListener(sign, used, { capture: true });
    };
  });
}
