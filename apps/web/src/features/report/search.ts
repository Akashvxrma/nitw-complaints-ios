import { categorySchema, placeIdSchema, type Category } from '@complaints/shared';

export type ReportSearch = { place?: string; category?: Category };

/** Query values come from printed tags and hand-typed addresses: keep only a well-formed place id and a real category. */
export function parseReportSearch(search: Record<string, unknown>): ReportSearch {
  const place = placeIdSchema.safeParse(search.place);
  const category = categorySchema.safeParse(search.category);
  return { place: place.success ? place.data : undefined, category: category.success ? category.data : undefined };
}
