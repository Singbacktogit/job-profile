import * as THREE from 'three';

// Shared materials keyed by CSS design token. The 3D scenes read the same
// tokens as the page, so a theme switch recolours every diorama too.
const TOKENS = ['bg', 'surface', 'surface-2', 'accent', 'accent-2', 'ink', 'muted', 'line',
  'scene-wood', 'scene-steel', 'scene-dark', 'scene-light'];

const tokenMats = new Map(); // key -> material
const listeners = new Set();

function readToken(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim() || '#ff00ff';
}

export function isDark() {
  return document.documentElement.dataset.theme === 'dark';
}

/** Material whose colour follows a CSS token. opts are extra material params. */
export function tmat(token, opts = {}) {
  const key = token + JSON.stringify(opts);
  let m = tokenMats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.05, flatShading: true, ...opts });
    m.userData.token = token;
    m.color.set(readToken(token));
    tokenMats.set(key, m);
  }
  return m;
}

/** Glowing material: emissive follows a token, brighter in dark mode. */
export function glow(token, strength = 0.6) {
  const key = `glow:${token}:${strength}`;
  let m = tokenMats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ roughness: 0.4, flatShading: true });
    m.userData.token = token;
    m.userData.emissiveToken = token;
    m.userData.glowStrength = strength;
    m.color.set(readToken(token));
    tokenMats.set(key, m);
    applyEmissive(m);
  }
  return m;
}

const fixedMats = new Map();
/** Fixed-colour material (for things like national flag colours, skin, hair). */
export function fmat(hex, opts = {}) {
  const key = hex + JSON.stringify(opts);
  let m = fixedMats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.7, metalness: 0.05, flatShading: true, ...opts });
    fixedMats.set(key, m);
  }
  return m;
}

function applyEmissive(m) {
  if (!m.userData.emissiveToken) return;
  m.emissive.set(readToken(m.userData.emissiveToken));
  m.emissiveIntensity = (m.userData.glowStrength ?? 0.5) * (isDark() ? 1.4 : 0.6);
}

export function refreshTheme() {
  for (const m of tokenMats.values()) {
    m.color.set(readToken(m.userData.token));
    applyEmissive(m);
  }
  listeners.forEach((fn) => fn(isDark()));
}

export function onThemeChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Standard light rig, intensity adjusted per theme. */
export function addLights(scene, { shadows = true, target = new THREE.Vector3() } = {}) {
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.6);
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(target.x + 4, target.y + 7, target.z + 5);
  sun.target.position.copy(target);
  if (shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const c = sun.shadow.camera;
    c.left = -3; c.right = 3; c.top = 3; c.bottom = -3; c.near = 0.5; c.far = 20;
    sun.shadow.bias = -0.0015;
    sun.shadow.normalBias = 0.02;
  }
  const rim = new THREE.DirectionalLight(0x9fc2ff, 0.0);
  rim.position.set(-5, 3, -4);
  scene.add(hemi, sun, sun.target, rim);

  const apply = (dark) => {
    hemi.intensity = dark ? 0.9 : 1.6;
    hemi.groundColor.set(dark ? 0x1a2236 : 0x8899aa);
    sun.intensity = dark ? 1.6 : 2.4;
    sun.color.set(dark ? 0xdfe8ff : 0xfff4e6);
    rim.intensity = dark ? 1.2 : 0.3;
  };
  apply(isDark());
  onThemeChange(apply);
  return { hemi, sun, rim };
}

export { readToken, TOKENS };
