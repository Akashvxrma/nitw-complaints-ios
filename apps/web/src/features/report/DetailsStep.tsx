import { ANONYMOUS_AUTHOR, CATEGORIES, CATEGORY_LABELS, DETAILS_MAX, OTHER_DETAILS_MIN, PHOTO_OPTIONAL_CATEGORIES, SEVERITIES, TITLE_MAX, type Severity } from '@complaints/shared';
import { Camera, Check } from 'lucide-react';
import { CATEGORY_ICONS } from './category-icons';
import { EmergencyBanner } from './EmergencyBanner';
import { isHidden, placeOf, type Form, type Problem } from './form';
import { isBedroom } from '../places/rules';
import { FieldError } from './StepFoot';

type Props = { form: Form; hasMedia: boolean; set: (patch: Partial<Form>) => void; problems?: Problem[]; onAddPhoto?: () => void };

const URGENCY: Record<Severity, string> = {
  low: 'A nuisance. It can wait its turn.',
  medium: 'It gets in the way of daily use.',
  high: 'Someone could get hurt, or damage is spreading now.',
};

export function DetailsStep({ form, hasMedia, set, problems = [], onAddPhoto }: Props) {
  const errorOf = (field: Problem['field']) => problems.find((p) => p.field === field)?.message;
  // Without a photo only some faults can be filed, so only those are offered. An earlier choice stays in view.
  const offered = CATEGORIES.filter((c) => hasMedia || PHOTO_OPTIONAL_CATEGORIES.includes(c) || c === form.category);
  const needsDetails = form.category === 'OTHER';
  const bedroom = isBedroom(placeOf(form));
  return (
    <>
      <fieldset id="report-category" tabIndex={-1} aria-describedby="category-error">
        <legend>What kind of problem?</legend>
        <FieldError id="category-error" message={errorOf('category')} />
        <div className="choice-grid">
          {offered.map((category) => {
            const Icon = CATEGORY_ICONS[category];
            return (
              <button key={category} type="button" className="choice" aria-pressed={form.category === category} onClick={() => set({ category })}>
                <Icon size={24} className="choice-icon" aria-hidden="true" />{CATEGORY_LABELS[category]}
                {form.category === category && <Check size={16} strokeWidth={3} className="choice-check" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        {!hasMedia && (
          <div className="more-choices">
            <p className="hint">Every other kind of problem needs a photo.</p>
            {onAddPhoto && <button type="button" className="soft" onClick={onAddPhoto}><Camera size={18} />Add a photo</button>}
          </div>
        )}
      </fieldset>
      {form.category === 'SAFETY_HAZARD' && <EmergencyBanner />}
      <fieldset>
        <legend>How urgent?</legend>
        <div className="urgency-choices">
          {SEVERITIES.map((severity) => (
            <button key={severity} type="button" className="choice" aria-pressed={form.severity === severity} onClick={() => set({ severity })}>
              <strong>{severity[0]!.toUpperCase() + severity.slice(1)}</strong>
              <span>{URGENCY[severity]}</span>
              {form.severity === severity && <Check size={16} strokeWidth={3} className="choice-check" aria-hidden="true" />}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="field">
        <label>
          Title
          <input id="report-title" value={form.title} maxLength={TITLE_MAX} placeholder="Tap leaking in the second washroom" enterKeyHint="next"
            aria-invalid={!!errorOf('title')} aria-describedby="title-error" onChange={(e) => set({ title: e.target.value })} />
        </label>
        <FieldError id="title-error" message={errorOf('title')} />
      </div>
      <div className="field">
        <label>
          {needsDetails ? `Details (at least ${OTHER_DETAILS_MIN} characters)` : 'Details (optional)'}
          <textarea id="report-details" rows={4} value={form.description} maxLength={DETAILS_MAX} placeholder="When it happens, how bad it is, how to reach it"
            aria-invalid={!!errorOf('details')} aria-describedby="details-error" onChange={(e) => set({ description: e.target.value })} />
        </label>
        <FieldError id="details-error" message={errorOf('details')} />
      </div>
      <div className="report-anon">
        <label className="check">
          <input type="checkbox" checked={isHidden(form)} disabled={bedroom} aria-describedby="anon-hint" onChange={(e) => set({ isPseudonymous: e.target.checked })} />
          Hide my name from other residents and staff
        </label>
        <p id="anon-hint" className="hint">{bedroom ? 'A report about your own room cannot be anonymous: the room already says who lives there. Other residents see only the floor.' : `Everyone sees “${ANONYMOUS_AUTHOR}” in place of your name.`}</p>
      </div>
    </>
  );
}
