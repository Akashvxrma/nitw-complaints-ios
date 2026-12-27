import { useRef, type KeyboardEvent, type ReactNode } from 'react';

export type TabItem<Id extends string> = { id: Id; label: string; count?: number; news?: boolean };
type Props<Id extends string> = { items: readonly TabItem<Id>[]; current: Id; onChange: (id: Id) => void; children: ReactNode };

/** The tab a key moves to, or null for keys that are not the tab list's. */
export function tabForKey(key: string, at: number, count: number): number | null {
  if (key === 'ArrowRight') return (at + 1) % count;
  if (key === 'ArrowLeft') return (at - 1 + count) % count;
  if (key === 'Home') return 0;
  return key === 'End' ? count - 1 : null;
}

/** One tab stop; the arrow keys, Home and End move between tabs. */
export function Tabs<Id extends string>({ items, current, onChange, children }: Props<Id>) {
  const list = useRef<HTMLDivElement>(null);
  const onKeyDown = (e: KeyboardEvent) => {
    const to = tabForKey(e.key, items.findIndex((t) => t.id === current), items.length);
    if (to === null) return;
    e.preventDefault();
    onChange(items[to]!.id);
    list.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[to]?.focus();
  };
  return (
    <>
      <div ref={list} className="segmented mine-tabs" role="tablist" aria-label="My complaints" onKeyDown={onKeyDown}>
        {items.map(({ id, label, count, news }) => (
          <button key={id} type="button" role="tab" id={`mine-${id}`} aria-controls="mine-panel" aria-selected={current === id} tabIndex={current === id ? 0 : -1} onClick={() => onChange(id)}>
            {label}
            {!!count && (news ? <span className="mine-new">{count}<span className="visually-hidden"> new</span></span> : <span className="mine-count">{count}</span>)}
          </button>
        ))}
      </div>
      <div id="mine-panel" className="mine-panel" role="tabpanel" aria-labelledby={`mine-${current}`}>{children}</div>
    </>
  );
}
