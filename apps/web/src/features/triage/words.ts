// What a deadline and a finished action are called. Pure, shared by the queue, the forms and /my-room.
import { CATEGORY_LABELS, isClosed, type SlaProgress } from '@complaints/shared';
import type { Action, Done } from './queries';

const day = (t: number) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** 50 hours as "2 days", 3 as "3 hours". */
function span(hours: number): string {
  if (hours < 1) return 'Under an hour';
  const [count, unit] = hours >= 48 ? [Math.floor(hours / 24), 'day'] : [hours, 'hour'];
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}

export type Clock = { figure: string; rest: string; state: 'late' | 'soon' | 'paused' | 'fine' | 'none' };

/** The deadline as a figure and the words that finish it: "3 days" + "late". */
export function clockWords(sla: SlaProgress | null): Clock {
  if (!sla) return { figure: 'No deadline', rest: '', state: 'none' };
  if (sla.closed) return { figure: 'Closed', rest: sla.state === 'OVERDUE' ? 'after the deadline' : 'in time', state: 'none' };
  if (sla.pausedUntil) return { figure: 'Paused', rest: `until ${day(sla.pausedUntil)}`, state: 'paused' };
  if (sla.state === 'OVERDUE') return { figure: span(-sla.remainingHours), rest: 'late', state: 'late' };
  return { figure: span(sla.remainingHours), rest: 'left', state: sla.state === 'DUE_SOON' ? 'soon' : 'fine' };
}

const reports = (n: number) => `${n} ${n === 1 ? 'report' : 'reports'}`;

/** The toast for a write that worked, in the words of the button that sent it. */
export function doneMessage(action: Action, done: Done): string {
  if (action.kind === 'acknowledge') {
    const { acknowledged, skipped } = done ?? { acknowledged: action.publicIds, skipped: [] };
    if (!acknowledged.length) return `Nothing to acknowledge: ${reports(skipped.length)} had already moved on`;
    return `${reports(acknowledged.length)} acknowledged${skipped.length ? `, ${skipped.length} had already moved on` : ''}`;
  }
  if (action.kind === 'status') return isClosed(action.input.to) ? `${action.publicId} marked fixed` : `Work started on ${action.publicId}`;
  if (action.kind === 'reassign') return `${action.publicId} passed on as ${CATEGORY_LABELS[action.input.category]}`;
  return action.input.waitingParts ? `${action.publicId} paused for parts` : `Ticket number saved on ${action.publicId}`;
}
