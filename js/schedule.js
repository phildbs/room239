// Schedule: block rotation calendar with bell times, plus special days. A fixed weekly bell
// schedule is still available for schools without a rotation.
import { S, onChange, patchConfig } from './store.js';
import { esc, uid, detectPeriod, fmtClock, todayStr, blockOf } from './util.js';
import { icon, confirmTap, closeMenu, foldCard, foldOpen } from './ui.js';
import { CALENDAR_2026_27 } from './calendar.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const fmtDate = (ds, opts = { weekday: 'short', month: 'short', day: 'numeric' }) => new Date(ds + 'T12:00').toLocaleDateString([], opts);

export function mountSchedule(root) {
  root.innerHTML = `
  <div class="sc-wrap">
    <section class="card sc-now"><h3>Right now</h3><p id="scNow" class="big-line"></p>
      <p class="muted small" id="scAutoNote"></p></section>
    ${foldCard({ key: 'sc-rotation', title: 'Block rotation', id: 'scRot' })}
    <details class="card fold" data-fold-key="sc-special"${foldOpen('sc-special', true) ? ' open' : ''}><summary><h3>Special days</h3><span class="fold-sum" id="scExSum"></span>${icon('chev')}</summary><div class="fold-body">
      <p class="muted small">Snow days, delays, testing. A "No school" day here overrides the calendar for that date.</p>
      <ul class="sc-ex" id="scEx"></ul>
      <form class="sc-exadd" id="scExAdd">
        <input type="date" id="scExDate" aria-label="Date" required>
        <select id="scExSched" aria-label="Schedule"></select>
        <input id="scExNote" placeholder="Note, e.g. Snow day" aria-label="Note">
        <button class="btn small" type="submit">Add day</button>
      </form>
    </div></details>
    <details class="card sc-fixed" id="scFixedWrap"><summary>Fixed weekly bell schedule (only if you don't use the block rotation)</summary><div id="scFixed"></div></details>
  </div>`;
  const $ = s => root.querySelector(s);
  const cfg = () => S.config || {};
  const edit = fn => patchConfig(fn);
  const classOpts = sel => `<option value="">No class (lunch, prep…)</option>` + Object.entries(S.classes).sort((a, b) => (a[1].name || '').localeCompare(b[1].name || '')).map(([id, c]) => `<option value="${esc(id)}" ${id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  const schedOpts = (sel, none = true) => (none ? `<option value="none" ${sel === 'none' ? 'selected' : ''}>No school</option>` : '') + (cfg().schedules || []).map(s => `<option value="${esc(s.id)}" ${s.id === sel ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
  const myBlocks = () => new Set(Object.values(S.classes).map(blockOf).filter(Boolean));

  let editingBells = false;
  const hasTime = x => x?.start && x?.end;
  const span = x => hasTime(x) ? `${esc(fmtClock(x.start))} – ${esc(fmtClock(x.end))}` : '<span class="muted">Not set</span>';
  const timeRow = (key, i, x) => `<tr><td><b>Period ${i + 1}</b></td><td><input type="time" data-${key}="${i}" data-f="start" value="${esc(x?.start || '')}" aria-label="${key === 'half' ? 'Half day period' : 'Period'} ${i + 1} start"></td><td><input type="time" data-${key}="${i}" data-f="end" value="${esc(x?.end || '')}" aria-label="${key === 'half' ? 'Half day period' : 'Period'} ${i + 1} end"></td></tr>`;

  function bellsHTML(slots, half) {
    const missing = slots.filter(hasTime).length < 6;
    if (editingBells) return `<div class="card-head"><h4>Bell times</h4><button class="btn small go" id="scBellsDone">${icon('check')}Done</button></div>
      <div class="scroll"><table class="sc-table bell"><thead><tr><th>Period</th><th>Starts</th><th>Ends</th></tr></thead><tbody>
      ${[0, 1, 2, 3, 4, 5].map(i => timeRow('slot', i, slots[i])).join('')}</tbody></table></div>
      <h4>Half-day times (early release)</h4>
      <div class="scroll"><table class="sc-table bell"><tbody>${[0, 1, 2].map(i => timeRow('half', i, half[i])).join('')}</tbody></table></div>`;
    if (missing && !slots.some(hasTime)) return `<p class="note">Add the bell times so the projector can switch classes on its own.</p>
      <div><button class="btn" id="scBellsEdit">${icon('timer')}Add bell times</button></div>`;
    return `<div class="card-head"><h4>Bell times</h4><button class="btn small quiet" id="scBellsEdit">${icon('pencil')}Edit</button></div>
      ${missing ? '<p class="note">Some periods have no times yet, so the projector can\'t switch for them.</p>' : ''}
      <ul class="sc-bells">${[0, 1, 2, 3, 4, 5].map(i => `<li><b>Period ${i + 1}</b><span>${span(slots[i])}</span></li>`).join('')}</ul>
      ${half.some(hasTime) ? `<p class="muted small">Half days: ${half.map((x, i) => hasTime(x) ? `P${i + 1} ${esc(fmtClock(x.start))}–${esc(fmtClock(x.end))}` : '').filter(Boolean).join(' · ')}</p>` : ''}`;
  }

  function rotationHTML() {
    const rot = cfg().rotation;
    if (!rot?.days) return `<p>Load the 2026–27 block calendar so the app knows which blocks meet each day, and in what order.</p>
      <div><button class="btn go" id="scLoad">Load the 2026–27 block calendar</button></div>`;
    const total = Object.keys(rot.days).length;
    const today = todayStr();
    const upcoming = Object.keys(rot.days).filter(d => d >= today).sort().slice(0, 5);
    const mine = myBlocks();
    return `<div class="card-head"><span class="muted small">${esc(rot.name || 'Calendar')} · ${total} school days</span>
        <details class="menu"><summary class="btn small icon quiet" aria-label="More calendar options">${icon('more')}</summary>
          <div class="menu-pop"><button class="mi danger" id="scUnload" data-keep>${icon('trash')}Remove the calendar</button></div></details></div>
      ${bellsHTML(rot.slots || [], rot.halfSlots || [])}
      <h4>Next 5 school days</h4>
      <ul class="rot-days">${upcoming.map(d => `<li class="${d === today ? 'is-today' : ''}"><span class="rd">${esc(fmtDate(d))}</span><span class="rb">${rot.days[d].split('').map(L => `<i class="${mine.has(L) ? 'mine' : ''}">${L === 'H' ? 'HR' : L}</i>`).join('')}</span></li>`).join('') || '<li class="muted">No more school days on this calendar.</li>'}</ul>
      <p class="muted small">Highlighted letters are blocks that have a class in this app. Set each class's block on the Roster tab.</p>`;
  }

  function render() {
    if (!S.config) return;
    const p = detectPeriod(S.config, new Date(), S.classes);
    $('#scNow').textContent = p.kind === 'off' ? `${p.label}.`
      : p.now ? `${p.now.name}${p.now.classId && S.classes[p.now.classId] ? ' · ' + S.classes[p.now.classId].name : ''}, until ${fmtClock(p.now.end)}.`
      : p.next ? `Between periods. Next: ${p.next.name} at ${fmtClock(p.next.start)}.`
      : p.kind === 'rotation' ? `Today's order: ${p.periods.map(x => x.block).join(' ')}.` : 'School day is over.';
    $('#scAutoNote').textContent = S.live.auto ? 'The projector follows this schedule. Change that from the class picker on the Live tab.' : 'The projector stays on the class you pick. To follow the bell schedule, choose it in the class picker on the Live tab.';
    if (root.contains(document.activeElement) && document.activeElement.matches('input:not([type=checkbox]),select')) return;
    if (!$('#scRot details.menu[open]')) $('#scRot > .fold-body').innerHTML = rotationHTML();
    const rot = cfg().rotation, next = rot?.days && Object.keys(rot.days).filter(d => d >= todayStr()).sort()[0];
    $('#scRot .fold-sum').textContent = !rot?.days ? 'Not loaded' : next ? `${fmtDate(next)}: ${rot.days[next].split('').map(L => L === 'H' ? 'HR' : L).join(' ')}` : 'No more school days';
    $('#scFixedWrap').hidden = !!cfg().rotation?.days && !(cfg().schedules || []).some(s => s.periods?.length);
    $('#scFixed').innerHTML = `<div class="card-head"><span></span><button class="btn small" id="scAddSched">Add a schedule</button></div>` +
      (cfg().schedules || []).map(s => `<div class="sc-sched" data-sch="${esc(s.id)}">
        <div class="inlrow"><input class="sc-name" value="${esc(s.name)}" aria-label="Schedule name">${(cfg().schedules || []).length > 1 ? `<button class="ic danger" data-delsch aria-label="Delete schedule">✕</button>` : ''}</div>
        <div class="scroll"><table class="sc-table"><thead><tr><th>Period</th><th>Starts</th><th>Ends</th><th>Class</th><th></th></tr></thead><tbody>
        ${(s.periods || []).map(pp => `<tr data-pid="${esc(pp.id)}"><td><input data-f="name" value="${esc(pp.name)}" aria-label="Period name"></td><td><input type="time" data-f="start" value="${esc(pp.start)}" aria-label="Start"></td><td><input type="time" data-f="end" value="${esc(pp.end)}" aria-label="End"></td><td><select data-f="classId" aria-label="Class">${classOpts(pp.classId)}</select></td><td><button class="ic danger" data-delp aria-label="Remove period">✕</button></td></tr>`).join('')}
        </tbody></table></div>
        <button class="btn small ghost" data-addp>Add a period</button></div>`).join('') +
      `<h4>Which schedule each day</h4><div class="sc-days">${[1, 2, 3, 4, 5, 6, 0].map(d => `<label class="fld"><span>${DAYS[d]}</span><select data-day="${d}">${schedOpts((cfg().weekdays || {})[d] || 'none')}</select></label>`).join('')}</div>`;
    const ex = [...(cfg().exceptions || [])].sort((a, b) => a.date.localeCompare(b.date));
    const today = todayStr();
    $('#scEx').innerHTML = ex.map(e => `<li class="${e.date < today ? 'past' : ''}"><b>${esc(fmtDate(e.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }))}</b><span>${esc(e.scheduleId === 'none' ? 'No school' : (cfg().schedules.find(s => s.id === e.scheduleId)?.name || 'Regular'))}</span><span class="muted">${esc(e.note || '')}</span><button class="ic danger" data-delex="${esc(e.date)}" aria-label="Remove">✕</button></li>`).join('') || '<li class="muted small">None yet.</li>';
    $('#scExSched').innerHTML = schedOpts('none');
    const soon = ex.filter(e => e.date >= today).length;
    $('#scExSum').textContent = soon ? `${soon} coming up` : 'None coming up';
  }

  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const sch = b.closest('[data-sch]')?.dataset.sch;
    if (b.id === 'scLoad') edit(c => { c.rotation = { name: CALENDAR_2026_27.name, days: CALENDAR_2026_27.days, off: CALENDAR_2026_27.off, slots: c.rotation?.slots || [], halfSlots: c.rotation?.halfSlots || [] }; });
    if (b.id === 'scUnload') confirmTap(b, 'Tap again to remove the calendar', () => { editingBells = false; closeMenu(b); edit(c => { delete c.rotation; }); });
    if (b.id === 'scBellsEdit') { editingBells = true; render(); root.querySelector('[data-slot="0"]')?.focus(); }
    if (b.id === 'scBellsDone') { editingBells = false; render(); }
    if (b.id === 'scAddSched') edit(c => { c.schedules.push({ id: uid('sch'), name: 'Early release', periods: [] }); });
    if (b.hasAttribute('data-addp')) edit(c => {
      const s = c.schedules.find(x => x.id === sch); const last = s.periods[s.periods.length - 1];
      const start = last?.end || '08:00'; const [h, m] = start.split(':').map(Number); const end = `${String(Math.min(23, h + 1)).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      s.periods.push({ id: uid('p'), name: `Period ${s.periods.length + 1}`, start, end, classId: '' });
    });
    if (b.hasAttribute('data-delp')) { const pid = b.closest('tr').dataset.pid; edit(c => { const s = c.schedules.find(x => x.id === sch); s.periods = s.periods.filter(p => p.id !== pid); }); }
    if (b.hasAttribute('data-delsch')) edit(c => {
      c.schedules = c.schedules.filter(s => s.id !== sch);
      Object.keys(c.weekdays).forEach(d => { if (c.weekdays[d] === sch) c.weekdays[d] = c.schedules[0]?.id || 'none'; });
      c.exceptions = c.exceptions.filter(x => x.scheduleId !== sch);
    });
    if (b.dataset.delex) { const d = b.dataset.delex; edit(c => { c.exceptions = c.exceptions.filter(x => x.date !== d); }); }
  });
  root.addEventListener('change', e => {
    const t = e.target; const sch = t.closest('[data-sch]')?.dataset.sch;
    if (t.dataset.slot != null || t.dataset.half != null) {
      const key = t.dataset.slot != null ? 'slots' : 'halfSlots', i = +(t.dataset.slot ?? t.dataset.half);
      edit(c => { const arr = c.rotation[key] = c.rotation[key] || []; while (arr.length <= i) arr.push({ start: '', end: '' }); arr[i] = { ...(arr[i] || {}), [t.dataset.f]: t.value }; });
      return;
    }
    if (t.classList.contains('sc-name')) edit(c => { c.schedules.find(s => s.id === sch).name = t.value.trim() || 'Schedule'; });
    if (t.dataset.f && sch) { const pid = t.closest('tr').dataset.pid; edit(c => { const p = c.schedules.find(s => s.id === sch).periods.find(x => x.id === pid); if (p) p[t.dataset.f] = t.value; }); }
    if (t.dataset.day) edit(c => { c.weekdays[t.dataset.day] = t.value; });
  });
  $('#scExAdd').addEventListener('submit', e => {
    e.preventDefault(); const date = $('#scExDate').value; if (!date) return;
    edit(c => { c.exceptions = c.exceptions.filter(x => x.date !== date).concat({ date, scheduleId: $('#scExSched').value, note: $('#scExNote').value.trim() }); });
    $('#scExNote').value = '';
  });
  root.addEventListener('focusout', () => setTimeout(() => { if (!root.contains(document.activeElement)) render(); }, 0));

  onChange(() => { if (!root.hidden) render(); });
  setInterval(() => { if (!root.hidden) render(); }, 30000);
  return { render };
}
