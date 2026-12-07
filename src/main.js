import '@fontsource/outfit/500.css';
import '@fontsource/outfit/700.css';
import '@fontsource/outfit/800.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import './styles.css';

import { profile, roles, skills } from './data/profile.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- content ----------
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function renderContent() {
  $$('[data-bind]').forEach((el) => { el.textContent = profile[el.dataset.bind] ?? ''; });
  $$('[data-bind-href="mailto"]').forEach((el) => { el.href = `mailto:${profile.email}`; });
  $$('[data-bind-href="linkedin"]').forEach((el) => { el.href = profile.linkedin; });
  $('#year').textContent = new Date().getFullYear();

  $('#stats').innerHTML = profile.stats
    .map((s) => `<div><dt>${esc(s.value)}</dt><dd>${esc(s.label)}</dd></div>`).join('');

  const chev = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  $('#roles').innerHTML = roles.map((r) => `
    <li class="role${r.education ? ' role--edu' : ''}" data-id="${r.id}">
      <article class="role__card">
        <h3 class="role__heading">
          <button class="role__toggle" type="button" aria-expanded="false" aria-controls="panel-${r.id}" id="btn-${r.id}">
            <span class="role__meta">
              <span class="badge">${esc(r.years)}</span>
              <span class="role__company">${esc(r.company)} · ${esc(r.location)}</span>
            </span>
            <span class="role__title">${esc(r.title)}</span>
            <span class="role__summary">${esc(r.summary)}</span>
            <span class="role__metrics">${r.metrics.map((m) => `<span class="chip">${esc(m)}</span>`).join('')}</span>
            <span class="role__chev">${chev}</span>
          </button>
        </h3>
        <div class="role__panel" id="panel-${r.id}" role="region" aria-labelledby="btn-${r.id}" data-open="false" inert>
          <div class="role__panel-inner">
            <div class="role__panel-body">
              <figure style="margin:0">
                <div class="diorama" data-diorama="${r.diorama}" role="img" aria-label="${esc(r.scene)}">
                  <span class="diorama__loading">Building diorama…</span>
                </div>
                <figcaption class="diorama__caption">${esc(r.scene.split(' — ')[0])}</figcaption>
              </figure>
              <div>
                <p class="role__about">${esc(r.about)}</p>
                <ul class="role__highlights">${r.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>
                <div class="role__tags">${r.tags.map((t) => `<span class="chip">${esc(t)}</span>`).join('')}</div>
              </div>
            </div>
          </div>
        </div>
      </article>
    </li>`).join('');

  $('#skills-grid').innerHTML = skills.map((g) => `
    <div class="skill-card"><h3>${esc(g.group)}</h3>
      <ul>${g.items.map((i) => `<li class="chip">${esc(i)}</li>`).join('')}</ul>
    </div>`).join('');
}

// ---------- theme ----------
let refreshTheme3D = () => {};
function initTheme() {
  const btn = $('.theme-toggle');
  const label = () => btn.setAttribute('aria-label',
    document.documentElement.dataset.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
  label();
  btn.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch {}
    label();
    refreshTheme3D();
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    try { if (localStorage.getItem('theme')) return; } catch {}
    document.documentElement.dataset.theme = e.matches ? 'dark' : 'light';
    label();
    refreshTheme3D();
  });
}

// ---------- disclosure ----------
let onOpen = () => {};
function setOpen(li, open) {
  const btn = $('.role__toggle', li);
  const panel = $('.role__panel', li);
  btn.setAttribute('aria-expanded', String(open));
  panel.dataset.open = String(open);
  panel.inert = !open;
  if (open) onOpen(li);
}
function initDisclosure() {
  $$('.role').forEach((li) => {
    $('.role__toggle', li).addEventListener('click', (e) => {
      setOpen(li, e.currentTarget.getAttribute('aria-expanded') !== 'true');
    });
  });
  $('[data-action="expand-all"]').addEventListener('click', () => $$('.role').forEach((li) => setOpen(li, true)));
  $('[data-action="collapse-all"]').addEventListener('click', () => $$('.role').forEach((li) => setOpen(li, false)));
}

// ---------- scroll progress ----------
// Fractional role index: 0 when the first row reaches the anchor line,
// n-1 when the last row does. Works for any row heights (open or closed).
function scrollProgress() {
  const items = $$('.role');
  const anchor = window.innerHeight * 0.42;
  const tops = items.map((li) => li.getBoundingClientRect().top + 40);
  if (anchor <= tops[0]) return 0;
  for (let i = 0; i < tops.length - 1; i++) {
    if (anchor < tops[i + 1]) return i + (anchor - tops[i]) / (tops[i + 1] - tops[i]);
  }
  return tops.length - 1;
}

function initProgressUI(getProgress) {
  const items = $$('.role');
  const list = $('#roles');
  const journey = $('#journey');
  let lastActive = -1;
  const update = () => {
    const f = getProgress();
    const active = Math.round(f);
    if (active !== lastActive) {
      items.forEach((li, i) => li.classList.toggle('is-active', i === active));
      lastActive = active;
    }
    list.style.setProperty('--progress', (f / (items.length - 1)).toFixed(4));
    const r = journey.getBoundingClientRect();
    document.documentElement.classList.toggle('journey-in-view', r.top < innerHeight * 0.6 && r.bottom > innerHeight * 0.4);
  };
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  update();
  return update;
}

// ---------- 3D ----------
async function init3D() {
  const canvas = $('.gl');
  const [{ createStage }, { createClimbView }, theme] = await Promise.all([
    import('./three/stage.js'),
    import('./three/climb.js'),
    import('./three/theme.js'),
  ]);
  const stage = createStage(canvas);
  if (!stage) {
    document.documentElement.classList.add('no-webgl');
    canvas.remove();
    return null;
  }
  refreshTheme3D = theme.refreshTheme;

  const header = $('.site-header');
  const setClip = () => stage.setClipTop(header.getBoundingClientRect().bottom);
  setClip();
  addEventListener('resize', setClip);

  const climbEl = $('[data-view="climb"]');
  const climb = createClimbView(climbEl, roles, { reducedMotion });
  climb.isActive = () => {
    // on small screens the stage is a corner window only shown in the journey section
    return getComputedStyle(climbEl.parentElement).opacity !== '0';
  };
  climb.ignoreHeader = false;
  stage.add(climb);

  // Dioramas are built the first time their row opens (progressive disclosure:
  // no 3D cost for rows nobody opens).
  const built = new WeakSet();
  let dioramaModule;
  onOpen = async (li) => {
    const el = $('.diorama', li);
    if (built.has(el)) return;
    built.add(el);
    dioramaModule ??= import('./three/dioramaView.js');
    const { createDioramaView } = await dioramaModule;
    const view = createDioramaView(el, el.dataset.diorama, { reducedMotion });
    view.isActive = () => $('.role__panel', li).dataset.open === 'true' || el.getBoundingClientRect().height > 4;
    stage.add(view);
    el.classList.add('is-ready');
  };
  // rows opened before 3D finished loading
  $$('.role').forEach((li) => { if ($('.role__panel', li).dataset.open === 'true') onOpen(li); });

  stage.start();
  return climb;
}

// ---------- boot ----------
renderContent();
initTheme();
initDisclosure();
initProgressUI(scrollProgress);

init3D().then((climb) => {
  if (!climb) return;
  const push = () => climb.setProgress(scrollProgress());
  addEventListener('scroll', push, { passive: true });
  addEventListener('resize', push);
  push();
  // keep it in sync when rows open/close and change the layout
  new ResizeObserver(push).observe($('#roles'));
}).catch((err) => {
  console.error(err);
  document.documentElement.classList.add('no-webgl');
});
