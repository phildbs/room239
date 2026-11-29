// Pure helpers: no DOM, no storage. Safe to unit-test in Node.

export const uid = (p = '') => p + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const clone = o => (o == null ? o : JSON.parse(JSON.stringify(o)));

export const todayStr = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const toMin = hhmm => {
  const [h, m] = String(hhmm || '0:0').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

export function fmtClock(hhmm) {
  const t = toMin(hhmm);
  let h = Math.floor(t / 60), m = t % 60;
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${String(m).padStart(2, '0')} ${ap}`;
}

export function fmtDur(ms) {
  const neg = ms < 0; ms = Math.abs(ms);
  const s = Math.round(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const body = h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
  return (neg ? '-' : '') + body;
}

// Inline formatting for agenda/banner text: **bold**, *italic*, __underline__. Escapes first.
export function mdInline(s) {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/__(.+?)__/g, '<u>$1</u>')
    .replace(/(^|[^*])\*(?!\s)([^*]+?)\*/g, '$1<i>$2</i>');
}

// ---------- names ----------
// mode: 'first' | 'nick' | 'initial'  (projector privacy). Teacher views use fullName.
export function displayNames(students, mode = 'nick') {
  const base = s => {
    if (mode === 'nick') return (s.nick || s.first || '').trim();
    if (mode === 'initial') return `${(s.nick || s.first || '').trim()} ${(s.last || '').trim().charAt(0)}${s.last ? '.' : ''}`.trim();
    return (s.first || s.nick || '').trim();
  };
  const out = {}, count = {};
  students.forEach(s => { const b = base(s).toLowerCase(); count[b] = (count[b] || 0) + 1; });
  students.forEach(s => {
    let n = base(s) || '?';
    if (mode !== 'initial' && count[n.toLowerCase()] > 1 && s.last) n += ` ${s.last.trim().charAt(0)}.`;
    out[s.id] = n;
  });
  return out;
}
export const fullName = s => [s.first, s.last].filter(Boolean).join(' ') || s.nick || '?';
export const shortName = s => `${s.first || s.nick || '?'}${s.last ? ' ' + s.last.charAt(0) + '.' : ''}`;

// A keyboard key as people say it ("Page Down", "→").
export const keyName = k => ({ ' ': 'Space', ArrowRight: '→', ArrowLeft: '←', ArrowUp: '↑', ArrowDown: '↓', Escape: 'Esc', PageDown: 'Page Down', PageUp: 'Page Up', '.': 'Period (.)' }[k] || (k.length === 1 ? k.toUpperCase() : k));

// Parse a pasted roster: one student per line. "First Last", "Last, First", tabs from spreadsheets.
export function parseRoster(text) {
  // One student per line. Columns (tabs from a spreadsheet, or commas): Last, First, Goes by, Notes.
  // Goes by and Notes are optional; anything after the third comma stays in Notes. "First Last" also works.
  const clean = v => (v || '').trim().replace(/\s+/g, ' ');
  return String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(line => {
    let first = '', last = '', nick = '', note = '';
    const tabs = line.split('\t');
    while (tabs.length && !tabs[0].trim()) tabs.shift(); // skip blank leading columns
    if (tabs.length >= 2) {
      [last, first, nick, ...note] = tabs; note = note.filter(c => c.trim()).join(' ');
    } else if (line.includes(',')) {
      [last, first, nick, ...note] = line.split(','); note = note.join(',');
    } else {
      const parts = line.split(/\s+/);
      first = parts.shift();
      last = parts.join(' ');
    }
    return { first: clean(first), last: clean(last), nick: clean(nick), note: clean(note) };
  }).filter(s => s.first || s.last);
}

// ---------- schedule ----------
export function scheduleFor(config, date = new Date()) {
  if (!config) return { schedule: null, exception: null };
  const ds = todayStr(date);
  const exception = (config.exceptions || []).find(e => e.date === ds) || null;
  const scheds = config.schedules || [];
  if (exception) {
    return { schedule: exception.scheduleId === 'none' ? null : scheds.find(s => s.id === exception.scheduleId) || null, exception };
  }
  const sid = (config.weekdays || {})[date.getDay()];
  return { schedule: sid && sid !== 'none' ? scheds.find(s => s.id === sid) || null : null, exception: null };
}

// Which class a block letter belongs to: a class's own "block" setting, or the letter its name starts with ("A Block…").
export const blockOf = c => String(c?.block || (/^\s*([A-G])(\s|$|\b)/i.exec(c?.name || '') || [])[1] || '').toUpperCase();
// Class colours. Each class can pick one (c.color); '' means none. Without a pick, the block letter decides.
export const CLASS_COLORS = [
  ['#2b9aa8', 'Teal'], ['#c9dc2c', 'Lime'], ['#f2c230', 'Yellow'], ['#f08a24', 'Orange'], ['#e0413a', 'Red'], ['#ec2f93', 'Pink'],
  ['#9b4fa8', 'Purple'], ['#2f6fd6', 'Blue'], ['#22a34a', 'Green'], ['#6b4f3a', 'Brown'], ['#5b6470', 'Grey'], ['#16181b', 'Black'],
];
const BLOCK_COLOR = { A: '#2b9aa8', B: '#c9dc2c', C: '#2f6fd6', D: '#ec2f93', E: '#22a34a', F: '#f08a24', G: '#9b4fa8' };
export const classColor = c => (c?.color !== undefined ? c.color : BLOCK_COLOR[blockOf(c)]) || '';
// Text colour that reads on top of a hex colour, and its brightness (0 dark … 1 light).
export const lum = hex => { const n = parseInt(String(hex).slice(1), 16); if (isNaN(n)) return 0.5; const ch = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * ch(n >> 16 & 255) + .7152 * ch(n >> 8 & 255) + .0722 * ch(n & 255); };
export const inkOn = hex => lum(hex) > .3 ? '#111214' : '#ffffff';
export const classForBlock = (classes, L) => Object.keys(classes || {}).find(id => blockOf(classes[id]) === L) || '';

// The plan for one day: block rotation (if a rotation calendar is loaded) or a fixed bell schedule.
export function dayPlan(config, date = new Date(), classes = {}) {
  const ds = todayStr(date);
  const exception = (config?.exceptions || []).find(e => e.date === ds) || null;
  const rot = config?.rotation;
  if (rot?.days) {
    if (exception?.scheduleId === 'none') return { kind: 'off', label: exception.note || 'No school', exception, periods: [] };
    const order = rot.days[ds];
    if (!order) return { kind: 'off', label: rot.off?.[ds] || ([0, 6].includes(date.getDay()) ? 'Weekend' : 'No school'), exception, periods: [] };
    const half = order.length < 6;
    const slots = half && (rot.halfSlots || []).some(x => x?.start) ? rot.halfSlots : (rot.slots || []);
    const periods = order.split('').map((L, i) => ({
      id: 'p' + (i + 1), n: i + 1, block: L, name: L === 'H' ? 'Homeroom' : `Period ${i + 1} · ${L} Block`,
      start: slots[i]?.start || '', end: slots[i]?.end || '', classId: L === 'H' ? '' : classForBlock(classes, L)
    }));
    return { kind: 'rotation', order, half, periods, exception };
  }
  const { schedule } = scheduleFor(config, date);
  if (!schedule) return { kind: 'off', label: exception?.note || 'No school', exception, periods: [] };
  return { kind: 'fixed', schedule, exception, periods: [...(schedule.periods || [])].sort((a, b) => toMin(a.start) - toMin(b.start)) };
}

export function detectPeriod(config, date = new Date(), classes = {}) {
  const plan = dayPlan(config, date, classes);
  const m = date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
  const timed = plan.periods.filter(p => p.start && p.end);
  return {
    ...plan, schedule: plan.kind === 'off' ? null : (plan.schedule || true),
    now: timed.find(p => toMin(p.start) <= m && m < toMin(p.end)) || null,
    next: timed.find(p => toMin(p.start) > m) || null,
  };
}

// Which class should the projector show? Auto mode follows the schedule when a class period is on.
export function effectiveClassId(config, live, classes, date = new Date()) {
  const ids = Object.keys(classes || {});
  if (live?.auto) {
    const { now } = detectPeriod(config, date, classes);
    if (now?.classId && classes[now.classId]) return now.classId;
  }
  if (live?.classId && classes[live.classId]) return live.classId;
  return ids.sort((a, b) => (classes[a].name || '').localeCompare(classes[b].name || ''))[0] || null;
}

// ---------- fair cold call ----------
// Everyone eligible is called once before anyone repeats. Returns the picks and the new called list.
export function fairPick({ eligible, called = [], last = [], k = 1, exclude = [], rand = Math.random }) {
  const el = [...new Set(eligible)];
  if (!el.length) return { ids: [], called, reset: false };
  const out = [], fresh = [];
  let reset = false;
  let pool = el.filter(id => !called.includes(id) && !exclude.includes(id));
  const take = isFresh => {
    const i = Math.floor(rand() * pool.length);
    const id = pool.splice(i, 1)[0];
    out.push(id); if (isFresh) fresh.push(id);
  };
  while (out.length < k && pool.length) take(false);
  if (out.length < k) {
    reset = true;
    const base = el.filter(id => !out.includes(id));
    pool = base.filter(id => !exclude.includes(id) && !last.includes(id));
    if (!pool.length) pool = base.filter(id => !exclude.includes(id));
    if (!pool.length) pool = base.slice();
    while (out.length < k && pool.length) take(true);
  }
  const keep = called.filter(id => el.includes(id));
  const newCalled = reset ? fresh : keep.concat(out);
  return { ids: out, called: newCalled, reset };
}

// ---------- room geometry ----------
export const center = it => ({ x: it.x + it.w / 2, y: it.y + it.h / 2 });
export const isSeat = it => it.kind === 'desk';

export function deskSize(items) {
  const ds = items.filter(isSeat);
  if (!ds.length) return 10;
  return ds.reduce((a, d) => a + (d.w + d.h) / 2, 0) / ds.length;
}

// Order seats front-to-back by distance from the board (or top edge if there is no board).
export function frontRank(items) {
  const board = items.find(i => i.kind === 'board');
  const seats = items.filter(isSeat);
  const score = d => {
    const c = center(d);
    if (!board) return c.y;
    const b = center(board);
    return Math.hypot(c.x - b.x, (c.y - b.y) * 1.4);
  };
  return seats.map(d => ({ id: d.id, s: score(d) })).sort((a, b) => a.s - b.s).map(o => o.id);
}

// Serpentine order through the seats (rows by y), for the "around the room" roll.
export function serpentine(items, ids) {
  const seats = items.filter(i => ids.includes(i.id)).map(d => ({ id: d.id, ...center(d) })).sort((a, b) => a.y - b.y);
  const bands = [];
  const tol = deskSize(items) * 0.5;
  seats.forEach(s => {
    const b = bands.find(b => Math.abs(b.y - s.y) < tol);
    if (b) b.list.push(s); else bands.push({ y: s.y, list: [s] });
  });
  return bands.flatMap((b, i) => { const l = b.list.sort((p, q) => p.x - q.x); return i % 2 ? l.reverse() : l; }).map(s => s.id);
}

// ---------- smart shuffle ----------
// Keeps locked seats, puts front-row students near the board, keeps "do not sit together" pairs apart.
export function smartShuffle({ items, seats = {}, locked = [], students, front = [], apart = [], spread = 2.2, tries = 250, rand = Math.random }) {
  const desks = items.filter(isSeat);
  const deskIds = desks.map(d => d.id);
  const lockedSet = new Set(locked.filter(id => deskIds.includes(id)));
  const keep = {};
  lockedSet.forEach(d => { if (seats[d] && students.includes(seats[d])) keep[d] = seats[d]; });
  const keptStudents = new Set(Object.values(keep));
  const toPlace = students.filter(s => !keptStudents.has(s));
  const skip = new Set(desks.filter(d => d.skip).map(d => d.id));
  const rank = frontRank(items).filter(id => !lockedSet.has(id) && !skip.has(id));
  const free = rank.slice();
  const pos = {}; desks.forEach(d => pos[d.id] = center(d));
  const lim = deskSize(items) * spread;
  const near = (a, b) => Math.hypot(pos[a].x - pos[b].x, pos[a].y - pos[b].y) < lim;
  // pairs may be {a, b} objects (stored form) or [a, b] arrays
  const pairs = apart.map(p => (Array.isArray(p) ? p : [p.a, p.b])).filter(([a, b]) => a !== b && students.includes(a) && students.includes(b));
  const frontSet = new Set(front.filter(s => toPlace.includes(s)));

  const shuffle = arr => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
  const evaluate = asg => {
    const where = {}; Object.entries(asg).forEach(([d, s]) => { if (s) where[s] = d; });
    let v = 0; const bad = [];
    pairs.forEach(([a, b]) => { if (where[a] && where[b] && near(where[a], where[b])) { v++; bad.push([a, b]); } });
    let fp = 0; frontSet.forEach(s => { if (where[s]) fp += rank.indexOf(where[s]); });
    return { v, fp, bad, where };
  };

  let best = null;
  for (let t = 0; t < tries; t++) {
    const asg = { ...keep };
    const fr = shuffle([...frontSet]);
    const others = shuffle(toPlace.filter(s => !frontSet.has(s)));
    const freeLeft = free.slice();
    // front-row students: draw from the best few front desks
    fr.forEach(s => {
      if (!freeLeft.length) return;
      const span = Math.min(freeLeft.length, fr.length + 2);
      const i = Math.floor(rand() * span);
      asg[freeLeft.splice(i, 1)[0]] = s;
    });
    const rest = shuffle(freeLeft);
    others.forEach(s => { if (rest.length) asg[rest.pop()] = s; });
    // repair separation violations by swapping with non-front students
    let ev = evaluate(asg);
    for (let it = 0; it < 120 && ev.v; it++) {
      const [a, b] = ev.bad[Math.floor(rand() * ev.bad.length)];
      const mover = frontSet.has(a) && !frontSet.has(b) ? b : (frontSet.has(b) && !frontSet.has(a) ? a : (rand() < .5 ? a : b));
      const md = ev.where[mover];
      if (lockedSet.has(md)) continue;
      const cands = free.filter(d => d !== md && !frontSet.has(asg[d]));
      if (!cands.length) break;
      const od = cands[Math.floor(rand() * cands.length)];
      const other = asg[od];
      asg[od] = mover; if (other) asg[md] = other; else delete asg[md];
      const nev = evaluate(asg);
      if (nev.v <= ev.v) ev = nev;
      else { asg[md] = mover; if (other) asg[od] = other; else delete asg[od]; }
    }
    const score = ev.v * 1e6 + ev.fp;
    if (!best || score < best.score) best = { asg: { ...asg }, score, v: ev.v };
    if (best.v === 0 && !frontSet.size) break;
  }
  const placed = new Set(Object.values(best.asg));
  return { seats: best.asg, violations: best.v, unseated: students.filter(s => !placed.has(s)) };
}

// ---------- default data (structure only, no student data) ----------
export function room239() {
  const W = 9.6, G = 0.5, GX = [1.5, 35.1, 68.7], RY = [9, 23, 37];
  const items = [{ id: 'board', kind: 'board', x: 22, y: 0, w: 56, h: 3.5, rot: 0, label: 'Board' }];
  let n = 1;
  RY.forEach(y => GX.forEach(gx => { for (let i = 0; i < 3; i++) items.push({ id: 'd' + n, kind: 'desk', x: gx + i * (W + G), y, w: W, h: 10, rot: 0, label: String(n++), skip: i === 1 }); }));
  items.push({ id: 'd' + n, kind: 'desk', x: 68.7, y: 49, w: W, h: 10, rot: 0, label: String(n++), skip: true });
  items.push({ id: 'door', kind: 'door', x: 1.5, y: 51, w: 11, h: 8, rot: 0, label: 'Door' });
  items.push({ id: 'tdesk', kind: 'tdesk', x: 80, y: 50, w: 18.5, h: 9, rot: 0, label: "Teacher's desk" });
  return { name: 'Room 239', h: 62, items };
}

export function defaultConfig() {
  const sid = 'regular';
  return {
    teacher: '', room: 'Room 239',
    schedules: [{ id: sid, name: 'Regular day', periods: [] }],
    weekdays: { 0: 'none', 1: sid, 2: sid, 3: sid, 4: sid, 5: sid, 6: 'none' },
    exceptions: [],
    settings: {
      theme: 'chalk', names: 'nick', fair: true, pass: true, near: true, rollLen: 3.5, rollStyle: 'wheel', timerSound: true, spread: 2.2,
      keys: { call: ['PageDown', 'ArrowRight', ' ', 'Enter'], pass: ['PageUp', 'ArrowLeft'], clear: ['Escape'], timer: ['t', 'F5'], black: ['b', '.'] }
    }
  };
}

export function defaultLive() {
  return {
    rev: 0, auto: true, classId: null, black: false,
    widgets: { chart: true, banner: true, agenda: true, timer: true },
    timer: { mode: 'down', running: false, dur: 300000, endsAt: 0, remaining: 300000, startedAt: 0, base: 0 },
    roll: null, spot: null
  };
}

export function timerValue(t, now = Date.now()) {
  if (!t) return 0;
  if (t.mode === 'up') return (t.base || 0) + (t.running ? now - t.startedAt : 0);
  return t.running ? t.endsAt - now : (t.remaining ?? t.dur);
}

// ---------- planner: teacher notes per class per day (class.plans[YYYY-MM-DD] = { text, done }) ----------
// Teacher-only. Never show these on the projector.
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const fromDs = ds => new Date(ds + 'T12:00');
export function mondayOf(d = new Date()) { const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
export const planOf = (cls, ds) => cls?.plans?.[ds] || { text: '', done: false };
export const meetsOn = (config, classes, cid, date) => dayPlan(config, date, classes).periods.some(p => p.classId === cid);
// The day a class's notes are about: today if it meets today, else its next meeting (within ~2 months), else today.
export function noteDay(config, classes, cid, date = new Date()) {
  for (let i = 0; i < 60; i++) { const d = addDays(date, i); if (meetsOn(config, classes, cid, d)) return todayStr(d); }
  return todayStr(date);
}
// The most recent earlier day that has something written for this class.
export function lastNote(cls, beforeDs) {
  const ds = Object.keys(cls?.plans || {}).filter(d => d < beforeDs && (cls.plans[d].text || '').trim()).sort().pop();
  return ds ? { ds, ...cls.plans[ds] } : null;
}

// ---------- agendas planned ahead ----------
// A planned agenda lives with that day's notes: class.plans[YYYY-MM-DD].agenda = { title, items }.
// class.agenda is what the projector shows. On the day, a planned agenda takes over until it is edited;
// class.agenda.day records which day class.agenda holds. Edits made on the day are kept in that day's plan too.
export function agendaFor(cls, ds = todayStr()) {
  const cur = cls?.agenda || { title: 'Today', items: [], on: true };
  const planned = cls?.plans?.[ds]?.agenda;
  if (planned && cur.day !== ds) return { ...cur, title: planned.title || cur.title || 'Today', items: planned.items || [], day: ds };
  return cur;
}
// The agenda for any day: today's is the live one, other days come from the plan.
export const dayAgenda = (cls, ds) => ds === todayStr() ? agendaFor(cls, ds) : (cls?.plans?.[ds]?.agenda || { title: '', items: [] });
// Keep a day's plan only while it holds something.
export function tidyPlan(c, ds) {
  const p = c.plans?.[ds]; if (!p) return;
  const hasAg = (p.agenda?.items || []).length > 0;
  if (!hasAg) delete p.agenda;
  if (!(p.text || '').trim() && !p.done && !hasAg) delete c.plans[ds];
}
// Change a class's agenda for a day (on a copy of the class doc).
export function editAgenda(c, ds, fn) {
  const a = clone(dayAgenda(c, ds)); a.items = a.items || [];
  fn(a);
  if (ds === todayStr()) c.agenda = { title: a.title || '', items: a.items, on: c.agenda?.on ?? true, day: ds };
  c.plans = c.plans || {};
  const p = c.plans[ds] = { text: '', done: false, ...(c.plans[ds] || {}) };
  p.agenda = { title: a.title || '', items: a.items };
  tidyPlan(c, ds);
}
// "One item per line, - for a sub-item" text <-> agenda items. Keeps ids and ticks of lines that didn't change.
export const agendaToText = items => (items || []).map(i => (i.indent ? '- ' : '') + i.text).join('\n');
export function textToAgenda(text, old = []) {
  const pool = [...(old || [])];
  return String(text || '').split('\n').map(l => l.replace(/\s+$/, '')).filter(l => l.trim()).map(l => {
    const indent = /^\s*[-–•]\s*/.test(l) || /^\s+\S/.test(l);
    const t = l.replace(/^\s*[-–•]?\s*/, '');
    const i = pool.findIndex(x => x.text === t && !!x.indent === indent);
    const prev = i >= 0 ? pool.splice(i, 1)[0] : null;
    return { id: prev?.id || uid('a'), text: t, done: !!prev?.done, ...(indent ? { indent: true } : {}) };
  });
}

// ---------- Live tab layout (same on every device; saved in settings.layout) ----------
export const TILES = {
  call: 'Cold call', timer: 'Timer', notes: 'Notes', screen: 'On the projector',
  att: 'Attendance', groups: 'Random groups', peek: 'Agenda · next item',
};
export const DEFAULT_LAYOUT = { desk: [['call', 'timer', 'notes'], ['screen', 'att', 'groups']], phone: ['call', 'timer', 'peek', 'notes', 'att'] };
// Firestore refuses lists inside lists, so the saved layout names its two columns:
// { desk: { left: [...], right: [...] }, phone: [...] }. In the app, desk is [left, right].
// The first version saved desk as [[...], [...]], which reads fine here but can't be saved.
export const layoutDoc = l => ({ desk: { left: l.desk[0] || [], right: l.desk[1] || [] }, phone: l.phone || [] });
// Drop unknown or repeated tiles so a bad save can't break the page.
export function normLayout(l) {
  const seen = new Set(), ok = id => TILES[id] && !seen.has(id) && seen.add(id);
  const d = l?.desk, cols = Array.isArray(d) && d.length === 2 ? d : d && typeof d === 'object' && !Array.isArray(d) ? [d.left, d.right] : null;
  const desk = cols ? cols.map(c => (Array.isArray(c) ? c : []).filter(ok)) : clone(DEFAULT_LAYOUT.desk).map(c => c.filter(ok));
  seen.clear();
  const phone = (Array.isArray(l?.phone) ? l.phone : DEFAULT_LAYOUT.phone).filter(ok);
  return { desk, phone };
}

// ---------- random groups ----------
// Saved as list: [{ ids: [...] }, ...] (Firestore refuses lists inside lists). Reads the old [[...]] shape too.
export const groupLists = g => (g?.list || []).map(x => (Array.isArray(x) ? x : x?.ids || []));

// Firestore refuses a list directly inside a list. Returns where one is, or '' if none.
export function nestedArrayAt(v, path = '') {
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) {
      if (Array.isArray(v[i])) return `${path}[${i}]`;
      const f = nestedArrayAt(v[i], `${path}[${i}]`); if (f) return f;
    }
  } else if (v && typeof v === 'object') {
    for (const k of Object.keys(v)) { const f = nestedArrayAt(v[k], path ? `${path}.${k}` : k); if (f) return f; }
  }
  return '';
}
// Groups of at least `size` (extras join existing groups), dealt from a shuffled list.
export function makeGroups(ids, size = 3, rand = Math.random) {
  const a = [...ids];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  const k = Math.max(1, Math.floor(a.length / Math.max(1, size)));
  const out = Array.from({ length: Math.min(k, a.length) }, () => []);
  a.forEach((id, i) => out[i % out.length].push(id));
  return out;
}

// ---------- projector looks that follow the class colour ----------
// 'cbold' (dark, high contrast) and 'clight' take their colours from the class on the projector.
// CSS mixes the page from --cc; the highlight is adjusted here so it stays visible on each look.
export function mixHex(a, b, t) {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const x = p(a), y = p(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
export function classLookVars(col) {
  const cc = /^#[0-9a-f]{6}$/i.test(col || '') ? col : '#1f5c47';
  let bright = cc, t = 0; while (lum(bright) < .16 && t < 1) { t += .1; bright = mixHex(cc, '#ffffff', t); } // on the dark look
  let deep = cc; t = 0; while (lum(deep) > .2 && t < 1) { t += .1; deep = mixHex(cc, '#000000', t); }      // on the light look
  return { '--cc': cc, '--ccBright': bright, '--ccBrightInk': inkOn(bright), '--ccDeep': deep, '--ccDeepInk': inkOn(deep) };
}
export const setClassLook = (el, col) => Object.entries(classLookVars(col)).forEach(([k, v]) => el.style.setProperty(k, v));
