# Sze Sing Lee — portfolio

Scrollytelling portfolio: a chibi climber descends one ledge per role as you scroll
(newest role at the top), and each role row expands to show a 3×3×3 isometric diorama.

## Run
```
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
```

## Edit content
All copy lives in `src/data/profile.js` (roles, highlights, skills, contact).
Colours/fonts are design tokens at the top of `src/styles.css`; the 3D scenes read the same tokens.

## How it's built
- `src/three/stage.js` — one shared WebGLRenderer; every 3D view draws into its DOM placeholder with setViewport/setScissor.
- `src/three/climb.js` — pinned climb wall, ledges, CatmullRomCurve3 path, scrubbed scroll progress.
- `src/three/character.js` — procedural chibi + `climb` / `idle` AnimationClips on an AnimationMixer.
  To use a modelled GLB instead, keep the joint names (`armL`, `armR`, `legL`, `legR`, `body`, `head`) and clip names.
- `src/three/watercolor.js` — hand-painted look for the climb scene, per material (not a post pass):
  cel-shaded + outlined climber, watercolor-wash props (glazed shadows, object-space paper/pigment,
  edge darkening). Tune everything in `PRESETS` (light / dark).
- `src/three/dioramas.js` — one builder per role; loaded only when a row is first opened.
- `prefers-reduced-motion` → character snaps to each ledge, dioramas stand still.

## Deploy (GitHub Pages)
`.github/workflows/deploy.yml` builds and publishes on push to `main`.
In the repo: Settings → Pages → Source: **GitHub Actions**. `vite.config.js` uses `base: './'`, so any repo name works.
