import { createIssueSchema, PHOTO_OPTIONAL_CATEGORIES } from '@complaints/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DetailsStep } from './DetailsStep';
import { detailsIssues, detailsProblem, EMPTY_FORM, isHidden, placeIssue, type Form } from './form';
import { parseReportSearch } from './search';

const form = (patch: Partial<Form>): Form => ({ ...EMPTY_FORM, title: 'Something broke', ...patch });
const html = (patch: Partial<Form>) => renderToStaticMarkup(<DetailsStep form={form(patch)} hasMedia set={() => {}} />);

describe('details step', () => {
  it('shows emergency quick-dial only for a safety hazard', () => {
    expect(html({ category: 'SAFETY_HAZARD' })).toContain('href="tel:112"');
    expect(html({ category: 'SAFETY_HAZARD' })).toContain('NITW Security');
    expect(html({ category: 'WATER_SUPPLY' })).not.toContain('tel:');
  });

  it('holds OTHER until the details reach 15 characters, as the API does', () => {
    expect(detailsProblem(form({ category: 'OTHER', description: 'fourteen chars' }), true)).toContain('15 characters');
    expect(detailsProblem(form({ category: 'OTHER', description: 'fifteen chars!!' }), true)).toBeNull();
    const body = {
      draftId: crypto.randomUUID(), placeId: 'K18-A-03-W1', category: 'OTHER', title: 'abc', description: 'short', severity: 'low',
      isPseudonymous: false, spotNote: '', media: [{ storageKey: `${crypto.randomUUID()}.webp`, width: 800, height: 600 }],
    };
    expect(createIssueSchema.safeParse(body).success).toBe(false);
    // Only the details are at fault.
    expect(createIssueSchema.safeParse({ ...body, description: 'fifteen chars!!' }).success).toBe(true);
  });

  it('allows no photo only for the kinds a photo would not show', () => {
    expect(detailsProblem(form({ category: 'WIFI_NETWORK' }), false)).toBeNull();
    expect(detailsProblem(form({ category: 'WATER_SUPPLY' }), false)).toContain('needs a photo');
  });

  it('names every field that still needs an answer, in form order', () => {
    expect(detailsIssues(EMPTY_FORM, true).map((p) => p.field)).toEqual(['category', 'title']);
    expect(detailsIssues(form({ category: 'OTHER', title: '' }), true).map((p) => p.field)).toEqual(['title', 'details']);
    expect(placeIssue(EMPTY_FORM)?.field).toBe('place');
  });

  it('puts the message beside its field', () => {
    const page = renderToStaticMarkup(<DetailsStep form={EMPTY_FORM} hasMedia set={() => {}} problems={detailsIssues(EMPTY_FORM, true)} />);
    expect(page).toContain('id="title-error"');
    expect(page).toMatch(/id="report-title"[^>]*aria-invalid="true"|aria-invalid="true"[^>]*id="report-title"/);
  });

  it('offers only the kinds that can go without a photo, and keeps an earlier choice in view', () => {
    const page = renderToStaticMarkup(<DetailsStep form={form({ category: 'WATER_SUPPLY' })} hasMedia={false} set={() => {}} />);
    expect(page.match(/choice-icon/g)?.length).toBe(PHOTO_OPTIONAL_CATEGORIES.length + 1);
    expect(page).toContain('needs a photo');
  });

  it('keeps only well-formed QR parameters', () => {
    expect(parseReportSearch({ place: 'K18-A-03-W1' })).toEqual({ place: 'K18-A-03-W1' });
    expect(parseReportSearch({ place: 'javascript:1', floor: -2 })).toEqual({ place: undefined });
  });
});

describe('a report about a bedroom', () => {
  const anonBox = (page: string) => /<input type="checkbox"[^>]*>/.exec(page)![0];
  it('cannot hide the name: the switch is off, disabled, and the reason is given', () => {
    const page = html({ placeId: 'K18-A-03-R1', isPseudonymous: true });
    expect(anonBox(page)).toContain('disabled');
    expect(anonBox(page)).not.toContain('checked');
    expect(page).toContain('cannot be anonymous');
    expect(isHidden(form({ placeId: 'K18-A-03-R1', isPseudonymous: true }))).toBe(false);
  });
  it('leaves the choice open for a shared place', () => {
    const page = html({ placeId: 'K18-A-03-W1', isPseudonymous: true });
    expect(anonBox(page)).not.toContain('disabled');
    expect(anonBox(page)).toContain('checked');
    expect(isHidden(form({ placeId: 'K18-A-03-W1', isPseudonymous: true }))).toBe(true);
  });
});

describe('starting from the home page', () => {
  it('keeps the kind that was pressed, and only a real one', () => {
    expect(parseReportSearch({ category: 'LIFT' })).toEqual({ category: 'LIFT' });
    expect(parseReportSearch({ category: 'NOPE' })).toEqual({});
  });
});
