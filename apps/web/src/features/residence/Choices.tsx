import { ChevronLeft } from 'lucide-react';
import type { ReactNode } from 'react';

export type Choice = { value: string; label: string; note?: string; disabled?: boolean };
type Props = { title: string; lead?: ReactNode; options: Choice[]; value?: string | null; size?: 'wide' | 'small'; onPick: (value: string) => void; onBack?: () => void; children?: ReactNode };

/** One question on a screen, answered with one press. */
export function Choices({ title, lead, options, value, size = 'wide', onPick, onBack, children }: Props) {
  return (
    <>
      <header className="stack">
        {onBack && <button type="button" className="ghost crumb" onClick={onBack}><ChevronLeft size={18} />Back</button>}
        <h1 tabIndex={-1}>{title}</h1>
        {lead && <p className="hint">{lead}</p>}
      </header>
      {children}
      <ul className="big-choices" data-size={size}>
        {options.map((o) => (
          <li key={o.value}>
            <button type="button" aria-pressed={o.value === value} disabled={o.disabled} onClick={() => onPick(o.value)}><strong>{o.label}</strong>{o.note && <span className="hint">{o.note}</span>}</button>
          </li>
        ))}
      </ul>
    </>
  );
}
