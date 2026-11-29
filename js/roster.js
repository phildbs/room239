// Classes and rosters.
import { S, onChange, patchClass, setClass } from './store.js';
import { esc, uid, parseRoster, room239, blockOf } from './util.js';
import { setRoom } from './store.js';

export function mountRoster(root, ctx) {
  root.innerHTML = `
  <div class="rs-wrap">
    <section class="card rs-classes">
      <div class="lv-head"><h3>Classes</h3></div>
      <ul class="cls-list" id="rsClasses"></ul>
      <form class="pairadd" id="rsAddClass"><input id="rsNewClass" placeholder="New class, e.g. B Block"><button class="btn small" type="submit">Add class</button></form>
    </section>
    <section class="card rs-main">
      <div class="lv-head"><h3 id="rsTitle">Roster</h3><span class="muted small" id="rsCount"></span></div>
      <div class="grid2 rs-meta"><div class="fld"><label for="rsName">Class name</label><input id="rsName"></div>
        <div class="fld"><label for="rsBlock">Block on the rotation</label><select id="rsBlock"><option value="">None</option>${'ABCDEFG'.split('').map(L => `<option value="${L}">${L} Block</option>`).join('')}</select></div></div>
      <div class="scroll"><table class="roster" id="rsTable">
        <thead><tr><th>First</th><th>Last</th><th>Goes by</th><th title="Never cold called">Skip cold call</th><th title="Seat near the board when shuffling">Front row</th><th>Participation</th><th></th></tr></thead>
        <tbody></tbody></table></div>
      <form class="rs-add" id="rsAdd">
        <input id="rsFirst" placeholder="First name" aria-label="First name">
        <input id="rsLast" placeholder="Last name" aria-label="Last name">
        <input id="rsNick" placeholder="Goes by (optional)" aria-label="Goes by">
        <button class="btn" type="submit">Add student</button>
      </form>
      <details class="paste"><summary>Paste a list of names</summary>
        <p class="muted small">One student per line: "First Last", "Last, First", or two columns copied from PowerSchool or a spreadsheet (Last, then First).</p>
        <textarea id="rsPaste" rows="6" placeholder="Ayala, Julian&#10;Sanchez, Luis"></textarea>
        <div class="btnrow"><button class="btn" id="rsPasteGo">Add these students</button><span class="muted small" id="rsPasteInfo"></span></div>
      </details>
      <div class="btnrow"><button class="btn ghost small" id="rsResetTally">Reset participation counts</button><button class="btn ghost small danger" id="rsDelClass">Delete this class</button></div>
    </section>
  </div>`;
  const $ = s => root.querySelector(s);
  const cid = () => ctx.classId();

  function render() {
    const entries = Object.entries(S.classes).sort((a, b) => (a[1].name || '').localeCompare(b[1].name || ''));
    $('#rsClasses').innerHTML = entries.map(([id, c]) => `<li><button class="clsb${id === cid() ? ' on' : ''}" data-cls="${esc(id)}"><b>${esc(c.name || 'Class')}</b><span class="muted small">${(c.students || []).length} students</span></button></li>`).join('') || '<li class="muted small">No classes yet.</li>';
    const c = S.classes[cid()];
    root.querySelector('.rs-main').hidden = !c;
    if (!c) return;
    $('#rsTitle').textContent = `${c.name || 'Class'} roster`;
    $('#rsCount').textContent = `${(c.students || []).length} students`;
    if (document.activeElement !== $('#rsName')) $('#rsName').value = c.name || '';
    $('#rsBlock').value = blockOf(c);
    const tb = $('#rsTable tbody');
    if (tb.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && document.activeElement.type !== 'checkbox') return;
    const studs = [...(c.students || [])].sort((a, b) => (a.last || '').localeCompare(b.last || '') || (a.first || '').localeCompare(b.first || ''));
    tb.innerHTML = studs.map(s => `<tr data-sid="${esc(s.id)}">
      <td><input data-f="first" value="${esc(s.first || '')}" aria-label="First name"></td>
      <td><input data-f="last" value="${esc(s.last || '')}" aria-label="Last name"></td>
      <td><input data-f="nick" value="${esc(s.nick || '')}" aria-label="Goes by" placeholder="—"></td>
      <td class="c"><input type="checkbox" data-f="exempt" ${s.exempt ? 'checked' : ''} aria-label="Skip cold call"></td>
      <td class="c"><input type="checkbox" data-f="front" ${s.front ? 'checked' : ''} aria-label="Front row"></td>
      <td class="c tally"><button class="ic" data-t="-1" aria-label="Minus one">−</button><b>${s.tally || 0}</b><button class="ic" data-t="1" aria-label="Plus one">+</button></td>
      <td class="c"><button class="ic danger" data-del aria-label="Remove student">✕</button></td></tr>`).join('') || '<tr><td colspan="7" class="muted">No students yet. Add them below or paste a list.</td></tr>';
  }

  const editStudent = (sid, fn) => patchClass(cid(), c => { const s = (c.students || []).find(x => x.id === sid); if (s) fn(s, c); });
  $('#rsTable').addEventListener('change', e => {
    const tr = e.target.closest('tr[data-sid]'); if (!tr) return; const f = e.target.dataset.f; if (!f) return;
    editStudent(tr.dataset.sid, s => { s[f] = e.target.type === 'checkbox' ? e.target.checked : e.target.value.trim(); });
  });
  let delArm = {};
  $('#rsTable').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-sid]'); if (!tr) return; const sid = tr.dataset.sid;
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.t) editStudent(sid, s => { s.tally = Math.max(0, (s.tally || 0) + Number(b.dataset.t)); });
    if (b.hasAttribute('data-del')) {
      if (Date.now() - (delArm[sid] || 0) > 3000) { delArm[sid] = Date.now(); b.textContent = 'Sure?'; b.classList.add('wide'); setTimeout(() => { b.textContent = '✕'; b.classList.remove('wide'); }, 3000); return; }
      patchClass(cid(), c => {
        c.students = c.students.filter(x => x.id !== sid);
        Object.keys(c.seats || {}).forEach(d => { if (c.seats[d] === sid) delete c.seats[d]; });
        c.called = (c.called || []).filter(x => x !== sid);
        c.apart = (c.apart || []).filter(p => p.a !== sid && p.b !== sid);
      });
    }
  });
  $('#rsAdd').addEventListener('submit', e => {
    e.preventDefault();
    const first = $('#rsFirst').value.trim(), last = $('#rsLast').value.trim(), nick = $('#rsNick').value.trim();
    if (!first && !last) return;
    patchClass(cid(), c => { c.students = (c.students || []).concat({ id: uid('s'), first, last, nick, exempt: false, front: false, tally: 0 }); });
    $('#rsFirst').value = $('#rsLast').value = $('#rsNick').value = ''; $('#rsFirst').focus();
  });
  $('#rsPaste').addEventListener('input', () => { const n = parseRoster($('#rsPaste').value).length; $('#rsPasteInfo').textContent = n ? `${n} student${n === 1 ? '' : 's'} found` : ''; });
  $('#rsPasteGo').addEventListener('click', () => {
    const list = parseRoster($('#rsPaste').value); if (!list.length) return;
    patchClass(cid(), c => {
      const have = new Set((c.students || []).map(s => `${(s.first || '').toLowerCase()}|${(s.last || '').toLowerCase()}`));
      const add = list.filter(s => !have.has(`${s.first.toLowerCase()}|${s.last.toLowerCase()}`)).map(s => ({ id: uid('s'), first: s.first, last: s.last, nick: '', exempt: false, front: false, tally: 0 }));
      c.students = (c.students || []).concat(add);
      $('#rsPasteInfo').textContent = `Added ${add.length}${list.length - add.length ? `, skipped ${list.length - add.length} already on the roster` : ''}.`;
    });
    $('#rsPaste').value = '';
  });
  $('#rsName').addEventListener('change', e => patchClass(cid(), c => { c.name = e.target.value.trim() || c.name; }));
  $('#rsBlock').addEventListener('change', e => patchClass(cid(), c => { c.block = e.target.value; }));
  $('#rsClasses').addEventListener('click', e => { const b = e.target.closest('[data-cls]'); if (b) ctx.setClassId(b.dataset.cls); });
  $('#rsAddClass').addEventListener('submit', e => {
    e.preventDefault(); const name = $('#rsNewClass').value.trim(); if (!name) return;
    let roomId = Object.keys(S.rooms)[0];
    if (!roomId) { roomId = uid('r'); setRoom(roomId, room239()); }
    const id = uid('c');
    setClass(id, { name, roomId, students: [], seats: {}, locked: [], apart: [], called: [], banner: { text: '', on: false }, agenda: { title: 'Today', items: [], on: true } });
    $('#rsNewClass').value = ''; ctx.setClassId(id);
  });
  let resetArm = 0;
  $('#rsResetTally').addEventListener('click', e => {
    if (Date.now() - resetArm > 3000) { resetArm = Date.now(); e.target.textContent = 'Tap again to reset counts'; setTimeout(() => e.target.textContent = 'Reset participation counts', 3000); return; }
    patchClass(cid(), c => c.students.forEach(s => s.tally = 0)); e.target.textContent = 'Reset participation counts';
  });
  let delClsArm = 0;
  $('#rsDelClass').addEventListener('click', e => {
    const c = S.classes[cid()]; if (!c) return;
    if (Date.now() - delClsArm > 4000) { delClsArm = Date.now(); e.target.textContent = `Tap again to delete ${c.name} and its roster`; setTimeout(() => e.target.textContent = 'Delete this class', 4000); return; }
    const id = cid(); setClass(id, null); ctx.setClassId(Object.keys(S.classes)[0] || null); e.target.textContent = 'Delete this class';
  });

  onChange(() => { if (!root.hidden) render(); });
  return { render };
}
