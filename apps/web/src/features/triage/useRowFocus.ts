import { useEffect, useRef } from 'react';

/** The row to go to when `gone` leaves the list: the one after it, else the one before it. */
export function rowAfter(before: readonly string[], after: readonly string[], gone: string): string | null {
  const at = before.indexOf(gone);
  if (at < 0) return null;
  const left = (id: string) => after.includes(id);
  return before.slice(at + 1).find(left) ?? before.slice(0, at).reverse().find(left) ?? null;
}

/**
 * Keeps the keyboard in place when a person's own action takes a row off the list. Rows carry `data-row={id}` and
 * tabIndex -1. Call `leaving(id)` before the write and `leaving(null)` if it fails; rows that go for any other
 * reason (a refresh) never move focus. With no rows left, focus goes to `fallback`.
 */
export function useRowFocus<Fallback extends HTMLElement = HTMLHeadingElement>(ids: readonly string[]) {
  const list = useRef<HTMLUListElement>(null);
  const fallback = useRef<Fallback>(null);
  const expected = useRef<string | null>(null);
  const shown = useRef(ids);
  useEffect(() => {
    const before = shown.current;
    shown.current = ids;
    const gone = expected.current;
    if (!gone || ids.includes(gone)) return;
    expected.current = null;
    // Only a focus that went with the row is moved; someone who is already elsewhere stays there.
    if (document.activeElement && document.activeElement !== document.body) return;
    const next = rowAfter(before, ids, gone);
    const row = next && list.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(next)}"]`);
    (row || fallback.current)?.focus();
  });
  const leaving = (id: string | null) => {
    expected.current = id;
  };
  /** The write worked. If the row is still here once the list has redrawn, it is staying. */
  const settled = (id: string) =>
    void setTimeout(() => {
      if (expected.current === id) expected.current = null;
    }, 1000);
  return { list, fallback, leaving, settled };
}
