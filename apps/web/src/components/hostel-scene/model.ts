// Loads a hostel GLB, and paints and moves its named nodes. Lazy chunk only.
import { BufferGeometry, Color, Material, Mesh, MeshStandardMaterial, type Object3D } from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** How a node looks. `plain` is as modelled. */
export type Paint = 'plain' | 'clear' | 'open' | 'late' | 'picked' | 'mine' | 'faded';
export type Paints = Map<string, Paint>;

export async function loadModel(url: string, signal: AbortSignal): Promise<Object3D> {
  const res = await fetch(url, { signal });
  // A host that answers every unknown path with index.html says 200 to a missing model.
  if (!res.ok || res.headers.get('content-type')?.includes('text/html')) throw new Error(`No model at ${url}`);
  const draco = new DRACOLoader();
  try {
    return (await new GLTFLoader().setDRACOLoader(draco).parseAsync(await res.arrayBuffer(), '')).scene;
  } finally {
    draco.dispose();
  }
}

const token = (name: string) => new Color(getComputedStyle(document.documentElement).getPropertyValue(name).trim());
/** From the stylesheet, so the model and the drawing it replaces agree. */
export const colours = (): Record<Exclude<Paint, 'plain' | 'faded'>, Color> => ({
  clear: token('--heat-clear'), open: token('--fill-due'), late: token('--fill-late'), picked: token('--act'), mine: token('--accent'),
});

export function createPainter(root: Object3D) {
  const colour = colours();
  const made = new Map<string, Material>();
  const original = new Map<Mesh, Material | Material[]>();
  root.traverse((object) => {
    if (object instanceof Mesh) original.set(object, object.material as Material | Material[]);
  });

  const variant = (from: Material, paint: Paint): Material => {
    if (paint === 'plain') return from;
    const key = `${from.uuid}:${paint}`;
    const found = made.get(key);
    if (found) return found;
    const next = from.clone();
    if (paint === 'faded') Object.assign(next, { transparent: true, opacity: 0.1, depthWrite: false });
    else if (next instanceof MeshStandardMaterial) next.color.copy(colour[paint]);
    made.set(key, next);
    return next;
  };

  return {
    /** Paints one named node and everything in it. */
    paint(name: string, paint: Paint) {
      root.getObjectByName(name)?.traverse((object) => {
        const from = object instanceof Mesh && original.get(object);
        if (from) (object as Mesh).material = Array.isArray(from) ? from.map((m) => variant(m, paint)) : variant(from, paint);
      });
    },
    dispose() {
      for (const material of [...made.values(), ...[...original.values()].flat()]) material.dispose();
      for (const mesh of original.keys()) (mesh.geometry as BufferGeometry).dispose();
    },
  };
}
