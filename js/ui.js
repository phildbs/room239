// Small DOM helpers shared by the teacher workspace and the phone remote:
// line icons, pop-up menus built on <details>, and "tap twice to confirm" buttons.

const STROKE = {
  monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  chev: '<path d="m6 9 6 6 6-6"/>',
  chevR: '<path d="m9 6 6 6-6 6"/>',
  chevL: '<path d="m15 6-6 6 6 6"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  swap: '<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>',
  note: '<path d="M5 3h10l4 4v14H5z"/><path d="M14 3v5h5M9 12h6M9 16h6"/>',
  eyeOff: '<path d="M9.9 4.2A9.7 9.7 0 0 1 12 4c7 0 10 8 10 8a13 13 0 0 1-1.7 2.7M6.6 6.6A13.5 13.5 0 0 0 2 12s3 8 10 8a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="m2 2 20 20"/>',
  eye: '<path d="M2 12s3-8 10-8 10 8 10 8-3 8-10 8S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  indent: '<path d="M3 5h18M11 12h10M11 19h10"/><path d="m3 9 4 3-4 3"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  banner: '<path d="M4 6h16M4 12h11M4 18h7"/>',
  agenda: '<path d="M10 6h11M10 12h11M10 18h11"/><path d="m3 6 1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M10 2h4"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  hand: '<path d="M18 11V6a2 2 0 0 0-4 0v5M14 10V4a2 2 0 0 0-4 0v6M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.4l-3.6-3.6a2 2 0 0 1 2.8-2.8L7 15"/>',
  shuffle: '<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
  printer: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  upload: '<path d="M12 15V3M7 8l5-5 5 5M4 20h16"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  door: '<path d="M4 21h16M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17"/><path d="M14 12h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
};
const FILL = {
  more: '<circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/>',
  grip: '<circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/>',
  play: '<path d="M7 4.5v15l12.5-7.5z"/>',
  pause: '<rect x="6" y="4.5" width="4.2" height="15" rx="1"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1"/>',
  star: '<path d="m12 2.5 2.9 6.2 6.6.7-5 4.5 1.4 6.6L12 17.2l-5.9 3.3 1.4-6.6-5-4.5 6.6-.7z"/>',
};

export function icon(name, cls = '') {
  if (FILL[name]) return `<svg class="i f ${cls}" viewBox="0 0 24 24" aria-hidden="true">${FILL[name]}</svg>`;
  return `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${STROKE[name] || ''}</svg>`;
}

// Pop-up menus: <details class="menu"><summary>…</summary><div class="menu-pop"><button class="mi">…</button></div></details>
// Clicking outside or choosing an item closes the menu. Items marked data-keep stay open (for "tap again" confirms).
export function initMenus() {
  if (initMenus.done) return; initMenus.done = true;
  document.addEventListener('click', e => {
    document.querySelectorAll('details.menu[open]').forEach(d => {
      if (!d.contains(e.target)) { d.open = false; return; }
      const mi = e.target.closest('.mi');
      if (mi && !mi.hasAttribute('data-keep') && d.contains(mi)) d.open = false;
    });
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const open = document.querySelectorAll('details.menu[open]');
    if (!open.length) return;
    e.preventDefault();
    open.forEach(d => { d.open = false; d.querySelector('summary')?.focus(); });
  });
  document.addEventListener('toggle', e => {
    if (!e.target.matches?.('details.menu') || !e.target.open) return;
    document.querySelectorAll('details.menu[open]').forEach(d => { if (d !== e.target && !d.contains(e.target)) d.open = false; });
  }, true);
}
export const closeMenu = el => { const d = el?.closest?.('details.menu'); if (d) d.open = false; };

// "Tap twice to confirm" for destructive buttons. The first tap swaps the label; a second tap
// within `ms` runs the action. Returns true when the action ran.
const armed = new WeakMap();
export function confirmTap(btn, ask, run, ms = 3000) {
  const t = armed.get(btn);
  if (t && Date.now() - t.at < ms) {
    clearTimeout(t.timer); armed.delete(btn);
    btn.innerHTML = t.html; btn.classList.remove('armed');
    run(); return true;
  }
  const html = btn.innerHTML;
  btn.textContent = ask; btn.classList.add('armed');
  armed.set(btn, { at: Date.now(), html, timer: setTimeout(() => { if (armed.get(btn)?.html === html) { btn.innerHTML = html; btn.classList.remove('armed'); armed.delete(btn); } }, ms) });
  return false;
}

// Briefly swap a button's label (e.g. "Copied"), then restore it.
export function flashLabel(btn, text, ms = 1400) {
  if (btn._flash) clearTimeout(btn._flash.t); else btn._flash = { html: btn.innerHTML };
  btn.textContent = text;
  btn._flash.t = setTimeout(() => { btn.innerHTML = btn._flash.html; btn._flash = null; }, ms);
}

// Light or dark for the workspace and phone remote. Saved per device, since a laptop and a phone
// may want different looks. 'auto' follows the device. The projector has its own look in Settings.
const APPEARANCE_KEY = 'room239-appearance';
export function getAppearance() {
  try { const v = localStorage.getItem(APPEARANCE_KEY); return v === 'light' || v === 'dark' ? v : 'auto'; } catch (e) { return 'auto'; }
}
export function applyAppearance(v = getAppearance()) {
  if (document.body.classList.contains('v-projector')) return;
  if (v === 'light' || v === 'dark') document.documentElement.dataset.theme = v;
  else delete document.documentElement.dataset.theme;
}
export function setAppearance(v) {
  try { if (v === 'auto') localStorage.removeItem(APPEARANCE_KEY); else localStorage.setItem(APPEARANCE_KEY, v); } catch (e) {}
  applyAppearance(v);
}

// The Room 239 mark: the classroom from above. Board at the front, two rows of desk pairs,
// one desk lit in chalk yellow like a cold-call pick. index.html has the same drawing as the tab icon.
export const LOGO = `<svg class="logo" viewBox="0 0 28 28" aria-hidden="true"><rect width="28" height="28" rx="7" fill="#1f5c47"/><rect x="8" y="7.3" width="12" height="2.2" rx="1.1" fill="#f3f1e7"/><g fill="#f3f1e7" fill-opacity=".45"><rect x="6.0" y="12.9" width="3.3" height="2.9" rx=".8"/><rect x="9.5" y="12.9" width="3.3" height="2.9" rx=".8"/><rect x="15.2" y="12.9" width="3.3" height="2.9" rx=".8"/><rect x="18.7" y="12.9" width="3.3" height="2.9" rx=".8"/><rect x="6.0" y="17.8" width="3.3" height="2.9" rx=".8"/><rect x="9.5" y="17.8" width="3.3" height="2.9" rx=".8"/><rect x="18.7" y="17.8" width="3.3" height="2.9" rx=".8"/></g><rect x="15.2" y="17.8" width="3.3" height="2.9" rx=".8" fill="#f6d55c"/></svg>`;

// Folding cards: <details class="card fold"> with a heading and a one-line summary while folded.
// Each device remembers which cards are folded (localStorage), keyed by data-fold-key.
const FOLDS_KEY = 'room239-folds';
let folds = null;
const readFolds = () => { if (!folds) { try { folds = JSON.parse(localStorage.getItem(FOLDS_KEY) || '{}'); } catch (e) { folds = {}; } } return folds; };
export const foldOpen = (key, byDefault = true) => (key in readFolds() ? !!folds[key] : byDefault);
export function foldCard({ key, title, sum = '', body = '', open = true, cls = '', id = '' }) {
  return `<details class="card fold ${cls}" data-fold-key="${key}"${id ? ` id="${id}"` : ''}${foldOpen(key, open) ? ' open' : ''}>
    <summary><h3>${title}</h3><span class="fold-sum">${sum}</span>${icon('chev')}</summary><div class="fold-body">${body}</div></details>`;
}
export function initFolds() {
  if (initFolds.done) return; initFolds.done = true;
  document.addEventListener('toggle', e => {
    const k = e.target.dataset?.foldKey; if (!k) return;
    readFolds()[k] = e.target.open;
    try { localStorage.setItem(FOLDS_KEY, JSON.stringify(folds)); } catch (e2) {}
  }, true);
}
