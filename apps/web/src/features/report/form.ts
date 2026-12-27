// Form state and the rules for leaving each step. No React, no DOM.
import { OTHER_DETAILS_MIN, PHOTO_OPTIONAL_CATEGORIES, type Category, type Severity } from '@complaints/shared';
import { findPlace } from '@complaints/shared/hostels';
import { isBedroom } from '../places/rules';

export type Form = {
  placeId: string | null;
  /** Which cubicle, tap or fan. */
  spotNote: string;
  category: Category | null;
  title: string;
  description: string;
  severity: Severity;
  isPseudonymous: boolean;
  /** FR-17: set when a suggestion pre-filled this draft. */
  aiAnalysisId: string | null;
};

export const EMPTY_FORM: Form = {
  placeId: null, spotNote: '', category: null, title: '', description: '', severity: 'medium', isPseudonymous: false, aiAnalysisId: null,
};

export const placeOf = (form: Pick<Form, 'placeId'>) => (form.placeId ? findPlace(form.placeId) : undefined);

/** A room names its residents, so a report about one is never anonymous, whatever was ticked before the place changed. */
export const isHidden = (form: Form) => form.isPseudonymous && !isBedroom(placeOf(form));

/** A rule that is not met yet, and the field that fixes it. */
export type Field = 'place' | 'category' | 'title' | 'details';
export type Problem = { field: Field; message: string };

export const placeIssue = (form: Form): Problem | null => (placeOf(form) ? null : { field: 'place', message: 'Choose your room or a shared place.' });

/** Everything still missing, in the order of the form. */
export function detailsIssues(form: Form, hasMedia: boolean): Problem[] {
  const found: Problem[] = [];
  if (!form.category) found.push({ field: 'category', message: 'Choose a category.' });
  else if (!hasMedia && !PHOTO_OPTIONAL_CATEGORIES.includes(form.category)) found.push({ field: 'category', message: 'This category needs a photo. Go back to add one.' });
  if (form.title.trim().length < 3) found.push({ field: 'title', message: 'Add a title of at least 3 characters.' });
  if (form.category === 'OTHER' && form.description.trim().length < OTHER_DETAILS_MIN) {
    found.push({ field: 'details', message: `For “Other”, describe the problem in at least ${OTHER_DETAILS_MIN} characters.` });
  }
  return found;
}
export const detailsProblem = (form: Form, hasMedia: boolean) => detailsIssues(form, hasMedia)[0]?.message ?? null;
