import * as THREE from 'three';

// One WebGLRenderer for the whole page. Each "view" is a DOM placeholder
// element plus a scene and camera; every frame we draw each visible view into
// its element's rectangle with setViewport + setScissor (the technique from
// three.js examples/webgl_multiple_elements). This avoids browsers' cap on
// simultaneous WebGL contexts and shares GPU resources between scenes.

export function createStage(canvas) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (err) {
    console.warn('WebGL unavailable', err);
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const views = new Set();
  const timer = new THREE.Timer();
  let clipTop = 0; // pixels covered by the sticky header
  let running = true;

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const pr = renderer.getPixelRatio();
    if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr)) {
      renderer.setSize(w, h, false);
    }
  }

  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    timer.update(now);
    const dt = Math.min(timer.getDelta(), 0.05);
    const t = timer.getElapsed();
    resize();

    renderer.setScissorTest(false);
    renderer.clear(true, true, true);
    renderer.setScissorTest(true);

    const vh = canvas.clientHeight;
    const vw = canvas.clientWidth;
    for (const view of views) {
      if (view.isActive && !view.isActive()) continue;
      const rect = view.el.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) continue;
      if (rect.bottom < clipTop || rect.top > vh || rect.right < 0 || rect.left > vw) continue;

      view.update?.(dt, t, rect);

      // Visible part of the element (clipped under the sticky header and by
      // any ancestor with overflow hidden, e.g. a collapsing panel).
      const clip = view.clipRect ? view.clipRect() : rect;
      const top = Math.max(rect.top, clip.top, view.ignoreHeader ? -Infinity : clipTop);
      const bottom = Math.min(rect.bottom, clip.bottom, vh);
      if (bottom - top < 1) continue;

      renderer.setViewport(rect.left, vh - rect.bottom, rect.width, rect.height);
      renderer.setScissor(rect.left, vh - bottom, rect.width, bottom - top);
      renderer.render(view.scene, view.camera);
    }
  }

  return {
    renderer,
    add(view) { views.add(view); return () => views.delete(view); },
    remove(view) { views.delete(view); },
    setClipTop(px) { clipTop = px; },
    start() { running = true; requestAnimationFrame(frame); },
    stop() { running = false; },
  };
}

/** Orthographic camera framing a box of `size` world units, kept square-ish for any aspect. */
export function fitOrtho(camera, rect, size, { fitWidth = false } = {}) {
  const aspect = rect.width / rect.height;
  const h = fitWidth ? size / aspect : aspect >= 1 ? size : size / aspect;
  const w = h * aspect;
  if (camera.right !== w / 2 || camera.top !== h / 2) {
    camera.left = -w / 2; camera.right = w / 2; camera.top = h / 2; camera.bottom = -h / 2;
    camera.updateProjectionMatrix();
  }
}
