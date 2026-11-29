// Data layer. Cloud mode uses the artifact's db (saved, synced) and room (instant pokes).
// Local mode (no Claude runtime, or offline at start) keeps everything in this browser and
// syncs open tabs on this device with BroadcastChannel.
import { clone, defaultLive, normLayout, layoutDoc, groupLists, nestedArrayAt } from './util.js';
import { FIREBASE_CONFIG } from './config.js';

const CACHE = 'room239-cache-v1';
const LOCAL = 'room239-local-v1';
const tabId = Math.random().toString(36).slice(2, 10);

export const S = {
  mode: 'loading',          // 'loading' | 'cloud' (Claude artifact) | 'firebase' | 'local'
  auth: 'none',             // firebase only: 'checking' | 'needed' | 'ok'
  email: '',
  ready: false,             // first real data has arrived
  empty: false,             // no config saved yet -> onboarding
  readOnly: false,
  stale: false,             // cloud unreachable for a while
  saving: 0,                // changes not yet confirmed by the server (cloud / firebase)
  savedAt: 0,               // when the server last confirmed a change
  saveFailed: false,        // the last change was refused for a reason other than being offline
  offline: typeof navigator !== 'undefined' && navigator.onLine === false,
  config: null, classes: {}, rooms: {}, live: defaultLive(),
};

const subs = new Set();
let timer = 0, wiping = false;
export function onChange(fn) { subs.add(fn); return () => subs.delete(fn); }
// Save status has its own channel so "Saving… / Saved" updates don't redraw every tab.
const statusSubs = new Set();
export function onStatus(fn) { statusSubs.add(fn); return () => statusSubs.delete(fn); }
function notifyStatus() { statusSubs.forEach(f => { try { f(S); } catch (e) { console.error(e); } }); }
if (typeof window !== 'undefined') {
  const net = () => { S.offline = navigator.onLine === false; notifyStatus(); if (!S.offline) [...pending.keys()].forEach(flush); };
  window.addEventListener('online', net); window.addEventListener('offline', net);
}
function notify() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = 0;
    if (!wiping && S.auth !== 'needed') { try { localStorage.setItem(CACHE, JSON.stringify({ config: S.config, classes: S.classes, rooms: S.rooms, live: S.live })); } catch (e) {} }
    subs.forEach(f => { try { f(S); } catch (e) { console.error(e); } });
  }, 0);
}

// ---------- event bus for momentary messages (same device + room) ----------
const busSubs = new Set();
export function onBus(fn) { busSubs.add(fn); return () => busSubs.delete(fn); }
let bc = null;
try { bc = new BroadcastChannel('room239'); } catch (e) {}

// ---------- apply incoming docs ----------
function applyDoc(path, data) {
  const [col, id] = path.split('/');
  if (pending.has(path) || inflight.has(path)) return; // our newer write is still on its way
  if (col === 'app' && id === 'config') { S.config = data || null; S.empty = !data; }
  else if (col === 'live' && id === 'state') {
    const d = data || defaultLive();
    if (!S.live || (d.rev || 0) >= (S.live.rev || 0)) S.live = { ...defaultLive(), ...d };
  }
  else if (col === 'classes') { if (data) S.classes = { ...S.classes, [id]: data }; else { const c = { ...S.classes }; delete c[id]; S.classes = c; } }
  else if (col === 'rooms') { if (data) S.rooms = { ...S.rooms, [id]: data }; else { const r = { ...S.rooms }; delete r[id]; S.rooms = r; } }
  notify();
}

// ---------- writes: one at a time per doc, coalesced ----------
const pending = new Map(); // path -> latest data (null = delete)
const inflight = new Set();
const remote = () => S.mode === 'cloud' || S.mode === 'firebase';
function countUnsaved() { S.saving = remote() ? new Set([...pending.keys(), ...inflight]).size : 0; notifyStatus(); }
let db = null, room = null, fb = null;

function localAll() { try { return JSON.parse(localStorage.getItem(LOCAL) || '{}'); } catch (e) { return {}; } }
function localWrite(path, data) {
  const all = localAll();
  if (data == null) delete all[path]; else all[path] = data;
  try { localStorage.setItem(LOCAL, JSON.stringify(all)); } catch (e) {}
  bc?.postMessage({ kind: 'doc', path, data, from: tabId });
}

async function flush(path) {
  if (inflight.has(path) || !pending.has(path)) return;
  inflight.add(path);
  const data = pending.get(path);
  pending.delete(path);
  let retryLater = false;
  try {
    if (S.mode === 'cloud' && db) {
      const ref = db.doc(path);
      if (data == null) await ref.delete(); else await ref.set(data);
      S.savedAt = Date.now(); S.saveFailed = false;
    } else if (S.mode === 'firebase' && fb) {
      const ref = fb.doc(fb.db, path);
      if (data == null) await fb.deleteDoc(ref); else await fb.setDoc(ref, data);
      S.savedAt = Date.now(); S.saveFailed = false;
    } else {
      localWrite(path, data);
    }
  } catch (e) {
    if ((e?.code === 'invalid_argument' && S.mode === 'cloud') || e?.code === 'permission-denied') { S.readOnly = true; notify(); }
    else if (e?.code === 'unavailable') { if (!pending.has(path)) pending.set(path, data); retryLater = true; setTimeout(() => flush(path), 800 + Math.random() * 800); }
    else S.saveFailed = true;
    console.warn('write failed', path, e?.code || e);
  } finally {
    inflight.delete(path);
    countUnsaved();
    if (pending.has(path) && !retryLater) flush(path);
  }
}

// Firestore refuses lists inside lists. The first versions of the tile layout and random groups
// were saved that way; browsers may still hold them, so convert them before sending.
function storable(path, d) {
  if (d == null) return d;
  if (path === 'app/config' && d.settings?.layout) d.settings.layout = layoutDoc(normLayout(d.settings.layout));
  if (path === 'live/state' && d.groups?.list) d.groups.list = groupLists(d.groups).map(ids => ({ ids }));
  const at = nestedArrayAt(d);
  if (at) console.error(`Can't save ${path}: a list inside a list at ${at}. Firestore refuses that.`);
  return d;
}

function write(path, data) {
  pending.set(path, data == null ? null : storable(path, clone(data)));
  countUnsaved();
  flush(path);
}

// ---------- public mutators (optimistic) ----------
export function setConfig(cfg) { S.config = cfg; S.empty = false; notify(); write('app/config', cfg); }
export function patchConfig(fn) { const c = clone(S.config); fn(c); setConfig(c); }

export function setClass(id, data) {
  if (data == null) { const c = { ...S.classes }; delete c[id]; S.classes = c; }
  else S.classes = { ...S.classes, [id]: data };
  notify(); write('classes/' + id, data);
}
export function patchClass(id, fn) { if (!S.classes[id]) return; const c = clone(S.classes[id]); fn(c); setClass(id, c); }

export function setRoom(id, data) {
  if (data == null) { const r = { ...S.rooms }; delete r[id]; S.rooms = r; }
  else S.rooms = { ...S.rooms, [id]: data };
  notify(); write('rooms/' + id, data);
}
export function patchRoom(id, fn) { if (!S.rooms[id]) return; const r = clone(S.rooms[id]); fn(r); setRoom(id, r); }

export function patchLive(fn) {
  const l = clone(S.live);
  fn(l);
  l.rev = Math.max(Date.now(), (S.live.rev || 0) + 1);
  S.live = l; notify();
  write('live/state', l);
  // Instant path to other open views: room (cloud) or BroadcastChannel (same device).
  const msg = { kind: 'live', data: l, from: tabId };
  bc?.postMessage(msg);
  if (room) { try { if (JSON.stringify(l).length < 3800) room.emit('live', l).catch(() => {}); } catch (e) {} }
}

// Replace everything (JSON import).
export function replaceAll(data) {
  Object.keys(S.classes).forEach(id => { if (!data.classes?.[id]) setClass(id, null); });
  Object.keys(S.rooms).forEach(id => { if (!data.rooms?.[id]) setRoom(id, null); });
  Object.entries(data.rooms || {}).forEach(([id, r]) => setRoom(id, r));
  Object.entries(data.classes || {}).forEach(([id, c]) => setClass(id, c));
  if (data.config) setConfig(data.config);
}

export const exportAll = () => ({ app: 'room239-classroom', version: 1, exportedAt: new Date().toISOString(), config: S.config, classes: S.classes, rooms: S.rooms });

// ---------- boot ----------
function loadCache() {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE) || 'null');
    if (c) { S.config = c.config; S.classes = c.classes || {}; S.rooms = c.rooms || {}; S.live = { ...defaultLive(), ...(c.live || {}) }; }
  } catch (e) {}
}

function startLocal() {
  S.mode = 'local';
  const all = localAll();
  S.classes = {}; S.rooms = {};
  Object.entries(all).forEach(([p, d]) => applyDoc(p, d));
  if (!all['app/config']) { S.config = null; S.empty = true; }
  S.ready = true; notify();
}

bc && (bc.onmessage = e => {
  const m = e.data; if (!m || m.from === tabId) return;
  if (m.kind === 'doc' && S.mode === 'local') applyDoc(m.path, m.data);
  if (m.kind === 'live') { if ((m.data.rev || 0) > (S.live.rev || 0)) { S.live = { ...defaultLive(), ...m.data }; notify(); } }
  if (m.kind === 'bus') busSubs.forEach(f => f(m.data));
});

export function sendBus(data) {
  bc?.postMessage({ kind: 'bus', data, from: tabId });
  if (room) room.emit('bus', data).catch(() => {});
}

const withTimeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);

export async function boot() {
  loadCache();
  notify();
  const use = window.claude?.use;
  if (typeof use !== 'function') { if (FIREBASE_CONFIG) bootFirebase(); else startLocal(); return; }
  let d = null;
  try { d = await withTimeout(window.claude.use('db'), 10000); } catch (e) { d = null; }
  if (!d) { startLocal(); return; }
  db = d; S.mode = 'cloud';
  try {
    const user = await withTimeout(window.claude.use('user'), 5000);
    if (user) {
      const can = await user.can?.('data.write').catch(() => null);
      if (can === false) S.readOnly = true;
    }
  } catch (e) {}

  let firstDone = { config: false, live: false, classes: false, rooms: false };
  const stale = setTimeout(() => { if (!S.ready) { S.stale = true; S.ready = !!S.config; notify(); } }, 10000);
  const done = (k, snap) => {
    if (snap?.metadata?.fromCache) return;
    firstDone[k] = true;
    if (Object.values(firstDone).every(Boolean)) { clearTimeout(stale); S.ready = true; S.stale = false; notify(); }
  };
  const fail = k => e => { console.warn('listen failed', k, e?.code); firstDone[k] = true; S.stale = true; notify(); };

  db.doc('app/config').onSnapshot(s => { applyDoc('app/config', s.exists ? s.data() : null); done('config', s); }, fail('config'));
  db.doc('live/state').onSnapshot(s => { if (s.exists) applyDoc('live/state', s.data()); done('live', s); }, fail('live'));
  const fresh = { classes: null, rooms: null };
  ['classes', 'rooms'].forEach(col => {
    db.collection(col).onSnapshot(snap => {
      const map = {};
      snap.docs.forEach(doc => { if (doc.exists) map[doc.id] = doc.data(); });
      // keep our own queued writes
      Object.keys(S[col]).forEach(id => { const p = col + '/' + id; if (pending.has(p) || inflight.has(p)) { if (S[col][id]) map[id] = S[col][id]; else delete map[id]; } });
      S[col] = map; notify();
      done(col, snap);
    }, fail(col));
  });

  try {
    room = await withTimeout(window.claude.use('room'), 8000);
    if (room) {
      room.on('live', m => {
        if (m.sameTab || !m.data) return;
        if ((m.data.rev || 0) > (S.live.rev || 0)) { S.live = { ...defaultLive(), ...m.data }; notify(); }
      }, () => {});
      room.on('bus', m => { if (!m.sameTab && m.data) busSubs.forEach(f => f(m.data)); }, () => {});
    }
  } catch (e) { room = null; }
}

export async function getDownloads() {
  try { return typeof window.claude?.use === 'function' ? await withTimeout(window.claude.use('downloads'), 4000) : null; } catch (e) { return null; }
}

// ---------- Firebase (GitHub Pages version) ----------
const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
async function bootFirebase() {
  S.mode = 'firebase'; S.auth = 'checking'; notify();
  try {
    const [app, auth, fs] = await Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')]);
    const fapp = app.initializeApp(FIREBASE_CONFIG);
    let fdb;
    try { fdb = fs.initializeFirestore(fapp, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) }); }
    catch (e) { fdb = fs.getFirestore(fapp); }
    const fauth = auth.getAuth(fapp);
    fb = { db: fdb, auth: fauth, doc: fs.doc, setDoc: fs.setDoc, deleteDoc: fs.deleteDoc, fs, authLib: auth };
    let listening = [];
    auth.onAuthStateChanged(fauth, user => {
      if (!user) {
        listening.forEach(u => u()); listening = [];
        // signed out: forget class data held in this browser
        try { localStorage.removeItem(CACHE); } catch (e) {}
        S.config = null; S.classes = {}; S.rooms = {}; S.live = defaultLive();
        S.auth = 'needed'; S.email = ''; S.ready = false; notify(); return;
      }
      S.auth = 'ok'; S.email = user.email || ''; notify();
      if (listening.length) return;
      listening = listenFirebase(fs, fdb);
    });
  } catch (e) {
    console.warn('Firebase failed to load', e);
    S.stale = true; S.auth = 'ok';
    startLocal(); // keep working on this device
  }
}

function listenFirebase(fs, fdb) {
  const firstDone = { config: false, live: false, classes: false, rooms: false };
  const stale = setTimeout(() => { if (!S.ready) { S.stale = true; S.ready = !!S.config; notify(); } }, 10000);
  const done = (k, snap) => {
    if (snap?.metadata?.fromCache) return;
    firstDone[k] = true;
    if (Object.values(firstDone).every(Boolean)) { clearTimeout(stale); S.ready = true; S.stale = false; notify(); }
  };
  const fail = k => e => { console.warn('listen failed', k, e?.code); if (e?.code === 'permission-denied') S.readOnly = true; firstDone[k] = true; S.stale = true; notify(); };
  const opts = { includeMetadataChanges: true };
  const subs = [
    fs.onSnapshot(fs.doc(fdb, 'app/config'), opts, s => { applyDoc('app/config', s.exists() ? s.data() : null); done('config', s); }, fail('config')),
    fs.onSnapshot(fs.doc(fdb, 'live/state'), opts, s => { if (s.exists()) applyDoc('live/state', s.data()); done('live', s); }, fail('live')),
  ];
  ['classes', 'rooms'].forEach(col => {
    subs.push(fs.onSnapshot(fs.collection(fdb, col), opts, snap => {
      const map = {};
      snap.docs.forEach(d => { map[d.id] = d.data(); });
      Object.keys(S[col]).forEach(id => { const p = col + '/' + id; if (pending.has(p) || inflight.has(p)) { if (S[col][id]) map[id] = S[col][id]; else delete map[id]; } });
      S[col] = map; notify();
      done(col, snap);
    }, fail(col)));
  });
  return subs;
}

export async function signIn(email, password) {
  if (!fb) throw new Error('Not ready yet. Try again in a moment.');
  await fb.authLib.signInWithEmailAndPassword(fb.auth, email.trim(), password);
}
export async function resetPassword(email) {
  if (!fb) throw new Error('Not ready yet.');
  await fb.authLib.sendPasswordResetEmail(fb.auth, email.trim());
}
export async function changePassword(pw) {
  if (!fb?.auth.currentUser) throw new Error('Not signed in.');
  await fb.authLib.updatePassword(fb.auth.currentUser, pw);
}
export async function signOutAll() {
  wiping = true;
  try { localStorage.removeItem(CACHE); } catch (e) {}
  if (fb) {
    try { await fb.authLib.signOut(fb.auth); } catch (e) {}
    try { await fb.fs.terminate(fb.db); await fb.fs.clearIndexedDbPersistence(fb.db); } catch (e) {}
  }
  location.reload();
}
