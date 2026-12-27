import { Link } from '@tanstack/react-router';
import { House, ScanLine, SearchX } from 'lucide-react';

/** FR-10: a calm placeholder for a mistyped or unknown ID, with the next useful steps. `inline`: shown on /scan itself. */
export function IssueNotFound({ id, inline = false }: { id: string; inline?: boolean }) {
  return (
    <section className="not-found" role="status">
      <SearchX size={32} aria-hidden="true" />
      <h2>No such report</h2>
      <p>
        No report in your hostel has the number <code>{id}</code>. Numbers look like <code>NITW-K18-7K4Q9M</code>, so check the letters.
      </p>
      <div className="actions">
        {!inline && <Link to="/scan" className="button primary"><ScanLine size={18} />Scan or type a number</Link>}
        <Link to="/" className="button"><House size={18} />See all complaints</Link>
      </div>
    </section>
  );
}
