import { useSyncExternalStore } from 'react';

export type Toast = { id: number; message: string; problem: boolean };
const SHOWN_MS = 5000;

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const set = (next: Toast[]) => {
  toasts = next;
  for (const listener of listeners) listener();
};

export const dismissToast = (id: number) => set(toasts.filter((t) => t.id !== id));

/** Confirms something that worked ("Report acknowledged"). Failures stay beside the control that failed; `problem` is for
 * a control too small to say it, such as an upvote in a list. */
export function toast(message: string, problem = false): void {
  const id = nextId++;
  set([...toasts.slice(-2), { id, message, problem }]);
  setTimeout(() => dismissToast(id), SHOWN_MS);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useToasts = () => useSyncExternalStore(subscribe, () => toasts);
