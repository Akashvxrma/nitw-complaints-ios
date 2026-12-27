import { MIN_SAMPLE, type Scorecard, type WeekPoint } from '@complaints/shared';

/** The page's answer, in one line. */
export function verdict({ total, open, overdue }: Scorecard): string {
  if (!total) return 'Nothing has been reported yet.';
  if (!open) return 'Everything reported so far is fixed.';
  if (!overdue) return 'Every repair is still on time.';
  return overdue === 1 ? 'One repair is late.' : `${overdue} repairs are late.`;
}

/** The last four full weeks. The last point is the week still running, so it is left out. */
export function lastMonth(weekly: WeekPoint[]): { reported: number; fixed: number; words: string } {
  const weeks = weekly.slice(-5, -1);
  const reported = weeks.reduce((n, w) => n + w.opened, 0);
  const fixed = weeks.reduce((n, w) => n + w.resolved, 0);
  const words = !reported && !fixed ? 'Nothing was reported or fixed.'
    : fixed > reported ? 'Yes. More was fixed than reported.'
    : fixed === reported ? 'Steady. As much was fixed as reported.'
    : 'Not yet. More was reported than fixed.';
  return { reported, fixed, words };
}

/** Hours as people say them. Too few repairs give no fair figure. */
export function duration(hours: number | null, sample: number): string {
  if (hours === null) return sample < MIN_SAMPLE ? 'Not enough repairs yet' : 'Not known';
  if (hours < 1) return 'Under an hour';
  const [n, unit] = hours >= 48 ? [Math.round(hours / 24), 'day'] : [Math.round(hours), 'hour'];
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}
