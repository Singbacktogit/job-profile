import * as THREE from 'three';
import { tmat, glow, fmat, addLights, readToken, onThemeChange } from './theme.js';
import { createCharacter, createCharacterAnimator } from './character.js';
import { fitOrtho } from './stage.js';
import { stylize } from './watercolor.js';

// The pinned "climb" view: a cliff wall with one ledge per role (newest at the
// top). The character follows a CatmullRomCurve3 path between ledges; the
// path position is scrubbed from scroll progress.

const GAP = 3.2;         // vertical distance between ledges
const WALL_Z = 0;        // wall front face
const LEDGE_DEPTH = 1.3;
const HANG_Z = 0.42;     // character distance from wall while climbing
const HOLD = 0.22;       // fraction of each segment spent standing on a ledge

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function labelTexture(text) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  const draw = () => {
    g.clearRect(0, 0, 256, 128);
    g.fillStyle = readToken('accent-2');
    g.beginPath();
    g.roundRect(8, 16, 240, 96, 22);
    g.fill();
    g.fillStyle = readToken('on-accent-2');
    g.font = '700 64px Outfit, system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 128, 68);
    tex.needsUpdate = true;
  };
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  draw();
  document.fonts?.ready.then(draw);
  onThemeChange(draw);
  return tex;
}

export function createClimbView(el, roles, { reducedMotion }) {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  const n = roles.length;

  // ---- wall ----
  const totalH = (n - 1) * GAP + 3 + 1.6; // ends inside the ground block
  const wallTopY = 3;
  const wall = new THREE.Mesh(new THREE.BoxGeometry(4.2, totalH, 1), tmat('surface-2'));
  wall.position.set(0, wallTopY - totalH / 2, WALL_Z - 0.5);
  wall.receiveShadow = true;
  scene.add(wall);

  // wall bricks: flat, recessed panels (front face z = 0.05). Everything
  // that must read clearly (plaques, ladders, ropes) sits well in front of
  // them, so nothing shares a depth and nothing z-fights.
  const brickGeo = new THREE.BoxGeometry(0.9, 0.34, 0.06);
  const rng = mulberry(7);
  for (let y = wallTopY - 0.4; y > wallTopY - totalH + 0.5; y -= 0.42) {
    const row = Math.round(y / 0.42);
    for (let x = -1.8 + (row % 2) * 0.45; x < 1.9; x += 0.95) {
      if (rng() < 0.45) {
        const b = new THREE.Mesh(brickGeo, tmat('line'));
        b.position.set(x, y, WALL_Z + 0.02);
        b.receiveShadow = true;
        scene.add(b);
      }
    }
  }

  // ---- ledges ----
  // Ledges alternate left/right (x = ±0.7, width 2). Each connector (ladder or
  // rope) hangs just past the inner end of the upper ledge and lands on the
  // lower one, so the character goes straight down without crossing a ledge.
  const LEDGE_X = 0.7;
  const LEDGE_W = 2.0;
  const ledgeTops = [];
  const ledgeX = [];
  roles.forEach((role, i) => {
    const y = -i * GAP;
    const x = i % 2 === 0 ? -LEDGE_X : LEDGE_X;
    const isGround = i === n - 1;
    const width = isGround ? 4.2 : LEDGE_W;
    const lx = isGround ? 0 : x;
    const lh = isGround ? 1.6 : 0.28;
    const ld = isGround ? 2.2 : LEDGE_DEPTH;
    const frontZ = isGround ? 1.7 : LEDGE_DEPTH;
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(width, lh, ld), tmat(isGround ? 'scene-wood' : 'surface'));
    ledge.position.set(lx, y - lh / 2, frontZ - ld / 2);
    ledge.castShadow = ledge.receiveShadow = true;
    scene.add(ledge);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(width + 0.02, 0.06, 0.06), glow('accent-2', 0.5));
    lip.position.set(lx, y - 0.02, frontZ);
    scene.add(lip);

    // year plaque: hangs on the ledge's front face (closest thing to the
    // camera at that spot), on the inner side away from the incoming ladder.
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(0.8, 0.4),
      new THREE.MeshBasicMaterial({ map: labelTexture(role.yearLabel), transparent: true, depthWrite: false }),
    );
    const px = isGround ? 1.1 : x - Math.sign(x) * 0.35;
    const py = isGround ? y - 0.45 : y - 0.5;
    plaque.position.set(px, py, frontZ + 0.04);
    plaque.renderOrder = 2;
    scene.add(plaque);
    if (!isGround) {
      // two short hangers from the ledge to the plaque
      for (const dx of [-0.28, 0.28]) {
        const h = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.2, 0.025), tmat('muted'));
        h.position.set(px + dx, y - 0.25, frontZ + 0.03);
        scene.add(h);
      }
    }

    if (isGround) {
      // grass tufts + a little paper plane on the ground floor (aerospace)
      for (let k = 0; k < 9; k++) {
        const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 4), fmat(0x4d9c5a));
        tuft.position.set(-1.9 + k * 0.45 + rng() * 0.2, y + 0.09, WALL_Z + 0.3 + rng() * 0.9);
        if (Math.abs(tuft.position.x - 0.55) < 0.35) tuft.position.x += 0.7; // keep ladder foot clear
        scene.add(tuft);
      }
      const plane = paperPlane();
      plane.position.set(-1.3, y + 0.12, WALL_Z + 0.8);
      plane.rotation.y = 0.6;
      scene.add(plane);
    }
    ledgeX.push(x);
    ledgeTops.push(new THREE.Vector3(isGround ? 0.95 : x, y, WALL_Z + 0.75));
  });

  // top flag, on the outer end of the top ledge, clear of the plaque
  const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 6), tmat('muted'));
  flagPole.position.set(-1.5, 0.55, WALL_Z + 0.35);
  scene.add(flagPole);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.28, 0.02), glow('accent-2', 0.6));
  flag.geometry.translate(-0.225, 0, 0); // hinge on the pole, flies outward
  flag.position.set(-1.5, 0.95, WALL_Z + 0.35);
  scene.add(flag);

  // ---- connectors + path segments ----
  const LADDER_Z = 0.2;   // rails, in front of the bricks
  const woodMat = tmat('scene-wood');
  const ropeMat = fmat(0xd6b98c, { roughness: 0.9 });
  const metalMat = tmat('scene-steel', { metalness: 0.6, roughness: 0.35 });

  function ladder(x, yBottom, yTop) {
    const g = new THREE.Group();
    const h = yTop - yBottom;
    for (const dx of [-0.19, 0.19]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, 0.06), woodMat);
      rail.position.set(x + dx, yBottom + h / 2, LADDER_Z);
      rail.castShadow = true;
      g.add(rail);
    }
    for (let y = yBottom + 0.22; y < yTop - 0.05; y += 0.3) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.045, 0.045), woodMat);
      rung.position.set(x, y, LADDER_Z);
      rung.castShadow = true;
      g.add(rung);
    }
    g.traverse((o) => { if (o.isMesh) o.userData.outline = true; });
    scene.add(g);
  }

  function rope(x, yBottom, yTop) {
    const g = new THREE.Group();
    // hook anchored into the wall above the ledge
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.05), metalMat);
    plate.position.set(x, yTop + 0.12, 0.08);
    g.add(plate);
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.022, 8, 16, Math.PI * 1.4), metalMat);
    hook.position.set(x, yTop, LADDER_Z);
    hook.rotation.set(0, Math.PI / 2, Math.PI * 0.8);
    g.add(hook);
    const h = yTop - yBottom - 0.08;
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, h, 8), ropeMat);
    line.position.set(x, yBottom + h / 2, LADDER_Z);
    line.castShadow = true;
    g.add(line);
    for (let y = yTop - 0.45; y > yBottom + 0.2; y -= 0.45) {
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), ropeMat);
      knot.position.set(x, y, LADDER_Z);
      knot.castShadow = true;
      g.add(knot);
    }
    g.traverse((o) => { if (o.isMesh) o.userData.outline = true; });
    scene.add(g);
  }

  // Segment i: walk to the inner end of ledge i, grab the connector, climb
  // straight down it, step off onto ledge i+1, walk to its standing spot.
  const segments = [];
  for (let i = 0; i < n - 1; i++) {
    const a = ledgeTops[i];
    const b = ledgeTops[i + 1];
    const dir = -Math.sign(ledgeX[i]) || 1;          // toward the wall's centre
    const cx = ledgeX[i] + dir * (LEDGE_W / 2 + 0.25); // just past ledge i's end
    const topY = a.y + 0.65;
    if (i % 2 === 0) ladder(cx, b.y, topY);
    else rope(cx, b.y, topY);

    const pts = [
      a.clone(),
      new THREE.Vector3(ledgeX[i] + dir * (LEDGE_W / 2 - 0.2), a.y, 0.62),
      new THREE.Vector3(cx, a.y - 0.2, HANG_Z),
      new THREE.Vector3(cx, (a.y + b.y) / 2, HANG_Z),
      new THREE.Vector3(cx, b.y + 0.25, HANG_Z),
      new THREE.Vector3(cx + (b.x - cx) * 0.4, b.y, 0.62),
      b.clone(),
    ];
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
    segments.push({ curve, length: curve.getLength() });
  }

  // ---- character ----
  const character = createCharacter();
  character.scale.setScalar(0.62);
  scene.add(character);
  const anim = createCharacterAnimator(character);

  // Watercolor look: cel-shaded, outlined climber; washed, paper-textured
  // props. Character first so the scene pass skips its (already converted) meshes.
  stylize(character, { kind: 'cel', outline: true, thickness: 0.035, minOutlineSize: 0.12 });
  stylize(scene, { kind: 'wash', thickness: 0.025 });

  addLights(scene, { shadows: true });
  const sun = scene.children.find((o) => o.isDirectionalLight && o.castShadow);
  sun.shadow.camera.left = -3; sun.shadow.camera.right = 3;
  sun.shadow.camera.top = 4; sun.shadow.camera.bottom = -4;
  sun.shadow.camera.updateProjectionMatrix();

  // ---- state ----
  let target = 0;        // fractional ledge index from scroll (0..n-1)
  let current = 0;       // smoothed (scrubbed) value
  let lastDist = 0;      // distance along path for climb phase
  const camTarget = new THREE.Vector3();
  const camPos = new THREE.Vector3(0, 0, 0);
  const tmp = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  let first = true;

  function pose(f) {
    const i = Math.min(n - 2, Math.max(0, Math.floor(f)));
    const t = Math.min(1, Math.max(0, f - i));
    // hold at each ledge, climb in the middle
    const u = Math.min(1, Math.max(0, (t - HOLD) / (1 - 2 * HOLD)));
    const seg = segments[i];
    seg.curve.getPointAt(u, tmp);
    seg.curve.getTangentAt(Math.min(0.999, Math.max(0.001, u)), tangent);
    const climbW = smooth(0.0, 0.18, u) * (1 - smooth(0.82, 1.0, u));
    // distance travelled along the whole route, for the climb cycle
    let dist = 0;
    for (let k = 0; k < i; k++) dist += segments[k].length;
    dist += seg.length * u;
    return { pos: tmp, climbW, dist, u };
  }

  return {
    el,
    scene,
    camera,
    setProgress(f) { target = Math.min(n - 1, Math.max(0, f)); },
    getCurrent() { return current; },
    update(dt, time, rect) {
      if (reducedMotion.matches) {
        current = Math.round(target);
      } else {
        // scrub smoothing (critically damped-ish)
        current += (target - current) * (1 - Math.exp(-dt * 7));
        if (Math.abs(target - current) < 0.0005) current = target;
      }
      const p = pose(current);
      character.position.copy(p.pos);
      // facing: toward the camera on ledges, toward the wall while climbing
      const faceCam = 0.35;
      character.rotation.y = THREE.MathUtils.lerp(faceCam, Math.PI, p.climbW);
      const phase = (p.dist / 0.9);
      lastDist = p.dist;
      anim.apply(phase, p.climbW, reducedMotion.matches ? 0 : time);

      flag.rotation.y = reducedMotion.matches ? 0 : Math.sin(time * 3) * 0.15;

      // camera follows the character down the wall
      fitOrtho(camera, rect, rect.width < 200 ? 2.8 : Math.min(4.8, 6 * (rect.width / rect.height) + 1.4), { fitWidth: true });
      camTarget.set(0, p.pos.y - 0.4, 0);
      if (first || reducedMotion.matches) { camPos.copy(camTarget); first = false; }
      else camPos.lerp(camTarget, 1 - Math.exp(-dt * 5));
      camera.position.set(camPos.x + 1.6, camPos.y + 3.6, 10);
      camera.lookAt(camPos.x, camPos.y, 0);

      sun.position.set(4, camPos.y + 7, 6);
      sun.target.position.set(0, camPos.y, 0);
    },
  };
}

function paperPlane() {
  const g = new THREE.BufferGeometry();
  const v = new Float32Array([
    0, 0.0, 0.35, -0.22, 0.02, -0.2, 0, 0.0, -0.12,
    0, 0.0, 0.35, 0, 0.0, -0.12, 0.22, 0.02, -0.2,
    0, 0.0, 0.35, 0, -0.08, -0.15, 0, 0.0, -0.12,
  ]);
  g.setAttribute('position', new THREE.BufferAttribute(v, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, flatShading: true }));
  m.castShadow = true;
  return m;
}

function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
