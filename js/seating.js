// Seating chart builder: arrange the room (layout mode) and place students (seats mode).
import { S, onChange, patchClass, setRoom, patchRoom, setClass } from './store.js';
import { esc, uid, clone, shortName, fullName, smartShuffle, isSeat } from './util.js';
import { roomItemsHTML, KINDS } from './roomview.js';
import { roomOf } from './actions.js';
import { seatingPdf } from './pdf.js';
import { getDownloads } from './store.js';
import { icon, confirmTap, closeMenu } from './ui.js';

const ADD = {
  desk: { w: 9.6, h: 10, label: '' },
  board: { w: 40, h: 3.5, label: 'Board' },
  tdesk: { w: 16, h: 9, label: "Teacher's desk" },
  door: { w: 10, h: 4, label: 'Door' },
  table: { w: 20, h: 10, label: 'Table' },
  window: { w: 30, h: 2.5, label: 'Windows' },
  shelf: { w: 14, h: 5, label: 'Shelf' },
  label: { w: 14, h: 5, label: 'Label' },
};

export function mountSeating(root, ctx) {
  const ui = { mode: 'seats', sel: null, selStudent: null, snap: true, msg: '', open: {} };
  root.innerHTML = `
  <div class="sb">
    <div class="sb-bar">
      <div class="seg" id="sbMode"><button data-v="seats">Seats</button><button data-v="layout">Room layout</button></div>
      <div class="sb-tools" id="sbToolsSeats">
        <button class="btn go" id="sbShuffle">${icon('shuffle')}Smart shuffle</button>
        <button class="btn" id="sbPrint">${icon('printer')}Print sub chart</button>
        <details class="menu"><summary class="btn icon" aria-label="More seating options">${icon('more')}</summary>
          <div class="menu-pop"><button class="mi danger" id="sbClear" data-keep>${icon('trash')}Clear unlocked seats</button></div></details>
      </div>
      <div class="sb-tools" id="sbToolsLayout" hidden>
        <label class="inl">Room <select id="sbRoomSel"></select></label>
        <label class="sw sm"><input type="checkbox" id="sbSnap" checked><span>Snap to grid</span></label>
        <details class="menu"><summary class="btn icon" aria-label="More room options">${icon('more')}</summary>
          <div class="menu-pop">
            <button class="mi" id="sbRoomNew">${icon('plus')}New room</button>
            <button class="mi" id="sbRoomDup">${icon('copy')}Duplicate this room</button>
            <div class="msep"></div>
            <button class="mi danger" id="sbRoomDel" data-keep>${icon('trash')}Delete this room</button>
          </div></details>
      </div>
    </div>
    <p class="sb-msg" id="sbMsg" role="status"></p>
    <div class="sb-body">
      <div class="card sb-canvas" id="sbCanvas"><div class="sb-front">Front of room</div><div class="room sb-room" id="sbRoom"></div>
        <div class="sb-legend" id="sbLegend">
          <span><i></i>Open desk</span>
          <span><i class="skip"></i>Left empty when shuffling</span>
          <span><i class="lock"></i>Locked seat</span>
          <span>${icon('star', '')}Front-row priority</span>
        </div></div>
      <aside class="sb-side" id="sbSide"></aside>
    </div>
  </div>`;
  const $ = s => root.querySelector(s);
  const roomEl = $('#sbRoom');
  const cid = () => ctx.classId();
  const cls = () => S.classes[cid()];
  const room = () => roomOf(cls());
  const roomId = () => { const c = cls(); return c && S.rooms[c.roomId] ? c.roomId : Object.keys(S.rooms)[0]; };
  const say = m => { ui.msg = m; $('#sbMsg').textContent = m; clearTimeout(say.t); say.t = setTimeout(() => { $('#sbMsg').textContent = ''; }, 6000); };

  // ---------- seat helpers ----------
  const editSeats = fn => patchClass(cid(), c => { c.seats = c.seats || {}; c.locked = c.locked || []; fn(c); });
  const deskOfStudent = (c, sid) => Object.keys(c.seats || {}).find(d => c.seats[d] === sid);
  function place(sid, deskId) {
    const c = cls(); if (!c) return;
    if ((c.locked || []).includes(deskId)) return say('That seat is locked. Unlock it first.');
    const from = deskOfStudent(c, sid);
    if (from && (c.locked || []).includes(from)) return say('That student is in a locked seat. Unlock it first.');
    editSeats(c => {
      const occ = c.seats[deskId];
      if (from) delete c.seats[from];
      c.seats[deskId] = sid;
      if (occ && occ !== sid && from) c.seats[from] = occ;
    });
  }
  function unseat(sid) {
    const c = cls(); const d = deskOfStudent(c, sid); if (!d) return;
    if ((c.locked || []).includes(d)) return say('That seat is locked. Unlock it first.');
    editSeats(c => { delete c.seats[d]; });
  }
  function swapDesks(a, b) {
    const c = cls(); if (a === b) return;
    if ((c.locked || []).some(d => d === a || d === b)) return say('One of those seats is locked.');
    editSeats(c => { const x = c.seats[a], y = c.seats[b]; if (y) c.seats[a] = y; else delete c.seats[a]; if (x) c.seats[b] = x; else delete c.seats[b]; });
  }

  // ---------- render ----------
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  function render() {
    const c = cls(); const r = room();
    root.querySelectorAll('#sbMode button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === ui.mode));
    $('#sbToolsSeats').hidden = ui.mode !== 'seats';
    $('#sbToolsLayout').hidden = ui.mode !== 'layout';
    roomEl.classList.toggle('layout', ui.mode === 'layout');
    $('#sbLegend').hidden = ui.mode !== 'seats';
    if (!c || !r) { roomEl.innerHTML = ''; $('#sbSide').innerHTML = '<p class="muted">Add a class on the Roster tab first.</p>'; return; }
    const rs = $('#sbRoomSel');
    const ro = Object.entries(S.rooms).map(([id, x]) => `<option value="${esc(id)}">${esc(x.name || 'Room')}</option>`).join('');
    if (rs.dataset.h !== ro) { rs.innerHTML = ro; rs.dataset.h = ro; }
    rs.value = roomId();

    const studs = Object.fromEntries((c.students || []).map(s => [s.id, s]));
    const seats = c.seats || {}; const locked = c.locked || [];
    roomEl.style.aspectRatio = `100 / ${r.h || 62}`;
    roomEl.innerHTML = roomItemsHTML(r, {
      inner: it => {
        if (it.kind !== 'desk') return `<span class="lbl">${esc(it.label || KINDS[it.kind])}</span>`;
        const s = studs[seats[it.id]];
        const badges = `${locked.includes(it.id) ? '<i class="bdg lock" title="Locked seat"><svg viewBox="0 0 24 24" width="1em" height="1em"><rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/></svg></i>' : ''}${s?.front ? `<i class="bdg" title="Front-row priority">${icon('star')}</i>` : ''}`;
        return `<span class="num">${esc(it.label || '')}</span>${badges}${s ? `<span class="nm">${esc(shortName(s))}</span>` : ''}`;
      },
      cls: it => [ui.sel === it.id ? 'sel' : '', it.kind === 'desk' && !seats[it.id] ? 'emptyd' : '', locked.includes(it.id) ? 'locked' : ''].join(' ')
    });
    if (ui.mode === 'layout' && ui.sel) {
      const n = roomEl.querySelector(`[data-id="${CSS.escape(ui.sel)}"]`);
      if (n) n.insertAdjacentHTML('beforeend', '<span class="rs" title="Resize"></span>');
    }
    renderSide(c, r, studs, seats, locked);
  }

  function renderSide(c, r, studs, seats, locked) {
    const side = $('#sbSide');
    if (side.contains(document.activeElement) && document.activeElement.matches('input[type=text],input:not([type]),input[type=number]')) return;
    if (ui.mode === 'layout') {
      const it = (r.items || []).find(i => i.id === ui.sel);
      side.innerHTML = `
        <div class="card"><h3>Room</h3>
          <div class="fld"><label for="sbRName">Name</label><input id="sbRName" value="${esc(r.name || '')}"></div>
          <div class="fld"><label for="sbRH">Room depth</label><input id="sbRH" type="range" min="36" max="110" step="1" value="${r.h || 62}"></div>
          <p class="muted small">Used by ${Object.values(S.classes).filter(x => x.roomId === roomId()).map(x => esc(x.name)).join(', ') || 'no classes'}. Seats are saved per class, so each class can sit differently in the same room.</p>
        </div>
        <div class="card"><h3>Add to the room</h3><div class="chips">${Object.entries(KINDS).map(([k, v]) => `<button class="chipbtn" data-add="${k}">${esc(v)}</button>`).join('')}<button class="chipbtn" data-add="row3">Desk group of 3</button></div></div>
        ${it ? `<div class="card"><h3>${esc(KINDS[it.kind] || 'Item')}${it.kind === 'desk' ? ' ' + esc(it.label || '') : ''}</h3>
          <div class="fld"><label for="sbILabel">${it.kind === 'desk' ? 'Desk number' : 'Label'}</label><input id="sbILabel" value="${esc(it.label || '')}"></div>
          <div class="grid2"><div class="fld"><label for="sbIW">Width</label><input id="sbIW" type="number" step="0.5" min="1" value="${it.w}"></div><div class="fld"><label for="sbIH">Depth</label><input id="sbIH" type="number" step="0.5" min="1" value="${it.h}"></div></div>
          <div class="btnrow"><button class="btn small" data-rot="-15">↺ 15°</button><button class="btn small" data-rot="15">↻ 15°</button><button class="btn small" data-rot="90">Turn 90°</button></div>
          ${it.kind === 'desk' ? `<label class="sw"><input type="checkbox" id="sbISkip" ${it.skip ? 'checked' : ''}><span>Leave empty when shuffling</span></label>` : ''}
          <div class="btnrow"><button class="btn small" id="sbIDup">Duplicate</button><button class="btn small danger" id="sbIDel">Delete</button></div>
          <p class="muted small">Drag to move, drag the corner to resize. Arrow keys nudge, Delete removes.</p></div>`
        : '<div class="card"><p class="muted">Select something in the room to change it. Drag to move it.</p></div>'}`;
      return;
    }
    // seats mode
    const unseated = (c.students || []).filter(s => !Object.values(seats).includes(s.id)).sort((a, b) => (a.first || '').localeCompare(b.first || ''));
    const d = (r.items || []).find(i => i.id === ui.sel && isSeat(i));
    const ds = d ? studs[seats[d.id]] : null;
    const opts = [...(c.students || [])].sort((a, b) => (a.first || '').localeCompare(b.first || '')).map(s => `<option value="${esc(s.id)}">${esc(fullName(s))}</option>`).join('');
    const pairs = (c.apart || []).map((p, i) => ({ ...p, i })).filter(p => studs[p.a] && studs[p.b]);
    const spread = S.config?.settings?.spread || 2.2;
    const front = (c.students || []).filter(s => s.front);
    const nLocked = locked.filter(x => seats[x]).length;
    side.innerHTML = `
      ${d ? `<div class="card"><h3>Desk ${esc(d.label || '')}</h3>
        <p>${ds ? esc(fullName(ds)) : '<span class="muted">Empty</span>'}</p>
        <div class="btnrow"><button class="btn small" id="sbLock">${locked.includes(d.id) ? 'Unlock seat' : 'Lock seat'}</button>${ds ? '<button class="btn small" id="sbUnseat">Move to unseated</button>' : ''}</div>
        <label class="sw"><input type="checkbox" id="sbSkip2" ${d.skip ? 'checked' : ''}><span>Leave empty when shuffling</span></label>
      </div>` : ''}
      <div class="card"><h3>Unseated <span class="count">${unseated.length}</span></h3>
        <div class="chips unseated" id="sbUnseated">${unseated.map(s => `<button class="stu${ui.selStudent === s.id ? ' sel' : ''}" data-sid="${esc(s.id)}">${esc(shortName(s))}</button>`).join('') || '<span class="muted small">Everyone has a seat.</span>'}</div>
        <p class="muted small">Drag a name onto a desk, or tap a name then tap a desk. Drag one desk onto another to swap.</p>
      </div>
      <details class="card fold" data-fold="rules"${ui.open.rules ? ' open' : ''}><summary><h3>Shuffle rules</h3><span class="fold-sum">${plural(pairs.length, 'pair')} apart · ${front.length} front row</span>${icon('chev')}</summary><div class="fold-body">
        <p class="muted small">Smart shuffle keeps ${plural(nLocked, 'locked seat')}, seats front-row students near the board, and keeps these pairs apart.</p>
        <div class="fld"><label for="sbSpread">Keep pairs apart by</label><select id="sbSpread">
          <option value="1.6" ${spread == 1.6 ? 'selected' : ''}>Not side by side</option>
          <option value="2.2" ${spread == 2.2 ? 'selected' : ''}>Not in the same desk group</option>
          <option value="3.2" ${spread == 3.2 ? 'selected' : ''}>Far apart</option></select></div>
        <h4>Do not sit together</h4>
        <ul class="pairs">${pairs.map(p => `<li>${esc(shortName(studs[p.a]))} &amp; ${esc(shortName(studs[p.b]))}<button class="ic" data-unpair="${p.i}" aria-label="Remove pair">✕</button></li>`).join('') || '<li class="muted small">No pairs yet.</li>'}</ul>
        <div class="pairadd"><select id="sbPA" aria-label="First student"><option value="">Student…</option>${opts}</select><select id="sbPB" aria-label="Second student"><option value="">Student…</option>${opts}</select><button class="btn small" id="sbPair">Add</button></div>
        <h4>Front-row priority</h4>
        <div class="chips">${front.map(s => `<button class="stu on" data-front="${esc(s.id)}" title="Remove">${esc(shortName(s))} ✕</button>`).join('')}<select id="sbFront" aria-label="Add front-row student"><option value="">Add…</option>${opts}</select></div>
      </div></details>
      <details class="card fold" data-fold="saved"${ui.open.saved ? ' open' : ''}><summary><h3>Saved arrangements</h3><span class="fold-sum">${(c.arrangements || []).length || 'None'}</span>${icon('chev')}</summary><div class="fold-body">
        <ul class="arr">${(c.arrangements || []).map(a => `<li><span>${esc(a.name)}</span><span class="muted small">${new Date(a.at).toLocaleDateString()}</span><button class="btn small" data-load="${esc(a.id)}">Use</button><button class="ic" data-delarr="${esc(a.id)}" aria-label="Delete">✕</button></li>`).join('') || '<li class="muted small">Save this seating to come back to it later.</li>'}</ul>
        <form class="pairadd" id="sbSave"><input id="sbSaveName" placeholder="Name, e.g. Test day" aria-label="Arrangement name"><button class="btn small" type="submit">${icon('bookmark')}Save current seats</button></form>
      </div></details>`;
  }

  // ---------- pointer interaction ----------
  let drag = null;
  const unit = () => roomEl.getBoundingClientRect().width / 100;
  const snapv = v => ui.snap ? Math.round(v * 2) / 2 : Math.round(v * 100) / 100;

  roomEl.addEventListener('pointerdown', e => {
    const node = e.target.closest('.it'); const r = room(); const c = cls();
    if (!r || !c) return;
    if (!node) { if (ui.mode === 'layout') { ui.sel = null; render(); } return; }
    const id = node.dataset.id; const it = r.items.find(i => i.id === id);
    if (ui.mode === 'layout') {
      e.preventDefault();
      const resize = e.target.classList.contains('rs');
      if (ui.sel !== id) { ui.sel = id; render(); }
      const n2 = roomEl.querySelector(`[data-id="${CSS.escape(id)}"]`);
      drag = { kind: resize ? 'resize' : 'move', id, sx: e.clientX, sy: e.clientY, x: it.x, y: it.y, w: it.w, h: it.h, node: n2, moved: false };
      roomEl.setPointerCapture(e.pointerId);
      return;
    }
    if (it.kind !== 'desk') return;
    drag = { kind: 'seat', desk: id, sid: c.seats?.[id], sx: e.clientX, sy: e.clientY, moved: false };
    roomEl.setPointerCapture(e.pointerId);
  });
  roomEl.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = (e.clientX - drag.sx), dy = (e.clientY - drag.sy);
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    const u = unit(); const r = room(); const H = r.h || 62;
    if (drag.kind === 'move') {
      const x = Math.max(-2, Math.min(100 - drag.w + 2, snapv(drag.x + dx / u))), y = Math.max(-2, Math.min(H - drag.h + 2, snapv(drag.y + dy / u)));
      drag.nx = x; drag.ny = y;
      drag.node.style.left = x + '%'; drag.node.style.top = (y / H * 100) + '%';
    } else if (drag.kind === 'resize') {
      const w = Math.max(2, snapv(drag.w + dx / u)), h = Math.max(1.5, snapv(drag.h + dy / u));
      drag.nw = w; drag.nh = h;
      drag.node.style.width = w + '%'; drag.node.style.height = (h / H * 100) + '%';
    } else if (drag.kind === 'seat' && drag.sid) ghostMove(e, drag.sid);
  });
  const endDrag = e => {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.kind === 'move' && d.moved && d.nx != null) patchRoom(roomId(), r => { const it = r.items.find(i => i.id === d.id); if (it) { it.x = d.nx; it.y = d.ny; } });
    else if (d.kind === 'resize' && d.moved && d.nw != null) patchRoom(roomId(), r => { const it = r.items.find(i => i.id === d.id); if (it) { it.w = d.nw; it.h = d.nh; } });
    else if (d.kind === 'seat') {
      ghostEnd();
      if (d.moved && d.sid && e) {
        const t = dropTarget(e);
        if (t?.desk) swapDesks(d.desk, t.desk);
        else if (t?.unseat) unseat(d.sid);
      } else if (!d.moved) tapDesk(d.desk);
    }
  };
  roomEl.addEventListener('pointerup', endDrag);
  roomEl.addEventListener('pointercancel', () => { ghostEnd(); drag = null; render(); });

  function tapDesk(deskId) {
    const c = cls();
    if (ui.selStudent) { place(ui.selStudent, deskId); ui.selStudent = null; ui.sel = deskId; render(); return; }
    if (ui.sel && ui.sel !== deskId && (c.seats?.[ui.sel] || c.seats?.[deskId])) { swapDesks(ui.sel, deskId); ui.sel = null; render(); return; }
    ui.sel = ui.sel === deskId ? null : deskId; render();
  }

  // ghost for dragging names
  let ghost = null;
  function ghostMove(e, sid) {
    const s = (cls().students || []).find(x => x.id === sid);
    if (!ghost) { ghost = document.createElement('div'); ghost.className = 'dragghost'; ghost.textContent = s ? shortName(s) : ''; document.body.appendChild(ghost); }
    ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px';
    root.querySelectorAll('.droph').forEach(n => n.classList.remove('droph'));
    const t = dropTarget(e);
    if (t?.node) t.node.classList.add('droph');
  }
  function ghostEnd() { ghost?.remove(); ghost = null; root.querySelectorAll('.droph').forEach(n => n.classList.remove('droph')); }
  function dropTarget(e) {
    if (ghost) ghost.style.display = 'none';
    const n = document.elementFromPoint(e.clientX, e.clientY);
    if (ghost) ghost.style.display = '';
    const desk = n?.closest?.('.sb-room .it.k-desk');
    if (desk) return { desk: desk.dataset.id, node: desk };
    const un = n?.closest?.('#sbUnseated');
    if (un) return { unseat: true, node: un };
    return null;
  }

  // dragging from the unseated list
  root.addEventListener('pointerdown', e => {
    const chip = e.target.closest('#sbUnseated .stu'); if (!chip) return;
    const sid = chip.dataset.sid; const sx = e.clientX, sy = e.clientY; let moved = false;
    const mv = ev => { if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return; moved = true; ghostMove(ev, sid); };
    const up = ev => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
      if (moved) { const t = dropTarget(ev); ghostEnd(); if (t?.desk) place(sid, t.desk); }
      else { ui.selStudent = ui.selStudent === sid ? null : sid; render(); }
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  });

  // ---------- toolbar + side panel events ----------
  $('#sbMode').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; ui.mode = b.dataset.v; ui.sel = null; ui.selStudent = null; render(); });
  $('#sbSnap').addEventListener('change', e => { ui.snap = e.target.checked; });
  $('#sbRoomSel').addEventListener('change', e => { patchClass(cid(), c => { c.roomId = e.target.value; }); ui.sel = null; });
  $('#sbRoomNew').addEventListener('click', () => {
    const id = uid('r'); setRoom(id, { name: 'New room', h: 62, items: [{ id: uid('i'), kind: 'board', x: 30, y: 0, w: 40, h: 3.5, rot: 0, label: 'Board' }] });
    patchClass(cid(), c => { c.roomId = id; }); say('New room made for this class. Add desks from the side panel.');
  });
  $('#sbRoomDup').addEventListener('click', () => {
    const r = room(); if (!r) return; const id = uid('r');
    setRoom(id, { ...clone(r), name: (r.name || 'Room') + ' copy' }); patchClass(cid(), c => { c.roomId = id; });
    say('Copied. This class now uses the copy; desk seats carry over.');
  });
  const r0name = () => room()?.name || 'this room';
  $('#sbRoomDel').addEventListener('click', e => {
    const b = e.currentTarget;
    const rid = roomId(); const others = Object.values(S.classes).filter(c => c.roomId === rid && c !== cls());
    if (Object.keys(S.rooms).length < 2) { closeMenu(b); return say('Keep at least one room.'); }
    if (others.length) { closeMenu(b); return say(`Other classes use this room (${others.map(c => c.name).join(', ')}). Switch them first.`); }
    confirmTap(b, `Tap again to delete ${r0name()}`, () => {
      const other = Object.keys(S.rooms).find(id => id !== rid);
      closeMenu(b); patchClass(cid(), c => { c.roomId = other; }); setRoom(rid, null); ui.sel = null;
    });
  });

  $('#sbShuffle').addEventListener('click', () => {
    const c = cls(), r = room(); if (!c || !r) return;
    const studs = (c.students || []).map(s => s.id);
    const usable = r.items.filter(i => isSeat(i) && !i.skip && !(c.locked || []).includes(i.id)).length;
    const res = smartShuffle({ items: r.items, seats: c.seats || {}, locked: c.locked || [], students: studs, front: (c.students || []).filter(s => s.front).map(s => s.id), apart: c.apart || [], spread: S.config?.settings?.spread || 2.2 });
    patchClass(cid(), x => { x.seats = res.seats; });
    let m = 'Shuffled.';
    if (res.violations) m += ` ${res.violations} pair(s) couldn't be kept apart in this room.`;
    if (res.unseated.length) m += ` ${res.unseated.length} student(s) didn't fit: only ${usable} open desks.`;
    say(m);
  });
  $('#sbClear').addEventListener('click', e => {
    const b = e.currentTarget;
    confirmTap(b, 'Tap again to clear unlocked seats', () => {
      closeMenu(b);
      editSeats(c => { Object.keys(c.seats).forEach(d => { if (!c.locked.includes(d)) delete c.seats[d]; }); });
      say('Cleared. Locked seats stayed put.');
    });
  });
  $('#sbPrint').addEventListener('click', async () => {
    const c = cls(), r = room(); if (!c || !r) return;
    const bytes = seatingPdf({ cls: c, room: r, teacher: S.config?.teacher || '' });
    const name = `${(c.name || 'Class').replace(/[^\w\- ]+/g, '').replace(/\s+/g, ' ').trim()} seating chart.pdf`;
    const dl = await getDownloads();
    if (dl) {
      try { await dl.save({ filename: name, data: new Blob([bytes], { type: 'application/pdf' }) }); say('Saved. Open the PDF and print it.'); }
      catch (err) { say(err?.code === 'declined' ? 'Download cancelled.' : 'Could not save the file here. Try from a computer browser.'); }
    } else {
      // outside Claude (local testing): normal browser download
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })); a.download = name; a.click();
    }
  });

  const side = $('#sbSide');
  side.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    const c = cls();
    if (t.dataset.add) {
      const r = room(); const k = t.dataset.add;
      const nextNum = () => String(Math.max(0, ...r.items.filter(isSeat).map(i => parseInt(i.label) || 0)) + 1);
      patchRoom(roomId(), rr => {
        if (k === 'row3') {
          let n = parseInt(nextNum());
          for (let i = 0; i < 3; i++) rr.items.push({ id: uid('d'), kind: 'desk', x: 40 + i * 10.1, y: 20, w: 9.6, h: 10, rot: 0, label: String(n++) });
        } else {
          const a = ADD[k]; const id = uid(k === 'desk' ? 'd' : 'i');
          rr.items.push({ id, kind: k, x: 50 - a.w / 2, y: (rr.h || 62) / 2 - a.h / 2, w: a.w, h: a.h, rot: 0, label: k === 'desk' ? nextNum() : a.label });
          ui.sel = id;
        }
      });
      return;
    }
    if (t.dataset.rot) { patchRoom(roomId(), r => { const it = r.items.find(i => i.id === ui.sel); if (it) it.rot = (((it.rot || 0) + Number(t.dataset.rot)) % 360 + 360) % 360; }); return; }
    if (t.id === 'sbIDup') { const nid = uid('i'); patchRoom(roomId(), r => { const it = r.items.find(i => i.id === ui.sel); if (it) r.items.push({ ...clone(it), id: nid, x: it.x + 2, y: it.y + 2, label: it.kind === 'desk' ? String(Math.max(0, ...r.items.filter(isSeat).map(i => parseInt(i.label) || 0)) + 1) : it.label }); }); ui.sel = nid; return; }
    if (t.id === 'sbIDel') { const id = ui.sel; patchRoom(roomId(), r => { r.items = r.items.filter(i => i.id !== id); }); ui.sel = null; return; }
    if (t.id === 'sbLock') { const d = ui.sel; editSeats(c => { c.locked = c.locked.includes(d) ? c.locked.filter(x => x !== d) : c.locked.concat(d); }); return; }
    if (t.id === 'sbUnseat') { const sid = c.seats?.[ui.sel]; if (sid) unseat(sid); return; }
    if (t.dataset.unpair != null) { const i = +t.dataset.unpair; patchClass(cid(), c => { c.apart = (c.apart || []).filter((_, j) => j !== i); }); return; }
    if (t.id === 'sbPair') {
      const a = $('#sbPA').value, b = $('#sbPB').value;
      if (!a || !b || a === b) return say('Pick two different students.');
      if ((c.apart || []).some(p => (p.a === a && p.b === b) || (p.a === b && p.b === a))) return say('That pair is already on the list.');
      patchClass(cid(), c => { c.apart = (c.apart || []).concat({ a, b }); }); return;
    }
    if (t.dataset.front) { const sid = t.dataset.front; patchClass(cid(), c => { const s = c.students.find(x => x.id === sid); if (s) s.front = false; }); return; }
    if (t.dataset.load) { const a = (c.arrangements || []).find(x => x.id === t.dataset.load); if (a) { patchClass(cid(), c => { c.seats = clone(a.seats); c.locked = clone(a.locked || []); if (a.roomId && S.rooms[a.roomId]) c.roomId = a.roomId; }); say(`Using "${a.name}".`); } return; }
    if (t.dataset.delarr) { const id = t.dataset.delarr; patchClass(cid(), c => { c.arrangements = (c.arrangements || []).filter(x => x.id !== id); }); return; }
    if (t.closest('#sbUnseated')) return; // handled by pointer code
  });
  // remember which fold cards are open, since the side panel is redrawn on every change
  side.addEventListener('toggle', e => { const f = e.target.dataset?.fold; if (f) ui.open[f] = e.target.open; }, true);
  side.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'sbRName') patchRoom(roomId(), r => { r.name = t.value; });
    if (t.id === 'sbRH') patchRoom(roomId(), r => { r.h = +t.value; });
    if (t.id === 'sbILabel' || t.id === 'sbIW' || t.id === 'sbIH') patchRoom(roomId(), r => {
      const it = r.items.find(i => i.id === ui.sel); if (!it) return;
      if (t.id === 'sbILabel') it.label = t.value; else if (+t.value > 0) it[t.id === 'sbIW' ? 'w' : 'h'] = +t.value;
    });
    if (t.id === 'sbISkip' || t.id === 'sbSkip2') patchRoom(roomId(), r => { const it = r.items.find(i => i.id === ui.sel); if (it) it.skip = t.checked; });
    if (t.id === 'sbSpread') ctx.patchSettings(s => { s.spread = +t.value; });
    if (t.id === 'sbFront' && t.value) { const sid = t.value; patchClass(cid(), c => { const s = c.students.find(x => x.id === sid); if (s) s.front = true; }); }
  });
  side.addEventListener('submit', e => {
    if (e.target.id !== 'sbSave') return; e.preventDefault();
    const name = $('#sbSaveName').value.trim() || `Seating ${new Date().toLocaleDateString()}`;
    const c = cls();
    patchClass(cid(), x => { x.arrangements = (x.arrangements || []).concat({ id: uid('s'), name, at: Date.now(), seats: clone(c.seats || {}), locked: clone(c.locked || []), roomId: c.roomId }); });
    say(`Saved "${name}".`);
  });

  // keyboard nudges in layout mode
  document.addEventListener('keydown', e => {
    if (!root.isConnected || root.hidden || ui.mode !== 'layout' || !ui.sel) return;
    if (e.target.closest?.('input,textarea,select')) return;
    const step = e.shiftKey ? 2 : .5;
    const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (mv) { e.preventDefault(); e.stopImmediatePropagation(); patchRoom(roomId(), r => { const it = r.items.find(i => i.id === ui.sel); if (it) { it.x += mv[0]; it.y += mv[1]; } }); }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopImmediatePropagation(); const id = ui.sel; patchRoom(roomId(), r => { r.items = r.items.filter(i => i.id !== id); }); ui.sel = null; }
  }, true);

  void setClass;
  ctx.layoutActive = () => ui.mode === 'layout' && !!ui.sel && !root.hidden;
  onChange(() => { if (!root.hidden && !drag) render(); });
  return { render, show: () => render() };
}
