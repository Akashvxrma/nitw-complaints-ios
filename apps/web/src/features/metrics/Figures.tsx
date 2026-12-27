import type { HostelMetrics } from '@complaints/shared';
import { ChevronDown } from 'lucide-react';
import { ago } from '../../lib/time';
import { duration, lastMonth } from './verdict';
import { WhereBars } from './WhereBars';

const percent = (value: number | null) => (value === null ? 'Not enough repairs yet' : `${value}%`);

/** Three questions: how many, where, and is it getting better. The rest waits behind one button. */
export function Figures({ data }: { data: HostelMetrics }) {
  const { scorecard: score, weekly, residents } = data;
  const month = lastMonth(weekly);
  const most = Math.max(1, month.reported, month.fixed);
  const more: [string, string][] = [
    ['Usual time to fix a problem', duration(score.medianResolveHours, score.closedSample)],
    ['Usual time until staff see it', duration(score.medianAckHours, score.closedSample)],
    ['Repairs confirmed by residents', percent(score.verifiedPct)],
    ['Repairs that broke again', percent(score.reopenPct)],
    ['Residents registered', String(residents)],
  ];
  return (
    <>
      <dl className="tiles">
        <div data-tone="doing"><dt>waiting to be fixed</dt><dd>{score.open}</dd></div>
        <div data-tone={score.overdue ? 'late' : 'shut'}><dt>of those are late</dt><dd>{score.overdue}</dd></div>
        <div data-tone="fixed"><dt>fixed so far</dt><dd>{score.resolved}</dd></div>
      </dl>
      <div className="metrics-split">
        <WhereBars data={data} />
        <section className="month" aria-labelledby="month-title">
          <h2 id="month-title">Is it getting better?</h2>
          <p>{month.words}</p>
          <dl>
            {([['Reported', month.reported, 'reported'], ['Fixed', month.fixed, 'fixed']] as const).map(([label, n, kind]) => (
              <div key={kind}><dt>{label}</dt><dd><i data-kind={kind} aria-hidden="true" style={{ width: `${(n / most) * 80}%` }} /><b>{n}</b></dd></div>
            ))}
          </dl>
          <p className="hint">Over the last four full weeks.</p>
        </section>
      </div>
      <details className="fold metrics-more">
        <summary>More figures<ChevronDown size={18} aria-hidden="true" /></summary>
        <dl>{more.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <p className="hint">Updated {ago(data.generatedAt)}.</p>
      </details>
    </>
  );
}
