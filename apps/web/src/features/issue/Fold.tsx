import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { useMediaQuery } from '../../lib/useMediaQuery';

type Props = { title: string; summary: string; className?: string; children: ReactNode };

/** A secondary part of the page: an open sheet on wide screens; on phones its title and the gist, which open the rest. */
export function Fold({ title, summary, className = '', children }: Props) {
  const wide = useMediaQuery('(min-width: 1024px)');
  if (wide) return <section className={`card ${className}`} aria-label={title}><h2>{title}</h2>{children}</section>;
  return (
    <details className={`card ticket-fold ${className}`}>
      <summary><span><h2>{title}</h2><span className="hint">{summary}</span></span><ChevronDown size={20} aria-hidden="true" /></summary>
      <div className="stack">{children}</div>
    </details>
  );
}
