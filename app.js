// Workout tracker for iPhone (and any browser). Same features and data format as the Android app.
import * as L from './logic.js';
import { DEMOS, INKS } from './generated.js';

// ================= Storage: IndexedDB, everything on this phone =================

const dbReady = new Promise((ok, fail) => {
  const r = indexedDB.open('workout-tracker', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('media'); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => fail(r.error);
});

function idb(store, mode, fn) {
  return dbReady.then(db => new Promise((ok, fail) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => ok(req?.result);
    tx.onerror = tx.onabort = () => fail(tx.error);
  }));
}

let st; // the whole app state; same shape as a backup file

/** Saves the whole state. Every change calls this at once; IndexedDB keeps the writes in order. */
function save() {
  idb('kv', 'readwrite', s => s.put(st, 'state')).catch(e => toast(`Couldn't save: ${e?.message ?? e}`));
}

const mediaUrls = new Map();
function mediaUrl(key) {
  if (!mediaUrls.has(key)) mediaUrls.set(key, idb('media', 'readonly', s => s.get(key)).then(b => (b ? URL.createObjectURL(b) : null)));
  return mediaUrls.get(key);
}
async function putMedia(blob) {
  const key = `media:${L.newId()}`;
  await idb('media', 'readwrite', s => s.put(blob, key));
  return key;
}
const deleteMedia = key => idb('media', 'readwrite', s => s.delete(key)).catch(() => {});
const mediaKeys = () => idb('media', 'readonly', s => s.getAllKeys()).then(k => new Set(k));

// ================= Text =================

const MUSCLE = { CHEST: 'Chest', BACK: 'Back', SHOULDERS: 'Shoulders', BICEPS: 'Biceps', TRICEPS: 'Triceps', FOREARMS: 'Forearms', CORE: 'Core', QUADS: 'Quads', HAMSTRINGS: 'Hamstrings', GLUTES: 'Glutes', CALVES: 'Calves', FULL_BODY: 'Full body', OTHER: 'Other' };
const TYPE = { PUSH: 'Push', PULL: 'Pull', LEGS: 'Legs', OTHER: 'Other' };
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const fmtRest = sec => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
const minutes = (a, b) => Math.max(0, Math.floor((b - a) / 60000));
const fmtDay = ms => new Date(ms).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const fmtDateTime = ms => new Date(ms).toLocaleString(undefined, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const fmtVolume = v => Math.round(v).toLocaleString();
const typeColor = t => `var(--${t.toLowerCase()})`;

// ================= DOM helpers =================

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

const ICONS = {
  add: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
  check: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
  delete: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
  more: 'M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z',
  back: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z',
  edit: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
  close: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  up: 'M7.41 15.41L12 10.83l4.59 4.58L18 14l-6-6-6 6z',
  down: 'M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z',
  play: 'M8 5v14l11-7z',
  search: 'M15.5 14h-.79l-.28-.27A6.47 6.47 0 0016 9.5 6.5 6.5 0 109.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z',
  home: 'M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z',
  list: 'M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z',
  dumbbell: 'M8 11h8v2H8zM5.5 7H8v10H5.5zM16 7h2.5v10H16zM3 9.5h2.5v5H3zM18.5 9.5H21v5h-2.5z',
  calendar: 'M9 11H7v2h2v-2zm4 0h-2v2h2v-2zm4 0h-2v2h2v-2zm2-7h-1V2h-2v2H8V2H6v2H5a2 2 0 00-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V9h14v11z',
  settings: 'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 00.12-.61l-1.92-3.32a.49.49 0 00-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.48.48 0 00-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.49.49 0 00-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 00-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.49.49 0 00-.12-.61l-2.01-1.58zM12 15.6A3.6 3.6 0 1112 8.4a3.6 3.6 0 010 7.2z',
};
function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', ICONS[name]);
  s.append(p);
  return s;
}
const iconBtn = (name, label, onclick, disabled) => h('button', { class: 'icon-btn', 'aria-label': label, onclick, disabled }, icon(name));

function toast(text) {
  const t = h('div', { class: 'toast', role: 'status' }, text);
  document.body.append(t);
  setTimeout(() => t.remove(), 2600);
}

/** A modal dialog; resolves true when confirmed. */
function confirmDialog(title, text, confirm) {
  return new Promise(done => {
    const d = h('dialog', { class: 'alert' },
      h('h2', null, title), h('p', null, text),
      h('div', { class: 'actions' },
        h('button', { class: 'btn text', onclick: () => { d.close(); done(false); } }, 'Cancel'),
        h('button', { class: 'btn text', onclick: () => { d.close(); done(true); } }, confirm)));
    d.addEventListener('close', () => { d.remove(); done(false); });
    document.body.append(d);
    d.showModal();
  });
}

/** A bottom sheet. fill(close) returns its content. */
function sheet(fill) {
  const d = h('dialog', { class: 'sheet' });
  const close = () => d.close();
  d.append(h('div', { class: 'handle' }), h('div', { class: 'content' }, fill(close)));
  d.addEventListener('click', e => { if (e.target === d) close(); }); // tap outside
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}

/** An action sheet in place of a pop-up menu: easier to hit with a thumb. */
const menu = items => sheet(close => items.filter(Boolean).map(([ic, label, fn]) =>
  h('button', { class: 'menu-item', onclick: () => { close(); fn(); } }, icon(ic), label)));

// ================= Theme =================

const darkQuery = matchMedia('(prefers-color-scheme: dark)');
let inks = null;

function applyTheme() {
  const t = st.settings.theme;
  const dark = t === 'dark' || (t === 'system' && darkQuery.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]').content = dark ? '#0F1513' : '#F6FBF8';
  inks = null;
}
darkQuery.addEventListener('change', () => { applyTheme(); render(); });

function inkColors() {
  if (inks) return inks;
  const css = getComputedStyle(document.documentElement);
  const v = n => css.getPropertyValue(n).trim();
  const alpha = (hex, a) => hex + Math.round(a * 255).toString(16).padStart(2, '0');
  const c = { BODY: v('--primary'), BODY_FAR: alpha(v('--primary'), 0.42), WEIGHT: alpha(v('--on-surface'), 0.78), WEIGHT_FAR: alpha(v('--on-surface'), 0.35), FRAME: alpha(v('--on-surface-variant'), 0.32), FLOOR: v('--outline-variant') };
  return (inks = INKS.map(k => c[k]));
}

// ================= Demos: frames exported from the Android app's figure code =================

/** Hold, move, hold, return, with easing, for an animation clock p in 0..1 (as on Android). */
function demoPhase(p) {
  const ease = x => x * x * (3 - 2 * x);
  if (p < 0.12) return 0;
  if (p < 0.5) return ease((p - 0.12) / 0.38);
  if (p < 0.62) return 1;
  return 1 - ease((p - 0.62) / 0.38);
}

function drawDemo(c, t) {
  const d = DEMOS[c.dataset.demo];
  const r = c.getBoundingClientRect();
  if (!d || !r.width) return;
  const dpr = devicePixelRatio || 1;
  const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const g = c.getContext('2d');
  g.clearRect(0, 0, W, H);
  const [l, top, bw, bh] = d.box;
  const s = Math.min(W / (bw + 6), H / (bh + 6));
  const ox = (W - bw * s) / 2 - l * s, oy = (H - bh * s) / 2 - top * s;
  const pos = Math.min(1, Math.max(0, t)) * 16, i = Math.min(15, Math.floor(pos)), f = pos - i;
  const A = d.frames[i], B = d.frames[i + 1];
  const v = k => A[k] + (B[k] - A[k]) * f;
  const X = k => ox + v(k) * s, Y = k => oy + v(k) * s;
  const colors = inkColors();
  let k = 0;
  for (let j = 0; j < d.shapes.length; j += 2) {
    const kind = d.shapes[j];
    g.strokeStyle = g.fillStyle = colors[+d.shapes[j + 1]];
    g.beginPath();
    if (kind === 'L' || kind === 'B') {
      g.lineCap = kind === 'L' ? 'round' : 'butt';
      g.lineWidth = v(k + 4) * s;
      g.moveTo(X(k), Y(k + 1)); g.lineTo(X(k + 2), Y(k + 3));
      g.stroke(); k += 5;
    } else if (kind === 'D') {
      g.arc(X(k), Y(k + 1), v(k + 2) * s, 0, Math.PI * 2); g.fill(); k += 3;
    } else {
      g.lineWidth = v(k + 3) * s;
      g.arc(X(k), Y(k + 1), v(k + 2) * s, 0, Math.PI * 2); g.stroke(); k += 4;
    }
  }
}

const animated = new Set();
let looping = false;
function loop(now) {
  for (const c of animated) {
    if (!c.isConnected) animated.delete(c);
    else drawDemo(c, demoPhase((now % 2800) / 2800));
  }
  looping = animated.size > 0;
  if (looping) requestAnimationFrame(loop);
}

/** A demo canvas: animated when t is null, else a still at t (0 = start, 1 = end). */
function demoCanvas(key, t) {
  const c = h('canvas', { 'data-demo': key, 'aria-hidden': 'true' });
  if (t == null) {
    animated.add(c);
    if (!looping) { looping = true; requestAnimationFrame(loop); }
  } else {
    c.dataset.t = t;
  }
  return c;
}
const drawStills = () => document.querySelectorAll('canvas[data-t]').forEach(c => drawDemo(c, +c.dataset.t));

/** Draws the first frame of a picture (a GIF too), cropped to fill the canvas. */
function drawCover(c, img) {
  const r = c.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
  const s = Math.max(c.width / img.naturalWidth, c.height / img.naturalHeight);
  const w = img.naturalWidth * s, hh = img.naturalHeight * s;
  c.getContext('2d').drawImage(img, (c.width - w) / 2, (c.height - hh) / 2, w, hh);
}

/** Still picture for lists: the user's picture or the demo's end position. */
function thumb(ex, cls = '', t = 1) {
  const box = h('div', { class: `thumb ${cls}` });
  if (ex.mediaPath) {
    const c = h('canvas', { 'aria-hidden': 'true' });
    box.append(c);
    mediaUrl(ex.mediaPath).then(u => {
      if (!u) return;
      const img = new Image();
      img.onload = () => c.isConnected && drawCover(c, img);
      img.src = u;
    });
  } else if (DEMOS[ex.demoKey]) box.append(demoCanvas(ex.demoKey, t));
  else box.append(h('span', { class: 'initial' }, ex.name.slice(0, 1).toUpperCase()));
  return box;
}

/** Animated demo: the user's picture or GIF if set, else the drawn demo. */
function bigDemo(ex) {
  const box = h('div', { class: 'demo' });
  if (ex.mediaPath) {
    const img = h('img', { alt: 'Your picture' });
    mediaUrl(ex.mediaPath).then(u => { if (u) img.src = u; });
    box.append(img);
  } else if (DEMOS[ex.demoKey]) box.append(demoCanvas(ex.demoKey, null));
  else box.append(h('p', { class: 'muted', style: 'padding:24px;text-align:center' }, 'No demo yet. Edit the exercise to add a picture or GIF.'));
  return box;
}

// ================= Rest timer: beep and flash (iPhones can't vibrate from a web app) =================

const rest = JSON.parse(localStorage.getItem('rest') ?? 'null') ?? { endsAt: 0, total: 0 };
const saveRest = () => localStorage.setItem('rest', JSON.stringify(rest));
let audio = null;

function unlockAudio() { // iOS only plays sound from a context created during a tap
  audio ??= new (window.AudioContext || window.webkitAudioContext)();
  if (audio.state === 'suspended') audio.resume();
}
function beep() {
  if (!audio) return;
  [0, 0.25, 0.5].forEach(at => {
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.3, audio.currentTime + at);
    g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + at + 0.2);
    o.connect(g).connect(audio.destination);
    o.start(audio.currentTime + at); o.stop(audio.currentTime + at + 0.2);
  });
}
function startRest(sec) {
  if (sec <= 0) return;
  Object.assign(rest, { endsAt: Date.now() + sec * 1000, total: sec });
  saveRest();
}
function addRest(sec) {
  if (!rest.endsAt) return;
  rest.endsAt = Math.max(Date.now() + 1000, rest.endsAt + sec * 1000);
  rest.total = Math.max(1, rest.total + sec);
  saveRest(); restTick();
}
function stopRest() { rest.endsAt = 0; saveRest(); }

setInterval(restTick, 250);
/** Takes the rest bar away without a re-render, so a field being typed in keeps focus. */
function hideRestBar() {
  document.getElementById('rest')?.remove();
  document.documentElement.style.setProperty('--bottom', `${document.querySelector('.bottom')?.offsetHeight ?? 0}px`);
}

function restTick() {
  if (!st) return;
  const bar = document.getElementById('rest');
  if (!rest.endsAt) { if (bar) hideRestBar(); return; }
  const left = rest.endsAt - Date.now();
  if (left <= 0) {
    stopRest();
    hideRestBar();
    if (document.visibilityState === 'visible') {
      beep();
      navigator.vibrate?.([250, 150, 250, 150, 400]); // Android browsers only
      toast('Rest is over');
      document.body.classList.remove('flash');
      void document.body.offsetWidth; // restart the animation
      document.body.classList.add('flash');
    }
    return;
  }
  if (!bar) { if (route() === '/' && L.active(st)) render(); return; }
  bar.querySelector('.time').textContent = fmtRest(Math.ceil(left / 1000));
  bar.querySelector('.progress > div').style.width = `${(left / (rest.total * 1000)) * 100}%`;
}

function restBar() {
  if (!rest.endsAt) return null;
  return h('div', { class: 'rest', id: 'rest' },
    h('div', { class: 'row' }, h('strong', { class: 'grow' }, 'Rest'), h('span', { class: 'time' }, fmtRest(Math.ceil((rest.endsAt - Date.now()) / 1000)))),
    h('div', { class: 'progress' }, h('div', { style: 'width:100%' })),
    h('div', { class: 'btns' },
      h('button', { class: 'btn outlined', onclick: () => addRest(-15) }, '−15 s'),
      h('button', { class: 'btn outlined', onclick: () => addRest(15) }, '+15 s'),
      h('button', { class: 'btn filled', onclick: () => { stopRest(); render(); } }, 'Skip')));
}

// ================= Keep the screen on during a workout =================

let wakeLock = null; // a promise of the lock, so two quick renders don't ask twice
function keepAwake(on) {
  if (on && !wakeLock && navigator.wakeLock && document.visibilityState === 'visible') {
    wakeLock = navigator.wakeLock.request('screen').then(l => {
      l.addEventListener('release', () => { wakeLock = null; }); // the browser drops it when the app is hidden
      return l;
    }).catch(() => { wakeLock = null; }); // not allowed: the screen just sleeps as usual
  } else if (!on && wakeLock) {
    wakeLock.then(l => l?.release());
    wakeLock = null;
  }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') render(); });

// ================= Navigation =================

const route = () => location.hash.slice(1) || '/';
const depth = () => history.state?.d ?? 0;
history.scrollRestoration = 'manual';

// Editors' unsaved input, by history depth and route: it survives re-renders and a trip to
// "New exercise" from the picker, and is dropped when its page is left with Back.
let drafts = {};
const draftKey = () => `${depth()}:${route()}`;

function go(path) {
  history.replaceState({ ...history.state, d: depth(), y: scrollY }, '');
  history.pushState({ d: depth() + 1 }, '', `#${path}`);
  render(true);
}
function back(fallback = '/') {
  if (depth() > 0) history.back();
  else { history.replaceState({ d: 0 }, '', `#${fallback}`); render(true); }
}
function tab(path) {
  drafts = {};
  history.replaceState({ d: 0 }, '', `#${path}`);
  render(true);
}
addEventListener('popstate', () => {
  for (const k of Object.keys(drafts)) if (parseInt(k, 10) > depth()) delete drafts[k];
  render(true);
  scrollTo(0, history.state?.y ?? 0);
});
addEventListener('resize', () => drawStills());

const TABS = [['/', 'Today', 'home'], ['/program', 'Program', 'list'], ['/exercises', 'Exercises', 'dumbbell'], ['/history', 'History', 'calendar']];

function appBar(title, { backTo, sub, actions } = {}) {
  return h('header', { class: `bar${backTo ? ' has-back' : ''}` },
    backTo && iconBtn('back', 'Back', () => back(backTo)),
    h('div', { class: 'title' }, h('h1', null, title), sub && h('div', { class: 'sub', id: 'bar-sub' }, sub)),
    actions);
}

function render(newPage = false) {
  if (!st) return; // still loading
  const r = route();
  const y = scrollY;
  let page;
  try {
    page = screen(r);
  } catch (e) {
    console.error(e);
    page = { bar: appBar('Something went wrong', { backTo: '/' }), body: [h('p', null, String(e.message ?? e))] };
  }
  const isTab = TABS.some(([p]) => p === r);
  const running = L.active(st);
  const tabs = isTab && h('nav', { class: 'tabs', 'aria-label': 'Sections' }, TABS.map(([p, label, ic]) =>
    h('button', { 'aria-current': p === r ? 'page' : null, onclick: () => tab(p) },
      h('span', { class: 'pill' }, icon(ic)),
      p === '/' && running ? 'Workout' : label,
      p === '/' && running && h('span', { class: 'badge' }))));
  const app = document.getElementById('app');
  app.replaceChildren(...[page.bar, h('main', null, page.body), page.fab,
    h('div', { class: 'bottom' }, page.bottom, tabs)].filter(Boolean));
  const bottom = app.querySelector('.bottom');
  document.documentElement.style.setProperty('--bottom', `${bottom.offsetHeight}px`);
  keepAwake(r === '/' && !!running);
  scrollTo(0, newPage ? 0 : y);
  requestAnimationFrame(drawStills);
}

function screen(r) {
  let m;
  if (r === '/') return L.active(st) ? workoutScreen(L.active(st)) : todayScreen();
  if (r === '/program') return programScreen();
  if ((m = r.match(/^\/program\/(.+)$/))) return editWorkoutScreen(m[1] === 'new' ? null : decodeURIComponent(m[1]));
  if (r === '/exercises') return exercisesScreen();
  if (r === '/exercise/new') return editExerciseScreen(null);
  if ((m = r.match(/^\/exercise\/([^/]+)\/edit$/))) return editExerciseScreen(decodeURIComponent(m[1]));
  if ((m = r.match(/^\/exercise\/([^/]+)$/))) return exerciseScreen(decodeURIComponent(m[1]));
  if (r === '/history') return historyScreen();
  if ((m = r.match(/^\/session\/([^/]+)$/))) return sessionScreen(decodeURIComponent(m[1]));
  if (r === '/settings') return settingsScreen();
  return { bar: appBar('Not found', { backTo: '/' }), body: [] };
}
const enc = encodeURIComponent;

// ================= Today =================

function todayScreen() {
  const ws = L.workouts(st), hist = L.history(st);
  const next = L.nextWorkout(ws, hist);
  const start = id => { L.startWorkout(st, id, 'Empty workout'); save(); render(true); };
  const body = [
    h('p', { class: 'muted', style: 'margin:0 0 12px;font-size:17px' }, new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })),
  ];
  if (next) {
    const items = L.workoutItems(st, next.id);
    const sets = items.reduce((n, x) => n + x.sets, 0);
    const mins = Math.floor(items.reduce((n, x) => n + x.sets * (x.restSec + 40), 0) / 60);
    body.push(h('section', { class: 'next stack' },
      h('div', { class: 'row', style: 'gap:8px' }, h('span', { class: 'dot', style: `background:${typeColor(next.type)}` }), h('strong', { class: 'small' }, 'Up next')),
      h('h2', null, next.name),
      h('div', { class: 'small' }, `${plural(items.length, 'exercise')} · ${plural(sets, 'set')} · about ${mins} min`),
      items.map(x => {
        const ex = L.exercise(st, x.exerciseId);
        return ex && h('div', { class: 'row' }, thumb(ex, 's40'), h('span', { class: 'grow ellipsis' }, ex.name), h('strong', { class: 'small' }, `${x.sets} × ${x.reps}`));
      }),
      h('button', { class: 'btn filled big', onclick: () => start(next.id) }, icon('play'), `Start ${next.name}`)));
  } else {
    body.push(h('p', { class: 'muted' }, 'Your program is empty. Add a workout on the Program tab, or start an empty one.'));
  }
  if (hist[0]) {
    body.push(h('button', { class: 'btn text', style: 'padding:12px 0', onclick: () => go(`/session/${enc(hist[0].id)}`) }, `Last: ${hist[0].name}, ${fmtDay(hist[0].startedAt)}`));
  }
  body.push(h('p', { class: 'section' }, 'Or pick another'));
  const others = ws.filter(w => w.id !== next?.id).map(w =>
    h('button', { class: 'card tap row', onclick: () => start(w.id), 'aria-label': `Start ${w.name}` },
      h('span', { class: 'dot', style: `background:${typeColor(w.type)}` }),
      h('span', { class: 'grow' }, h('div', null, w.name), h('div', { class: 'small muted' }, `${TYPE[w.type]} · ${plural(L.workoutItems(st, w.id).length, 'exercise')}`)),
      icon('play')));
  others.push(h('button', { class: 'card tap row', onclick: () => start(null) }, icon('add'),
    h('span', { class: 'grow' }, h('div', null, 'Empty workout'), h('div', { class: 'small muted' }, 'Add exercises as you go'))));
  body.push(h('div', { class: 'stack', style: 'margin-top:12px' }, others));
  return { bar: appBar('Today', { actions: iconBtn('settings', 'Settings', () => go('/settings')) }), body };
}

// ================= Active workout =================

function workoutScreen(s) {
  const ses = L.sessionExercises(st, s.id);
  const all = L.sessionSets(st, s.id);
  const done = all.filter(x => x.done).length;
  const sub = `${done} of ${plural(all.length, 'set')} · ${minutes(s.startedAt, Date.now())} min`;

  const finish = async () => {
    const undone = all.length - done;
    const text = done === 0 ? 'No sets are ticked, so nothing will be saved.'
      : undone > 0 ? `${plural(undone, 'set')} ${undone === 1 ? 'is' : 'are'} not ticked and won't be saved.` : `${plural(done, 'set')} will be saved.`;
    if (await confirmDialog('Finish workout?', text, 'Finish')) { stopRest(); L.finish(st, s.id); save(); render(true); }
  };
  const discard = async () => {
    if (await confirmDialog('Discard this workout?', 'Nothing from it will be saved.', 'Discard')) { stopRest(); L.deleteSession(st, s.id); save(); render(true); }
  };

  const body = [
    h('div', { class: 'progress', style: 'margin-bottom:12px' }, h('div', { style: `width:${all.length ? (done / all.length) * 100 : 0}%` })),
    h('div', { class: 'stack' },
      ses.length ? null : h('p', { class: 'muted' }, 'No exercises yet. Add one below.'),
      ses.map((se, i) => exerciseCard(s, se, i, ses.length)),
      h('button', { class: 'btn outlined wide', onclick: () => pickExercise(ex => { L.addExercise(st, s.id, ex.id); save(); render(); }) }, icon('add'), 'Add exercise'),
      h('label', null, h('span', { class: 'label' }, 'Notes'),
        h('textarea', { class: 'field', rows: 2, value: s.notes, oninput: e => { s.notes = e.target.value; save(); } }))),
  ];
  return {
    bar: appBar(s.name, {
      sub,
      actions: [
        h('button', { class: 'btn tonal', onclick: finish }, 'Finish'),
        iconBtn('more', 'More options', () => menu([['settings', 'Settings', () => go('/settings')], ['delete', 'Discard workout', discard]])),
      ],
    }),
    body,
    bottom: restBar(),
  };
}

function exerciseCard(s, se, index, count) {
  const ex = L.exercise(st, se.exerciseId);
  if (!ex) return null;
  const sets = L.setsOf(st, se.id);
  const last = L.lastSession(L.exerciseHistory(st, ex.id));
  const act = fn => () => { fn(); save(); render(); };
  return h('section', { class: 'card stack', style: 'padding:12px;gap:8px' },
    h('div', { class: 'row' },
      h('button', { 'aria-label': `Show how to do ${ex.name}`, onclick: () => demoSheet(ex) }, thumb(ex)),
      h('div', { class: 'grow' }, h('div', { style: 'font-size:17px;font-weight:500' }, ex.name),
        h('div', { class: 'small muted' }, `${se.reps} reps · rest ${fmtRest(se.restSec)}`)),
      iconBtn('more', 'More options', () => menu([
        index > 0 && ['up', 'Move up', act(() => L.moveSessionExercise(st, s.id, se.id, -1))],
        index < count - 1 && ['down', 'Move down', act(() => L.moveSessionExercise(st, s.id, se.id, 1))],
        ['delete', 'Remove exercise', act(() => L.removeSessionExercise(st, se.id))],
      ]))),
    last.length ? h('div', { class: 'small muted' }, `Last time: ${last.map(x => `${L.fmtWeight(x.weight) || '–'}×${x.reps ?? '–'}`).join(' · ')}`) : null,
    sets.map((x, i) => setRow(x, i, s.unit, se.restSec, ex.name)),
    h('div', { class: 'row', style: 'gap:0' },
      h('button', { class: 'btn text', onclick: act(() => L.addSet(st, se.id)) }, 'Add set'),
      sets.length > 1 && h('button', { class: 'btn text', onclick: act(() => L.removeLastSet(st, se.id)) }, 'Remove set')));
}

/** Number field that saves every change; keeps digits (and a decimal mark for weight) only. */
function numField(value, suffix, decimal, label, onValue) {
  return h('label', { class: 'num' },
    h('input', {
      value, inputmode: decimal ? 'decimal' : 'numeric', enterkeyhint: 'next', autocomplete: 'off', 'aria-label': label,
      oninput: e => {
        const clean = e.target.value.replace(decimal ? /[^\d.,]/g : /\D/g, '').slice(0, 7);
        if (clean !== e.target.value) e.target.value = clean;
        onValue(clean);
      },
    }),
    h('span', null, suffix));
}

function setRow(x, i, unit, restSec, name) {
  return h('div', { class: `set${x.done ? ' done' : ''}` },
    h('span', { class: 'n' }, i + 1),
    numField(L.fmtWeight(x.weight), unit, true, `${name} set ${i + 1} weight`, t => { x.weight = L.parseWeight(t); save(); }),
    numField(x.reps?.toString() ?? '', 'reps', false, `${name} set ${i + 1} reps`, t => { x.reps = L.parseReps(t); save(); }),
    h('button', {
      class: 'tick', 'aria-pressed': String(x.done), 'aria-label': x.done ? `Undo ${name} set ${i + 1}` : `Log ${name} set ${i + 1}`,
      onclick: () => {
        unlockAudio();
        x.done = !x.done;
        save();
        if (x.done) startRest(restSec);
        render();
      },
    }, icon('check')));
}

function demoSheet(ex) {
  sheet(close => [
    h('h2', null, ex.name),
    bigDemo(ex),
    h('button', { class: 'btn text', style: 'margin-top:12px', onclick: () => { close(); go(`/exercise/${enc(ex.id)}`); } }, 'Progress'),
  ]);
}

// ================= Exercise picker and list =================

function filterBox(state, onChange) {
  return h('div', { class: 'stack', style: 'gap:10px' },
    h('div', { class: 'search-wrap' }, icon('search'),
      h('input', { class: 'field search', type: 'search', placeholder: 'Search', value: state.q, 'aria-label': 'Search', oninput: e => { state.q = e.target.value; onChange(); } })),
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Muscle group' },
      [[null, 'All'], ...Object.entries(MUSCLE)].map(([m, label]) =>
        h('button', { class: 'chip', 'aria-pressed': String(state.m === m), onclick: e => {
          state.m = m;
          e.currentTarget.parentElement.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', 'false'));
          e.currentTarget.setAttribute('aria-pressed', 'true');
          onChange();
        } }, label))));
}

const filtered = f => L.exercisesSorted(st).filter(e => (f.m == null || e.muscle === f.m) && (!f.q.trim() || e.name.toLowerCase().includes(f.q.trim().toLowerCase())));

const exerciseItem = (ex, onclick) => h('button', { class: 'item', onclick },
  thumb(ex),
  h('span', { class: 'grow' }, h('div', { class: 'name' }, ex.name), h('div', { class: 'meta' }, MUSCLE[ex.muscle] + (ex.custom ? ' · Custom' : ''))));

function exerciseList(f, onPick) {
  const list = filtered(f);
  return list.length ? list.map(ex => exerciseItem(ex, () => onPick(ex))) : h('p', { class: 'muted', style: 'padding:8px 16px' }, 'No exercises match.');
}

function pickExercise(onPick) {
  const f = { q: '', m: null };
  sheet(close => {
    const box = h('div', { class: 'list' });
    const fill = () => box.replaceChildren(...[exerciseList(f, ex => { close(); onPick(ex); })].flat(),
      h('button', { class: 'btn text', style: 'margin:8px 16px', onclick: () => { close(); go('/exercise/new'); } }, icon('add'), 'New exercise'));
    fill();
    return [h('h2', null, 'Add exercise'), filterBox(f, () => { fill(); requestAnimationFrame(drawStills); }), box];
  });
  requestAnimationFrame(drawStills);
}

const exFilter = { q: '', m: null };
function exercisesScreen() {
  const box = h('div', { class: 'list' });
  const fill = () => { box.replaceChildren(...[exerciseList(exFilter, ex => go(`/exercise/${enc(ex.id)}`))].flat()); requestAnimationFrame(drawStills); };
  fill();
  return {
    bar: appBar('Exercises'),
    body: [filterBox(exFilter, fill), box],
    fab: h('button', { class: 'fab', onclick: () => go('/exercise/new') }, icon('add'), 'New exercise'),
  };
}

function exerciseScreen(id) {
  const ex = L.exercise(st, id);
  if (!ex) return { bar: appBar('', { backTo: '/exercises' }), body: [] };
  const best = L.bestPerSession(L.exerciseHistory(st, id)).slice(0, 20);
  const stills = ex.mediaPath
    ? [h('div', { class: 'still' }, thumb(ex, '', 0), 'Your picture')]
    : DEMOS[ex.demoKey] ? [h('div', { class: 'still' }, thumb(ex, '', 0), 'Start'), h('div', { class: 'still' }, thumb(ex, '', 1), 'End')] : [];
  return {
    bar: appBar(ex.name, { backTo: '/exercises', actions: iconBtn('edit', 'Edit', () => go(`/exercise/${enc(id)}/edit`)) }),
    body: h('div', { class: 'stack', style: 'gap:16px' },
      h('div', { class: 'muted', style: 'font-size:17px' }, MUSCLE[ex.muscle] + (ex.custom ? ' · Custom' : '')),
      bigDemo(ex),
      stills.length ? h('div', { class: 'stills' }, stills) : null,
      h('p', { class: 'section' }, 'Progress'),
      best.length ? best.map(b => h('div', { class: 'row', style: 'padding:4px 0' },
        h('div', { class: 'grow' }, h('div', { class: 'small muted' }, fmtDay(b.startedAt)), h('div', { style: 'font-size:17px' }, `${L.fmtWeight(b.weight)} ${b.unit} × ${b.reps}`)),
        h('div', { class: 'small muted' }, `≈ ${L.fmtWeight(Math.round(b.e1rm * 10) / 10)} ${b.unit} 1RM`)))
        : h('p', { class: 'muted' }, 'Not done yet. Your best set from each workout will show here.')),
  };
}

// ================= Add / edit exercise =================

const MAX_MEDIA = 15 * 1024 * 1024;

function editExerciseScreen(id) {
  const r = draftKey();
  const ex = id ? L.exercise(st, id) : null;
  if (id && !ex) return { bar: appBar('', { backTo: '/exercises' }), body: [] };
  const builtIn = ex ? !ex.custom : false;
  const d = (drafts[r] ??= { name: ex?.name ?? '', muscle: ex?.muscle ?? null, mediaPath: ex?.mediaPath ?? null, file: null, preview: null, error: '' });
  const leave = () => { if (d.preview) URL.revokeObjectURL(d.preview); delete drafts[r]; };
  const showError = msg => { d.error = msg; render(); };

  const save_ = async () => {
    const name = d.name.trim().slice(0, 60);
    if (!name) return showError('Give it a name');
    if (!d.muscle) return showError('Pick a muscle group');
    const exId = id ?? L.newId();
    if (!builtIn && L.sameName(st, name, exId)) return showError('An exercise with this name already exists');
    let mediaPath = d.mediaPath;
    if (d.file) {
      if (d.file.size > MAX_MEDIA) return showError('The picture is larger than 15 MB.');
      try { mediaPath = await putMedia(d.file); } catch (e) { return showError(`Couldn't save the picture: ${e?.message ?? e}`); }
    }
    const old = ex?.mediaPath;
    if (ex) Object.assign(ex, builtIn ? { mediaPath } : { name, muscle: d.muscle, mediaPath });
    else st.exercises.push({ id: exId, name, muscle: d.muscle, demoKey: null, mediaPath, custom: true });
    save();
    if (old && old !== mediaPath) deleteMedia(old);
    leave();
    back(id ? `/exercise/${enc(id)}` : '/exercises');
  };

  const remove = async () => {
    if (L.sessionUses(st, id)) return showError("It's in your history, so it can't be deleted.");
    if (!(await confirmDialog(`Delete ${ex.name}?`, 'It is also removed from your program.', 'Delete'))) return;
    const media = ex.mediaPath;
    L.deleteExercise(st, id);
    save();
    if (media) deleteMedia(media);
    leave();
    tab('/exercises');
  };

  const picker = h('input', {
    type: 'file', accept: 'image/*', hidden: true,
    onchange: e => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (d.preview) URL.revokeObjectURL(d.preview);
      Object.assign(d, { file, preview: URL.createObjectURL(file), error: '' });
      render();
    },
  });
  const previewBox = h('div', { class: 'thumb', style: 'width:96px;height:96px;border-radius:16px' });
  if (d.preview) previewBox.append(h('img', { src: d.preview, alt: 'Your picture', style: 'width:100%;height:100%;object-fit:cover' }));
  else if (d.mediaPath) { const img = h('img', { alt: 'Your picture', style: 'width:100%;height:100%;object-fit:cover' }); mediaUrl(d.mediaPath).then(u => { if (u) img.src = u; }); previewBox.append(img); }
  else if (DEMOS[ex?.demoKey]) previewBox.append(demoCanvas(ex.demoKey, 1));

  return {
    bar: appBar(id ? 'Edit exercise' : 'New exercise', {
      backTo: id ? `/exercise/${enc(id)}` : '/exercises',
      actions: h('button', { class: 'btn text', onclick: save_ }, 'Save'),
    }),
    body: h('div', { class: 'stack', style: 'gap:24px' },
      h('label', null, h('span', { class: 'label' }, 'Name'),
        h('input', { class: 'field', value: d.name, disabled: builtIn, maxlength: 60, autocomplete: 'off', oninput: e => { d.name = e.target.value; } })),
      h('div', null, h('span', { class: 'label' }, 'Muscle group'),
        h('div', { class: 'chips wrap', role: 'group', 'aria-label': 'Muscle group' }, Object.entries(MUSCLE).map(([m, label]) =>
          h('button', { class: 'chip', 'aria-pressed': String(d.muscle === m), disabled: builtIn, onclick: () => { d.muscle = m; d.error = ''; render(); } }, label)))),
      h('div', null, h('span', { class: 'label' }, 'Picture or animation'),
        h('div', { class: 'row', style: 'gap:16px;align-items:flex-start' }, previewBox,
          h('div', { class: 'grow stack', style: 'gap:8px' },
            h('div', { class: 'small muted' }, 'A photo, GIF or animated WebP from your phone.'),
            h('div', { class: 'row', style: 'gap:4px;flex-wrap:wrap' },
              h('button', { class: 'btn tonal', onclick: () => picker.click() }, 'Choose'),
              (d.preview || d.mediaPath) && h('button', { class: 'btn text', onclick: () => {
                if (d.preview) URL.revokeObjectURL(d.preview);
                Object.assign(d, { file: null, preview: null, mediaPath: null });
                render();
              } }, 'Remove picture'))))),
      picker,
      d.error && h('p', { class: 'error', role: 'alert' }, d.error),
      id && !builtIn && h('button', { class: 'btn text danger', style: 'align-self:flex-start', onclick: remove }, icon('delete'), 'Delete')),
  };
}

// ================= Program =================

function programScreen() {
  const ws = L.workouts(st);
  return {
    bar: appBar('Program'),
    body: h('div', { class: 'stack' },
      h('p', { class: 'muted', style: 'margin:0' }, ws.length ? 'Today suggests these in order.' : 'No workouts yet.'),
      ws.map((w, i) => {
        const items = L.workoutItems(st, w.id);
        return h('div', { class: 'card row', style: 'padding:12px 4px 12px 16px' },
          h('button', { class: 'grow stack', style: 'gap:4px;text-align:left', onclick: () => go(`/program/${enc(w.id)}`) },
            h('div', { class: 'row', style: 'gap:8px' }, h('span', { class: 'dot', style: `background:${typeColor(w.type)}` }), h('strong', { style: 'font-size:17px;font-weight:500' }, w.name)),
            h('div', { class: 'small' }, `${TYPE[w.type]} · ${plural(items.length, 'exercise')} · ${plural(items.reduce((n, x) => n + x.sets, 0), 'set')}`),
            h('div', { class: 'small muted', style: 'display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden' },
              items.map(x => L.exercise(st, x.exerciseId)?.name).filter(Boolean).join(', '))),
          h('div', { class: 'stack', style: 'gap:0' },
            iconBtn('up', `Move ${w.name} up`, () => { L.moveWorkout(st, w.id, -1); save(); render(); }, i === 0),
            iconBtn('down', `Move ${w.name} down`, () => { L.moveWorkout(st, w.id, 1); save(); render(); }, i === ws.length - 1)));
      })),
    fab: h('button', { class: 'fab', onclick: () => go('/program/new') }, icon('add'), 'New workout'),
  };
}

function editWorkoutScreen(id) {
  const r = draftKey();
  const w = id ? st.workouts.find(x => x.id === id) : null;
  if (id && !w) return { bar: appBar('', { backTo: '/program' }), body: [] };
  const d = (drafts[r] ??= {
    name: w?.name ?? '', type: w?.type ?? 'OTHER', error: '',
    items: id ? L.workoutItems(st, id).map(x => ({ key: L.newId(), exerciseId: x.exerciseId, sets: String(x.sets), reps: x.reps, rest: String(x.restSec) })) : [],
  });
  const leave = () => { delete drafts[r]; };
  const move = (i, by) => { d.items.splice(i + by, 0, d.items.splice(i, 1)[0]); render(); };

  const save_ = () => {
    const name = d.name.trim().slice(0, 40);
    if (!name) { d.error = 'Give it a name'; return render(); }
    if (!d.items.length) { d.error = 'Add at least one exercise'; return render(); }
    const wid = id ?? L.newId();
    const position = w?.position ?? st.workouts.length;
    const clamp = (t, lo, hi, def) => { const v = parseInt(t, 10); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def; };
    L.saveWorkout(st, { id: wid, name, type: d.type, position }, d.items.map(x => ({
      workoutId: wid, position: 0, exerciseId: x.exerciseId,
      sets: clamp(x.sets, 1, 20, 3), reps: x.reps.trim().slice(0, 12) || '8-12', restSec: clamp(x.rest, 0, 900, 90),
    })));
    save(); leave(); back('/program');
  };
  const remove = async () => {
    if (!(await confirmDialog(`Delete ${w.name}?`, 'Its history stays.', 'Delete'))) return;
    L.deleteWorkout(st, id); save(); leave(); back('/program');
  };
  const small = (x, key, label, mode, filter) => h('label', null, h('span', { class: 'label', style: 'font-size:12px;margin-bottom:2px' }, label),
    h('input', { class: 'field', value: x[key], inputmode: mode, autocomplete: 'off', oninput: e => { e.target.value = filter(e.target.value); x[key] = e.target.value; } }));

  return {
    bar: appBar(id ? 'Edit workout' : 'New workout', { backTo: '/program', actions: h('button', { class: 'btn text', onclick: save_ }, 'Save') }),
    body: h('div', { class: 'stack' },
      h('label', null, h('span', { class: 'label' }, 'Name'),
        h('input', { class: `field${d.error === 'Give it a name' ? ' invalid' : ''}`, value: d.name, maxlength: 40, autocomplete: 'off', oninput: e => { d.name = e.target.value; } })),
      h('div', null, h('span', { class: 'label' }, 'Type'),
        h('div', { class: 'segmented', role: 'group', 'aria-label': 'Type' }, Object.entries(TYPE).map(([t, label]) =>
          h('button', { 'aria-pressed': String(d.type === t), onclick: () => { d.type = t; render(); } }, label)))),
      d.items.map((x, i) => {
        const ex = L.exercise(st, x.exerciseId);
        return h('div', { class: 'card stack', style: 'padding:12px;gap:8px' },
          h('div', { class: 'row', style: 'gap:4px' },
            ex && thumb(ex, 's44'),
            h('strong', { class: 'grow', style: 'font-weight:500;margin-left:8px' }, ex?.name ?? ''),
            iconBtn('up', 'Move up', () => move(i, -1), i === 0),
            iconBtn('down', 'Move down', () => move(i, 1), i === d.items.length - 1),
            iconBtn('close', 'Remove', () => { d.items.splice(i, 1); render(); })),
          h('div', { class: 'trio' },
            small(x, 'sets', 'Sets', 'numeric', v => v.replace(/\D/g, '').slice(0, 2)),
            small(x, 'reps', 'Reps', 'text', v => v.slice(0, 12)),
            small(x, 'rest', 'Rest (s)', 'numeric', v => v.replace(/\D/g, '').slice(0, 3))));
      }),
      d.error && h('p', { class: 'error', role: 'alert', style: 'margin:0' }, d.error),
      h('button', { class: 'btn outlined wide', onclick: () => pickExercise(ex => {
        d.items.push({ key: L.newId(), exerciseId: ex.id, sets: '3', reps: '8-12', rest: '90' });
        d.error = ''; render();
      }) }, icon('add'), 'Add exercise'),
      id && h('button', { class: 'btn text danger', style: 'align-self:flex-start', onclick: remove }, icon('delete'), 'Delete')),
  };
}

// ================= History =================

function summary(s, sets, vol) {
  return `${plural(sets, 'set')} · ${fmtVolume(vol)} ${s.unit} · ${minutes(s.startedAt, s.endedAt ?? s.startedAt)} min`;
}

function historyScreen() {
  const hist = L.history(st);
  return {
    bar: appBar('History'),
    body: h('div', { class: 'stack', style: 'gap:10px' },
      hist.length ? null : h('p', { class: 'muted' }, 'Finished workouts show up here.'),
      hist.map(s => {
        const sets = L.sessionSets(st, s.id);
        return h('button', { class: 'card tap row', onclick: () => go(`/session/${enc(s.id)}`) },
          h('span', { class: 'dot', style: `background:${typeColor(s.type)}` }),
          h('span', { class: 'grow' },
            h('div', { class: 'small muted' }, fmtDay(s.startedAt)),
            h('div', { style: 'font-size:17px;font-weight:500' }, s.name),
            h('div', { class: 'small' }, summary(s, sets.filter(x => x.done).length, L.volume(sets)))));
      })),
  };
}

function sessionScreen(id) {
  const s = st.sessions.find(x => x.id === id);
  if (!s) return { bar: appBar('', { backTo: '/history' }), body: [] };
  const all = L.sessionSets(st, id);
  const remove = async () => {
    if (!(await confirmDialog('Delete this workout from history?', "This can't be undone.", 'Delete'))) return;
    L.deleteSession(st, id); save(); back('/history');
  };
  return {
    bar: appBar(s.name, { backTo: '/history', actions: iconBtn('delete', 'Delete', remove) }),
    body: h('div', { class: 'stack' },
      h('div', null, h('div', { style: 'font-size:17px' }, fmtDateTime(s.startedAt)), h('div', { class: 'muted' }, summary(s, all.filter(x => x.done).length, L.volume(all)))),
      L.sessionExercises(st, id).map(se => {
        const ex = L.exercise(st, se.exerciseId);
        if (!ex) return null;
        return h('button', { class: 'card tap row', style: 'align-items:flex-start;padding:12px', onclick: () => go(`/exercise/${enc(ex.id)}`) },
          thumb(ex, 's44'),
          h('div', { class: 'grow' }, h('div', { style: 'font-weight:600' }, ex.name),
            L.setsOf(st, se.id).filter(x => x.done).map((x, i) => h('div', null, `${i + 1}.  ${L.fmtWeight(x.weight) || '–'} ${s.unit} × ${x.reps ?? '–'}`))));
      }),
      s.notes.trim() && h('div', null, h('span', { class: 'label' }, 'Notes'), h('div', { style: 'white-space:pre-wrap' }, s.notes))),
  };
}

// ================= Settings =================

function settingsScreen() {
  const seg = (label, options, current, onPick, note) => h('div', null,
    h('span', { class: 'label' }, label),
    h('div', { class: 'segmented', role: 'group', 'aria-label': label }, options.map(([k, text]) =>
      h('button', { 'aria-pressed': String(current === k), onclick: () => { onPick(k); save(); render(); } }, text))),
    note && h('p', { class: 'small muted', style: 'margin:6px 0 0' }, note));

  const exportBackup = async () => {
    const name = `workouts-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([L.encodeBackup(st)], name, { type: 'application/json' });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { // phones: Save to Files, AirDrop, mail …
      try { await navigator.share({ files: [file] }); toast('Backup saved'); } catch (e) { if (e.name !== 'AbortError') toast(String(e.message ?? e)); }
      return;
    }
    const a = h('a', { href: URL.createObjectURL(file), download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    toast('Backup saved');
  };
  const importInput = h('input', {
    type: 'file', accept: '.json,application/json,text/plain', hidden: true,
    onchange: async e => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      let b;
      try {
        const keys = await mediaKeys();
        b = L.decodeBackup(await file.text(), k => keys.has(k));
      } catch (err) { importError = err.message; return render(); }
      if (!(await confirmDialog('Replace all your data?', 'Everything in the app is replaced with the backup.', 'Import'))) return;
      stopRest();
      st = b; save();
      const keep = new Set(st.exercises.map(x => x.mediaPath).filter(Boolean));
      for (const k of await mediaKeys()) if (!keep.has(k)) deleteMedia(k); // pictures no exercise uses any more
      importError = ''; applyTheme(); render(); toast('Backup restored');
    },
  });

  return {
    bar: appBar('Settings', { backTo: '/' }),
    body: h('div', { class: 'stack', style: 'gap:28px' },
      seg('Units', [['kg', 'kg'], ['lb', 'lb']], st.settings.unit, u => { st.settings.unit = u; }, 'New workouts use this unit. Past workouts keep theirs.'),
      seg('Theme', [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']], st.settings.theme, t => { st.settings.theme = t; applyTheme(); }),
      h('div', { class: 'stack', style: 'gap:10px' },
        h('span', { class: 'label', style: 'margin:0' }, 'Backup'),
        h('div', null, 'Saves everything as one file. Pictures are not inside it. The Android app reads the same file.'),
        h('div', { class: 'row' },
          h('button', { class: 'btn tonal', onclick: exportBackup }, 'Export'),
          h('button', { class: 'btn outlined', onclick: () => importInput.click() }, 'Import')),
        importInput,
        importError && h('p', { class: 'error', role: 'alert', style: 'margin:0' }, importError)),
      h('p', { class: 'small muted' }, 'This app works offline. Nothing leaves your phone. Exercise demos are drawn by the app. On iPhone: Share → Add to Home Screen to install it.')),
  };
}
let importError = '';

// ================= Start =================

(async () => {
  try {
    st = L.seed((await idb('kv', 'readonly', s => s.get('state'))) ?? null);
  } catch (e) {
    document.getElementById('app').textContent = `This browser can't store data here (${e?.message ?? e}). In Safari, turn off Private Browsing.`;
    return;
  }
  save();
  applyTheme();
  render(true);
  navigator.storage?.persist?.(); // ask the browser not to clear the data when space runs low
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  setInterval(() => { // keep the workout's minutes current without disturbing the fields
    const sub = document.getElementById('bar-sub');
    const s = L.active(st);
    if (sub && s && route() === '/') {
      const all = L.sessionSets(st, s.id);
      sub.textContent = `${all.filter(x => x.done).length} of ${plural(all.length, 'set')} · ${minutes(s.startedAt, Date.now())} min`;
    }
  }, 15000);
})();
