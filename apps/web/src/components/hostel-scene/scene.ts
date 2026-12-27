// The 3D view of a hostel: a renderer that draws only when something changes. Lazy chunk only; HostelScene owns its lifetime.
import { DirectionalLight, HemisphereLight, type Object3D, Raycaster, Scene, Vector2, WebGLRenderer } from 'three';
import type { Cloud, Vec } from './framing';
import { createMarkers, type Mark } from './markers';
import { colours, createPainter, type Paints } from './model';
import { bindTaps } from './pointer';
import { createRig } from './rig';

export type SceneHandlers = { lost(): void; pick(name: string): void };
export type HostelModel = {
  paint(paints: Paints): void;
  mark(marks: Mark[]): void;
  /** What must be in view. */
  frame(points: Vec[]): void;
  turn(degrees: number): void;
  dispose(): void;
};

/** The buttons along the foot of the picture must not cover the building. */
const CONTROLS_PX = 58;

/** `isPlace` tells the names that can be tapped from the walls and fittings around them. */
export function createHostelModel(canvas: HTMLCanvasElement, root: Object3D, isPlace: (name: string) => boolean, on: SceneHandlers, still: boolean): HostelModel {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const dark = document.documentElement.dataset.theme === 'dark';
  const scene = new Scene();
  const sun = new DirectionalLight('#ffffff', dark ? 1.7 : 2.1);
  sun.position.set(-90, 160, 120);
  scene.add(new HemisphereLight('#ffffff', dark ? '#4a5058' : '#b9c3cd', dark ? 1.2 : 1.7), sun, root);
  const painter = createPainter(root);
  const markers = createMarkers(colours());
  scene.add(markers.group);
  let outline: Vec[] = [];
  let visible = true;
  let disposed = false;
  let frame = 0;
  const size = { width: 0, height: 0 };
  const clouds = (): Cloud[] => {
    const pad = Math.min(size.width, size.height) * 0.02 + 6;
    return [{ points: outline, clear: { top: pad, right: pad, bottom: CONTROLS_PX, left: pad } }];
  };
  const rig = createRig(canvas, clouds, () => redraw());

  const draw = (now: number) => {
    frame = 0;
    if (disposed || !visible || !outline.length || !size.width || !size.height) return;
    const turning = rig.step(now, size);
    renderer.render(scene, rig.camera);
    canvas.dataset.drawn = 'true';
    if (turning) redraw();
  };
  const redraw = () => {
    if (!frame && !disposed) frame = requestAnimationFrame(draw);
  };
  const fit = () => {
    size.width = canvas.clientWidth;
    size.height = canvas.clientHeight;
    if (!size.width || !size.height) return;
    renderer.setSize(size.width, size.height, false);
    if (outline.length) rig.compose(size);
    redraw();
  };

  const ray = new Raycaster();
  const nameAt = (x: number, y: number): string | null => {
    ray.setFromCamera(new Vector2((x / size.width) * 2 - 1, 1 - (y / size.height) * 2), rig.camera);
    // The first thing hit decides: a wall in front hides the room behind it, as it does to the eye.
    for (const { object } of ray.intersectObjects([root, markers.group], true)) {
      for (let node: Object3D | null = object; node; node = node.parent) if (isPlace(node.name)) return node.name;
      if (object.name !== 'walls' && object.name !== 'fittings' && object.parent?.name !== 'walls' && object.parent?.name !== 'fittings') return null;
    }
    return null;
  };
  const unbind = bindTaps(canvas, nameAt, on.pick);
  const lost = (event: Event) => {
    event.preventDefault();
    on.lost();
  };
  canvas.addEventListener('webglcontextlost', lost);
  const resize = new ResizeObserver(fit);
  resize.observe(canvas);
  const seen = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? true;
    if (visible) redraw();
  });
  seen.observe(canvas);

  return {
    paint(paints) {
      for (const [name, paint] of paints) painter.paint(name, paint);
      redraw();
    },
    mark(marks) {
      markers.set(marks);
      redraw();
    },
    frame(points) {
      outline = points;
      fit();
    },
    turn: (degrees) => rig.turn(degrees, still),
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      resize.disconnect();
      seen.disconnect();
      rig.dispose();
      unbind();
      canvas.removeEventListener('webglcontextlost', lost);
      painter.dispose();
      markers.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
