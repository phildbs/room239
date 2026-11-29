// Live controls: the teacher dashboard ("Live" tab) and the phone remote (#remote).
import { S, onChange, patchClass, patchConfig } from './store.js';
import { esc, uid, fullName, shortName, detectPeriod, fmtClock, fmtDur, timerValue, blockOf } from './util.js';
import * as A from './actions.js';

export function mountLive(root, { compact = false } = {}) {
  let boardTab = 'agenda';
  root.innerHTML = `
  <div class="dash${compact ? ' in-ws' : ''}">
    <section class="today" aria-label="Today">
      <div class="today-top">
        <div><h2 id="lvDate"></h2><p id="lvNow" class="today-now"></p></div>
        <div class="onproj">
          <label for="lvClass">On the projector</label>
          <div class="onproj-row"><select id="lvClass"></select><label class="sw sm"><input type="checkbox" id="lvAuto"><span>Auto</span></label></div>
        </div>
      </div>
      <ol class="blocks" id="lvBlocks"></ol>
    </section>

    <div class="dash-grid">
      <div class="dash-main">
        <section class="card call">
          <div class="call-who"><div class="lv-who" id="lvWho">Ready</div><div class="muted" id="lvLeft"></div></div>
          <button class="btn big go" id="lvCall">Cold call</button>
          <div class="btnrow center">
            <button class="btn" id="lvPass">Pass · roll again</button>
            <button class="btn" id="lvPlus">+1 participation</button>
            <button class="btn" id="lvDone">Done</button>
          </div>
          <button class="btn ghost small" id="lvRound">Start a new round</button>
        </section>

        <section class="card timer">
          <div class="timer-row">
            <div class="lv-tval" id="lvTVal">5:00</div>
            <div class="timer-ctl">
              <button class="btn go" id="lvTGo">Start</button>
              <button class="btn" id="lvTReset">Reset</button>
            </div>
          </div>
          <div class="chips" id="lvPresets">${[1, 2, 3, 5, 10, 15].map(m => `<button class="chipbtn" data-min="${m}">${m}m</button>`).join('')}
            <button class="chipbtn" id="lvTMinus" aria-label="Minus one minute">−1</button><button class="chipbtn" id="lvTPlus" aria-label="Plus one minute">+1</button>
            <span class="custom"><input id="lvTMin" type="number" min="0.5" max="180" step="0.5" inputmode="decimal" aria-label="Custom minutes" placeholder="min"><button class="chipbtn" id="lvTSet">Set</button></span></div>
          <div class="seg small" id="lvTMode"><button data-v="down">Countdown</button><button data-v="up">Stopwatch</button></div>
        </section>
      </div>

      <div class="dash-side">
        <section class="card board">
          <div class="board-tabs" role="tablist">
            <button role="tab" data-bt="agenda">Agenda</button>
            <button role="tab" data-bt="banner">Banner</button>
          </div>
          <div class="board-pane" data-pane="agenda">
            <div class="inlrow"><input id="lvATitle" class="title-in" placeholder="Today" aria-label="Agenda title"><label class="sw sm"><input type="checkbox" id="lvAOn"><span>Show</span></label></div>
            <ul class="ag-edit" id="lvAList"></ul>
            <form class="ag-add" id="lvAAdd"><input id="lvANew" placeholder="Add an item" aria-label="New agenda item"><button class="btn" type="submit">Add</button></form>
            <div class="btnrow"><button class="btn ghost small" id="lvAUncheck">Uncheck all</button><button class="btn ghost small" id="lvAClear">Clear list</button></div>
          </div>
          <div class="board-pane" data-pane="banner" hidden>
            <textarea id="lvBText" rows="3" placeholder="Warm-up: write three sentences about…"></textarea>
            <div class="inlrow between"><span class="muted small">**bold** or *italics*</span><label class="sw sm"><input type="checkbox" id="lvBOn"><span>Show</span></label></div>
          </div>
        </section>

        <section class="card screen">
          <h3>Projector</h3>
          <div class="pills">
            <label class="pillt"><input type="checkbox" data-w="chart"><span>Seating chart</span></label>
            <label class="pillt"><input type="checkbox" data-w="banner"><span>Banner</span></label>
            <label class="pillt"><input type="checkbox" data-w="agenda"><span>Agenda</span></label>
            <label class="pillt"><input type="checkbox" data-w="timer"><span>Timer</span></label>
          </div>
          <div class="inlrow between"><button class="btn" id="lvBlack">Blank screen</button>
            <div class="seg small" id="lvTheme"><button data-v="chalk">Chalk</button><button data-v="day">Light</button><button data-v="hc">Bold</button></div></div>
        </section>

        <details class="card att-card" id="lvAttBox">
          <summary><span>Attendance</span><span class="muted small" id="lvAttSum"></span></summary>
          <p class="muted small">Tap a name to mark absent. Cold call skips them and saves their turn.</p>
          <div class="att" id="lvAtt"></div>
          <button class="btn ghost small" id="lvAllHere">Mark everyone here</button>
        </details>
      </div>
    </div>
  </div>`;

  const $ = s => root.querySelector(s);
  const cid = () => A.liveClassId();
  const focused = n => document.activeElement === n;
  let flash = 0, rt = 0;
  const say = msg => { $('#lvWho').textContent = msg; flash = Date.now(); };

  function renderToday() {
    const p = detectPeriod(S.config, new Date(), S.classes);
    $('#lvDate').textContent = new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
    const nowCls = p.now?.classId && S.classes[p.now.classId];
    $('#lvNow').textContent = p.kind === 'off' ? p.label
      : p.now ? `${p.now.name}${nowCls ? ` · ${nowCls.name}` : ''} · until ${fmtClock(p.now.end)}`
      : p.next ? `Next: ${p.next.name} at ${fmtClock(p.next.start)}`
      : p.kind === 'rotation' && !p.periods.some(x => x.start) ? 'Add bell times on the Schedule tab to switch classes automatically'
      : p.kind === 'rotation' ? 'School day is over'
      : S.config?.rotation ? '' : 'Load the block calendar on the Schedule tab';
    const mine = new Set(Object.values(S.classes).map(blockOf).filter(Boolean));
    const bl = $('#lvBlocks');
    bl.hidden = !p.periods?.length || p.kind !== 'rotation';
    bl.innerHTML = (p.periods || []).map(x => `<li class="${mine.has(x.block) ? 'mine' : ''}${p.now?.id === x.id ? ' now' : ''}"><b>${x.block === 'H' ? 'HR' : esc(x.block)}</b><span>${x.start ? esc(fmtClock(x.start).replace(/ [AP]M$/, '')) : 'P' + x.n}</span></li>`).join('');
  }

  function render() {
    const live = S.live; const cls = S.classes[cid()]; const st = A.settings();
    const opts = Object.entries(S.classes).sort((a, b) => (a[1].name || '').localeCompare(b[1].name || ''));
    const sel = $('#lvClass');
    const optHTML = opts.map(([id, c]) => `<option value="${esc(id)}">${esc(c.name || 'Class')}</option>`).join('') || '<option>No classes yet</option>';
    if (sel.dataset.h !== optHTML) { sel.innerHTML = optHTML; sel.dataset.h = optHTML; }
    sel.value = cid() || '';
    $('#lvAuto').checked = !!live.auto;
    renderToday();

    // cold call
    const rolling = A.isRolling();
    const spot = live.spot && live.spot.cls === cid() ? live.spot : null;
    const byId = Object.fromEntries((cls?.students || []).map(s => [s.id, s]));
    if (Date.now() - flash > 2500) {
      if (rolling) $('#lvWho').textContent = 'Rolling…';
      else if (spot) $('#lvWho').textContent = spot.ids.map(id => byId[id] ? fullName(byId[id]) : '').join(' & ');
      else $('#lvWho').textContent = 'Ready';
    }
    const { left, total } = A.leftThisRound(cls);
    $('#lvLeft').textContent = total ? `${left} of ${total} left this round` + (spot && !rolling && byId[spot.ids[0]] ? ` · ${byId[spot.ids[0]].tally || 0} participation` : '') : 'Seat students on the Seating tab to use cold call';
    $('#lvCall').disabled = rolling || !total;
    $('#lvPass').hidden = st.pass === false;
    $('#lvPass').disabled = rolling || !spot;
    $('#lvPlus').disabled = rolling || !spot;
    $('#lvDone').disabled = rolling || !spot;
    clearTimeout(rt);
    if (rolling) rt = setTimeout(render, A.rollingUntil() - Date.now() + 60);

    // timer
    const t = live.timer;
    root.querySelectorAll('#lvTMode button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === t.mode));
    $('#lvPresets').hidden = t.mode === 'up';
    $('#lvTGo').textContent = t.running ? 'Pause' : 'Start';
    tick();

    // board
    root.querySelectorAll('[data-bt]').forEach(b => b.setAttribute('aria-selected', b.dataset.bt === boardTab));
    root.querySelectorAll('[data-pane]').forEach(p => p.hidden = p.dataset.pane !== boardTab);
    const b = cls?.banner || {};
    $('#lvBOn').checked = !!b.on;
    if (!focused($('#lvBText'))) $('#lvBText').value = b.text || '';
    const ag = cls?.agenda || {};
    $('#lvAOn').checked = ag.on !== false;
    if (!focused($('#lvATitle'))) $('#lvATitle').value = ag.title || '';
    const list = $('#lvAList');
    const items = ag.items || [];
    const k = JSON.stringify(items.map(i => [i.id, i.done, i.indent]));
    if (list.dataset.k !== k && !list.contains(document.activeElement)) {
      list.dataset.k = k;
      list.innerHTML = items.map((it, i) => `<li data-id="${esc(it.id)}" class="${it.indent ? 'ind' : ''}">
        <input type="checkbox" class="ck" ${it.done ? 'checked' : ''} aria-label="Done">
        <input class="tx" value="${esc(it.text)}" aria-label="Agenda item">
        <span class="ops"><button class="ic" data-op="ind" aria-label="Indent" title="Indent">⇥</button><button class="ic" data-op="up" aria-label="Move up" ${i ? '' : 'disabled'}>↑</button><button class="ic" data-op="down" aria-label="Move down" ${i < items.length - 1 ? '' : 'disabled'}>↓</button><button class="ic" data-op="del" aria-label="Delete">✕</button></span></li>`).join('') || '<li class="muted small empty">No items yet.</li>';
    } else {
      list.querySelectorAll('li[data-id]').forEach(li => { const it = items.find(x => x.id === li.dataset.id); const tx = li.querySelector('.tx'); if (it && tx && !focused(tx)) tx.value = it.text; });
    }
    // projector
    root.querySelectorAll('[data-w]').forEach(i => i.checked = live.widgets?.[i.dataset.w] !== false);
    $('#lvBlack').textContent = live.black ? 'Show screen' : 'Blank screen';
    $('#lvBlack').classList.toggle('go', !!live.black);
    root.querySelectorAll('#lvTheme button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === (st.theme || 'chalk')));
    // attendance
    const abs = A.absentToday(cls);
    const studs = [...(cls?.students || [])].sort((a, b) => (a.first || '').localeCompare(b.first || ''));
    $('#lvAttSum').textContent = !studs.length ? '' : abs.length ? `${abs.length} absent` : 'Everyone here';
    $('#lvAtt').innerHTML = studs.map(s => `<button class="attb${abs.includes(s.id) ? ' off' : ''}" data-sid="${esc(s.id)}" aria-pressed="${abs.includes(s.id)}">${esc(shortName(s))}</button>`).join('') || '<p class="muted">No students in this class yet.</p>';
    $('#lvAllHere').hidden = !abs.length;
  }

  function tick() {
    const t = S.live.timer; const v = timerValue(t);
    $('#lvTVal').textContent = fmtDur(Math.max(0, t.mode === 'up' ? v : Math.ceil(v / 1000) * 1000));
    $('#lvTVal').classList.toggle('done', t.mode !== 'up' && t.running && v <= 0);
  }

  // ---------- events ----------
  $('#lvClass').addEventListener('change', e => A.setLiveClass(e.target.value));
  $('#lvAuto').addEventListener('change', e => A.setAuto(e.target.checked));
  $('#lvCall').addEventListener('click', () => { const r = A.coldCall(); if (r?.error && r.error !== 'busy') say(r.error); });
  $('#lvPass').addEventListener('click', () => A.pass());
  $('#lvDone').addEventListener('click', () => A.clearSpot());
  $('#lvPlus').addEventListener('click', () => {
    const spot = S.live.spot; if (!spot) return;
    spot.ids.forEach(id => A.addTally(spot.cls, id, 1));
    const b = $('#lvPlus'); b.textContent = 'Added +1'; setTimeout(() => b.textContent = '+1 participation', 1200);
  });
  let roundArm = 0;
  $('#lvRound').addEventListener('click', e => {
    if (Date.now() - roundArm > 3000) { roundArm = Date.now(); e.target.textContent = 'Tap again to start a new round'; setTimeout(() => e.target.textContent = 'Start a new round', 3000); return; }
    roundArm = 0; A.newRound(); e.target.textContent = 'New round started';
  });
  root.querySelector('#lvTMode').addEventListener('click', e => { const b = e.target.closest('button'); if (b) A.timerMode(b.dataset.v); });
  $('#lvPresets').addEventListener('click', e => { const b = e.target.closest('[data-min]'); if (b) A.timerSet(+b.dataset.min * 60000); });
  $('#lvTSet').addEventListener('click', () => { const m = parseFloat($('#lvTMin').value); if (m > 0) A.timerSet(Math.round(m * 60) * 1000); });
  $('#lvTGo').addEventListener('click', () => A.timerStartPause());
  $('#lvTMinus').addEventListener('click', () => A.timerAdd(-60000));
  $('#lvTPlus').addEventListener('click', () => A.timerAdd(60000));
  $('#lvTReset').addEventListener('click', () => A.timerReset());
  root.querySelector('.board-tabs').addEventListener('click', e => { const b = e.target.closest('[data-bt]'); if (b) { boardTab = b.dataset.bt; render(); } });

  const editClass = fn => { const id = cid(); if (id) patchClass(id, fn); };
  $('#lvBOn').addEventListener('change', e => editClass(c => { c.banner = { ...(c.banner || {}), on: e.target.checked }; }));
  let bt = 0;
  const saveBanner = () => editClass(c => { c.banner = { ...(c.banner || {}), text: $('#lvBText').value }; });
  $('#lvBText').addEventListener('input', () => { clearTimeout(bt); bt = setTimeout(saveBanner, 700); });
  $('#lvBText').addEventListener('change', () => { clearTimeout(bt); saveBanner(); });

  const ag = fn => editClass(c => { c.agenda = c.agenda || { title: '', items: [], on: true }; c.agenda.items = c.agenda.items || []; fn(c.agenda); });
  $('#lvAOn').addEventListener('change', e => ag(a => { a.on = e.target.checked; }));
  $('#lvATitle').addEventListener('change', e => ag(a => { a.title = e.target.value; }));
  $('#lvAAdd').addEventListener('submit', e => {
    e.preventDefault(); const v = $('#lvANew').value.trim(); if (!v) return;
    ag(a => { a.items.push({ id: uid('a'), text: v, done: false }); a.on = a.on !== false; }); $('#lvANew').value = '';
  });
  const list = $('#lvAList');
  list.addEventListener('change', e => {
    const li = e.target.closest('li[data-id]'); if (!li) return; const id = li.dataset.id;
    if (e.target.classList.contains('ck')) ag(a => { const it = a.items.find(x => x.id === id); if (it) it.done = e.target.checked; });
    if (e.target.classList.contains('tx')) ag(a => { const it = a.items.find(x => x.id === id); if (it) it.text = e.target.value; });
  });
  list.addEventListener('click', e => {
    const b = e.target.closest('[data-op]'); if (!b) return; const id = b.closest('li').dataset.id; b.blur();
    ag(a => {
      const i = a.items.findIndex(x => x.id === id); if (i < 0) return;
      if (b.dataset.op === 'del') a.items.splice(i, 1);
      if (b.dataset.op === 'ind') a.items[i].indent = !a.items[i].indent;
      if (b.dataset.op === 'up' && i > 0) [a.items[i - 1], a.items[i]] = [a.items[i], a.items[i - 1]];
      if (b.dataset.op === 'down' && i < a.items.length - 1) [a.items[i + 1], a.items[i]] = [a.items[i], a.items[i + 1]];
    });
  });
  $('#lvAUncheck').addEventListener('click', () => ag(a => a.items.forEach(i => i.done = false)));
  let clearArm = 0;
  $('#lvAClear').addEventListener('click', e => {
    if (Date.now() - clearArm > 3000) { clearArm = Date.now(); e.target.textContent = 'Tap again to clear'; setTimeout(() => e.target.textContent = 'Clear list', 3000); return; }
    ag(a => { a.items = []; }); e.target.textContent = 'Clear list';
  });

  root.querySelectorAll('[data-w]').forEach(i => i.addEventListener('change', e => A.setWidget(e.target.dataset.w, e.target.checked)));
  $('#lvBlack').addEventListener('click', () => A.toggleBlack());
  $('#lvTheme').addEventListener('click', e => { const b = e.target.closest('button'); if (b) patchConfig(c => { c.settings.theme = b.dataset.v; }); });
  $('#lvAtt').addEventListener('click', e => { const b = e.target.closest('[data-sid]'); if (b) A.toggleAbsent(cid(), b.dataset.sid); });
  $('#lvAllHere').addEventListener('click', () => editClass(c => { c.absent = null; }));

  onChange(render);
  setInterval(tick, 250);
  setInterval(render, 15000);
  render();
}
