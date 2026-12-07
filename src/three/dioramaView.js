import * as THREE from 'three';
import { buildDiorama } from './dioramas.js';
import { addLights } from './theme.js';
import { fitOrtho } from './stage.js';

// Wraps one diorama in a view for the shared stage: a scene, an orthographic
// camera at a fixed isometric angle (same framing for every role).

const FRAME = 5.0;              // world units visible: fits the 3x3x3 cube
const ISO_YAW = Math.PI / 4;
const ISO_PITCH = Math.atan(1 / Math.SQRT2); // ~35.26°, true isometric

export function createDioramaView(el, key, { reducedMotion }) {
  const scene = new THREE.Scene();
  const { group, tick } = buildDiorama(key);
  scene.add(group);
  addLights(scene, { shadows: true, target: new THREE.Vector3(0, 0.8, 0) });

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
  const center = new THREE.Vector3(0, 1.05, 0);
  const dist = 12;

  // the panel that contains the diorama clips it while it animates open/closed
  const clipEl = el.closest('.role__panel-inner') || el;

  return {
    el,
    scene,
    camera,
    clipRect: () => clipEl.getBoundingClientRect(),
    update(dt, t, rect) {
      const still = reducedMotion.matches;
      if (!still) tick(t);
      const yaw = ISO_YAW;
      const pitch = ISO_PITCH;
      camera.position.set(
        center.x + Math.sin(yaw) * Math.cos(pitch) * dist,
        center.y + Math.sin(pitch) * dist,
        center.z + Math.cos(yaw) * Math.cos(pitch) * dist,
      );
      camera.lookAt(center);
      fitOrtho(camera, rect, FRAME);
    },
  };
}
