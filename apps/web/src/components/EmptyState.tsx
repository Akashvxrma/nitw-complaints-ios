import type { ReactNode } from 'react';

/** An empty list says why it is empty and offers the next step. */
export function EmptyState({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty queue-empty">
      <h2>{title}</h2>
      <p>{children}</p>
      {action}
    </div>
  );
}
