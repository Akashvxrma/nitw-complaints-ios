import { Check } from 'lucide-react';
import type { Step } from './useReport';

const STEPS = ['Photo', 'Place', 'Details'];

type Props = { step: Step; onStep: (step: Step) => void; given: (string | null)[] };

/** The three steps. A finished one shows what was given and is the button back to it. */
export function Steps({ step, onStep, given }: Props) {
  return (
    <ol className="report-steps" aria-label="Progress">
      {STEPS.map((label, i) => {
        const done = i < step;
        const body = (
          <>
            <span className="step-mark" aria-hidden="true">{done ? <Check size={15} strokeWidth={3} /> : i + 1}</span>
            <span className="step-name">
              <span className="visually-hidden">{done ? 'Change step' : 'Step'} {i + 1}: </span>
              {label}
              {done && given[i] && <small>{given[i]}</small>}
            </span>
          </>
        );
        return (
          <li key={label} aria-current={step === i ? 'step' : undefined} data-done={done}>
            {done ? <button type="button" className="ghost step-label" onClick={() => onStep(i as Step)}>{body}</button> : <span className="step-label">{body}</span>}
          </li>
        );
      })}
    </ol>
  );
}
