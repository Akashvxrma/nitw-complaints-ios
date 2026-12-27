import { useEffect, useState, type CSSProperties } from 'react';

const SLOW_MS = 8000;

/** Placeholder rows that hold a list's space while it loads. Screen readers hear `label` once, and everyone is told when it drags on. */
export function Skeleton({ rows = 3, height = 68, label = 'Loading…' }: { rows?: number; height?: number; label?: string }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), SLOW_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div className="skeleton" role="status" style={{ '--skeleton-h': `${height}px` } as CSSProperties}>
      <p className={slow ? 'skeleton-slow' : 'visually-hidden'}>{slow ? 'This is taking longer than usual. Check your connection; it will appear here when it arrives.' : label}</p>
      {Array.from({ length: rows }, (_, i) => <span key={i} aria-hidden="true" />)}
    </div>
  );
}
