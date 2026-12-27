import type { ReactNode } from 'react';

type Props = { id?: string; title: ReactNode; lead?: ReactNode; crumb?: ReactNode; actions?: ReactNode };

/** The top of a page. `actions` holds at most one `.primary`: the page's main act. */
export function PageHeader({ id, title, lead, crumb, actions }: Props) {
  return (
    <header className="page-head">
      <div>
        {crumb}
        <h1 id={id}>{title}</h1>
        {lead && <p>{lead}</p>}
      </div>
      {actions && <div className="actions">{actions}</div>}
    </header>
  );
}
