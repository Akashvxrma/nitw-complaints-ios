import { isVideoType, type EvidenceItem } from '@complaints/shared';
import { ChevronsLeftRight, X } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { apiBaseUrl } from '../../lib/api-client';
import { ApiImage, ApiVideo, fileOf } from '../../native/media';
import { isNative } from '../../native/platform';

const href = (url: string) => new URL(url, apiBaseUrl).href;
const PHASE_LABEL = { BEFORE: 'Before', OBSERVATION: 'Added later', AFTER: 'After' } as const;

/** FR-15: once an AFTER photo exists, BEFORE and AFTER share one frame with a draggable divider. */
function CompareSlider({ before, after }: { before: EvidenceItem; after: EvidenceItem }) {
  const [split, setSplit] = useState(50);
  const ratio = before.width && before.height ? before.width / before.height : 4 / 3;
  return (
    <figure className="compare" style={{ '--split': `${split}%`, '--ratio': ratio } as CSSProperties}>
      <ApiImage path={after.url} alt="After the fix" />
      <ApiImage path={before.url} alt="Before, as reported" className="compare-before" />
      <span className="compare-tag" data-side="before">Before</span>
      <span className="compare-tag" data-side="after">After</span>
      <span className="compare-handle" aria-hidden="true"><ChevronsLeftRight size={22} /></span>
      <input
        type="range" min={0} max={100} value={split} onChange={(e) => setSplit(Number(e.target.value))}
        aria-label="Slide to compare before and after" aria-valuetext={`${split}% before`}
      />
    </figure>
  );
}

const BARE: CSSProperties = { display: 'block', width: '100%', padding: 0, border: 0, borderRadius: 0, background: 'none', outlineOffset: -3 };
const FULL_SCREEN: CSSProperties = { width: '100%', maxWidth: 'none', height: '100%', maxHeight: 'none', margin: 0, padding: 0, border: 0, background: 'var(--photo-ground)' };
const CLOSE: CSSProperties = { position: 'fixed', top: 'calc(var(--space-2) + env(safe-area-inset-top))', right: 'calc(var(--space-2) + env(safe-area-inset-right))' };

/** The app has no second tab, so the picture already on the page fills the screen instead. */
function PressToEnlarge({ label, children }: { label: string; children: ReactNode }) {
  const [src, setSrc] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (src) dialog.current?.showModal();
  }, [src]);
  return (
    <>
      <button type="button" style={BARE} aria-label={`Open the ${label.toLowerCase()} full size`} aria-haspopup="dialog"
        onClick={(e) => {
          const shown = e.currentTarget.querySelector('img')?.src;
          if (shown?.startsWith('blob:')) setSrc(shown); // nothing to enlarge until it has loaded
        }}>
        {children}
      </button>
      {src && (
        <dialog ref={dialog} style={FULL_SCREEN} aria-label={label} onClose={() => setSrc(null)}>
          <img src={src} alt={label} style={{ width: '100%', height: '100%', maxHeight: 'none', objectFit: 'contain' }} />
          <button type="button" className="icon" style={CLOSE} aria-label="Close" onClick={() => dialog.current?.close()}><X size={20} /></button>
        </dialog>
      )}
    </>
  );
}

function Media({ item }: { item: EvidenceItem }) {
  const label = `${PHASE_LABEL[item.phase]} evidence`;
  const image = <ApiImage path={item.url} alt={label} loading="lazy" width={item.width ?? undefined} height={item.height ?? undefined} />;
  return (
    <figure className="print" data-phase={item.phase}>
      {isVideoType(item.mediaType) ? (
        // preload=metadata keeps phones from pulling the whole clip; playback uses byte ranges.
        <ApiVideo path={item.url} controls playsInline preload="metadata" aria-label={label} />
      ) : isNative ? <PressToEnlarge label={label}>{image}</PressToEnlarge> : (
        // The frame caps tall photos, so the full picture is one press away.
        <a href={href(item.url)} target="_blank" rel="noreferrer" aria-label={`Open the ${label.toLowerCase()} full size`}>
          {image}
        </a>
      )}
      <figcaption>{PHASE_LABEL[item.phase]}</figcaption>
    </figure>
  );
}

export function EvidencePanel({ evidence, hidden = false }: { evidence: EvidenceItem[]; hidden?: boolean }) {
  const [revealed, setRevealed] = useState(false);
  const photo = (phase: EvidenceItem['phase']) => evidence.find((e) => e.phase === phase && !isVideoType(e.mediaType));
  const before = photo('BEFORE');
  const after = [...evidence].reverse().find((e) => e.phase === 'AFTER' && !isVideoType(e.mediaType));
  const rest = evidence.filter((e) => !(before && after && (e === before || e === after)));
  const compared = before && after;
  const [lead, others] = compared ? [undefined, rest] : [rest[0], rest.slice(1)];
  if (!evidence.length) return <p className="empty evidence-empty">No photo was attached to this report.</p>;
  // FR-27: nothing is fetched until the viewer chooses to look.
  if (hidden && !revealed) {
    return (
      <section className="empty evidence-empty" aria-label="Evidence">
        <p>Several residents flagged this, and the warden has not looked yet. The attachments may be offensive or show a private space.</p>
        <button type="button" onClick={() => setRevealed(true)}>Show anyway</button>
      </section>
    );
  }
  return (
    <section className="evidence" aria-label="Evidence">
      {compared && <div className="compare-ground"><CompareSlider before={before} after={after} /></div>}
      {compared && <p className="hint">Slide across the picture to compare before and after.</p>}
      {lead && <Media item={lead} />}
      {others.length > 0 && <div className="prints-row">{others.map((e) => <Media key={fileOf(e.url)} item={e} />)}</div>}
    </section>
  );
}
