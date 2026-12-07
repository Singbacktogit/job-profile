import * as THREE from 'three';
import { tmat, fmat } from './theme.js';

// Chibi climber built from primitives, with named joints so AnimationClips can
// target them ("armL.quaternion", ...). To swap in a modelled GLB later, load it
// with GLTFLoader and keep the same joint names + clip names ("climb", "idle").

const SKIN = 0xf2c9a0;
const HAIR = 0x1f1a17;
const PANTS = 0x2b3446;
const SHOE = 0xf8fafc;

function mesh(geo, mat, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}

export function createCharacter() {
  const root = new THREE.Group();
  root.name = 'character';

  const body = new THREE.Group();
  body.name = 'body';
  root.add(body);

  const shirt = tmat('accent', { roughness: 0.6 });
  const pack = tmat('accent-2', { roughness: 0.55 });

  // torso
  const torso = mesh(new THREE.CapsuleGeometry(0.22, 0.22, 4, 10), shirt);
  torso.position.y = 0.62;
  body.add(torso);
  // backpack (visible while climbing, back faces camera)
  const bp = mesh(new THREE.BoxGeometry(0.3, 0.32, 0.14), pack);
  bp.position.set(0, 0.66, -0.25);
  body.add(bp);
  const bpFlap = mesh(new THREE.BoxGeometry(0.31, 0.1, 0.16), fmat(0x92400e));
  bpFlap.position.set(0, 0.79, -0.25);
  body.add(bpFlap);

  // head
  const head = new THREE.Group();
  head.name = 'head';
  head.position.y = 0.92;
  body.add(head);
  const skull = mesh(new THREE.SphereGeometry(0.36, 20, 16), fmat(SKIN, { flatShading: false, roughness: 0.6 }));
  skull.position.y = 0.3;
  head.add(skull);
  // hair: cap + fringe + spikes
  const hairMat = fmat(HAIR, { flatShading: true, roughness: 0.8 });
  const cap = mesh(new THREE.SphereGeometry(0.38, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  cap.position.y = 0.33;
  cap.rotation.x = -0.25;
  head.add(cap);
  const fringe = mesh(new THREE.BoxGeometry(0.56, 0.12, 0.14), hairMat);
  fringe.position.set(0.02, 0.5, 0.27);
  fringe.rotation.set(0.35, 0, -0.12);
  head.add(fringe);
  for (let i = 0; i < 5; i++) {
    const spike = mesh(new THREE.ConeGeometry(0.08, 0.2, 5), hairMat);
    const a = -0.9 + i * 0.45;
    spike.position.set(Math.sin(a) * 0.22, 0.66, -0.08 + Math.cos(a) * 0.05);
    spike.rotation.set(-0.5, 0, -a * 0.6);
    head.add(spike);
  }
  // face
  const eyeMat = fmat(0x111827, { flatShading: false, roughness: 0.3 });
  for (const s of [-1, 1]) {
    const eye = mesh(new THREE.SphereGeometry(0.045, 10, 8), eyeMat, false);
    eye.scale.set(1, 1.35, 0.6);
    eye.position.set(s * 0.13, 0.3, 0.33);
    head.add(eye);
    const shine = mesh(new THREE.SphereGeometry(0.014, 6, 6), fmat(0xffffff), false);
    shine.position.set(s * 0.13 + 0.015, 0.33, 0.36);
    head.add(shine);
    const cheek = mesh(new THREE.SphereGeometry(0.04, 8, 6), fmat(0xf59e8b, { transparent: true, opacity: 0.6 }), false);
    cheek.scale.set(1.3, 0.7, 0.4);
    cheek.position.set(s * 0.2, 0.2, 0.3);
    head.add(cheek);
  }
  const mouth = mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 12, Math.PI), fmat(0x7c2d12), false);
  mouth.position.set(0, 0.19, 0.35);
  mouth.rotation.z = Math.PI;
  head.add(mouth);

  // limbs: pivot group at joint, geometry hanging down (-y)
  function limb(name, x, y, len, radius, mat, endGeo, endMat) {
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.set(x, y, 0);
    const seg = mesh(new THREE.CapsuleGeometry(radius, len, 4, 8), mat);
    seg.position.y = -len / 2 - radius * 0.5;
    pivot.add(seg);
    const end = mesh(endGeo, endMat);
    end.position.y = -len - radius * 1.2;
    pivot.add(end);
    body.add(pivot);
    return { pivot, end };
  }
  const handGeo = new THREE.SphereGeometry(0.075, 10, 8);
  const skin = fmat(SKIN, { flatShading: false, roughness: 0.6 });
  limb('armL', 0.29, 0.78, 0.2, 0.07, shirt, handGeo, skin);
  limb('armR', -0.29, 0.78, 0.2, 0.07, shirt, handGeo, skin);
  const shoeGeo = new THREE.BoxGeometry(0.16, 0.09, 0.24);
  const legL = limb('legL', 0.11, 0.38, 0.14, 0.085, fmat(PANTS), shoeGeo, fmat(SHOE));
  const legR = limb('legR', -0.11, 0.38, 0.14, 0.085, fmat(PANTS), shoeGeo, fmat(SHOE));
  legL.end.position.z = legR.end.position.z = 0.04;

  return root;
}

// ---------- Animation clips ----------
const qa = (x, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)).toArray();
const flat = (arr) => arr.flat();

/** "climb": one full hand-over-hand cycle (duration 1s, looped and scrubbed by scroll). */
function climbClip() {
  const T = [0, 0.25, 0.5, 0.75, 1];
  // arms reach up toward the wall (negative x rotation raises forward)
  const up = -2.75, low = -1.55;
  const armL = [qa(up, 0, 0.15), qa((up + low) / 2, 0, 0.1), qa(low, 0, 0.05), qa((up + low) / 2, 0, 0.1), qa(up, 0, 0.15)];
  const armR = [qa(low, 0, -0.05), qa((up + low) / 2, 0, -0.1), qa(up, 0, -0.15), qa((up + low) / 2, 0, -0.1), qa(low, 0, -0.05)];
  // legs step: one knee up while the opposite arm is up
  const kneeUp = -1.0, straight = 0.05;
  const legL = [qa(straight), qa(-0.5), qa(kneeUp), qa(-0.5), qa(straight)];
  const legR = [qa(kneeUp), qa(-0.5), qa(straight), qa(-0.5), qa(kneeUp)];
  const sway = [qa(0, 0, 0.06), qa(0, 0, 0), qa(0, 0, -0.06), qa(0, 0, 0), qa(0, 0, 0.06)];
  const head = [qa(-0.25, 0.15), qa(-0.3, 0), qa(-0.25, -0.15), qa(-0.3, 0), qa(-0.25, 0.15)];
  return new THREE.AnimationClip('climb', 1, [
    new THREE.QuaternionKeyframeTrack('armL.quaternion', T, flat(armL)),
    new THREE.QuaternionKeyframeTrack('armR.quaternion', T, flat(armR)),
    new THREE.QuaternionKeyframeTrack('legL.quaternion', T, flat(legL)),
    new THREE.QuaternionKeyframeTrack('legR.quaternion', T, flat(legR)),
    new THREE.QuaternionKeyframeTrack('body.quaternion', T, flat(sway)),
    new THREE.QuaternionKeyframeTrack('head.quaternion', T, flat(head)),
    new THREE.VectorKeyframeTrack('body.position', T, [0, 0, 0, 0, 0.05, 0, 0, 0, 0, 0, 0.05, 0, 0, 0, 0]),
  ]);
}

/** "idle": breathing, small arm sway and a look-around (duration 3s). */
function idleClip() {
  const T = [0, 0.75, 1.5, 2.25, 3];
  return new THREE.AnimationClip('idle', 3, [
    new THREE.QuaternionKeyframeTrack('armL.quaternion', T, flat([qa(0, 0, 0.12), qa(0.05, 0, 0.18), qa(0, 0, 0.12), qa(-0.05, 0, 0.16), qa(0, 0, 0.12)])),
    new THREE.QuaternionKeyframeTrack('armR.quaternion', T, flat([qa(0, 0, -0.12), qa(-0.05, 0, -0.16), qa(0, 0, -0.12), qa(0.05, 0, -0.18), qa(0, 0, -0.12)])),
    new THREE.QuaternionKeyframeTrack('legL.quaternion', T, flat([qa(0), qa(0), qa(0), qa(0), qa(0)])),
    new THREE.QuaternionKeyframeTrack('legR.quaternion', T, flat([qa(0), qa(0), qa(0), qa(0), qa(0)])),
    new THREE.QuaternionKeyframeTrack('body.quaternion', T, flat([qa(0), qa(0), qa(0), qa(0), qa(0)])),
    new THREE.QuaternionKeyframeTrack('head.quaternion', T, flat([qa(0, 0.25, 0.04), qa(0.05, 0.05, 0), qa(0, -0.25, -0.04), qa(0.05, -0.05, 0), qa(0, 0.25, 0.04)])),
    new THREE.VectorKeyframeTrack('body.position', T, [0, 0, 0, 0, 0.025, 0, 0, 0, 0, 0, 0.025, 0, 0, 0, 0]),
  ]);
}

/**
 * Wraps an AnimationMixer whose clip times are set directly (scrubbed),
 * not advanced by a clock: climb time comes from scroll distance.
 */
export function createCharacterAnimator(character) {
  const mixer = new THREE.AnimationMixer(character);
  const climb = mixer.clipAction(climbClip());
  const idle = mixer.clipAction(idleClip());
  for (const a of [climb, idle]) {
    a.play();
    a.paused = true; // we drive .time ourselves
  }
  return {
    mixer,
    /**
     * @param climbPhase  cycles of climbing done (any real number; scroll-driven)
     * @param climbWeight 0 = standing on a ledge, 1 = fully climbing
     * @param idleTime    seconds for the idle loop
     */
    apply(climbPhase, climbWeight, idleTime) {
      climb.time = ((climbPhase % 1) + 1) % 1;
      idle.time = idleTime % 3;
      climb.setEffectiveWeight(climbWeight);
      idle.setEffectiveWeight(1 - climbWeight);
      mixer.update(0);
    },
  };
}
