// Schedule: block rotation calendar with bell times, plus special days. A fixed weekly bell
// schedule is still available for schools without a rotation.
import { S, onChange, patchConfig } from './store.js';
import { esc, uid, detectPeriod, fmtClock, todayStr, blockOf } from './util.js';
import { setAuto } from './actions.js';
import { CALENDAR_2026_27 } from './calendar.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const fmtDate = (ds, opts = { weekday: 'short', month: 'short', day: 'numeric' }) => new Date(ds + 'T12:00').toLocaleDateString([], opts);

export function mountSchedule(root) {
  root.innerHTML = `
  <div class="sc-wrap">
    <section class="card sc-now"><h3>Right now</h3><p id="scNow" class="big-line"></p>
      <label class="sw"><input type="checkbox" id="scAuto"><span>Switch the projector to the class that's in session</span></label></section>
    <section class="card" id="scRot"></section>
    <section class="card"><h3>Special days</h3>
      <p class="muted small">Snow days, delays, testing. A "No school" day here overrides the calendar for that date.</p>
      <ul class="sc-ex" id="scEx"></ul>
      <form class="sc-exadd" id="scExAdd">
        <input type="date" id="scExDate" aria-label="Date" required>
        <select id="scExSched" aria-label="Schedule"></select>
        <input id="scExNote" placeholder="Note, e.g. Snow day" aria-label="Note">
        <button class="btn small" type="submit">Add day</button>
      </form>
    </section>
    <details class="card sc-fixed" id="scFixedWrap"><summary>Fixed weekly bell schedule (only if you don't use the block rotation)</summary><div id="scFixed"></div></details>
  </div>`;
  const $ = s => root.querySelector(s);
  const cfg = () => S.config || {};
  const edit = fn => patchConfig(fn);
  const classOpts = sel => `<option value="">No class (lunch, prep…)</option>` + Object.entries(S.classes).sort((a, b) => (a[1].name || '').localeCompare(b[1].name || '')).map(([id, c]) => `<option value="${esc(id)}" ${id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  const schedOpts = (sel, none = true) => (none ? `<option value="none" ${sel === 'none' ? 'selected' : ''}>No school</option>` : '') + (cfg().schedules || []).map(s => `<option value="${esc(s.id)}" ${s.id === sel ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
  const myBlocks = () => new Set(Object.values(S.classes).map(blockOf).filter(Boolean));

  function rotationHTML() {
    const rot = cfg().rotation;
    if (!rot?.days) return `<h3>Block rotation</h3>
      <p>Load the 2026–27 block calendar so the app knows which blocks meet each day, and in what order.</p>
      <div><button class="btn go" id="scLoad">Load the 2026–27 block calendar</button></div>`;
    const slots = rot.slots || [];
    const half = rot.halfSlots || [];
    const total = Object.keys(rot.days).length;
    const today = todayStr();
    const upcoming = Object.keys(rot.days).filter(d => d >= today).sort().slice(0, 10);
    const mine = myBlocks();
    const missingTimes = slots.filter(s => s?.start && s?.end).length < 6;
    return `<div class="lv-head"><h3>Block rotation</h3><span class="muted small">${esc(rot.name || 'Calendar')} · ${total} school days</span></div>
      ${missingTimes ? '<p class="note">Add the bell times below so the projector can switch classes on its own.</p>' : ''}
      <div class="scroll"><table class="sc-table bell"><thead><tr><th>Period</th><th>Starts</th><th>Ends</th></tr></thead><tbody>
      ${[0, 1, 2, 3, 4, 5].map(i => `<tr><td><b>Period ${i + 1}</b></td><td><input type="time" data-slot="${i}" data-f="start" value="${esc(slots[i]?.start || '')}" aria-label="Period ${i + 1} start"></td><td><input type="time" data-slot="${i}" data-f="end" value="${esc(slots[i]?.end || '')}" aria-label="Period ${i + 1} end"></td></tr>`).join('')}
      </tbody></table></div>
      <details class="sub"><summary>Half-day times (early release)</summary>
      <table class="sc-table bell"><tbody>${[0, 1, 2].map(i => `<tr><td><b>Period ${i + 1}</b></td><td><input type="time" data-half="${i}" data-f="start" value="${esc(half[i]?.start || '')}" aria-label="Half day period ${i + 1} start"></td><td><input type="time" data-half="${i}" data-f="end" value="${esc(half[i]?.end || '')}" aria-label="Half day period ${i + 1} end"></td></tr>`).join('')}</tbody></table></details>
      <h4>Coming up</h4>
      <ul class="rot-days">${upcoming.map(d => `<li class="${d === today ? 'is-today' : ''}"><span class="rd">${esc(fmtDate(d))}</span><span class="rb">${rot.days[d].split('').map(L => `<i class="${mine.has(L) ? 'mine' : ''}">${L === 'H' ? 'HR' : L}</i>`).join('')}</span></li>`).join('') || '<li class="muted">No more school days on this calendar.</li>'}</ul>
      <p class="muted small">Highlighted letters are blocks that have a class in this app. Set each class's block on the Roster tab.</p>
      <div><button class="btn ghost small danger" id="scUnload">Remove the calendar</button></div>`;
  }

  function render() {
    if (!S.config) return;
    const p = detectPeriod(S.config, new Date(), S.classes);
    $('#scNow').textContent = p.kind === 'off' ? `${p.label}.`
      : p.now ? `${p.now.name}${p.now.classId && S.classes[p.now.classId] ? ' · ' + S.classes[p.now.classId].name : ''}, until ${fmtClock(p.now.end)}.`
      : p.next ? `Between periods. Next: ${p.next.name} at ${fmtClock(p.next.start)}.`
      : p.kind === 'rotation' ? `Today's order: ${p.periods.map(x => x.block).join(' ')}.` : 'School day is over.';
    $('#scAuto').checked = !!S.live.auto;
    if (root.contains(document.activeElement) && document.activeElement.matches('input:not([type=checkbox]),select')) return;
    $('#scRot').innerHTML = rotationHTML();
    $('#scFixedWrap').hidden = !!cfg().rotation?.days && !(cfg().schedules || []).some(s => s.periods?.length);
    $('#scFixed').innerHTML = `<div class="lv-head"><span></span><button class="btn small" id="scAddSched">Add a schedule</button></div>` +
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
  }

  $('#scAuto').addEventListener('change', e => setAuto(e.target.checked));
  let unArm = 0;
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const sch = b.closest('[data-sch]')?.dataset.sch;
    if (b.id === 'scLoad') edit(c => { c.rotation = { name: CALENDAR_2026_27.name, days: CALENDAR_2026_27.days, off: CALENDAR_2026_27.off, slots: c.rotation?.slots || [], halfSlots: c.rotation?.halfSlots || [] }; });
    if (b.id === 'scUnload') {
      if (Date.now() - unArm > 3000) { unArm = Date.now(); b.textContent = 'Tap again to remove'; setTimeout(() => { b.textContent = 'Remove the calendar'; }, 3000); return; }
      edit(c => { delete c.rotation; });
    }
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
