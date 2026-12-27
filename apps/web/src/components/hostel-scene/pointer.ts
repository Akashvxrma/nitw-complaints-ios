// Tells a tap on the canvas from a drag that turns the model.
const TAP_PX = 8;

export function bindTaps(canvas: HTMLCanvasElement, nameAt: (x: number, y: number) => string | null, pick: (name: string) => void): () => void {
  let pressed: [number, number] | null = null;
  const stop = new AbortController();
  const at = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    return nameAt(event.clientX - box.left, event.clientY - box.top);
  };
  canvas.addEventListener('pointerdown', (e) => { pressed = [e.clientX, e.clientY]; }, { signal: stop.signal });
  // The page took the touch over to scroll.
  canvas.addEventListener('pointercancel', () => { pressed = null; }, { signal: stop.signal });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && !e.buttons) canvas.style.cursor = at(e) ? 'pointer' : 'grab';
  }, { signal: stop.signal });
  canvas.addEventListener('pointerup', (e) => {
    const tapped = pressed && Math.hypot(e.clientX - pressed[0], e.clientY - pressed[1]) < TAP_PX;
    pressed = null;
    const name = tapped ? at(e) : null;
    if (name) pick(name);
  }, { signal: stop.signal });
  return () => stop.abort();
}
