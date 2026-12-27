import { RotateCcw, RotateCw } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTheme } from '../../lib/theme';
import type { Vec } from './framing';
import type { Mark } from './markers';
import { loadModel, type Paints } from './model';
import { createHostelModel, type HostelModel } from './scene';

export type CanvasProps = {
  url: string;
  paints: Paints;
  frame: Vec[];
  marks?: Mark[];
  isPlace: (name: string) => boolean;
  onPick?: (name: string) => void;
  onState: (state: 'ready' | 'failed') => void;
  label: string;
};

const NONE: Mark[] = [];

/** The canvas. To a screen reader it is a picture: everything it can do is also a list or a select beside it. */
export function Canvas({ url, paints, frame, marks = NONE, isPlace, onPick, onState, label }: CanvasProps) {
  const { theme } = useTheme();
  const holder = useRef<HTMLDivElement>(null);
  const [model, setModel] = useState<HostelModel | null>(null);
  const pick = useEffectEvent((name: string) => onPick?.(name));
  const report = useEffectEvent(onState);
  const canPick = useEffectEvent(isPlace);

  // Built again for another file or theme: its colours are read from the stylesheet once.
  useEffect(() => {
    const stop = new AbortController();
    // A new canvas each time: a disposed renderer's context cannot be reused.
    const canvas = document.createElement('canvas');
    let made: HostelModel | null = null;
    const fail = () => {
      setModel(null);
      report('failed');
    };
    loadModel(url, stop.signal).then((root) => {
      if (stop.signal.aborted || !holder.current) return;
      holder.current.append(canvas);
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      made = createHostelModel(canvas, root, (name) => canPick(name), { lost: fail, pick: (name) => pick(name) }, still);
      setModel(made);
      report('ready');
    }).catch(() => {
      // No file or no graphics context: the drawing underneath stays, and does the same.
      if (!stop.signal.aborted) fail();
    });
    return () => {
      stop.abort();
      made?.dispose();
      canvas.remove();
      setModel(null);
    };
  }, [url, theme]);

  useEffect(() => model?.frame(frame), [model, frame]);
  useEffect(() => model?.paint(paints), [model, paints]);
  useEffect(() => model?.mark(marks), [model, marks]);

  return (
    <>
      <div ref={holder} className="scene-canvas" role="img" aria-label={label} hidden={!model} />
      {model && (
        <div className="scene-turn">
          <button type="button" className="icon" aria-label="Turn the model left" onClick={() => model.turn(-30)}><RotateCcw size={18} /></button>
          <button type="button" className="icon" aria-label="Turn the model right" onClick={() => model.turn(30)}><RotateCw size={18} /></button>
        </div>
      )}
    </>
  );
}
