// Shared classroom actions used by the projector, the phone remote and the teacher workspace.
import { S, patchLive, patchClass } from './store.js';
import { fairPick, effectiveClassId, todayStr, timerValue, isSeat, makeGroups, groupLists } from './util.js';

export const settings = () => S.config?.settings || {};
export const liveClassId = () => effectiveClassId(S.config, S.live, S.classes);
export const liveClass = () => S.classes[liveClassId()] || null;
export const roomOf = cls => (cls && S.rooms[cls.roomId]) || Object.values(S.rooms)[0] || null;

export const absentToday = cls => (cls?.absent?.date === todayStr() ? cls.absent.ids || [] : []);

// Students who can be cold-called: seated at a desk in the room, not exempt, not absent today.
export function eligible(cls) {
  if (!cls) return [];
  const room = roomOf(cls);
  const deskIds = new Set((room?.items || []).filter(isSeat).map(d => d.id));
  const abs = absentToday(cls);
  const byId = Object.fromEntries((cls.students || []).map(s => [s.id, s]));
  return Object.entries(cls.seats || {})
    .filter(([d, sid]) => deskIds.has(d) && byId[sid] && !byId[sid].exempt && !abs.includes(sid))
    .map(([, sid]) => sid);
}

export function leftThisRound(cls) {
  const el = eligible(cls);
  const called = cls?.called || [];
  return { left: el.filter(id => !called.includes(id)).length, total: el.length };
}

export function rollingUntil() {
  const r = S.live.roll;
  return r ? r.at + r.len : 0;
}
export const isRolling = () => Date.now() < rollingUntil();

export function coldCall(exclude = []) {
  const cid = liveClassId(); const cls = S.classes[cid];
  if (!cls) return { error: 'No class selected' };
  if (isRolling()) return { error: 'busy' };
  const el = eligible(cls);
  if (!el.length) return { error: 'No one to call. Seat students in the seating chart first.' };
  const res = fairPick({ eligible: el, called: (cls.called || []).filter(id => !exclude.includes(id)), last: cls.lastCalled || [], k: 1, exclude });
  if (!res.ids.length) return { error: 'No one left to call' };
  patchClass(cid, c => { c.called = res.called; c.lastCalled = res.ids; });
  const st = settings();
  const len = Math.round((st.rollLen ?? 3.5) * 1000);
  patchLive(l => {
    l.roll = { seq: Date.now(), ids: res.ids, cls: cid, at: Date.now(), len, style: st.rollStyle || 'wheel', near: st.near !== false, reset: res.reset };
    l.spot = { ids: res.ids, cls: cid };
  });
  return { ids: res.ids, reset: res.reset };
}

export function pass() {
  const spot = S.live.spot; const cid = liveClassId();
  if (!spot?.ids?.length || isRolling() || spot.cls !== cid) return;
  const ids = spot.ids;
  patchClass(cid, c => { c.called = (c.called || []).filter(id => !ids.includes(id)); });
  // patchClass is optimistic, so coldCall sees the updated list right away
  return coldCall(ids);
}

export function clearSpot() {
  if (!S.live.spot && !S.live.roll) return;
  patchLive(l => { l.spot = null; l.roll = null; });
}

export function newRound(cid = liveClassId()) {
  patchClass(cid, c => { c.called = []; c.lastCalled = []; });
}

export function addTally(cid, sid, d = 1) {
  patchClass(cid, c => { const s = (c.students || []).find(x => x.id === sid); if (s) s.tally = Math.max(0, (s.tally || 0) + d); });
}

export function toggleAbsent(cid, sid) {
  patchClass(cid, c => {
    const t = todayStr();
    if (c.absent?.date !== t) c.absent = { date: t, ids: [] };
    c.absent.ids = c.absent.ids.includes(sid) ? c.absent.ids.filter(x => x !== sid) : c.absent.ids.concat(sid);
  });
}

// ---------- timer ----------
export function timerStartPause() {
  patchLive(l => {
    const t = l.timer; const now = Date.now();
    if (t.mode === 'up') {
      if (t.running) { t.base = (t.base || 0) + now - t.startedAt; t.running = false; }
      else { t.startedAt = now; t.running = true; }
    } else {
      if (t.running) { t.remaining = Math.max(0, t.endsAt - now); t.running = false; }
      else { const rem = (t.remaining ?? t.dur) > 0 ? (t.remaining ?? t.dur) : t.dur; t.endsAt = now + rem; t.running = true; }
    }
    l.widgets.timer = true;
  });
}
export function timerSet(ms) {
  patchLive(l => { l.timer = { ...l.timer, mode: 'down', dur: ms, remaining: ms, running: false, endsAt: 0 }; l.widgets.timer = true; });
}
export function timerAdd(ms) {
  patchLive(l => {
    const t = l.timer;
    if (t.mode === 'up') return;
    if (t.running) t.endsAt = Math.max(Date.now(), t.endsAt + ms);
    else t.remaining = Math.max(0, (t.remaining ?? t.dur) + ms);
    t.dur = Math.max(1000, (t.dur || 0) + ms);
  });
}
export function timerReset() {
  patchLive(l => { const t = l.timer; l.timer = { ...t, running: false, remaining: t.dur, endsAt: 0, base: 0, startedAt: 0 }; });
}
export function timerMode(mode) {
  patchLive(l => { const t = l.timer; l.timer = { ...t, mode, running: false, remaining: t.dur, endsAt: 0, base: 0, startedAt: 0 }; });
}
export const timerNow = () => timerValue(S.live.timer);

export function toggleBlack(on) { patchLive(l => { l.black = on ?? !l.black; }); }
// Random groups: everyone in the class who isn't absent today. Kept in live state so the projector sees them at once.
export function groupsFor(cls) { const g = S.live.groups; return g && g.cls === liveClassId() && cls && (g.list || []).length ? { ...g, list: groupLists(g) } : null; }
export function makeClassGroups(size) {
  const cid = liveClassId(), cls = S.classes[cid]; if (!cls) return;
  const abs = absentToday(cls);
  const ids = (cls.students || []).filter(s => !abs.includes(s.id)).map(s => s.id);
  patchLive(l => { l.groups = { cls: cid, size, list: makeGroups(ids, size).map(ids => ({ ids })), show: !!(l.groups?.show && l.groups.cls === cid), at: Date.now() }; });
}
export function showGroups(on) { patchLive(l => { if (l.groups) l.groups.show = on; }); }
export function clearGroups() { patchLive(l => { l.groups = null; }); }
export function setWidget(k, on) { patchLive(l => { l.widgets = { ...l.widgets, [k]: on }; }); }
export function setLiveClass(cid) { patchLive(l => { l.classId = cid; l.auto = false; l.spot = null; l.roll = null; }); }
export function setAuto(on) { patchLive(l => { l.auto = on; if (!on) l.classId = liveClassId(); }); }

// ---------- keyboard / clicker ----------
export function keyAction(e) {
  const keys = settings().keys || {};
  const k = e.key;
  for (const [act, list] of Object.entries(keys)) if ((list || []).includes(k)) return act;
  return null;
}

export function runKeyAction(act) {
  if (act === 'call') return coldCall();
  if (act === 'pass') return pass();
  if (act === 'clear') return clearSpot();
  if (act === 'timer') return timerStartPause();
  if (act === 'black') return toggleBlack();
}
