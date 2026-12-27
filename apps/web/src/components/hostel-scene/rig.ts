// The camera and how a person turns it. The distance is never theirs to set: at any angle the model fills its box. Lazy chunk only.
import { PerspectiveCamera, Spherical } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { bestAngle, place, type Angle, type Cloud } from './framing';

type Size = { width: number; height: number };
const TURN_MS = 320;

/** `clouds` says what must stay in view; `changed` asks for a new frame. */
export function createRig(canvas: HTMLCanvasElement, clouds: () => Cloud[], changed: () => void) {
  const camera = new PerspectiveCamera(28, 1, 5, 3000);
  const controls = new OrbitControls(camera, canvas);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = false;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = 1.25;
  // Sideways drags turn the model; up and down still scroll the page.
  canvas.style.touchAction = 'pan-y';

  /** Set once a person has turned the model: from then on the angle is theirs. */
  let turned = false;
  let swing: { from: number; by: number; start: number | null } | null = null;
  controls.addEventListener('start', () => { swing = null; });
  controls.addEventListener('change', () => {
    turned = true;
    changed();
  });

  const angle = (): Angle => {
    const { theta, phi } = new Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    return { azimuth: theta, polar: phi };
  };
  /** Stands the camera at an angle, exactly as near as the outline allows. */
  const stand = (at: Angle, size: Size) => {
    const { position, target } = place(clouds(), at, { ...size, fov: camera.fov });
    camera.position.set(...position);
    controls.target.set(...target);
    camera.lookAt(controls.target);
    camera.updateMatrixWorld();
  };

  return {
    camera,
    /** For a new box or a new part to show: picks the angle that fills it, unless a person has already turned the model. */
    compose(size: Size) {
      camera.aspect = size.width / size.height;
      camera.updateProjectionMatrix();
      stand(turned ? angle() : bestAngle(clouds(), { ...size, fov: camera.fov }), size);
    },
    /** Called for each drawn frame. True while a turn is still under way. */
    step(now: number, size: Size): boolean {
      const at = angle();
      if (swing) {
        swing.start ??= now;
        const t = Math.min(1, (now - swing.start) / TURN_MS);
        at.azimuth = swing.from + swing.by * (1 - (1 - t) ** 3);
        if (t === 1) swing = null;
      }
      stand(at, size);
      return swing !== null;
    },
    turn(degrees: number, atOnce: boolean) {
      const { azimuth } = angle();
      // Pressed again during a turn: what is left of it still counts.
      const left = swing ? swing.from + swing.by - azimuth : 0;
      turned = true;
      swing = { from: azimuth, by: left + (degrees * Math.PI) / 180, start: atOnce ? -Infinity : null };
      changed();
    },
    dispose: () => controls.dispose(),
  };
}
