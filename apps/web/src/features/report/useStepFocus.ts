import { useEffect, useRef } from 'react';

/** Moves to the top of the page and to its heading when `key` changes, so each step is announced from its start. */
export function useStepFocus(key: string | number) {
  const root = useRef<HTMLDivElement>(null);
  const shown = useRef(key);
  useEffect(() => {
    if (shown.current === key) return;
    shown.current = key;
    document.getElementById('content')?.scrollTo(0, 0);
    root.current?.querySelector('h1')?.focus({ preventScroll: true });
  }, [key]);
  return root;
}
