import * as THREE from 'three';
import { tmat, glow, fmat } from './theme.js';

// Each diorama fits a 3 x 3 x 3 unit cube: a 3 x 3 base slab with the scene
// built on top (y = 0 is the slab's top). Builders return { group, tick }.

function box(w, h, d, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y + h / 2, z);
  m.castShadow = m.receiveShadow = true;
  parent?.add(m);
  return m;
}
function cyl(rt, rb, h, mat, x = 0, y = 0, z = 0, parent, seg = 16) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y + h / 2, z);
  m.castShadow = m.receiveShadow = true;
  parent?.add(m);
  return m;
}
function sphere(r, mat, x = 0, y = 0, z = 0, parent, w = 16, h = 12) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, w, h), mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent?.add(m);
  return m;
}

function base(group) {
  box(3, 0.3, 3, tmat('surface'), 0, -0.3, 0, group);
  // amber trim on the front edges
  box(3.02, 0.05, 0.05, glow('accent-2', 0.4), 0, -0.05, 1.5, group).castShadow = false;
  box(0.05, 0.05, 3.02, glow('accent-2', 0.4), 1.5, -0.05, 0, group).castShadow = false;
}

/** Tiny person: used for team members. */
function pawn(color, x, z, parent, ry = 0) {
  const g = new THREE.Group();
  cyl(0.09, 0.13, 0.3, fmat(color), 0, 0, 0, g, 10);
  sphere(0.1, fmat(0xf2c9a0, { flatShading: false }), 0, 0.42, 0, g, 12, 10);
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  parent.add(g);
  return g;
}

// ---------------- DTOne: global catalogue hub ----------------
function dtone() {
  const group = new THREE.Group();
  base(group);
  // globe on stand
  cyl(0.25, 0.35, 0.15, tmat('scene-steel'), -0.75, 0, -0.6, group);
  cyl(0.04, 0.04, 0.5, tmat('scene-steel'), -0.75, 0.15, -0.6, group, 6);
  const globe = new THREE.Group();
  globe.position.set(-0.75, 1.15, -0.6);
  group.add(globe);
  sphere(0.5, tmat('accent', { roughness: 0.5 }), 0, 0, 0, globe, 20, 14);
  const land = fmat(0x34d399, { roughness: 0.8 });
  [[0.3, 0.2, 0.3], [-0.2, -0.1, 0.42], [0.1, -0.35, -0.3], [-0.35, 0.25, -0.2], [0.4, -0.15, -0.15]].forEach(([x, y, z]) => {
    const p = sphere(0.18, land, x, y, z, globe, 7, 5);
    p.scale.set(1, 0.6, 1);
    p.position.setLength(0.42);
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.025, 6, 40), glow('accent-2', 0.5));
  ring.rotation.x = Math.PI / 2.4;
  globe.add(ring);

  // catalogue shelf (hot = gold, cold = blue)
  const shelf = new THREE.Group();
  shelf.position.set(0.85, 0, -0.75);
  group.add(shelf);
  box(1.1, 1.9, 0.08, tmat('scene-wood'), 0, 0, -0.3, shelf);
  for (let s = 0; s < 4; s++) {
    box(1.1, 0.05, 0.6, tmat('scene-wood'), 0, 0.05 + s * 0.48, 0, shelf);
    for (let k = 0; k < 4; k++) {
      const hot = (s * 4 + k) % 3 === 0;
      const card = box(0.18, 0.3, 0.04, hot ? glow('accent-2', 0.35) : tmat('accent'), -0.39 + k * 0.26, 0.1 + s * 0.48, 0.05, shelf);
      card.rotation.y = 0.15;
    }
  }

  // phone receiving top-ups
  const phone = new THREE.Group();
  phone.position.set(0.55, 0, 0.8);
  phone.rotation.y = -0.5;
  group.add(phone);
  box(0.55, 1.0, 0.1, tmat('scene-dark'), 0, 0.2, 0, phone).rotation.x = -0.15;
  const screen = box(0.46, 0.84, 0.02, glow('accent', 0.7), 0, 0.28, 0.055, phone);
  screen.rotation.x = -0.15;
  cyl(0.3, 0.35, 0.2, tmat('scene-steel'), 0, 0, -0.05, phone);

  // parcels travelling from globe to phone along an arc
  const arc = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.5, 1.4, -0.3), new THREE.Vector3(0.2, 2.6, 0.4), new THREE.Vector3(0.5, 1.1, 0.75));
  const tube = new THREE.Mesh(new THREE.TubeGeometry(arc, 30, 0.012, 4), glow('accent-2', 0.3));
  group.add(tube);
  const coins = [];
  for (let i = 0; i < 3; i++) {
    const c = cyl(0.09, 0.09, 0.03, glow('accent-2', 0.8), 0, 0, 0, group, 14);
    c.rotation.x = Math.PI / 2;
    coins.push(c);
  }
  const p = new THREE.Vector3();
  return {
    group,
    tick(t) {
      globe.rotation.y = t * 0.4;
      coins.forEach((c, i) => {
        const u = (t * 0.35 + i / 3) % 1;
        arc.getPoint(u, p);
        c.position.copy(p);
        c.rotation.z = t * 3;
      });
    },
  };
}

// ---------------- ByteDance: data labelling studio ----------------
function bytedance() {
  const group = new THREE.Group();
  base(group);
  // round table + team
  cyl(0.55, 0.55, 0.06, tmat('scene-wood'), 0.35, 0.45, 0.55, group, 24);
  cyl(0.06, 0.1, 0.45, tmat('scene-steel'), 0.35, 0, 0.55, group, 8);
  const colors = [0x1d4ed8, 0xf59e0b, 0x10b981, 0x8b5cf6];
  colors.forEach((c, i) => {
    const a = (i / colors.length) * Math.PI * 2 + 0.3;
    pawn(c, 0.35 + Math.cos(a) * 0.8, 0.55 + Math.sin(a) * 0.8, group, -a - Math.PI / 2);
  });
  // tablet on the table
  box(0.3, 0.02, 0.22, glow('accent', 0.5), 0.35, 0.51, 0.55, group);

  // wall of video screens (play triangles)
  const screens = new THREE.Group();
  screens.position.set(-0.6, 0, -1.1);
  group.add(screens);
  box(1.6, 0.12, 0.3, tmat('scene-dark'), 0, 0, 0, screens);
  const tri = new THREE.Shape();
  tri.moveTo(-0.06, -0.08); tri.lineTo(0.09, 0); tri.lineTo(-0.06, 0.08); tri.lineTo(-0.06, -0.08);
  const triGeo = new THREE.ShapeGeometry(tri);
  const screenMats = [glow('accent', 0.6), glow('accent-2', 0.5), glow('accent', 0.6)];
  for (let r = 0; r < 2; r++) {
    for (let k = 0; k < 3; k++) {
      // portrait screens: short-form video
      const x = -0.5 + k * 0.5, y = 0.2 + r * 0.72;
      box(0.38, 0.64, 0.06, tmat('scene-dark'), x, y, 0, screens);
      box(0.32, 0.56, 0.01, screenMats[(r + k) % 3], x, y + 0.04, 0.035, screens).castShadow = false;
      const play = new THREE.Mesh(triGeo, fmat(0xffffff, { side: THREE.DoubleSide }));
      play.position.set(x, y + 0.32, 0.05);
      screens.add(play);
    }
  }

  // data tower of labelled cubes rising
  const tower = new THREE.Group();
  tower.position.set(1.0, 0, -0.6);
  group.add(tower);
  const cubeMats = [tmat('accent'), glow('accent-2', 0.3), tmat('scene-light'), tmat('accent')];
  const cubes = [];
  for (let i = 0; i < 14; i++) {
    const c = box(0.22, 0.22, 0.22, cubeMats[i % 4], ((i % 2) - 0.5) * 0.24, Math.floor(i / 2) * 0.24, ((Math.floor(i / 2) % 2) - 0.5) * 0.12, tower);
    cubes.push(c);
  }
  // quality check mark
  const check = new THREE.Group();
  check.position.set(1.0, 2.15, -0.6);
  group.add(check);
  const cm = glow('accent-2', 0.8);
  box(0.08, 0.22, 0.08, cm, -0.08, -0.1, 0, check).rotation.z = 0.7;
  box(0.08, 0.42, 0.08, cm, 0.08, -0.12, 0, check).rotation.z = -0.55;

  return {
    group,
    tick(t) {
      check.rotation.y = t * 1.2;
      check.position.y = 2.2 + Math.sin(t * 2) * 0.06;
      const top = cubes[cubes.length - 1];
      top.position.y = 6 * 0.24 + 0.11 + Math.abs(Math.sin(t * 1.5)) * 0.2;
    },
  };
}

// ---------------- Shopee DPM: dashboard studio ----------------
function shopeeDpm() {
  const group = new THREE.Group();
  base(group);
  // big dashboard panel
  const board = new THREE.Group();
  board.position.set(-0.2, 0, -1.05);
  group.add(board);
  box(0.08, 0.9, 0.08, tmat('scene-steel'), -0.9, 0, 0, board);
  box(0.08, 0.9, 0.08, tmat('scene-steel'), 0.9, 0, 0, board);
  box(2.2, 1.6, 0.1, tmat('scene-dark'), 0, 0.8, 0, board);
  box(2.05, 1.45, 0.02, tmat('surface-2'), 0, 0.875, 0.06, board).castShadow = false;
  const bars = [];
  for (let i = 0; i < 6; i++) {
    const b = box(0.16, 1, 0.06, i === 4 ? glow('accent-2', 0.4) : tmat('accent'), -0.85 + i * 0.25, 1.0, 0.1, board);
    b.userData.h = 0.25 + (i % 3) * 0.2 + i * 0.06;
    bars.push(b);
  }
  // pie chart (cylinder wedges) on the panel's right
  const pie = new THREE.Group();
  pie.position.set(0.68, 1.6, 0.12);
  pie.rotation.x = Math.PI / 2;
  board.add(pie);
  const wedges = [[0, 2.4, tmat('accent')], [2.4, 1.6, glow('accent-2', 0.4)], [4.0, 2.28, tmat('muted')]];
  wedges.forEach(([start, len, mat]) => {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.05, 24, 1, false, start, len), mat);
    pie.add(w);
  });

  // market tiles with pins
  const markets = [[-0.9, 0.5], [-0.35, 0.9], [0.2, 0.45], [0.75, 0.85]];
  const pins = [];
  markets.forEach(([x, z], i) => {
    box(0.36, 0.06, 0.36, tmat('surface-2'), x, 0, z, group);
    const pin = new THREE.Group();
    pin.position.set(x, 0.06, z);
    group.add(pin);
    cyl(0.015, 0.015, 0.28, tmat('muted'), 0, 0, 0, pin, 6);
    sphere(0.07, i % 2 ? glow('accent-2', 0.6) : glow('accent', 0.5), 0, 0.32, 0, pin, 10, 8);
    pins.push(pin);
  });

  // parcels
  const parcel = (x, y, z, s, r) => {
    const p = box(s, s * 0.8, s, tmat('scene-wood'), x, y, z, group);
    p.rotation.y = r;
    box(s * 1.01, s * 0.12, s * 0.18, glow('accent-2', 0.2), x, y + s * 0.8 - s * 0.12, z, group).rotation.y = r;
    return p;
  };
  parcel(1.05, 0, -0.1, 0.45, 0.3);
  parcel(1.1, 0.36, -0.1, 0.32, 0.6);
  parcel(1.1, 0, 0.8, 0.35, -0.2);

  return {
    group,
    tick(t) {
      bars.forEach((b, i) => {
        const h = b.userData.h + Math.sin(t * 1.4 + i) * 0.12;
        b.scale.y = Math.max(0.05, h);
        b.position.y = 0.95 + b.scale.y / 2;
      });
      pie.rotation.y = t * 0.3;
      pins.forEach((p, i) => { p.position.y = 0.06 + Math.max(0, Math.sin(t * 2 - i * 0.8)) * 0.12; });
    },
  };
}

// ---------------- Shopee TPM: launch control ----------------
function shopeeTpm() {
  const group = new THREE.Group();
  base(group);
  // kanban board
  const board = new THREE.Group();
  board.position.set(-0.55, 0, -1.1);
  group.add(board);
  box(1.7, 1.5, 0.08, tmat('scene-light'), 0, 0.5, 0, board);
  box(1.76, 0.08, 0.12, tmat('scene-steel'), 0, 0.46, 0, board);
  for (let c = 0; c < 3; c++) box(0.02, 1.35, 0.02, tmat('line'), -0.28 + c * 0.56 - 0.28 + 0.28, 0.58, 0.05, board);
  const stickyMats = [glow('accent-2', 0.25), tmat('accent'), fmat(0x34d399), fmat(0xf472b6)];
  const movers = [];
  for (let c = 0; c < 3; c++) {
    for (let r = 0; r < 3; r++) {
      if ((c + r) % 4 === 3) continue;
      const s = box(0.3, 0.26, 0.02, stickyMats[(c * 3 + r) % 4], -0.56 + c * 0.56, 1.55 - r * 0.38, 0.06, board);
      s.rotation.z = ((c + r) % 3 - 1) * 0.06;
      s.castShadow = false;
      if (r === 0 && c < 2) movers.push({ m: s, c });
    }
  }
  // Gantt bars on the side
  const gantt = new THREE.Group();
  gantt.position.set(-1.2, 0, 0.3);
  gantt.rotation.y = Math.PI / 2;
  group.add(gantt);
  box(1.3, 0.9, 0.06, tmat('scene-dark'), 0, 0.05, 0, gantt);
  const ganttBars = [];
  [[-0.3, 0.5], [-0.1, 0.6], [0.15, 0.4], [0.3, 0.5]].forEach(([x, w], i) => {
    const b = box(w, 0.12, 0.03, i === 3 ? glow('accent-2', 0.5) : glow('accent', 0.4), x, 0.75 - i * 0.18, 0.05, gantt);
    b.castShadow = false;
    ganttBars.push(b);
  });

  // rocket on launch pad
  const pad = new THREE.Group();
  pad.position.set(0.8, 0, 0.35);
  group.add(pad);
  cyl(0.5, 0.55, 0.12, tmat('scene-steel'), 0, 0, 0, pad, 20);
  box(0.08, 1.7, 0.08, tmat('muted'), 0.38, 0.12, -0.2, pad);
  const rocket = new THREE.Group();
  rocket.position.y = 0.12;
  pad.add(rocket);
  cyl(0.2, 0.2, 0.9, tmat('scene-light'), 0, 0.15, 0, rocket, 16);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.4, 16), tmat('accent'));
  nose.position.y = 1.25;
  nose.castShadow = true;
  rocket.add(nose);
  const win = sphere(0.075, glow('accent', 0.7), 0, 0.85, 0.19, rocket, 10, 8);
  win.scale.z = 0.4;
  for (let i = 0; i < 3; i++) {
    const fin = box(0.04, 0.3, 0.22, glow('accent-2', 0.3), 0, 0.02, 0, null);
    const holder = new THREE.Group();
    holder.rotation.y = (i / 3) * Math.PI * 2;
    fin.position.set(0, 0.12, 0.25);
    holder.add(fin);
    rocket.add(holder);
  }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.35, 10), glow('accent-2', 1.2));
  flame.rotation.x = Math.PI;
  flame.position.y = -0.05;
  rocket.add(flame);

  // two generic launch pennants (no specific markets shown)
  function flag(x, z, mat) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    group.add(g);
    cyl(0.02, 0.02, 1.0, tmat('muted'), 0, 0, 0, g, 6);
    const cloth = new THREE.Group();
    cloth.position.set(0.02, 0.82, 0);
    g.add(cloth);
    const tri = new THREE.Shape();
    tri.moveTo(0, 0); tri.lineTo(0.42, -0.13); tri.lineTo(0, -0.26); tri.lineTo(0, 0);
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 0.02, bevelEnabled: false }), mat);
    m.castShadow = true;
    cloth.add(m);
    return cloth;
  }
  const br = flag(-0.2, 1.05, glow('accent-2', 0.4));
  const ind = flag(0.35, 1.2, tmat('accent'));

  return {
    group,
    tick(t) {
      rocket.position.y = 0.12 + Math.abs(Math.sin(t * 1.5)) * 0.08;
      flame.scale.y = 0.8 + Math.sin(t * 20) * 0.2;
      br.rotation.y = Math.sin(t * 2.2) * 0.25;
      ind.rotation.y = Math.sin(t * 2.2 + 1) * 0.25;
      movers.forEach(({ m, c }, i) => {
        const u = (t * 0.25 + i * 0.5) % 1;
        m.position.x = -0.56 + c * 0.56 + THREE.MathUtils.smoothstep(u, 0.4, 0.8) * 0.56;
      });
      ganttBars[3].scale.x = 0.6 + ((t * 0.3) % 1) * 0.4;
    },
  };
}

// ---------------- Micron: fab & server room ----------------
function micron() {
  const group = new THREE.Group();
  base(group);
  // clean-room floor tile
  box(2.9, 0.02, 2.9, tmat('scene-light'), 0, 0, 0, group).castShadow = false;

  // server rack with blinking LEDs
  const rack = new THREE.Group();
  rack.position.set(-1.0, 0.02, -0.95);
  group.add(rack);
  box(0.8, 2.1, 0.7, tmat('scene-dark'), 0, 0, 0, rack);
  const leds = [];
  for (let u = 0; u < 7; u++) {
    box(0.7, 0.2, 0.02, tmat('scene-steel'), 0, 0.15 + u * 0.27, 0.35, rack).castShadow = false;
    for (let k = 0; k < 3; k++) {
      const on = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1 });
      const led = box(0.04, 0.04, 0.02, on, -0.25 + k * 0.08, 0.23 + u * 0.27, 0.37, rack);
      led.castShadow = false;
      leds.push({ m: on, seed: u * 3 + k });
    }
  }

  // wafer on pedestal
  cyl(0.25, 0.32, 0.5, tmat('scene-steel'), 0.6, 0.02, -0.6, group, 16);
  const wafer = new THREE.Group();
  wafer.position.set(0.6, 0.6, -0.6);
  group.add(wafer);
  cyl(0.7, 0.7, 0.04, fmat(0xa5b4fc, { metalness: 0.7, roughness: 0.25, flatShading: false }), 0, 0, 0, wafer, 40);
  const dieMat = fmat(0x6366f1, { metalness: 0.6, roughness: 0.3 });
  for (let x = -0.45; x <= 0.46; x += 0.15) {
    for (let z = -0.45; z <= 0.46; z += 0.15) {
      if (x * x + z * z > 0.36) continue;
      box(0.12, 0.012, 0.12, dieMat, x, 0.04, z, wafer).castShadow = false;
    }
  }

  // RPA robot arm
  const arm = new THREE.Group();
  arm.position.set(0.3, 0.02, 0.7);
  group.add(arm);
  cyl(0.28, 0.32, 0.18, glow('accent-2', 0.25), 0, 0, 0, arm, 16);
  const yaw = new THREE.Group();
  yaw.position.y = 0.18;
  arm.add(yaw);
  const shoulder = new THREE.Group();
  shoulder.position.y = 0.12;
  yaw.add(shoulder);
  sphere(0.12, tmat('scene-steel'), 0, 0, 0, shoulder, 12, 10);
  box(0.14, 0.75, 0.14, tmat('accent'), 0, 0, 0, shoulder);
  const elbow = new THREE.Group();
  elbow.position.y = 0.75;
  shoulder.add(elbow);
  sphere(0.1, tmat('scene-steel'), 0, 0, 0, elbow, 12, 10);
  box(0.11, 0.6, 0.11, tmat('accent'), 0, 0, 0, elbow);
  const grip = new THREE.Group();
  grip.position.y = 0.62;
  elbow.add(grip);
  box(0.2, 0.06, 0.08, tmat('scene-dark'), 0, 0, 0, grip);
  const chip = box(0.18, 0.04, 0.18, fmat(0x1f2937), 0, -0.08, 0, grip);
  for (let s = -1; s <= 1; s += 2) for (let k = -1; k <= 1; k++) box(0.03, 0.02, 0.02, fmat(0xd1d5db, { metalness: 0.8 }), s * 0.1, 0, k * 0.05, chip).castShadow = false;

  // chip tray
  const tray = box(0.7, 0.06, 0.5, tmat('scene-steel'), -0.8, 0.02, 0.85, group);
  for (let i = 0; i < 6; i++) box(0.14, 0.03, 0.14, fmat(0x1f2937), -1.02 + (i % 3) * 0.22, 0.08, 0.75 + Math.floor(i / 3) * 0.2, group);
  void tray;

  return {
    group,
    tick(t) {
      wafer.rotation.y = t * 0.5;
      const s = Math.sin(t * 0.9);
      yaw.rotation.y = 0.9 + s * 1.1;
      shoulder.rotation.z = 0.5 + Math.cos(t * 0.9) * 0.15;
      elbow.rotation.z = 1.2 - Math.cos(t * 0.9) * 0.2;
      leds.forEach(({ m, seed }) => {
        const on = Math.sin(t * 3 + seed * 12.9898) > -0.2;
        m.emissiveIntensity = on ? 1.4 : 0.05;
      });
    },
  };
}

// ---------------- NTU: hangar & graduation ----------------
function ntu() {
  const group = new THREE.Group();
  base(group);
  // grass + runway
  box(2.9, 0.02, 2.9, fmat(0x6bbf73), 0, 0, 0, group).castShadow = false;
  box(1.0, 0.03, 2.9, tmat('scene-dark'), 0.45, 0, 0, group).castShadow = false;
  for (let i = 0; i < 5; i++) box(0.06, 0.035, 0.3, fmat(0xffffff), 0.45, 0, -1.2 + i * 0.6, group).castShadow = false;

  // airplane
  const plane = new THREE.Group();
  plane.position.set(0.45, 0.35, 0.2);
  group.add(plane);
  const fus = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 1.1, 6, 12), tmat('scene-light'));
  fus.rotation.x = Math.PI / 2;
  fus.castShadow = true;
  plane.add(fus);
  box(1.6, 0.04, 0.32, tmat('accent'), 0, -0.02, 0.0, plane);
  box(0.6, 0.03, 0.18, tmat('accent'), 0, 0.02, -0.6, plane);
  box(0.03, 0.32, 0.22, glow('accent-2', 0.4), 0, 0.05, -0.62, plane);
  const cockpit = sphere(0.12, glow('accent', 0.6), 0, 0.08, 0.5, plane, 12, 8);
  cockpit.scale.set(1, 0.7, 1.4);
  const prop = new THREE.Group();
  prop.position.z = 0.75;
  plane.add(prop);
  box(0.5, 0.05, 0.02, tmat('scene-dark'), 0, -0.025, 0, prop);
  for (const x of [-0.35, 0.35]) cyl(0.05, 0.05, 0.12, tmat('scene-dark'), x, -0.3, 0.05, plane, 10).rotation.z = Math.PI / 2;
  plane.rotation.y = -0.2;

  // books + graduation cap
  const books = new THREE.Group();
  books.position.set(-0.85, 0.02, -0.5);
  group.add(books);
  const bookMats = [tmat('accent'), glow('accent-2', 0.2), fmat(0xef4444)];
  bookMats.forEach((m, i) => {
    const b = box(0.75 - i * 0.06, 0.16, 0.55, m, 0, i * 0.16, 0, books);
    b.rotation.y = (i - 1) * 0.12;
    box(0.72 - i * 0.06, 0.12, 0.02, fmat(0xfafaf9), 0, i * 0.16 + 0.02, 0.27, books).rotation.y = (i - 1) * 0.12;
  });
  const cap = new THREE.Group();
  cap.position.set(0, 0.48, 0);
  books.add(cap);
  cyl(0.18, 0.2, 0.14, tmat('scene-dark'), 0, 0, 0, cap, 16);
  const board = box(0.55, 0.035, 0.55, tmat('scene-dark'), 0, 0.14, 0, cap);
  board.rotation.y = Math.PI / 4;
  const tassel = new THREE.Group();
  tassel.position.set(0, 0.18, 0);
  cap.add(tassel);
  box(0.25, 0.015, 0.015, glow('accent-2', 0.8), 0.12, 0, 0, tassel);
  cyl(0.02, 0.04, 0.18, glow('accent-2', 0.8), 0.25, -0.18, 0, tassel, 6);

  // windsock
  cyl(0.02, 0.02, 1.0, tmat('scene-steel'), -1.15, 0, 1.0, group, 6);
  const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.4, 10, 1, true), glow('accent-2', 0.4));
  sock.rotation.z = Math.PI / 2;
  const sockPivot = new THREE.Group();
  sockPivot.position.set(-1.15, 0.95, 1.0);
  sock.position.x = 0.22;
  sockPivot.add(sock);
  group.add(sockPivot);

  return {
    group,
    tick(t) {
      prop.rotation.z = t * 18;
      plane.position.y = 0.35 + Math.sin(t * 1.2) * 0.02;
      tassel.rotation.y = Math.sin(t * 1.5) * 0.4;
      sockPivot.rotation.y = Math.sin(t * 0.7) * 0.5;
    },
  };
}

const BUILDERS = { dtone, bytedance, shopeeDpm, shopeeTpm, micron, ntu };

export function buildDiorama(key) {
  const build = BUILDERS[key];
  if (!build) throw new Error(`No diorama "${key}"`);
  return build();
}
