// Router and teacher workspace shell. Views: #projector, #remote, #teacher (default).
import { S, onStatus, boot, onChange, setConfig, setRoom, setClass, patchConfig, signIn, resetPassword } from './store.js';
import { esc, uid, defaultConfig, room239 } from './util.js';
import { CALENDAR_2026_27 } from './calendar.js';
import { mountProjector } from './projector.js';
import { mountLive } from './live.js';
import { mountSeating } from './seating.js';
import { mountRoster } from './roster.js';
import { mountSchedule } from './schedule.js';
import { mountPlanner } from './planner.js';
import { mountSettings } from './settings.js';
import { liveClassId, keyAction, runKeyAction } from './actions.js';
import { icon, initMenus, initFolds, flashLabel, applyAppearance, LOGO } from './ui.js';

// The artifact's own address, so links open the other views in a new window.
const ARTIFACT_URL = 'https://claude.ai/artifact/VaTEoikMqqGo9uvxqefuD2';
const inClaude = typeof window.claude?.use === 'function';
const viewUrl = v => (inClaude ? ARTIFACT_URL : location.href.split('#')[0]) + '#' + v;

const app = document.getElementById('app');
let mounted = null;

function route() {
  const v = (location.hash || '').replace('#', '');
  const view = v === 'projector' ? 'projector' : v === 'remote' ? 'remote' : 'teacher';
  if (mounted === view) return;
  if (mounted) { location.reload(); return; } // views keep listeners; a clean start is simplest
  mounted = view;
  document.body.className = 'v-' + view;
  applyAppearance();
  if (view === 'projector') mountProjector(app);
  else if (view === 'remote') mountRemote(app);
  else mountTeacher(app);
}
window.addEventListener('hashchange', route);
window.addEventListener('storage', e => { if (e.key === 'room239-appearance') applyAppearance(); });

// Save status, shown in the top bar and on the phone remote. "Synced" used to mean only that the
// first load worked; this follows every change until the server confirms it.
function statusText() {
  if (S.mode === 'loading') return ['Connecting…', 'wait'];
  if (S.mode === 'firebase' && S.auth !== 'ok') return ['Signed out', 'local'];
  if (S.mode === 'local') return ['This device only', 'local'];
  if (S.readOnly) return ['View only', 'warn'];
  if (S.offline) return [S.saving ? 'Offline · will save when back online' : 'Offline', 'warn'];
  if (S.saveFailed) return ["Last change didn't save", 'err'];
  if (S.saving) return ['Saving…', 'wait'];
  if (S.stale) return ["Can't reach the server", 'warn'];
  return ['All changes saved', 'ok'];
}
const STATUS_ICON = { ok: 'check', warn: 'info', err: 'info' };
const clock = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const setStatus = el => {
  if (!el) return;
  const [t, k] = statusText();
  el.innerHTML = (STATUS_ICON[k] ? icon(STATUS_ICON[k]) : '<i class="dot"></i>') + `<span class="lbl">${t}</span>`;
  el.dataset.k = k;
  el.title = k === 'local' ? 'Changes are saved in this browser only'
    : k === 'ok' ? `Saved to the server${S.savedAt ? ' at ' + clock(S.savedAt) : ''}. Every change saves on its own.`
    : k === 'err' ? 'The server refused the last change. Try it again, or reload the page.'
    : t;
  el.setAttribute('aria-label', t);
};
onStatus(() => { setStatus(document.getElementById('twStatus')); setStatus(document.getElementById('lvSync')); });

function copyLink(btn, url) {
  navigator.clipboard.writeText(url).then(() => flashLabel(btn, 'Link copied'), () => flashLabel(btn, 'Copy blocked by the browser'));
}

function mountRemote(root) {
  root.innerHTML = '<div class="rm" id="rmBody"></div>';
  const body = root.querySelector('#rmBody');
  let live = false;
  const r = () => {
    if (S.ready && S.empty) { body.innerHTML = '<div class="rm-msg"><div class="card"><p>Open the teacher workspace on a computer to set up your classes first.</p></div></div>'; live = false; return; }
    if (!live && S.config) { live = true; body.innerHTML = ''; mountLive(body, { remote: true, status: setStatus, workspaceUrl: viewUrl('teacher') }); }
  };
  onChange(r); r();
}

function mountTeacher(root) {
  const tabs = [['live', 'Live'], ['planner', 'Planner'], ['seating', 'Seating'], ['roster', 'Roster'], ['schedule', 'Schedule'], ['settings', 'Settings']];
  let tab = 'live';
  try { tab = localStorage.getItem('room239-tab') || 'live'; } catch (e) {}
  let editId = null;
  root.innerHTML = `
  <div class="tw">
    <header class="tw-top">
      <div class="brand">${LOGO}<div><b id="twTitle">Classroom</b><small id="twSub"></small></div></div>
      <nav class="tabs" id="twTabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" data-tab="${k}">${l}</button>`).join('')}</nav>
      <div class="tw-right">
        <select id="twClass" aria-label="Class"></select>
        <span class="sync" id="twStatus"></span>
        <div class="split">
          <a class="btn" id="twProj" href="${esc(viewUrl('projector'))}" target="_blank" rel="noopener">${icon('monitor')}<span class="lbl">Open projector</span></a>
          <details class="menu"><summary class="btn" aria-label="More projector and remote links">${icon('chev')}</summary>
            <div class="menu-pop">
              <button class="mi" data-copy="${esc(viewUrl('projector'))}">${icon('link')}<span class="mtx">Copy projector link<small>Open it on the computer that drives the projector, then press F</small></span></button>
              <div class="msep"></div>
              <a class="mi" href="${esc(viewUrl('remote'))}" target="_blank" rel="noopener">${icon('phone')}<span class="mtx">Open phone remote</span></a>
              <button class="mi" data-copy="${esc(viewUrl('remote'))}">${icon('link')}<span class="mtx">Copy phone remote link<small>Open it on your phone while signed in</small></span></button>
            </div></details>
        </div>
      </div>
    </header>
    <main class="tw-main">
      <div id="twOnboard" hidden></div>
      ${tabs.map(([k]) => `<section class="pane" id="pane-${k}" role="tabpanel" hidden></section>`).join('')}
    </main>
  </div>`;
  const $ = s => root.querySelector(s);
  const ctx = {
    classId: () => (editId && S.classes[editId] ? editId : liveClassId()),
    setClassId: id => { editId = id; refresh(true); },
    patchSettings: fn => patchConfig(c => fn(c.settings)),
  };
  root.addEventListener('click', e => {
    const c = e.target.closest('[data-copy]'); if (c) copyLink(c, c.dataset.copy);
  });

  const panes = {};
  const mounts = {
    live: el => mountLive(el, { openPlanner: (cid, ds) => { show('planner'); if (cid) panes.planner?.openDay?.(cid, ds, 'notes'); else panes.planner?.show?.(); } }),
    planner: el => mountPlanner(el, ctx),
    seating: el => mountSeating(el, ctx),
    roster: el => mountRoster(el, ctx),
    schedule: el => mountSchedule(el, ctx),
    settings: el => mountSettings(el, ctx),
  };
  function show(k) {
    tab = k; try { localStorage.setItem('room239-tab', k); } catch (e) {}
    root.querySelectorAll('#twTabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === k));
    tabs.forEach(([t]) => { root.querySelector('#pane-' + t).hidden = t !== k; });
    const el = root.querySelector('#pane-' + k);
    if (!panes[k]) panes[k] = mounts[k](el) || {};
    panes[k].render?.();
    $('#twClass').hidden = k !== 'seating';
  }
  $('#twTabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) show(b.dataset.tab); });
  $('#twClass').addEventListener('change', e => ctx.setClassId(e.target.value));

  function onboarding() {
    const ob = $('#twOnboard');
    ob.hidden = false;
    if (ob.dataset.on) return; ob.dataset.on = '1';
    ob.innerHTML = `<div class="card onboard">
      <h2>Set up your classroom</h2>
      <p class="muted">Start with one class. You can add more classes, students and your bell schedule after.</p>
      <div class="grid2"><div class="fld"><label for="obTeacher">Your name, as students know you</label><input id="obTeacher" placeholder="e.g. Mr. Smith"></div>
      <div class="fld"><label for="obClass">First class</label><input id="obClass" value="A Block · 10th Grade ELA"></div></div>
      <label class="sw"><input type="checkbox" id="obRoom" checked><span>Start with the Room 239 layout (three rows of desk groups, door and teacher's desk)</span></label>
      <label class="sw"><input type="checkbox" id="obCal" checked><span>Use the 2026–27 A–G block rotation calendar</span></label>
      <button class="btn go big" id="obGo">Create my classroom</button>
    </div>`;
    ob.querySelector('#obGo').addEventListener('click', () => {
      const cfg = defaultConfig(); cfg.teacher = ob.querySelector('#obTeacher').value.trim();
      if (ob.querySelector('#obCal').checked) cfg.rotation = { name: CALENDAR_2026_27.name, days: CALENDAR_2026_27.days, off: CALENDAR_2026_27.off, slots: [], halfSlots: [] };
      const rid = uid('r');
      const rm = ob.querySelector('#obRoom').checked ? room239() : { name: 'My room', h: 62, items: [{ id: uid('i'), kind: 'board', x: 30, y: 0, w: 40, h: 3.5, rot: 0, label: 'Board' }] };
      setRoom(rid, rm);
      const cid = uid('c');
      setClass(cid, { name: ob.querySelector('#obClass').value.trim() || 'A Block', roomId: rid, students: [], seats: {}, locked: [], apart: [], called: [], banner: { text: '', on: false }, agenda: { title: 'Today', items: [], on: true } });
      setConfig(cfg);
      editId = cid; ob.hidden = true; show('roster');
    });
  }

  function refresh(force) {
    setStatus($('#twStatus'));
    $('#twTitle').textContent = S.config?.room || 'Classroom';
    $('#twSub').textContent = S.config?.teacher || '';
    if (S.ready && S.readOnly && S.empty) { $('#twOnboard').hidden = false; $('#twOnboard').innerHTML = '<div class="card"><p>You can view this page but not change it. Ask the owner for edit access.</p></div>'; return; }
    if (S.ready && S.empty) { tabs.forEach(([k]) => root.querySelector('#pane-' + k).hidden = true); $('#twTabs').hidden = true; onboarding(); return; }
    if (!S.config) return;
    $('#twTabs').hidden = false; $('#twOnboard').hidden = true;
    const opts = Object.entries(S.classes).sort((a, b) => (a[1].name || '').localeCompare(b[1].name || '')).map(([id, c]) => `<option value="${esc(id)}">${esc(c.name || 'Class')}</option>`).join('');
    const sel = $('#twClass'); if (sel.dataset.h !== opts) { sel.innerHTML = opts; sel.dataset.h = opts; }
    sel.value = ctx.classId() || '';
    if (!root.querySelector('#twTabs [aria-selected=true]')) show(tab);
    else if (force) panes[tab]?.render?.();
  }

  // clicker keys work here too (projector on the second screen, workspace on the laptop)
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.target.closest?.('input,textarea,select,[contenteditable],summary')) return;
    if (e.target.tagName === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;
    if (ctx.layoutActive?.()) return;
    if (!S.config) return;
    const act = keyAction(e);
    if (act) { e.preventDefault(); runKeyAction(act); }
  });

  onChange(() => refresh(false)); refresh();
}

// ---------- sign-in screen (GitHub Pages / Firebase version) ----------
const ERR = {
  'auth/invalid-credential': "That email and password don't match.", 'auth/wrong-password': "That email and password don't match.",
  'auth/user-not-found': "That email and password don't match.", 'auth/invalid-email': 'Check the email address.',
  'auth/too-many-requests': 'Too many tries. Wait a minute and try again.', 'auth/network-request-failed': "Can't reach the server. Check the internet connection.",
  'auth/user-disabled': 'This account is turned off.'
};
function loginGate() {
  let el = document.getElementById('login');
  const need = S.mode === 'firebase' && S.auth === 'needed';
  if (!need) { el?.remove(); return; }
  if (el) return;
  el = document.createElement('div'); el.id = 'login'; el.className = 'login';
  el.innerHTML = `<form class="card login-card" id="lgForm">
    <div class="brand">${LOGO}<div><b>Room 239 Classroom</b><small>Sign in to continue</small></div></div>
    <div class="fld"><label for="lgEmail">Email</label><input type="email" id="lgEmail" autocomplete="username" required></div>
    <div class="fld"><label for="lgPw">Password</label><input type="password" id="lgPw" autocomplete="current-password" required></div>
    <button class="btn go big" type="submit" id="lgGo">Sign in</button>
    <p class="lg-msg" id="lgMsg" role="status"></p>
    <button class="btn ghost small" type="button" id="lgReset">Forgot password?</button>
  </form>`;
  document.body.appendChild(el);
  const msg = m => { el.querySelector('#lgMsg').textContent = m; };
  el.querySelector('#lgForm').addEventListener('submit', async e => {
    e.preventDefault(); const go = el.querySelector('#lgGo'); go.disabled = true; msg('Signing in…');
    try { await signIn(el.querySelector('#lgEmail').value, el.querySelector('#lgPw').value); msg(''); }
    catch (err) { msg(ERR[err?.code] || err?.message || 'Sign-in failed.'); }
    go.disabled = false;
  });
  el.querySelector('#lgReset').addEventListener('click', async () => {
    const email = el.querySelector('#lgEmail').value.trim();
    if (!email) { msg('Type your email above first.'); return; }
    try { await resetPassword(email); msg('If that account exists, a reset link is on its way. Check spam too.'); }
    catch (err) { msg(ERR[err?.code] || 'Could not send the reset email.'); }
  });
  setTimeout(() => el.querySelector('#lgEmail')?.focus(), 50);
}
onChange(loginGate);

initMenus();
initFolds();
route();
boot();

// Always load the newest files after an update, and open without internet (see sw.js).
// Not inside the Claude artifact, which serves its own files.
if (!inClaude && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('Offline helper not installed', e));
}
