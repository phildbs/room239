// Planner: a week of class periods (Mon–Fri) with a note box for each class meeting.
// Notes live on the class doc as class.plans[YYYY-MM-DD] = { text, done }. Teacher-only:
// never show them on the projector. The Live tab's Notes card edits the same note.
import { S, onChange, patchClass } from './store.js';
import { esc, uid, todayStr, dayPlan, fmtClock, classColor, inkOn, planOf, mondayOf, addDays, fromDs, tidyPlan, dayAgenda, editAgenda, agendaToText, textToAgenda } from './util.js';
import { icon, confirmTap, flashLabel } from './ui.js';

const md = (d, o = { month: 'short', day: 'numeric' }) => d.toLocaleDateString([], o);
const longDate = ds => fromDs(ds).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
const shortDate = ds => fromDs(ds).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
// "A Block · English 10" -> "English 10" where the block letter is already shown in a badge.
const shortName = c => (c?.name || '').replace(/^\s*[A-G]\s*Block\s*[·:\-–—|]\s*/i, '') || c?.name || '';

// Copy one class meeting's notes and/or agenda to another class meeting (any class, any day).
export function copyPlan(fromCid, fromDs, toCid, toDs, { notes = true, agenda = true } = {}) {
  const src = S.classes[fromCid]; if (!src || !S.classes[toCid]) return;
  const text = planOf(src, fromDs).text || '';
  const ag = dayAgenda(src, fromDs);
  patchClass(toCid, c => {
    if (notes) { c.plans = c.plans || {}; c.plans[toDs] = { text: '', done: false, ...planOf(c, toDs), text }; tidyPlan(c, toDs); }
    if (agenda) editAgenda(c, toDs, a => { a.title = ag.title || ''; a.items = (ag.items || []).map(i => ({ id: uid('a'), text: i.text, done: false, ...(i.indent ? { indent: true } : {}) })); });
  });
}

// Save a note (text and/or done). Empty notes are removed so the class doc stays small.
export function savePlan(cid, ds, patch) {
  patchClass(cid, c => {
    c.plans = c.plans || {};
    c.plans[ds] = { text: '', done: false, ...planOf(c, ds), ...patch };
    tidyPlan(c, ds);
  });
}

const agLabel = (c, ds) => { const n = (dayAgenda(c, ds).items || []).length; return n ? `Agenda · ${n} item${n === 1 ? '' : 's'}` : 'Plan the agenda'; };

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
    <dialog class="pl-dlg" id="plDlg" aria-labelledby="pdTitle">
      <div class="pd-in">
        <div class="pd-head"><i class="pl-badge" id="pdBadge"></i><div class="pd-ht"><h3 id="pdTitle"></h3><p class="muted small" id="pdDate"></p></div><button class="ic" id="pdX" type="button" aria-label="Close">${icon('x')}</button></div>
        <label class="pd-l" for="pdNote">Notes <span>· only you see these</span></label>
        <textarea id="pdNote" rows="4" placeholder="Plans and reminders…"></textarea>
        <label class="pd-l" for="pdAg">Agenda on the projector <span id="pdAgWhen"></span></label>
        <input id="pdAgTitle" placeholder="Title, e.g. Today" aria-label="Agenda title">
        <textarea id="pdAg" rows="6" placeholder="${esc('Warm-up: journal\nRead chapter 4\n- pages 50–62\nExit ticket')}"></textarea>
        <p class="hint">One item per line. Start a line with a dash (-) for a sub-item. **bold** and *italics* work.</p>
        <div class="pd-copy">
          <label class="pd-l" for="pdTo">Copy to another class</label>
          <select id="pdTo"></select>
          <div class="pd-row"><label class="note-done"><input type="checkbox" class="ck" id="pdCN" checked><span>Notes</span></label><label class="note-done"><input type="checkbox" class="ck" id="pdCA" checked><span>Agenda</span></label><button class="btn" id="pdCopyGo" type="button" disabled>${icon('copy')}Copy</button></div>
        </div>
        <div class="pd-foot"><button class="btn go" id="pdDone" type="button">Done</button></div>
      </div>
    </dialog>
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
        <div class="pl-ch"><i class="pl-badge">${esc(badge)}</i><b title="${esc(c.name)}">${esc(shortName(c) || label)}</b>
          <input type="checkbox" class="ck" data-done ${note.done ? 'checked' : ''} aria-label="Done: ${esc(c.name)}, ${esc(md(d.d, { weekday: 'long', month: 'long', day: 'numeric' }))}" title="Mark done"></div>
        <textarea data-note rows="3" placeholder="Plans for ${esc(label)}…" aria-label="Notes: ${esc(c.name)}, ${esc(md(d.d, { weekday: 'long', month: 'long', day: 'numeric' }))}">${esc(note.text)}</textarea>
        <div class="pl-cf"><button class="pl-ab" data-open-day type="button">${icon('agenda')}<span class="pl-an">${agLabel(c, d.ds)}</span></button><button class="ic" data-open-day="copy" type="button" aria-label="Copy to another class" title="Copy to another class">${icon('copy')}</button></div></div>`;
    };
    const off = d => `<div class="pl-off" data-d="${d.i}" style="grid-column:${d.i + 2};grid-row:2 / span ${rows}"><span>${esc(d.plan.label || 'No school')}</span></div>`;

    const html = `<div class="pl-corner"></div>` + days.map(head).join('')
      + Array.from({ length: rows }, (_, r) => rowLabel(r)).join('')
      + days.map(d => d.plan.kind === 'off' ? off(d) : Array.from({ length: rows }, (_, r) => cell(d, r)).join('')).join('');
    // The layout and class names decide when to rebuild; note text is updated in place so typing isn't interrupted.
    const shape = html.replace(/<textarea[^>]*>[\s\S]*?<\/textarea>/g, '').replace(/<span class="pl-an">[^<]*<\/span>/g, '').replace(/ checked/g, '').replace(/ done"/g, '"');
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
        el.querySelector('.pl-an').textContent = agLabel(S.classes[el.dataset.cid], el.dataset.ds);
      });
    }
    grid.querySelectorAll('[data-d]').forEach(el => el.classList.toggle('sel', +el.dataset.d === sel));

    const segHTML = days.map(d => `<button data-day="${d.i}" aria-pressed="${d.i === sel}">${esc(md(d.d, { weekday: 'short' }))} <span class="n">${d.d.getDate()}</span></button>`).join('');
    if ($('#plDays').dataset.h !== segHTML) { $('#plDays').innerHTML = segHTML; $('#plDays').dataset.h = segHTML; }
    if (dlg.open) renderDay();
  }

  // ---------- one class meeting: notes, agenda, copy ----------
  const dlg = $('#plDlg');
  let day = null; // [classId, date]
  let agT = 0;
  const saveAg = () => { clearTimeout(agT); agT = 0; if (!day) return; const [cid, ds] = day, title = $('#pdAgTitle').value, text = $('#pdAg').value;
    patchClass(cid, c => editAgenda(c, ds, a => { a.title = title; a.items = textToAgenda(text, a.items); })); };
  const flush = () => { if (!day) return; if (agT) saveAg(); savePlanNow(day[0], day[1], $('#pdNote').value); };

  function copyTargets() {
    const [cid, ds] = day, today = todayStr();
    const end = addDays(fromDs(ds > today ? ds : today), 28);
    let html = '<option value="">Choose a class and day…</option>';
    for (let d = fromDs(today); d <= end; d = addDays(d, 1)) {
      const dds = todayStr(d), plan = dayPlan(S.config, d, S.classes);
      const opts = plan.periods.filter(p => p.classId && S.classes[p.classId] && !(p.classId === cid && dds === ds)).map(p => {
        const c = S.classes[p.classId], has = (planOf(c, dds).text || '').trim() || (dayAgenda(c, dds).items || []).length;
        return `<option value="${esc(p.classId)}|${dds}">${esc(c.name)}${has ? ' · has a plan' : ''}</option>`;
      }).join('');
      if (opts) html += `<optgroup label="${esc(dds === today ? 'Today, ' + shortDate(dds) : shortDate(dds))}">${opts}</optgroup>`;
    }
    return html;
  }

  function renderDay() {
    if (!day) return;
    const [cid, ds] = day, c = S.classes[cid];
    if (!c) { dlg.close(); return; }
    const col = classColor(c);
    const badge = $('#pdBadge');
    badge.textContent = (/^\s*([A-G])\s*Block/i.exec(c.name || '') || [])[1] || (c.name || '?').trim().charAt(0).toUpperCase();
    badge.style.cssText = col ? `--c:${col};--ci:${inkOn(col)}` : '';
    $('#pdTitle').textContent = c.name || 'Class';
    $('#pdDate').textContent = longDate(ds);
    const today = todayStr();
    $('#pdAgWhen').textContent = ds === today ? '· showing today' : ds > today ? `· shows on ${shortDate(ds)}` : '· from that day';
    const ag = dayAgenda(c, ds);
    const f = document.activeElement;
    if (f !== $('#pdNote')) $('#pdNote').value = planOf(c, ds).text || '';
    if (f !== $('#pdAg') && !agT) $('#pdAg').value = agendaToText(ag.items);
    if (f !== $('#pdAgTitle') && !agT) $('#pdAgTitle').value = ag.title || '';
    const to = $('#pdTo'), opts = copyTargets();
    if (to.dataset.h !== opts && f !== to) { const v = to.value; to.innerHTML = opts; to.dataset.h = opts; to.value = v; if (to.value !== v) to.value = ''; }
    $('#pdCopyGo').disabled = !to.value || (!$('#pdCN').checked && !$('#pdCA').checked);
  }

  function openDay(cid, ds, focus = 'agenda') {
    if (!S.classes[cid]) return;
    if (dlg.open) flush();
    day = [cid, ds];
    $('#pdTo').value = ''; $('#pdTo').dataset.h = '';
    renderDay();
    if (!dlg.open) dlg.showModal();
    (focus === 'copy' ? $('#pdTo') : focus === 'notes' ? $('#pdNote') : $('#pdAg')).focus();
  }
  $('#pdNote').addEventListener('input', e => { if (day) savePlanSoon(day[0], day[1], e.target.value); });
  ['#pdAg', '#pdAgTitle'].forEach(s => $(s).addEventListener('input', () => { clearTimeout(agT); agT = setTimeout(saveAg, 700); }));
  ['#pdAg', '#pdAgTitle'].forEach(s => $(s).addEventListener('change', () => { if (agT) saveAg(); }));
  ['#pdTo', '#pdCN', '#pdCA'].forEach(s => $(s).addEventListener('change', renderDay));
  $('#pdCopyGo').addEventListener('click', e => {
    const btn = e.currentTarget, [toCid, toDs] = $('#pdTo').value.split('|');
    if (!toCid || !day) return;
    flush();
    const notes = $('#pdCN').checked, agenda = $('#pdCA').checked, t = S.classes[toCid];
    const has = (notes && (planOf(t, toDs).text || '').trim()) || (agenda && (dayAgenda(t, toDs).items || []).length);
    const run = () => { copyPlan(day[0], day[1], toCid, toDs, { notes, agenda }); flashLabel(btn, `Copied to ${shortName(t)}, ${shortDate(toDs)}`, 2200); };
    if (has) confirmTap(btn, 'Tap again to replace their plan', run); else run();
  });
  const close = () => dlg.close();
  $('#pdX').addEventListener('click', close);
  $('#pdDone').addEventListener('click', close);
  dlg.addEventListener('click', e => { if (e.target === dlg) close(); }); // click on the dimmed background
  dlg.addEventListener('close', () => { flush(); day = null; render(); });

  grid.addEventListener('click', e => {
    const b = e.target.closest('[data-open-day]'); if (!b) return;
    const k = at(b); if (k) openDay(...k, b.dataset.openDay || 'agenda');
  });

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
  return { render, show: d => go(d || homeWeek()), openDay: (cid, ds, focus) => { const d = fromDs(ds); go(d); sel = Math.min(4, (d.getDay() + 6) % 7); render(); openDay(cid, ds, focus); } };
}
