// Planner: a week of class periods (Mon–Fri) with a note box for each class meeting.
// Notes live on the class doc as class.plans[YYYY-MM-DD] = { text, done }. Teacher-only:
// never show them on the projector. The Live tab's Notes card edits the same note.
import { S, onChange, patchClass } from './store.js';
import { esc, todayStr, dayPlan, fmtClock, classColor, inkOn, planOf, mondayOf, addDays, fromDs } from './util.js';
import { icon } from './ui.js';

const md = (d, o = { month: 'short', day: 'numeric' }) => d.toLocaleDateString([], o);

// Save a note (text and/or done). Empty notes are removed so the class doc stays small.
export function savePlan(cid, ds, patch) {
  patchClass(cid, c => {
    const p = { ...planOf(c, ds), ...patch };
    c.plans = c.plans || {};
    if ((p.text || '').trim() || p.done) c.plans[ds] = { text: p.text || '', done: !!p.done };
    else delete c.plans[ds];
  });
}

// Typing saves after a short pause; leaving the box saves at once.
const timers = {};
export function savePlanSoon(cid, ds, text) { const k = cid + '|' + ds; clearTimeout(timers[k]); timers[k] = setTimeout(() => { delete timers[k]; savePlan(cid, ds, { text }); }, 600); }
export function savePlanNow(cid, ds, text) { const k = cid + '|' + ds; clearTimeout(timers[k]); delete timers[k]; savePlan(cid, ds, { text }); }

export function mountPlanner(root) {
  // On a weekend, open on the coming week.
  const homeWeek = () => { const d = new Date(); return mondayOf([0, 6].includes(d.getDay()) ? addDays(d, 2) : d); };
  let mon = homeWeek();
  let sel = -1; // the day shown on narrow screens

  root.innerHTML = `
  <div class="pl">
    <div class="pl-bar">
      <div class="pl-when">
        <h2 id="plTitle"></h2>
        <p class="muted small">Notes for each class meeting. Only you see them; they never go on the projector.</p>
      </div>
      <div class="pl-nav">
        <button class="btn icon" id="plPrev" aria-label="Previous week" title="Previous week">${icon('chevL')}</button>
        <button class="btn" id="plToday">Today</button>
        <button class="btn icon" id="plNext" aria-label="Next week" title="Next week">${icon('chevR')}</button>
        <span class="pl-pick"><button class="btn" id="plCal">${icon('calendar')}<span class="lbl">Pick a date</span></button><input type="date" id="plDate" tabindex="-1" aria-hidden="true"></span>
      </div>
    </div>
    <div class="seg pl-days" id="plDays" role="group" aria-label="Day"></div>
    <div class="card pl-grid" id="plGrid"></div>
  </div>`;
  const $ = s => root.querySelector(s);
  const grid = $('#plGrid');

  function week() {
    const today = todayStr();
    return [0, 1, 2, 3, 4].map(i => {
      const d = addDays(mon, i), ds = todayStr(d);
      return { i, d, ds, today: ds === today, plan: dayPlan(S.config, d, S.classes) };
    });
  }

  function render() {
    if (!S.config) return;
    const days = week();
    const fri = days[4].d, yr = new Date().getFullYear();
    const yrTx = mon.getFullYear() !== yr || fri.getFullYear() !== yr ? `, ${fri.getFullYear()}` : '';
    $('#plTitle').textContent = `${md(mon)} – ${mon.getMonth() === fri.getMonth() ? fri.getDate() : md(fri)}${yrTx}`;
    $('#plToday').disabled = +mon === +homeWeek();
    if (sel < 0 || sel > 4) sel = Math.max(0, days.findIndex(x => x.today));

    // rows: one per period position. Labels come from the bell times (or the first day that has that period).
    const rot = S.config.rotation;
    const rows = Math.max(1, ...days.map(x => x.plan.periods.length));
    const rowLabel = r => {
      const p = days.map(x => x.plan.periods[r]).find(Boolean);
      const slot = rot?.days ? rot.slots?.[r] : p;
      const name = rot?.days ? `Period ${r + 1}` : (p?.name || `Period ${r + 1}`);
      return `<div class="pl-rl" style="grid-row:${r + 2}"><b>${esc(name)}</b>${slot?.start ? `<span>${esc(fmtClock(slot.start))} – ${esc(fmtClock(slot.end))}</span>` : ''}</div>`;
    };

    const head = d => `<div class="pl-dh${d.today ? ' today' : ''}" data-d="${d.i}" style="grid-column:${d.i + 2}"><b>${esc(md(d.d, { weekday: 'short' }))}</b><span>${esc(md(d.d))}</span>${d.plan.kind === 'rotation' && d.plan.half ? '<em>Half day</em>' : ''}</div>`;
    const cell = (d, r) => {
      const place = `grid-column:${d.i + 2};grid-row:${r + 2}`;
      const pos = `data-d="${d.i}" style="${place}"`;
      const p = d.plan.periods[r];
      if (!p) return `<div class="pl-c none" ${pos}></div>`;
      if (p.block === 'H') return `<div class="pl-c quiet" ${pos}><span>Homeroom</span></div>`;
      const c = p.classId && S.classes[p.classId];
      const label = p.block ? `${p.block} Block` : p.name;
      if (!c) return `<div class="pl-c quiet" ${pos}><span>${esc(label)}</span><small>No class</small></div>`;
      const col = classColor(c), note = planOf(c, d.ds);
      const badge = p.block || (c.name || '?').trim().charAt(0).toUpperCase();
      return `<div class="pl-c${note.done ? ' done' : ''}" data-d="${d.i}" style="${place}${col ? `;--c:${col};--ci:${inkOn(col)}` : ''}" data-cid="${esc(p.classId)}" data-ds="${d.ds}">
        <div class="pl-ch"><i class="pl-badge">${esc(badge)}</i><b title="${esc(c.name)}">${esc((c.name || '').replace(/^\s*[A-G]\s*Block\s*[·:\-–—|]\s*/i, '') || c.name || label)}</b>
          <input type="checkbox" class="ck" data-done ${note.done ? 'checked' : ''} aria-label="Done: ${esc(c.name)}, ${esc(md(d.d, { weekday: 'long', month: 'long', day: 'numeric' }))}" title="Mark done"></div>
        <textarea data-note rows="3" placeholder="Plans for ${esc(label)}…" aria-label="Notes: ${esc(c.name)}, ${esc(md(d.d, { weekday: 'long', month: 'long', day: 'numeric' }))}">${esc(note.text)}</textarea></div>`;
    };
    const off = d => `<div class="pl-off" data-d="${d.i}" style="grid-column:${d.i + 2};grid-row:2 / span ${rows}"><span>${esc(d.plan.label || 'No school')}</span></div>`;

    const html = `<div class="pl-corner"></div>` + days.map(head).join('')
      + Array.from({ length: rows }, (_, r) => rowLabel(r)).join('')
      + days.map(d => d.plan.kind === 'off' ? off(d) : Array.from({ length: rows }, (_, r) => cell(d, r)).join('')).join('');
    // The layout and class names decide when to rebuild; note text is updated in place so typing isn't interrupted.
    const shape = html.replace(/<textarea[^>]*>[\s\S]*?<\/textarea>/g, '').replace(/ checked/g, '').replace(/ done"/g, '"');
    if (grid.dataset.shape !== shape) {
      const f = document.activeElement?.closest?.('.pl-c[data-cid]');
      const fk = f && grid.contains(f) ? [f.dataset.cid, f.dataset.ds] : null;
      grid.innerHTML = html; grid.dataset.shape = shape;
      grid.style.gridTemplateRows = `auto repeat(${rows}, minmax(132px, auto))`;
      if (fk) grid.querySelector(`.pl-c[data-cid="${CSS.escape(fk[0])}"][data-ds="${fk[1]}"] textarea`)?.focus();
    } else {
      grid.querySelectorAll('.pl-c[data-cid]').forEach(el => {
        const note = planOf(S.classes[el.dataset.cid], el.dataset.ds);
        const ta = el.querySelector('textarea'), ck = el.querySelector('[data-done]');
        if (ta !== document.activeElement && ta.value !== note.text) ta.value = note.text;
        ck.checked = note.done; el.classList.toggle('done', note.done);
      });
    }
    grid.querySelectorAll('[data-d]').forEach(el => el.classList.toggle('sel', +el.dataset.d === sel));

    const segHTML = days.map(d => `<button data-day="${d.i}" aria-pressed="${d.i === sel}">${esc(md(d.d, { weekday: 'short' }))} <span class="n">${d.d.getDate()}</span></button>`).join('');
    if ($('#plDays').dataset.h !== segHTML) { $('#plDays').innerHTML = segHTML; $('#plDays').dataset.h = segHTML; }
  }

  const go = d => { mon = mondayOf(d); sel = -1; render(); };
  $('#plPrev').addEventListener('click', () => go(addDays(mon, -7)));
  $('#plNext').addEventListener('click', () => go(addDays(mon, 7)));
  $('#plToday').addEventListener('click', () => go(homeWeek()));
  $('#plCal').addEventListener('click', () => {
    const inp = $('#plDate'); inp.value = todayStr(mon);
    try { inp.showPicker(); } catch (e) { inp.focus(); }
  });
  $('#plDate').addEventListener('change', e => {
    if (!e.target.value) return;
    const d = fromDs(e.target.value);
    mon = mondayOf(d); sel = (d.getDay() + 6) % 7; if (sel > 4) sel = 0; render();
  });
  $('#plDays').addEventListener('click', e => { const b = e.target.closest('[data-day]'); if (b) { sel = +b.dataset.day; render(); } });

  const at = el => { const c = el.closest('.pl-c[data-cid]'); return c && [c.dataset.cid, c.dataset.ds]; };
  grid.addEventListener('input', e => { if (e.target.matches('[data-note]')) { const [cid, ds] = at(e.target); savePlanSoon(cid, ds, e.target.value); } });
  grid.addEventListener('change', e => {
    const k = at(e.target); if (!k) return;
    if (e.target.matches('[data-note]')) savePlanNow(...k, e.target.value);
    if (e.target.matches('[data-done]')) savePlan(...k, { done: e.target.checked });
  });

  onChange(() => { if (!root.hidden) render(); });
  // Keep "today" right after midnight.
  setInterval(() => { if (!root.hidden && !root.contains(document.activeElement)) render(); }, 60000);
  return { render, show: d => go(d || homeWeek()) };
}
