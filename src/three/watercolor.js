import * as THREE from 'three';
import { readToken, isDark, onThemeChange } from './theme.js';

// Hand-painted watercolor look for the climb scene, done per material (not as
// a post-processing pass, which the shared scissor renderer would apply to
// every diorama too).
//
//  - character  -> cel shading: MeshToonMaterial + crisp 3-band gradient ramp
//  - props/wall -> watercolor wash: MeshToonMaterial + soft ramp
//  - both get, via onBeforeCompile:
//      glazing         shadows become a cool translucent wash, not grey
//      pigment density paper-noise "substrate" in OBJECT space (no swimming)
//      edge darkening  pigment pools where the surface turns from the camera
//  - inverted-hull outlines for the character and the ladders / ropes
//
// Every knob is an art-directed parameter in PRESETS (light / dark).

export const PRESETS = {
  light: {
    exposure: 1.0,         // overall paint brightness
    glaze: '#9fb6e8',      // cool wash multiplied into shadows
    glazeStrength: 0.75,
    edgeTint: '#6b4a5a',   // colour pigment pools into at edges
    edgeDarkening: 0.55,
    edgeWidth: 0.45,       // how far in from the silhouette the dark rim reaches
    pigment: 0.38,         // pigment-density variation from the paper
    paperScale: 1.4,       // paper texture repeats per world unit
    granulation: 0.18,     // fine grain on top
    outline: '#4a3426',
  },
  dark: {
    exposure: 1.75,        // dark paper: lift the paint so it still reads
    glaze: '#8ea6f0',
    glazeStrength: 0.8,
    edgeTint: '#3a4566',
    edgeDarkening: 0.5,
    edgeWidth: 0.45,
    pigment: 0.5,
    paperScale: 1.4,
    granulation: 0.28,
    outline: '#070b13',
  },
};

// ---------- shared textures ----------
function paperTexture(size = 256) {
  // tileable value-noise fBm: soft blotches (pigment pooling) + fine grain
  const data = new Uint8Array(size * size * 4);
  const rand = mulberry(1337);
  const octaves = [4, 8, 16, 32, 64].map((cells) => {
    const g = new Float32Array(cells * cells);
    for (let i = 0; i < g.length; i++) g[i] = rand();
    return { cells, g };
  });
  const weights = [0.35, 0.25, 0.18, 0.12, 0.1];
  const fade = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let v = 0;
      octaves.forEach(({ cells, g }, o) => {
        const fx = (x / size) * cells, fy = (y / size) * cells;
        const x0 = Math.floor(fx), y0 = Math.floor(fy);
        const tx = fade(fx - x0), ty = fade(fy - y0);
        const at = (i, j) => g[((j % cells) * cells) + (i % cells)];
        const a = at(x0, y0), b = at(x0 + 1, y0), c = at(x0, y0 + 1), d = at(x0 + 1, y0 + 1);
        v += weights[o] * (a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty);
      });
      const grain = rand(); // per-texel granulation
      const i = (y * size + x) * 4;
      data[i] = Math.round(v * 255);
      data[i + 1] = Math.round(grain * 255);
      data[i + 2] = 0;
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function ramp(values, filter) {
  const data = new Uint8Array(values.length * 4);
  values.forEach((v, i) => { data.set([v, v, v, 255], i * 4); });
  const tex = new THREE.DataTexture(data, values.length, 1, THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = filter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

const RAMPS = {
  cel: ramp([70, 140, 200], THREE.NearestFilter),                    // crisp 3 bands
  wash: ramp([85, 112, 138, 160, 178, 190], THREE.LinearFilter),     // soft washes
};

// One uniforms object shared by every watercolor material, so a theme switch
// or tweak updates all of them at once.
const U = {
  uPaper: { value: paperTexture() },
  uExposure: { value: 1 },
  uGlaze: { value: new THREE.Color() },
  uGlazeStrength: { value: 0 },
  uEdgeTint: { value: new THREE.Color() },
  uEdgeDarkening: { value: 0 },
  uEdgeWidth: { value: 0 },
  uPigment: { value: 0 },
  uPaperScale: { value: 1 },
  uGranulation: { value: 0 },
};
const outlineMat = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide });

function applyPreset() {
  const p = isDark() ? PRESETS.dark : PRESETS.light;
  U.uExposure.value = p.exposure;
  U.uGlaze.value.set(p.glaze);
  U.uGlazeStrength.value = p.glazeStrength;
  U.uEdgeTint.value.set(p.edgeTint);
  U.uEdgeDarkening.value = p.edgeDarkening;
  U.uEdgeWidth.value = p.edgeWidth;
  U.uPigment.value = p.pigment;
  U.uPaperScale.value = p.paperScale;
  U.uGranulation.value = p.granulation;
  outlineMat.color.set(p.outline);
}
applyPreset();

// ---------- shader injection ----------
const VERT_PARS = /* glsl */ `
varying vec3 vWcObjPos;
varying vec3 vWcObjNormal;
`;
const FRAG_PARS = /* glsl */ `
varying vec3 vWcObjPos;
varying vec3 vWcObjNormal;
uniform sampler2D uPaper;
uniform float uExposure;
uniform vec3 uGlaze;
uniform float uGlazeStrength;
uniform vec3 uEdgeTint;
uniform float uEdgeDarkening;
uniform float uEdgeWidth;
uniform float uPigment;
uniform float uPaperScale;
uniform float uGranulation;

// triplanar sample in object space: the paper sticks to the object, so it
// does not swim when the object moves or the page scrolls
vec2 wcPaper(vec3 p, vec3 n) {
  vec3 w = abs(normalize(n));
  w /= (w.x + w.y + w.z + 1e-5);
  vec2 a = texture2D(uPaper, p.yz * uPaperScale).rg;
  vec2 b = texture2D(uPaper, p.xz * uPaperScale).rg;
  vec2 c = texture2D(uPaper, p.xy * uPaperScale).rg;
  return a * w.x + b * w.y + c * w.z;
}
`;
const FRAG_MAIN = /* glsl */ `
  vec3 wcCol = outgoingLight * uExposure;
  vec2 wcP = wcPaper(vWcObjPos, vWcObjNormal);

  // how lit this fragment is relative to its pigment colour
  float wcAlb = max(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)), 1e-3);
  float wcLit = dot(wcCol, vec3(0.299, 0.587, 0.114)) / wcAlb;

  // glazing: shadow regions get a cool translucent wash multiplied over them
  float wcShadow = 1.0 - smoothstep(0.45, 0.95, wcLit + (wcP.x - 0.5) * 0.25);
  wcCol = mix(wcCol, wcCol * uGlaze, wcShadow * uGlazeStrength);

  // pigment density: paper blotches make the wash thicker / thinner
  float wcDensity = 1.0 + (0.5 - wcP.x) * 2.0 * uPigment;
  wcCol *= wcDensity;
  // granulation: fine paper tooth catches pigment
  wcCol *= 1.0 - (wcP.y - 0.5) * uGranulation;

  // edge darkening: pigment pools where the surface turns away from the view
  float wcFacing = abs(normalize(normal).z);
  float wcEdge = 1.0 - smoothstep(0.0, uEdgeWidth, wcFacing + (wcP.x - 0.5) * 0.3);
  wcCol = mix(wcCol, wcCol * uEdgeTint * 1.6, wcEdge * uEdgeDarkening);

  outgoingLight = wcCol;
  #include <opaque_fragment>
`;

function inject(material, kind) {
  material.customProgramCacheKey = () => `watercolor-${kind}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U);
    shader.vertexShader = VERT_PARS + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  vWcObjPos = position;\n  vWcObjNormal = objectNormal;',
    );
    shader.fragmentShader = FRAG_PARS + shader.fragmentShader.replace('#include <opaque_fragment>', FRAG_MAIN);
  };
  return material;
}

// ---------- materials ----------
const cache = new Map();
const themed = new Set();

/**
 * Watercolor material.
 * @param color  CSS token name (e.g. 'accent') or a hex number
 * @param kind   'cel' (character) | 'wash' (props, wall)
 */
export function wcMat(color, kind = 'wash', { opacity = 1 } = {}) {
  const key = `${kind}|${color}|${opacity}`;
  let m = cache.get(key);
  if (m) return m;
  m = new THREE.MeshToonMaterial({
    gradientMap: RAMPS[kind],
    transparent: opacity < 1,
    opacity,
  });
  if (typeof color === 'string') {
    m.userData.token = color;
    m.color.set(readToken(color));
    themed.add(m);
  } else {
    m.color.set(color);
  }
  inject(m, kind);
  cache.set(key, m);
  return m;
}

onThemeChange(() => {
  applyPreset();
  for (const m of themed) m.color.set(readToken(m.userData.token));
});

/** Inverted-hull outline: a back-face copy scaled out by `thickness` world units. */
export function addOutline(mesh, thickness = 0.03) {
  const g = mesh.geometry;
  if (!g.boundingBox) g.computeBoundingBox();
  const size = new THREE.Vector3();
  g.boundingBox.getSize(size);
  const center = new THREE.Vector3();
  g.boundingBox.getCenter(center);
  const hull = new THREE.Mesh(g, outlineMat);
  hull.name = 'outline';
  // scale about the geometry's own centre, uniform thickness per axis
  const s = (v) => (v > 1e-4 ? (v + thickness * 2) / v : 1);
  hull.scale.set(s(size.x), s(size.y), s(size.z));
  hull.position.copy(center).multiply(new THREE.Vector3(1 - hull.scale.x, 1 - hull.scale.y, 1 - hull.scale.z));
  hull.castShadow = false;
  hull.receiveShadow = false;
  hull.raycast = () => {};
  mesh.add(hull);
  return hull;
}

/**
 * Convert every lit mesh under `root` to watercolor materials, keeping its
 * colour (or its design token). Glowing/emissive and unlit materials are left
 * alone. Meshes flagged `userData.outline` (or all, with outline: true) get an
 * inverted-hull outline.
 */
export function stylize(root, { kind = 'wash', outline = false, thickness = 0.03, minOutlineSize = 0 } = {}) {
  const meshes = [];
  root.traverse((o) => { if (o.isMesh && o.name !== 'outline') meshes.push(o); });
  for (const mesh of meshes) {
    const src = mesh.material;
    if (!src || !src.isMeshStandardMaterial) continue;
    const glowing = src.emissive && src.emissiveIntensity > 0 && src.emissive.getHex() !== 0;
    if (glowing) continue;
    const color = src.userData.token ?? src.color.getHex();
    mesh.material = wcMat(color, kind, { opacity: src.transparent ? src.opacity : 1 });
    const wantOutline = outline || mesh.userData.outline;
    if (wantOutline) {
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const sz = new THREE.Vector3();
      mesh.geometry.boundingBox.getSize(sz);
      if (Math.max(sz.x, sz.y, sz.z) >= minOutlineSize) addOutline(mesh, thickness);
    }
  }
}

function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
