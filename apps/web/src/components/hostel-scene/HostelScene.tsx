import { lazy, Suspense, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { CanvasProps } from './Canvas';

// three.js is large: it is fetched after the page is usable, never with it.
// Without a network, or after a release took the file away, the drawing stays, as it does without WebGL.
const Canvas = lazy(() => import('./Canvas').then((m) => ({ default: m.Canvas }), () => ({ default: Missing })));
function Missing({ onState }: CanvasProps): ReactNode {
  useEffect(() => onState('failed'));
  return null;
}

const KEY = 'hostel-view';
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
type Choice = 'model' | 'drawing' | null;
const choice = (): Choice => localStorage.getItem(KEY) as Choice;
function choose(next: Exclude<Choice, null>) {
  localStorage.setItem(KEY, next);
  for (const listener of listeners) listener();
}

/** Data saver keeps the drawing unless 3D is asked for; so does a browser without WebGL 2. */
const capable = () => 'WebGL2RenderingContext' in window;
const saving = () => !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;

type Props = Omit<CanvasProps, 'onState'> & { /** The SVG drawing: shown until the model is ready, whenever it cannot be, and when it is preferred. */ children: ReactNode };

/** A hostel in 3D over its drawing. The drawing takes its place at once if WebGL or the file fails. */
export function HostelScene({ children, ...canvas }: Props) {
  const wanted = useSyncExternalStore(subscribe, choice, () => null);
  const [idle, setIdle] = useState(false);
  const [state, setState] = useState<{ url: string; is: 'ready' | 'failed' } | null>(null);
  const is = state?.url === canvas.url ? state.is : 'loading';
  const in3d = wanted === 'model' || (wanted === null && !saving());
  const possible = capable() && is !== 'failed';

  useEffect(() => {
    const start = () => setIdle(true);
    // Safari has no requestIdleCallback.
    if (!('requestIdleCallback' in window)) {
      const timer = setTimeout(start, 300);
      return () => clearTimeout(timer);
    }
    const id = requestIdleCallback(start, { timeout: 2000 });
    return () => cancelIdleCallback(id);
  }, []);

  const shown = in3d && possible && is === 'ready';
  return (
    <div className="hostel-scene" data-ready={shown}>
      {!shown && children}
      {idle && in3d && possible && <Suspense fallback={null}><Canvas {...canvas} onState={(next) => setState({ url: canvas.url, is: next })} /></Suspense>}
      {possible && (is === 'ready' || !in3d) && (
        <button type="button" className="scene-switch" onClick={() => choose(shown ? 'drawing' : 'model')}>{shown ? 'Flat drawing' : 'Show in 3D'}</button>
      )}
    </div>
  );
}
