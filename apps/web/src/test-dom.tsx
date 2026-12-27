// Rendering for DOM tests: a page on a real QueryClient and router-free tree. Used only by *.test.tsx.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export async function render(node: ReactNode, client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  const root = createRoot(host);
  await act(async () => root.render(<QueryClientProvider client={client}>{node}</QueryClientProvider>));
  return { host, client };
}

/** Lets settled promises and the renders they cause finish. */
export const settle = () => act(async () => new Promise<void>((done) => setTimeout(done, 0)));
/** Presses, then lets React Query (which notifies on a timer) and React catch up. */
export async function click(element: Element | null | undefined) {
  await act(async () => (element as HTMLElement).click());
  await settle();
}
export const button = (host: Element, text: string) => [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(text));
export async function choose(select: HTMLSelectElement | undefined, value: string) {
  await act(async () => {
    select!.value = value;
    select!.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await settle();
}
export const selectOf = (host: Element, label: string) => [...host.querySelectorAll('label')].find((l) => l.firstChild?.textContent === label)?.querySelector('select') ?? undefined;
export const key = (element: Element, name: string) => act(async () => void element.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })));
