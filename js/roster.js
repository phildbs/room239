// Classes and rosters.
import { S, onChange, patchClass, setClass } from './store.js';
import { esc, uid, parseRoster, room239, blockOf, classColor, CLASS_COLORS } from './util.js';
import { setRoom } from './store.js';
import { icon, confirmTap } from './ui.js';

export function mountRoster(root, ctx) {
  root.innerHTML = `
  <div class="rs-wrap">
    <aside class="card rs-classes">
      <h3>Classes</h3>
      <ul class="cls-list" id="rsClasses"></ul>
      <form class="rs-newcls" id="rsAddClass"><input id="rsNewClass" placeholder="New class, e.g. B Block" aria-label="New class name"><button class="btn small icon" type="submit" aria-label="Add class" title="Add class">${icon('plus')}</button></form>
    </aside>
    <section class="card rs-main">
      <div class="rs-head">
        <input id="rsName" class="title-in" aria-label="Class name">
        <span class="muted small" id="rsCount"></span>
        <label class="inl">Block <select id="rsBlock"><option value="">None</option>${'ABCDEFG'.split('').map(L => `<option value="${L}">${L}</option>`).join('')}</select></label>
        <details class="menu" id="rsColorMenu"><summary class="btn small" aria-label="Class colour" title="Class colour"><i class="cdot" id="rsColorDot"></i>Colour</summary>
          <div class="menu-pop colors"><div class="mlabel">Class colour</div><div class="swatches" id="rsSwatches">${CLASS_COLORS.map(([v, n]) => `<button class="mi sw-c" data-color="${v}" style="--c:${v}" aria-label="${n}" title="${n}"></button>`).join('')}</div>
            <div class="msep"></div><button class="mi" data-color="">${icon('x')}No colour</button>
            <p class="hint">Shows as a stripe on the projector and next to the class name here.</p></div></details>
        <details class="menu"><summary class="btn small icon" aria-label="More class options">${icon('more')}</summary>
          <div class="menu-pop">
            <button class="mi" id="rsResetTally" data-keep>${icon('reset')}Reset participation counts</button>
            <div class="msep"></div>
            <button class="mi danger" id="rsDelClass" data-keep>${icon('trash')}Delete this class</button>
          </div></details>
      </div>
      <div class="scroll"><table class="roster" id="rsTable">
        <thead><tr><th>First</th><th>Last</th><th>Goes by</th><th>Notes</th><th class="c">Participation</th><th></th><th></th></tr></thead>
        <tbody></tbody></table></div>
      <form class="rs-add" id="rsAdd">
        <input id="rsFirst" placeholder="First name" aria-label="First name">
        <input id="rsLast" placeholder="Last name" aria-label="Last name">
        <input id="rsNick" placeholder="Goes by (optional)" aria-label="Goes by">
        <input id="rsNote" placeholder="Notes (optional)" aria-label="Notes">
        <button class="btn" type="submit">${icon('plus')}Add student</button>
      </form>
      <details class="paste"><summary>${icon('agenda')}Paste a list of names</summary>
        <p class="hint">One student per line: <b>Last, First, Goes by, Notes</b>. Goes by and Notes are optional; leave Goes by empty with two commas, like "Turing, Alan, , Prefers the front row". Columns copied from PowerSchool or a spreadsheet work too, in the same order. Pasting a student who is already here fills in their Goes by and Notes.</p>
        <textarea id="rsPaste" rows="6" placeholder="Lovelace, Ada&#10;Hopper, Grace, Amazing Grace&#10;Turing, Alan, , Prefers the front row"></textarea>
        <div class="btnrow"><button class="btn" id="rsPasteGo">Add these students</button><span class="muted small" id="rsPasteInfo"></span></div>
      </details>
    </section>
  </div>`;
  const $ = s => root.querySelector(s);
  const cid = () => ctx.classId();

  function render() {
    const entries = Object.entries(S.classes).sort((a, b) => (a[1].name || '').localeCompare(b[1].name || ''));
    $('#rsClasses').innerHTML = entries.map(([id, c]) => `<li><button class="clsb${id === cid() ? ' on' : ''}" data-cls="${esc(id)}"><b><i class="cdot" style="--c:${classColor(c) || 'transparent'}"></i>${esc(c.name || 'Class')}</b><span class="muted small">${(c.students || []).length} students</span></button></li>`).join('') || '<li class="muted small">No classes yet.</li>';
    const c = S.classes[cid()];
    root.querySelector('.rs-main').hidden = !c;
    if (!c) return;
    const n = (c.students || []).length;
    $('#rsCount').textContent = `${n} student${n === 1 ? '' : 's'}`;
    if (document.activeElement !== $('#rsName')) $('#rsName').value = c.name || '';
    $('#rsBlock').value = blockOf(c);
    const col = classColor(c);
    $('#rsColorDot').style.setProperty('--c', col || 'transparent');
    root.querySelectorAll('#rsColorMenu [data-color]').forEach(b => b.setAttribute('aria-pressed', b.dataset.color === col));
    const tb = $('#rsTable tbody');
    if (tb.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
    const studs = [...(c.students || [])].sort((a, b) => (a.last || '').localeCompare(b.last || '') || (a.first || '').localeCompare(b.first || ''));
    const tag = (s, f, label, tip) => `<button class="tag${s[f] ? '' : ' hov'}" data-f="${f}" aria-pressed="${!!s[f]}" title="${tip}">${label}</button>`;
    tb.innerHTML = studs.map(s => `<tr data-sid="${esc(s.id)}">
      <td><input data-f="first" value="${esc(s.first || '')}" aria-label="First name"></td>
      <td><input data-f="last" value="${esc(s.last || '')}" aria-label="Last name"></td>
      <td><input data-f="nick" value="${esc(s.nick || '')}" aria-label="Goes by" placeholder="—"></td>
      <td class="notes"><input data-f="note" value="${esc(s.note || '')}" aria-label="Notes" placeholder="—" title="${esc(s.note || '')}"></td>
      <td class="c"><span class="tally"><button class="ic hov" data-t="-1" aria-label="Minus one">${icon('minus')}</button><b>${s.tally || 0}</b><button class="ic hov" data-t="1" aria-label="Plus one">${icon('plus')}</button></span></td>
      <td class="r"><span class="tags">${tag(s, 'exempt', 'Skip cold call', 'Never cold called')}${tag(s, 'front', 'Front row', 'Seat near the board when shuffling')}</span></td>
      <td class="c"><button class="ic danger hov" data-del aria-label="Remove student" title="Remove student">${icon('x')}</button></td></tr>`).join('') || '<tr><td colspan="7" class="muted">No students yet. Add them below or paste a list.</td></tr>';
  }

  const editStudent = (sid, fn) => patchClass(cid(), c => { const s = (c.students || []).find(x => x.id === sid); if (s) fn(s, c); });
  $('#rsTable').addEventListener('change', e => {
    const tr = e.target.closest('tr[data-sid]'); if (!tr) return; const f = e.target.dataset.f; if (!f || e.target.tagName !== 'INPUT') return;
    editStudent(tr.dataset.sid, s => { s[f] = e.target.value.trim(); });
  });
  $('#rsTable').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-sid]'); if (!tr) return; const sid = tr.dataset.sid;
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.t) editStudent(sid, s => { s.tally = Math.max(0, (s.tally || 0) + Number(b.dataset.t)); });
    if (b.classList.contains('tag')) { const f = b.dataset.f; editStudent(sid, s => { s[f] = !s[f]; }); }
    if (b.hasAttribute('data-del')) confirmTap(b, 'Remove?', () => patchClass(cid(), c => {
      c.students = c.students.filter(x => x.id !== sid);
      Object.keys(c.seats || {}).forEach(d => { if (c.seats[d] === sid) delete c.seats[d]; });
      c.called = (c.called || []).filter(x => x !== sid);
      c.apart = (c.apart || []).filter(p => p.a !== sid && p.b !== sid);
    }));
  });
  $('#rsAdd').addEventListener('submit', e => {
    e.preventDefault();
    const first = $('#rsFirst').value.trim(), last = $('#rsLast').value.trim(), nick = $('#rsNick').value.trim(), note = $('#rsNote').value.trim();
    if (!first && !last) return;
    patchClass(cid(), c => { c.students = (c.students || []).concat({ id: uid('s'), first, last, nick, note, exempt: false, front: false, tally: 0 }); });
    $('#rsFirst').value = $('#rsLast').value = $('#rsNick').value = $('#rsNote').value = ''; $('#rsFirst').focus();
  });
  $('#rsPaste').addEventListener('input', () => { const n = parseRoster($('#rsPaste').value).length; $('#rsPasteInfo').textContent = n ? `${n} student${n === 1 ? '' : 's'} found` : ''; });
  $('#rsPasteGo').addEventListener('click', () => {
    const list = parseRoster($('#rsPaste').value); if (!list.length) return;
    patchClass(cid(), c => {
      const key = s => `${(s.first || '').toLowerCase()}|${(s.last || '').toLowerCase()}`;
      const have = new Map((c.students || []).map(s => [key(s), s]));
      let added = 0, updated = 0, same = 0;
      list.forEach(p => {
        const s = have.get(key(p));
        if (!s) {
          const n = { id: uid('s'), first: p.first, last: p.last, nick: p.nick, note: p.note, exempt: false, front: false, tally: 0 };
          c.students = (c.students || []).concat(n); have.set(key(n), n); added++;
        } else if ((p.nick && p.nick !== s.nick) || (p.note && p.note !== s.note)) {
          if (p.nick) s.nick = p.nick; if (p.note) s.note = p.note; updated++;
        } else same++;
      });
      $('#rsPasteInfo').textContent = [added && `Added ${added}`, updated && `updated ${updated} already on the roster`, same && `skipped ${same} already on the roster`].filter(Boolean).join(', ').replace(/^./, m => m.toUpperCase()) + '.';
    });
    $('#rsPaste').value = '';
  });
  $('#rsName').addEventListener('change', e => patchClass(cid(), c => { c.name = e.target.value.trim() || c.name; }));
  $('#rsBlock').addEventListener('change', e => patchClass(cid(), c => { c.block = e.target.value; }));
  $('#rsColorMenu').addEventListener('click', e => { const b = e.target.closest('[data-color]'); if (b) patchClass(cid(), c => { c.color = b.dataset.color; }); });
  $('#rsClasses').addEventListener('click', e => { const b = e.target.closest('[data-cls]'); if (b) ctx.setClassId(b.dataset.cls); });
  $('#rsAddClass').addEventListener('submit', e => {
    e.preventDefault(); const name = $('#rsNewClass').value.trim(); if (!name) return;
    let roomId = Object.keys(S.rooms)[0];
    if (!roomId) { roomId = uid('r'); setRoom(roomId, room239()); }
    const id = uid('c');
    setClass(id, { name, roomId, students: [], seats: {}, locked: [], apart: [], called: [], banner: { text: '', on: false }, agenda: { title: 'Today', items: [], on: true } });
    $('#rsNewClass').value = ''; ctx.setClassId(id);
  });
  $('#rsResetTally').addEventListener('click', e => {
    const b = e.currentTarget;
    confirmTap(b, 'Tap again to reset counts', () => { patchClass(cid(), c => c.students.forEach(s => { s.tally = 0; })); b.closest('details').open = false; });
  });
  $('#rsDelClass').addEventListener('click', e => {
    const c = S.classes[cid()]; if (!c) return; const b = e.currentTarget;
    confirmTap(b, `Tap again to delete ${c.name} and its roster`, () => { const id = cid(); setClass(id, null); ctx.setClassId(Object.keys(S.classes)[0] || null); b.closest('details').open = false; }, 4000);
  });

  onChange(() => { if (!root.hidden) render(); });
  return { render };
}
