// Points down at the places worth finding on a floor: a room is a few pixels wide, and stairs hide their own floor.
import { ConeGeometry, Group, Mesh, MeshStandardMaterial, type Color } from 'three';
import type { Vec } from './framing';

export type Mark = { name: string; at: Vec; paint: 'open' | 'late' | 'picked' | 'mine' };
/** Above the walls, and as high as the camera has to see (metres). */
export const MARK_TOP = 7.5;
const HEIGHT = 4;

export function createMarkers(colours: Record<Mark['paint'], Color>) {
  const group = new Group();
  const cone = new ConeGeometry(1.7, HEIGHT, 4).rotateX(Math.PI);
  const materials = new Map(Object.entries(colours).map(([paint, color]) => [paint, new MeshStandardMaterial({ color, roughness: 0.6 })]));
  return {
    group,
    set(marks: Mark[]) {
      group.clear();
      for (const { name, at, paint } of marks) {
        const mesh = new Mesh(cone, materials.get(paint));
        // Named as its place, so that pressing the marker picks the place.
        mesh.name = name;
        mesh.position.set(at[0], MARK_TOP - HEIGHT / 2, at[2]);
        group.add(mesh);
      }
    },
    dispose() {
      cone.dispose();
      for (const material of materials.values()) material.dispose();
    },
  };
}
