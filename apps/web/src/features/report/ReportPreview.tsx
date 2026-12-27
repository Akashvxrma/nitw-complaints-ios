import { ANONYMOUS_AUTHOR, CATEGORY_LABELS, isVideoType, type Place } from '@complaints/shared';
import { ChevronDown } from 'lucide-react';
import { SeverityBadge } from '../../components/StatusBadge';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { useSession } from '../../lib/session';
import { isBedroom, publicLabel } from '../places/rules';
import type { Evidence } from './evidence';
import { isHidden, type Form } from './form';

type Props = { form: Form; place: Place | undefined; evidence: Evidence[] | null; hasMedia: boolean };

/** The report as others will read it, filled in as it is written; folded on phones. The pictures are the exact files that are uploaded. */
export function ReportPreview(props: Props) {
  const wide = useMediaQuery('(min-width: 1024px)');
  if (wide) return <section className="report-stage report-preview" aria-label="How others will see it"><h2>How others will see it</h2><Preview {...props} /></section>;
  return <details className="report-preview"><summary>How others will see it<ChevronDown size={18} aria-hidden="true" /></summary><div className="stack"><Preview {...props} /></div></details>;
}

function Preview({ form, place, evidence, hasMedia }: Props) {
  const name = useSession().user?.displayName;
  const title = form.title.trim();
  return (
    <>
      {hasMedia && !evidence && <p role="status">Preparing the preview…</p>}
      {hasMedia && evidence && (
        <div className="prints">
          {evidence.map((e, i) =>
            isVideoType(e.file.type) ? (
              <video key={e.url} src={e.url} controls playsInline />
            ) : (
              <img key={e.url} src={e.url} alt={`Redacted photo ${i + 1} with its time and place stamp`} />
            ),
          )}
          <p className="hint">This is what gets uploaded.{evidence.some((e) => !isVideoType(e.file.type)) && ' Photos carry a stamp of their time and place.'}</p>
        </div>
      )}
      {!hasMedia && <p className="hint">No photo attached.</p>}
      <p className="preview-title" data-empty={!title}>{title || 'Your title'}</p>
      <p className="strip">
        <SeverityBadge severity={form.severity} />
        <span>{form.category ? CATEGORY_LABELS[form.category] : 'No category yet'}</span>
      </p>
      {form.description.trim() && <p className="preview-text">{form.description.trim()}</p>}
      {place && <p><strong>{publicLabel(place)}</strong>{form.spotNote.trim() && <><br />{form.spotNote.trim()}</>}</p>}
      {isBedroom(place) && <p className="hint">Only you and hostel staff see the room number. Other residents see the floor.</p>}
      <p className="hint">Reported by {isHidden(form) || !name ? ANONYMOUS_AUTHOR : name}</p>
    </>
  );
}
