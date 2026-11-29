// Live controls: the teacher dashboard ("Live" tab) and the phone remote (#remote).
// One switch per thing on the projector, sitting next to that thing's content.
import { S, onChange, patchClass, patchConfig } from './store.js';
import { savePlan, savePlanSoon, savePlanNow } from './planner.js';
import { esc, uid, fullName, shortName, detectPeriod, fmtClock, fmtDur, timerValue, blockOf, toMin, keyName, classColor, todayStr, planOf, noteDay, lastNote, fromDs, agendaFor, editAgenda, TILES, DEFAULT_LAYOUT, normLayout, layoutDoc } from './util.js';
import * as A from './actions.js';
import { icon, confirmTap, flashLabel } from './ui.js';

const PRESETS = [1, 3, 5, 10, 15];
const plain = s => String(s || '').replace(/\*\*|__|\*/g, '').replace(/\s+/g, ' ').trim();
// Shown in the "Add a tile" tray while arranging.
const TILE_DESC = {
  call: 'Pick a student at random', timer: 'Countdown or stopwatch. A running timer stays on the projector.',
  notes: 'Your notes for this class', screen: 'Switches for what the projector shows',
  att: 'Mark who is absent', groups: 'Split the class into random groups', peek: 'The next agenda item, to tick off quickly',
};
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function mountLive(root, { remote = false, status = null, workspaceUrl = '', openPlanner = null } = {}) {
  const open = { banner: false, agenda: true, att: false, call: true, timer: true, screen: true, notes: true, groups: true };
  try { Object.assign(open, JSON.parse(localStorage.getItem('room239-live-open') || '{}')); } catch (e) {}
  const saveOpen = () => { try { localStorage.setItem('room239-live-open', JSON.stringify(open)); } catch (e) {} };

  const tg = (k, title, sumId) => `<button class="fold-tg" data-fold-tg="${k}" aria-expanded="true"><h3>${title}</h3><span class="fold-sum" id="${sumId}"></span>${icon('chev', 'chev')}</button>`;
  root.innerHTML = `
  <div class="dash${remote ? ' is-remote' : ''}" data-tab="live">
    <header class="ctx">
      <div class="ctx-when">${openPlanner ? `<button class="ctx-date" id="lvDateBtn" title="Open the week planner"><h2 id="lvDate"></h2>${icon('calendar')}</button>` : '<h2 id="lvDate"></h2>'}<p id="lvNow"></p></div>
      <div class="ctx-proj">
        <details class="menu" id="lvPick">
          <summary class="btn pick" aria-label="Class on the projector">${icon('monitor')}<i class="cdot" id="lvPickDot"></i><span class="nm" id="lvPickName"></span>${icon('chev')}</summary>
          <div class="menu-pop" id="lvPickPop"></div>
        </details>
        <span class="pick-sub" id="lvPickSub"></span>
        <span class="sync rm-only" id="lvSync" hidden></span>
      </div>
      <button class="btn icon blank2" id="lvBlack2" aria-pressed="false" aria-label="Blank the projector" title="Blank the projector">${icon('eyeOff')}</button>
    </header>
    <div class="blank-note" id="lvBlankNote" role="status" hidden>${icon('eyeOff')}<span>The projector is blank.</span><button class="btn small" id="lvUnblank">Show screen</button></div>
    <ol class="day" id="lvBlocks" aria-label="Today's blocks" hidden></ol>

    <div class="arr-bar" id="lvArrBar" data-rt="live" hidden>
      <div class="arr-tx"><b>Arrange tiles</b><span class="hint">Drag a tile by its handle or use the arrows. ✕ hides it. ${remote ? 'This is the layout for phones.' : 'This layout is the same on every computer.'}</span></div>
      <details class="menu"><summary class="btn icon quiet" aria-label="More layout options">${icon('more')}</summary>
        <div class="menu-pop"><button class="mi" id="lvArrReset" data-keep>${icon('reset')}Go back to the standard layout</button></div></details>
      <button class="btn go" id="lvArrDone">${icon('check')}Done</button>
    </div>
    <div class="dash-grid">
      <div class="dash-col" id="lvCol0">
        <section class="card call" data-tile="call" data-rt="live" data-fold="call" aria-label="Cold call">
          <div class="card-head">${tg('call', 'Cold call', 'lvCallSum')}<span class="sub rm-only" id="lvLeftR"></span>
            <details class="menu"><summary class="ic" aria-label="More cold call options">${icon('more')}</summary>
              <div class="menu-pop"><button class="mi" id="lvRound" data-keep>${icon('reset')}Start a new round</button></div></details>
          </div>
          <div class="who idle" id="lvWho" aria-live="polite">Ready</div>
          <p class="who-sub" id="lvSub"></p>
          <button class="btn go big" id="lvCall"><span id="lvCallTx">Cold call</span><kbd id="lvKbd" hidden></kbd></button>
          <div class="call-slot" id="lvActsWrap" hidden><div class="call-acts">
            <button class="btn" id="lvPass" title="Pass and roll again">Pass</button>
            <button class="btn soft" id="lvPlus" title="Add a participation point">+1</button>
            <button class="btn" id="lvDone" title="Close the spotlight">Done</button>
          </div></div>
          <div class="prog" id="lvProg"><span id="lvLeft"></span><div class="bar"><i id="lvBar"></i></div></div>
        </section>

        <section class="card timer" data-tile="timer" data-rt="live" data-fold="timer" aria-label="Timer">
          <div class="card-head">${tg('timer', 'Timer', 'lvTimerSum')}
            <details class="menu"><summary class="menu-tx"><span id="lvModeTx">Countdown</span>${icon('chev')}</summary>
              <div class="menu-pop">
                <button class="mi" data-mode="down" role="menuitemradio">${icon('timer')}Countdown${icon('check', 'tick')}</button>
                <button class="mi" data-mode="up" role="menuitemradio">${icon('reset')}Stopwatch${icon('check', 'tick')}</button>
              </div></details>
          </div>
          <div class="timer-row">
            <div class="tval" id="lvTVal">5:00</div>
            <button class="btn icon" id="lvTMinus" aria-label="One minute less" title="One minute less">${icon('minus')}</button>
            <button class="btn icon" id="lvTPlus" aria-label="One minute more" title="One minute more">${icon('plus')}</button>
            <button class="btn go" id="lvTGo"></button>
            <button class="btn icon" id="lvTReset" aria-label="Reset timer" title="Reset">${icon('reset')}</button>
          </div>
          <div class="seg presets" id="lvPresets">${PRESETS.map(m => `<button data-min="${m}">${m}<span class="u">min</span></button>`).join('')}<button data-custom>Custom</button></div>
          <form class="tcustom" id="lvCustom" hidden><input id="lvTMin" type="number" min="0.5" max="180" step="0.5" inputmode="decimal" placeholder="Minutes" aria-label="Minutes"><button class="btn" type="submit">Set</button><button class="btn quiet" type="button" id="lvCustomX">Cancel</button></form>
        </section>

        <section class="card peek" data-tile="peek" data-rt="live" id="lvPeek" aria-label="Agenda">
          <div class="card-head"><span class="hint" id="lvPeekSum"></span><button class="btn ghost small" data-go="screen" data-open-agenda>Edit</button></div>
          <label class="peek-now"><input type="checkbox" class="ck" id="lvPeekCk"><span id="lvPeekTx"></span></label>
          <p class="peek-next" id="lvPeekNext"></p>
        </section>

        <section class="card notes" data-tile="notes" data-rt="live" data-fold="notes" id="lvNotes" aria-label="Notes">
          <div class="card-head">${tg('notes', 'Notes', 'lvNotesSum')}${openPlanner ? `<button class="btn ghost small" id="lvOpenPlanner">${icon('calendar')}Planner</button>` : ''}</div>
          <p class="hint" id="lvNotesFor"></p>
          <textarea id="lvNote" rows="4" placeholder="Plans and reminders for this class…" aria-label="Notes for this class"></textarea>
          <label class="note-done"><input type="checkbox" class="ck" id="lvNoteDone"><span>Done for this class</span></label>
          <p class="note-last" id="lvNoteLast" hidden></p>
        </section>
      </div>

      <div class="dash-col" id="lvCol1">
        <section class="card screen" data-tile="screen" data-rt="screen" data-fold="screen" aria-label="On the projector">
          <div class="card-head">${tg('screen', 'On the projector', 'lvScreenSum')}<button class="btn small" id="lvBlack"></button></div>
          <ul class="els">
            <li class="el" data-el="chart"><div class="el-row"><span class="el-ico">${icon('grid')}</span><div class="el-tx"><b>Seating chart</b><span id="lvChartSub"></span></div><label class="sw"><input type="checkbox" data-show="chart" aria-label="Show the seating chart"></label></div></li>
            <li class="el" data-el="banner"><div class="el-row"><span class="el-ico">${icon('banner')}</span><button class="el-tx" data-open="banner" aria-expanded="false" aria-controls="lvBody-banner"><b>Banner ${icon('chev')}</b><span id="lvBannerSub"></span></button><label class="sw"><input type="checkbox" data-show="banner" aria-label="Show the banner"></label></div>
              <div class="el-body" id="lvBody-banner"><textarea id="lvBText" rows="3" placeholder="Warm-up: write three sentences about…" aria-label="Banner text"></textarea><p class="hint">Use **bold** or *italics*.</p></div></li>
            <li class="el" data-el="agenda"><div class="el-row"><span class="el-ico">${icon('agenda')}</span><button class="el-tx" data-open="agenda" aria-expanded="true" aria-controls="lvBody-agenda"><b>Agenda ${icon('chev')}</b><span id="lvAgendaSub"></span></button><label class="sw"><input type="checkbox" data-show="agenda" aria-label="Show the agenda"></label></div>
              <div class="el-body" id="lvBody-agenda">
                <input class="ag-title" id="lvATitle" placeholder="Today" aria-label="Agenda title">
                <ul class="ag-edit" id="lvAList"></ul>
                <form class="ag-add" id="lvAAdd">${icon('plus')}<input id="lvANew" placeholder="Add item" aria-label="New agenda item" enterkeyhint="done" autocomplete="off"></form>
                <div class="ag-foot"><button class="btn quiet small" id="lvAUncheck" type="button">Uncheck all</button><button class="btn quiet small" id="lvAClear" type="button">Clear list</button></div>
              </div></li>
            <li class="el" data-el="groups"><div class="el-row"><span class="el-ico">${icon('users')}</span><div class="el-tx"><b>Groups</b><span id="lvGroupsSub"></span></div><label class="sw"><input type="checkbox" data-show="groups" aria-label="Show the groups"></label></div></li>
            <li class="el" data-el="timer"><div class="el-row"><span class="el-ico">${icon('timer')}</span><div class="el-tx"><b>Timer</b><span id="lvTimerSub"></span></div><label class="sw"><input type="checkbox" data-show="timer" aria-label="Show the timer"></label></div></li>
          </ul>
          ${remote && workspaceUrl ? `<div><a class="btn quiet small" href="${esc(workspaceUrl)}" target="_blank" rel="noopener">${icon('external')}Open the full workspace</a></div>` : ''}
        </section>

        <section class="card att-card" data-tile="att" id="lvAttBox" data-rt="live students" aria-label="Attendance">
          <button class="att-head" id="lvAttHead" aria-expanded="false"><span class="el-ico">${icon('users')}</span><b>Attendance</b><span class="muted small" id="lvAttSum"></span>${icon('chev', 'chev')}</button>
          <div class="att-body">
            <p class="hint">Tap a name to mark them absent. Cold call skips them and saves their turn.</p>
            <div class="att" id="lvAtt"></div>
            <div><button class="btn quiet small" id="lvAllHere">Mark everyone here</button></div>
          </div>
        </section>

        <section class="card groups" data-tile="groups" data-rt="live" data-fold="groups" aria-label="Random groups">
          <div class="card-head">${tg('groups', 'Random groups', 'lvGrpSum')}</div>
          <div class="grp-row"><span class="grp-l">People per group</span><div class="seg small" id="lvGrpSize">${[2, 3, 4, 5].map(n => `<button data-gs="${n}">${n}</button>`).join('')}</div>
            <button class="btn soft" id="lvGrpGo">${icon('shuffle')}<span id="lvGrpGoTx">Make groups</span></button></div>
          <ol class="grp-list" id="lvGrpList"></ol>
          <div class="grp-foot" id="lvGrpFoot"><span class="hint" id="lvGrpNote"></span><button class="btn small ghost" id="lvGrpShow">${icon('monitor')}Show on the projector</button><button class="btn quiet small" id="lvGrpClear">Clear</button></div>
        </section>
      </div>
    </div>

    <section class="card arr-tray" id="lvTray" data-rt="live" hidden><h3>Add a tile</h3><div class="tray-list" id="lvTrayList"></div></section>
    <div class="arr-open" id="lvArrOpen" data-rt="live"><button class="btn quiet small" id="lvArrange">${icon('grid')}Arrange tiles</button></div>

    <nav class="rtabs" aria-label="Remote sections">
      <button data-rtab="live" aria-selected="true">${icon('hand')}Live</button>
      <button data-rtab="screen" aria-selected="false">${icon('monitor')}Screen</button>
      <button data-rtab="students" aria-selected="false">${icon('users')}Students</button>
    </nav>
  </div>`;

  const $ = s => root.querySelector(s);
  const dash = $('.dash');
  const cid = () => A.liveClassId();
  const focused = n => document.activeElement === n;
  const sortedClasses = () => Object.entries(S.classes).sort((a, b) => (a[1].name || '').localeCompare(b[1].name || ''));
  let noteAt = null; // [classId, date] the Notes card is editing
  let gSize = 0; // people per group
  let arranging = false, dragTile = null, placeKey = '';
  let flash = 0, rt = 0, dragging = false, customOpen = false, focusNext = null;
  const say = msg => { const w = $('#lvWho'); w.textContent = msg; w.className = 'who msg'; flash = Date.now(); clearTimeout(say.t); say.t = setTimeout(render, 2600); };

  // ---------- render ----------
  function renderContext(cls) {
    const now = new Date();
    const p = detectPeriod(S.config, now, S.classes);
    const m = now.getHours() * 60 + now.getMinutes();
    const nameOf = x => (x.classId && S.classes[x.classId]?.name) || (x.block ? (x.block === 'H' ? 'Homeroom' : `${x.block} Block`) : x.name);
    $('#lvDate').textContent = now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
    const started = (p.periods || []).some(x => x.end && toMin(x.end) <= m);
    $('#lvNow').textContent = p.kind === 'off' ? p.label
      : p.now ? `${nameOf(p.now)} until ${fmtClock(p.now.end)}`
      : p.next ? `${started ? 'Between periods' : 'Before school'} · ${nameOf(p.next)} starts at ${fmtClock(p.next.start)}`
      : p.kind === 'rotation' && !p.periods.some(x => x.start) ? 'Add bell times on the Schedule tab to switch classes automatically'
      : p.kind === 'rotation' || p.kind === 'fixed' ? 'The school day is over'
      : 'Load the block calendar on the Schedule tab';

    const mine = new Set(Object.values(S.classes).map(blockOf).filter(Boolean));
    const bl = $('#lvBlocks');
    const showDay = p.kind === 'rotation' && p.periods?.length > 0;
    bl.hidden = !showDay;
    if (showDay) {
      const html = p.periods.map(x => {
        const isNow = p.now?.id === x.id, isNext = !p.now && p.next?.id === x.id;
        const past = !isNow && x.end && toMin(x.end) <= m;
        const c = [mine.has(x.block) ? 'mine' : '', past ? 'past' : '', isNow ? 'now' : '', isNext ? 'next' : ''].join(' ').trim();
        return `<li class="${c}" title="${esc(nameOf(x))}"><b>${x.block === 'H' ? 'HR' : esc(x.block)}</b><span>${x.start ? esc(fmtClock(x.start).replace(/ [AP]M$/, '')) : 'P' + x.n}</span>${isNow ? '<em>Now</em>' : isNext ? '<em>Next</em>' : ''}</li>`;
      }).join('');
      if (bl.dataset.h !== html) { bl.innerHTML = html; bl.dataset.h = html; }
    }

    // class picker
    const auto = !!S.live.auto;
    $('#lvPickName').textContent = cls?.name || 'No classes yet';
    $('#lvPickDot').style.setProperty('--c', classColor(cls) || 'transparent');
    const sub = $('#lvPickSub');
    sub.dataset.auto = auto;
    sub.textContent = remote ? (auto ? 'On the projector · follows the schedule' : 'On the projector · picked by hand') : (auto ? 'Follows the bell schedule' : 'Picked by hand');
    const pop = $('#lvPickPop');
    const items = `<div class="mlabel">Show on the projector</div>
      <button class="mi" data-pick="auto" role="menuitemradio" aria-checked="${auto}">${icon('calendar')}<span class="mtx">Follow the bell schedule<small>Changes class when the period changes</small></span>${icon('check', 'tick')}</button>
      <div class="msep"></div>` + sortedClasses().map(([id, c]) => `<button class="mi" data-pick="${esc(id)}" role="menuitemradio" aria-checked="${!auto && id === cid()}"><i class="cdot" style="--c:${classColor(c) || 'transparent'}"></i>${esc(c.name || 'Class')}${icon('check', 'tick')}</button>`).join('');
    if (pop.dataset.h !== items) { pop.innerHTML = items; pop.dataset.h = items; }
    if (status) { const s = $('#lvSync'); status(s); s.hidden = false; }
  }

  function render() {
    const live = S.live; const cls = S.classes[cid()]; const st = A.settings();
    renderContext(cls);
    const byId = Object.fromEntries((cls?.students || []).map(s => [s.id, s]));

    // blank screen
    const black = !!live.black;
    $('#lvBlack').innerHTML = black ? `${icon('eye')}<span>Show screen</span>` : `${icon('eyeOff')}<span>Blank screen</span>`;
    $('#lvBlack').classList.toggle('go', black);
    $('#lvBlack2').setAttribute('aria-pressed', black);
    $('#lvBlack2').innerHTML = icon(black ? 'eye' : 'eyeOff');
    $('#lvBlankNote').hidden = !black;

    // cold call
    const rolling = A.isRolling();
    const spot = live.spot && live.spot.cls === cid() ? live.spot : null;
    const { left, total } = A.leftThisRound(cls);
    const who = $('#lvWho');
    if (Date.now() - flash > 2500) {
      if (!cls) { who.textContent = 'No class yet'; who.className = 'who msg'; }
      else if (!total) { who.textContent = 'No one to call yet'; who.className = 'who msg'; }
      else if (rolling) { who.textContent = 'Rolling…'; who.className = 'who idle'; }
      else if (spot) { who.textContent = spot.ids.map(id => byId[id] ? fullName(byId[id]) : '').join(' & '); who.className = 'who'; }
      else { who.textContent = 'Ready'; who.className = 'who idle'; }
    }
    const one = spot && !rolling && spot.ids.length === 1 && byId[spot.ids[0]];
    $('#lvSub').textContent = !cls ? '' : !total ? (remote ? 'Seat students in the workspace first.' : 'Seat students on the Seating tab to use cold call.')
      : one ? plural(one.tally || 0, 'participation point') : '';
    $('#lvCall').disabled = rolling || !total;
    $('#lvCallTx').textContent = spot && !rolling ? 'Call next' : 'Cold call';
    const key = (st.keys?.call || [])[0];
    $('#lvKbd').hidden = remote || !key;
    if (key) $('#lvKbd').textContent = keyName(key);
    $('#lvActsWrap').hidden = !spot;
    $('#lvPass').hidden = st.pass === false;
    ['#lvPass', '#lvPlus', '#lvDone'].forEach(s => { $(s).disabled = rolling || !spot; });
    $('#lvProg').hidden = !total;
    $('#lvLeft').textContent = left ? `${left} of ${total} left this round` : 'Everyone has had a turn';
    $('#lvBar').style.width = total ? `${((total - left) / total) * 100}%` : '0';
    $('#lvLeftR').textContent = total ? `${left} of ${total} left` : '';
    clearTimeout(rt);
    if (rolling) rt = setTimeout(render, A.rollingUntil() - Date.now() + 60);

    // timer
    const t = live.timer;
    const up = t.mode === 'up';
    $('#lvModeTx').textContent = up ? 'Stopwatch' : 'Countdown';
    root.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-checked', b.dataset.mode === t.mode));
    $('#lvPresets').hidden = up;
    const mins = t.dur / 60000;
    root.querySelectorAll('#lvPresets [data-min]').forEach(b => b.setAttribute('aria-pressed', !up && +b.dataset.min === mins));
    root.querySelector('#lvPresets [data-custom]').setAttribute('aria-pressed', !up && (customOpen || !PRESETS.includes(mins)));
    $('#lvCustom').hidden = up || !customOpen;
    tick();

    // on the projector
    const w = live.widgets || {};
    const b = cls?.banner || {}; const ag = cls ? agendaFor(cls) : {};
    const items = ag.items || [];
    const shown = { chart: w.chart !== false, banner: w.banner !== false && !!b.on, agenda: w.agenda !== false && ag.on !== false, timer: w.timer !== false };
    root.querySelectorAll('[data-show]').forEach(i => {
      i.checked = shown[i.dataset.show];
      i.disabled = !cls && (i.dataset.show === 'banner' || i.dataset.show === 'agenda');
      i.closest('.el').classList.toggle('off', !i.checked);
    });
    const seated = Object.values(cls?.seats || {}).filter(id => byId[id]).length;
    $('#lvChartSub').textContent = !cls ? 'No class yet' : seated ? `${plural(seated, 'student')} seated` : 'No one seated yet';
    $('#lvBannerSub').textContent = plain(b.text) || 'Nothing written yet';
    const done = items.filter(i => i.done).length;
    $('#lvAgendaSub').textContent = items.length ? `${ag.title || 'Today'} · ${done} of ${items.length} done` : 'No items yet';
    ['banner', 'agenda'].forEach(k => {
      $('#lvBody-' + k).hidden = !open[k];
      root.querySelector(`[data-open="${k}"]`).setAttribute('aria-expanded', open[k]);
    });
    if (!focused($('#lvBText'))) $('#lvBText').value = b.text || '';
    if (!focused($('#lvATitle'))) $('#lvATitle').value = ag.title || '';
    renderAgenda(items);
    $('#lvAUncheck').hidden = !done;
    $('#lvAClear').hidden = !items.length;

    // agenda peek (phone)
    const cur = items.find(i => !i.done);
    const nxt = cur ? items.slice(items.indexOf(cur) + 1).find(i => !i.done) : null;
    $('#lvPeekSum').textContent = items.length ? `Agenda · ${done} of ${items.length} done` : 'Agenda';
    $('#lvPeekTx').textContent = cur ? plain(cur.text) : items.length ? 'All done' : 'Nothing on the agenda yet';
    $('#lvPeekCk').checked = !cur && !!items.length; $('#lvPeekCk').disabled = !cur; $('#lvPeekCk').dataset.id = cur?.id || '';
    $('#lvPeekNext').textContent = nxt ? `Then: ${plain(nxt.text)}` : '';

    // attendance
    const abs = A.absentToday(cls);
    const studs = [...(cls?.students || [])].sort((a, b2) => (a.first || '').localeCompare(b2.first || ''));
    $('#lvAttSum').textContent = !studs.length ? 'No students yet' : abs.length ? `${abs.length} absent` : `All ${studs.length} here`;
    const attHTML = studs.map(s => `<button class="attb${abs.includes(s.id) ? ' off' : ''}" data-sid="${esc(s.id)}" aria-pressed="${abs.includes(s.id)}">${esc(shortName(s))}</button>`).join('') || '<p class="muted">No students in this class yet.</p>';
    const att = $('#lvAtt'); if (att.dataset.h !== attHTML) { att.innerHTML = attHTML; att.dataset.h = attHTML; }
    $('#lvAllHere').hidden = !abs.length;
    $('#lvAttBox').classList.toggle('open', !remote && open.att);
    $('#lvAttHead').setAttribute('aria-expanded', !remote && open.att);

    // notes for this class (same note as the Planner tab; teacher-only)
    const ncid = cid();
    noteAt = cls ? [ncid, noteDay(S.config, S.classes, ncid)] : null;
    $('#lvNote').disabled = $('#lvNoteDone').disabled = !cls;
    let noteTx = '';
    if (noteAt) {
      const [, ds] = noteAt, note = planOf(cls, ds);
      noteTx = note.text;
      const when = ds === todayStr() ? 'Today' : `Next class, ${fromDs(ds).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}`;
      $('#lvNotesFor').textContent = `${when} · ${cls.name || 'this class'} · only you see these`;
      if (!focused($('#lvNote'))) $('#lvNote').value = note.text;
      $('#lvNoteDone').checked = note.done;
      const last = lastNote(cls, ds);
      $('#lvNoteLast').hidden = !last;
      if (last) $('#lvNoteLast').innerHTML = `<b>Last time, ${esc(fromDs(last.ds).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }))}:</b> ${esc(last.text.trim().replace(/\s*\n\s*/g, ' · '))}`;
    } else { $('#lvNotesFor').textContent = 'No class yet'; $('#lvNote').value = ''; $('#lvNoteLast').hidden = true; }

    // random groups
    const gr = A.groupsFor(cls);
    gSize = gSize || S.live.groups?.size || 3;
    root.querySelectorAll('[data-gs]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.gs === gSize));
    $('#lvGrpGoTx').textContent = gr ? 'Make new groups' : 'Make groups';
    $('#lvGrpGo').disabled = !(cls?.students || []).length;
    const grHTML = gr ? gr.list.map((g, i) => `<li><b>Group ${i + 1}</b><span>${g.map(id => byId[id] ? esc(shortName(byId[id])) : '').filter(Boolean).join(', ')}</span></li>`).join('') : '';
    const gl = $('#lvGrpList'); if (gl.dataset.h !== grHTML) { gl.innerHTML = grHTML; gl.dataset.h = grHTML; }
    gl.hidden = !gr;
    $('#lvGrpFoot').hidden = !gr;
    $('#lvGrpShow').hidden = !gr || gr.show;
    $('#lvGrpNote').textContent = !gr ? '' : gr.show ? 'Showing on the projector' : abs.length ? `${plural(abs.length, 'absent student')} left out` : '';
    const gIn = root.querySelector('[data-show=groups]');
    gIn.checked = !!gr?.show; gIn.disabled = !gr;
    gIn.closest('.el').classList.toggle('off', !gIn.checked);
    $('#lvGroupsSub').textContent = gr ? `${plural(gr.list.length, 'group')}${gr.show ? ' · in place of the seating chart' : ''}` : 'Make groups first';
    $('#lvGrpSum').textContent = gr ? `${plural(gr.list.length, 'group')}${gr.show ? ' · on the projector' : ''}` : '';

    // folded cards show a one-line summary
    const firstLine = t => (t || '').trim().split('\n')[0];
    $('#lvCallSum').textContent = !cls ? '' : rolling ? 'Rolling…' : spot ? who.textContent : total ? `${left} of ${total} left` : '';
    const showing = [gr?.show && 'Groups', shown.chart && !gr?.show && 'Seating chart', shown.banner && 'Banner', shown.agenda && 'Agenda', shown.timer && 'Timer'].filter(Boolean);
    $('#lvScreenSum').textContent = black ? 'Blank' : showing.join(', ') || 'Nothing showing';
    $('#lvNotesSum').textContent = firstLine(noteTx) || 'Nothing written';
    placeTiles();
    root.querySelectorAll('[data-fold]').forEach(sec => {
      const k = sec.dataset.fold;
      sec.classList.toggle('folded', !open[k]);
      sec.querySelector('[data-fold-tg]').setAttribute('aria-expanded', !!open[k]);
    });
  }

  function renderAgenda(items) {
    const list = $('#lvAList');
    const k = JSON.stringify(items.map(i => [i.id, i.done, i.indent]));
    if (list.dataset.k !== k && !dragging) {
      const ae = document.activeElement;
      const fid = focusNext || (list.contains(ae) ? ae.closest('li')?.dataset.id : null);
      const fcls = focusNext ? 'tx' : (ae?.classList?.contains('ck') ? 'ck' : 'tx');
      const pending = !focusNext && fid && fcls === 'tx' ? ae.value : null;
      const caret = !focusNext && fid && fcls === 'tx' ? ae.selectionStart : null;
      focusNext = null;
      list.dataset.k = k;
      list.innerHTML = items.map(it => `<li data-id="${esc(it.id)}" class="${it.indent ? 'ind' : ''}${it.done ? ' done' : ''}">
        <button class="grip" type="button" tabindex="-1" aria-hidden="true" title="Drag to reorder">${icon('grip')}</button>
        <input type="checkbox" class="ck" ${it.done ? 'checked' : ''} aria-label="Done">
        <input class="tx" value="${esc(it.text)}" aria-label="Agenda item" enterkeyhint="next">
        <span class="ops"><button class="ic" data-op="ind" type="button" aria-label="${it.indent ? 'Outdent' : 'Indent'}" title="${it.indent ? 'Outdent' : 'Indent'} (Tab)">${icon('indent')}</button><button class="ic danger" data-op="del" type="button" aria-label="Delete" title="Delete">${icon('x')}</button></span></li>`).join('') || '<li class="empty">Nothing on the agenda yet.</li>';
      if (fid) {
        const n = list.querySelector(`li[data-id="${CSS.escape(fid)}"] .${fcls}`);
        if (n) { if (pending != null) n.value = pending; n.focus(); if (caret != null) try { n.setSelectionRange(caret, caret); } catch (e) {} }
      }
    } else {
      list.querySelectorAll('li[data-id]').forEach(li => { const it = items.find(x => x.id === li.dataset.id); const tx = li.querySelector('.tx'); if (it && tx && !focused(tx)) tx.value = it.text; });
    }
  }

  function tick() {
    const t = S.live.timer; const v = timerValue(t);
    const up = t.mode === 'up';
    const val = fmtDur(Math.max(0, up ? v : Math.ceil(v / 1000) * 1000));
    const doneNow = !up && t.running && v <= 0;
    $('#lvTVal').textContent = val;
    $('#lvTVal').classList.toggle('done', doneNow);
    const pristine = !t.running && (up ? !t.base : (t.remaining ?? t.dur) === t.dur);
    const go = t.running ? (doneNow ? ['pause', 'Stop'] : ['pause', 'Pause']) : [ 'play', pristine ? 'Start' : 'Resume'];
    const goHTML = `${icon(go[0])}${go[1]}`;
    if ($('#lvTGo').dataset.h !== goHTML) { $('#lvTGo').innerHTML = goHTML; $('#lvTGo').dataset.h = goHTML; }
    $('#lvTMinus').hidden = $('#lvTPlus').hidden = up || !t.running || doneNow;
    $('#lvTReset').hidden = pristine;
    $('#lvTimerSum').textContent = $('#lvTimerSub').textContent = doneNow ? "Time's up" : t.running ? `Running · ${val}` : up ? (pristine ? 'Stopwatch' : `Stopwatch · paused at ${val}`) : pristine ? `${fmtDur(t.dur)} countdown` : `Paused at ${val}`;
  }

  // ---------- events ----------
  const editClass = fn => { const id = cid(); if (id) patchClass(id, fn); };
  const ag = fn => editClass(c => editAgenda(c, todayStr(), fn));
  const setTab = k => {
    dash.dataset.tab = k;
    root.querySelectorAll('[data-rtab]').forEach(b => b.setAttribute('aria-selected', b.dataset.rtab === k));
    window.scrollTo(0, 0);
  };

  $('#lvPickPop').addEventListener('click', e => {
    const b = e.target.closest('[data-pick]'); if (!b) return;
    if (b.dataset.pick === 'auto') A.setAuto(true); else A.setLiveClass(b.dataset.pick);
  });
  const toggleBlack = () => A.toggleBlack();
  $('#lvBlack').addEventListener('click', toggleBlack);
  $('#lvBlack2').addEventListener('click', toggleBlack);
  $('#lvUnblank').addEventListener('click', () => A.toggleBlack(false));

  $('#lvCall').addEventListener('click', () => { const r = A.coldCall(); if (r?.error && r.error !== 'busy') say(r.error); });
  $('#lvPass').addEventListener('click', () => A.pass());
  $('#lvDone').addEventListener('click', () => A.clearSpot());
  $('#lvPlus').addEventListener('click', () => {
    const spot = S.live.spot; if (!spot) return;
    spot.ids.forEach(id => A.addTally(spot.cls, id, 1));
    flashLabel($('#lvPlus'), 'Added', 1200);
  });
  $('#lvRound').addEventListener('click', e => {
    const b = e.currentTarget;
    confirmTap(b, 'Tap again to start a new round', () => { A.newRound(); b.closest('details').open = false; say('New round started'); });
  });

  root.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { customOpen = false; A.timerMode(b.dataset.mode); }));
  $('#lvPresets').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-custom')) { customOpen = !customOpen; render(); if (customOpen) $('#lvTMin').focus(); return; }
    customOpen = false; A.timerSet(+b.dataset.min * 60000);
  });
  $('#lvCustom').addEventListener('submit', e => {
    e.preventDefault(); const m = parseFloat($('#lvTMin').value);
    if (m > 0) { A.timerSet(Math.round(m * 60) * 1000); customOpen = false; $('#lvTMin').value = ''; render(); }
  });
  $('#lvCustomX').addEventListener('click', () => { customOpen = false; render(); });
  $('#lvTGo').addEventListener('click', () => A.timerStartPause());
  $('#lvTMinus').addEventListener('click', () => A.timerAdd(-60000));
  $('#lvTPlus').addEventListener('click', () => A.timerAdd(60000));
  $('#lvTReset').addEventListener('click', () => A.timerReset());

  // one switch per thing on the projector
  root.querySelectorAll('[data-show]').forEach(i => i.addEventListener('change', e => {
    const k = e.target.dataset.show, on = e.target.checked;
    if (k === 'chart' || k === 'timer') { A.setWidget(k, on); return; }
    if (k === 'groups') { A.showGroups(on); return; }
    editClass(c => {
      if (k === 'banner') c.banner = { ...(c.banner || {}), on };
      else c.agenda = { ...agendaFor(c), on };
    });
    if (on && S.live.widgets?.[k] === false) A.setWidget(k, true); // older setups had a second switch for these
  }));
  root.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.open; open[k] = !open[k]; saveOpen(); render(); }));

  let bt = 0;
  const saveBanner = () => editClass(c => { c.banner = { ...(c.banner || {}), text: $('#lvBText').value }; });
  $('#lvBText').addEventListener('input', () => { clearTimeout(bt); bt = setTimeout(saveBanner, 600); });
  $('#lvBText').addEventListener('change', () => { clearTimeout(bt); saveBanner(); });

  // agenda editing: Enter adds a line below, Tab indents, Backspace on an empty line removes it, Alt+↑/↓ moves
  $('#lvATitle').addEventListener('change', e => ag(a => { a.title = e.target.value; }));
  $('#lvAAdd').addEventListener('submit', e => {
    e.preventDefault(); const v = $('#lvANew').value.trim(); if (!v) return;
    ag(a => { a.items.push({ id: uid('a'), text: v, done: false }); }); $('#lvANew').value = '';
  });
  const list = $('#lvAList');
  const itemOf = el => el.closest('li[data-id]')?.dataset.id;
  const textTimers = {};
  list.addEventListener('input', e => {
    if (!e.target.classList.contains('tx')) return;
    const id = itemOf(e.target), v = e.target.value;
    clearTimeout(textTimers[id]); textTimers[id] = setTimeout(() => ag(a => { const it = a.items.find(x => x.id === id); if (it) it.text = v; }), 600);
  });
  list.addEventListener('change', e => {
    const id = itemOf(e.target); if (!id) return;
    if (e.target.classList.contains('ck')) ag(a => { const it = a.items.find(x => x.id === id); if (it) it.done = e.target.checked; });
    if (e.target.classList.contains('tx')) { clearTimeout(textTimers[id]); ag(a => { const it = a.items.find(x => x.id === id); if (it) it.text = e.target.value; }); }
  });
  list.addEventListener('click', e => {
    const b = e.target.closest('[data-op]'); if (!b) return; const id = itemOf(b);
    ag(a => {
      const i = a.items.findIndex(x => x.id === id); if (i < 0) return;
      if (b.dataset.op === 'del') a.items.splice(i, 1);
      if (b.dataset.op === 'ind') a.items[i].indent = !a.items[i].indent;
    });
  });
  list.addEventListener('keydown', e => {
    const tx = e.target; if (!tx.classList?.contains('tx')) return;
    const id = itemOf(tx); const li = tx.closest('li');
    const commit = a => { const it = a.items.find(x => x.id === id); if (it) it.text = tx.value; clearTimeout(textTimers[id]); };
    if (e.key === 'Enter') {
      e.preventDefault(); const nid = uid('a');
      ag(a => { commit(a); const i = a.items.findIndex(x => x.id === id); a.items.splice(i + 1, 0, { id: nid, text: '', done: false, indent: !!a.items[i]?.indent }); });
      focusNext = nid;
    } else if (e.key === 'Tab') {
      e.preventDefault(); ag(a => { commit(a); const it = a.items.find(x => x.id === id); if (it) it.indent = !e.shiftKey; });
    } else if (e.key === 'Backspace' && !tx.value) {
      e.preventDefault(); const prev = li.previousElementSibling?.querySelector('.tx');
      ag(a => { a.items = a.items.filter(x => x.id !== id); });
      if (prev) { prev.focus(); prev.setSelectionRange(prev.value.length, prev.value.length); } else $('#lvANew').focus();
    } else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault(); const d = e.key === 'ArrowUp' ? -1 : 1;
      ag(a => { commit(a); const i = a.items.findIndex(x => x.id === id), j = i + d; if (i < 0 || j < 0 || j >= a.items.length) return; [a.items[i], a.items[j]] = [a.items[j], a.items[i]]; });
    }
  });
  // drag to reorder by the grip (mouse and touch)
  list.addEventListener('pointerdown', e => {
    const g = e.target.closest('.grip'); if (!g) return;
    e.preventDefault();
    const li = g.closest('li'); dragging = true; li.classList.add('dragging');
    g.setPointerCapture(e.pointerId);
    const move = ev => {
      const sibs = [...list.querySelectorAll('li[data-id]:not(.dragging)')];
      const before = sibs.find(s => { const r = s.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; });
      if (before) { if (li.nextElementSibling !== before) list.insertBefore(li, before); } else if (list.lastElementChild !== li) list.appendChild(li);
    };
    const end = () => {
      g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', end); g.removeEventListener('pointercancel', end);
      li.classList.remove('dragging'); dragging = false;
      const order = [...list.querySelectorAll('li[data-id]')].map(x => x.dataset.id);
      list.dataset.k = '';
      ag(a => { a.items.sort((x, y) => order.indexOf(x.id) - order.indexOf(y.id)); });
    };
    g.addEventListener('pointermove', move); g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
  });
  $('#lvAUncheck').addEventListener('click', () => ag(a => a.items.forEach(i => { i.done = false; })));
  $('#lvAClear').addEventListener('click', e => confirmTap(e.currentTarget, 'Tap again to clear', () => ag(a => { a.items = []; })));

  $('#lvPeekCk').addEventListener('change', e => { const id = e.target.dataset.id; if (id) ag(a => { const it = a.items.find(x => x.id === id); if (it) it.done = true; }); });
  root.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { if (b.hasAttribute('data-open-agenda')) { open.agenda = true; saveOpen(); render(); } setTab(b.dataset.go); }));
  root.querySelectorAll('[data-rtab]').forEach(b => b.addEventListener('click', () => setTab(b.dataset.rtab)));

  $('#lvAttHead').addEventListener('click', () => {
    if (remote) { if (dash.dataset.tab === 'live') setTab('students'); return; }
    open.att = !open.att; saveOpen(); render();
  });
  $('#lvAtt').addEventListener('click', e => { const b = e.target.closest('[data-sid]'); if (b) A.toggleAbsent(cid(), b.dataset.sid); });
  $('#lvAllHere').addEventListener('click', () => editClass(c => { c.absent = null; }));

  // ---------- random groups ----------
  $('#lvGrpSize').addEventListener('click', e => { const b = e.target.closest('[data-gs]'); if (!b) return; gSize = +b.dataset.gs; if (A.groupsFor(S.classes[cid()])) A.makeClassGroups(gSize); else render(); });
  $('#lvGrpGo').addEventListener('click', () => A.makeClassGroups(gSize || 3));
  $('#lvGrpShow').addEventListener('click', () => A.showGroups(true));
  $('#lvGrpClear').addEventListener('click', e => confirmTap(e.currentTarget, 'Tap again to clear', () => A.clearGroups()));

  // ---------- arranging the tiles (layout saved in settings, same on every device) ----------
  const tileEl = id => root.querySelector(`[data-tile="${id}"]`);
  const allTiles = () => [...root.querySelectorAll('[data-tile]')];
  const colEls = () => remote ? [$('#lvCol0')] : [$('#lvCol0'), $('#lvCol1')];
  const getLayout = () => normLayout(A.settings().layout);
  const myCols = () => remote ? [getLayout().phone] : getLayout().desk;
  const saveCols = cols => patchConfig(c => { c.settings = c.settings || {}; const l = normLayout(c.settings.layout); if (remote) l.phone = cols[0]; else l.desk = cols; c.settings.layout = layoutDoc(l); });
  const editCols = fn => { const cols = myCols().map(c => [...c]); fn(cols); saveCols(cols); };

  // a bar shown on each tile while arranging
  allTiles().forEach(t => {
    const id = t.dataset.tile;
    t.insertAdjacentHTML('afterbegin', `<div class="tile-bar"><button class="tile-grip" type="button" aria-label="Drag to move ${esc(TILES[id])}" title="Drag to move">${icon('grip')}</button><b>${esc(TILES[id])}</b>
      <span class="tile-ops"><button class="ic" data-mv="up" type="button" aria-label="Move up" title="Move up">${icon('up')}</button><button class="ic" data-mv="down" type="button" aria-label="Move down" title="Move down">${icon('down')}</button>${remote ? '' : `<button class="ic" data-mv="swap" type="button" aria-label="Move to the other column" title="Move to the other column">${icon('swap')}</button>`}<button class="ic" data-mv="hide" type="button" aria-label="Hide ${esc(TILES[id])}" title="Hide">${icon('x')}</button></span></div>`);
  });

  function placeTiles() {
    const cols = myCols(), inL = new Set(cols.flat());
    const key = JSON.stringify(cols) + arranging;
    if (dragTile || key === placeKey) return;
    placeKey = key;
    const ce = colEls();
    // Move only what is out of place, so a box being typed in keeps its focus.
    cols.forEach((ids, ci) => ids.forEach((id, i) => { const t = tileEl(id), at = ce[ci].children[i]; if (t && at !== t) ce[ci].insertBefore(t, at || null); }));
    allTiles().forEach(t => {
      const id = t.dataset.tile, on = inL.has(id);
      if (!on && t.parentNode !== ce[ce.length - 1]) ce[ce.length - 1].appendChild(t);
      t.classList.toggle('tile-out', !on);
      if (remote) t.dataset.rt = [on && 'live', id === 'screen' && 'screen', id === 'att' && 'students'].filter(Boolean).join(' ') || 'none';
      const ops = t.querySelector('.tile-ops'), ci = cols.findIndex(c => c.includes(id)), i = ci >= 0 ? cols[ci].indexOf(id) : -1;
      ops.querySelector('[data-mv=up]').disabled = i <= 0;
      ops.querySelector('[data-mv=down]').disabled = ci < 0 || i >= cols[ci].length - 1;
    });
    const out = Object.keys(TILES).filter(id => !inL.has(id));
    $('#lvTrayList').innerHTML = out.map(id => `<button class="tray-add" data-add="${id}" type="button">${icon('plus')}<span><b>${esc(TILES[id])}</b><small>${esc(TILE_DESC[id])}</small></span></button>`).join('') || '<p class="hint">Every tile is already on the page.</p>';
  }

  function setArranging(on) {
    arranging = on;
    if (on) setTab('live');
    dash.classList.toggle('arranging', on);
    $('#lvArrBar').hidden = $('#lvTray').hidden = !on;
    $('#lvArrOpen').hidden = on;
    placeKey = ''; placeTiles();
  }
  $('#lvArrange').addEventListener('click', () => setArranging(true));
  $('#lvArrDone').addEventListener('click', () => setArranging(false));
  $('#lvArrReset').addEventListener('click', e => confirmTap(e.currentTarget, 'Tap again to reset the layout', () => { e.currentTarget.closest('details').open = false; saveCols(remote ? [DEFAULT_LAYOUT.phone] : DEFAULT_LAYOUT.desk); }));
  $('#lvTrayList').addEventListener('click', e => {
    const b = e.target.closest('[data-add]'); if (!b) return;
    editCols(cols => { const c = cols.reduce((a, x) => (x.length < a.length ? x : a), cols[0]); c.push(b.dataset.add); });
  });
  dash.addEventListener('click', e => {
    const b = e.target.closest('[data-mv]'); if (!b || !arranging) return;
    const id = b.closest('[data-tile]').dataset.tile, mv = b.dataset.mv;
    editCols(cols => {
      const ci = cols.findIndex(c => c.includes(id)); if (ci < 0) return;
      const c = cols[ci], i = c.indexOf(id);
      if (mv === 'hide') c.splice(i, 1);
      if (mv === 'up' && i > 0) [c[i - 1], c[i]] = [c[i], c[i - 1]];
      if (mv === 'down' && i < c.length - 1) [c[i + 1], c[i]] = [c[i], c[i + 1]];
      if (mv === 'swap' && cols.length > 1) { c.splice(i, 1); cols[1 - ci].push(id); }
    });
  });
  // drag by the handle (mouse and touch)
  dash.addEventListener('pointerdown', e => {
    const g = e.target.closest('.tile-grip'); if (!g || !arranging) return;
    e.preventDefault();
    const t = g.closest('[data-tile]'); dragTile = t; t.classList.add('tile-drag');
    const ce = colEls();
    const move = ev => {
      let col = ce[0];
      if (ce.length > 1) {
        const r0 = ce[0].getBoundingClientRect(), r1 = ce[1].getBoundingClientRect();
        const stacked = r1.top >= r0.bottom - 1;
        col = (stacked ? ev.clientY >= r1.top : ev.clientX >= r1.left) ? ce[1] : ce[0];
      }
      const sibs = [...col.children].filter(x => x.matches('[data-tile]:not(.tile-out)') && x !== t);
      const before = sibs.find(x => { const r = x.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; });
      if (before) { if (t.nextElementSibling !== before) col.insertBefore(t, before); }
      else if (sibs.length) { if (sibs[sibs.length - 1].nextElementSibling !== t) sibs[sibs.length - 1].after(t); }
      else if (col.firstElementChild !== t) col.prepend(t);
    };
    const end = () => {
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', end); document.removeEventListener('pointercancel', end);
      t.classList.remove('tile-drag'); dragTile = null;
      const cols = ce.map(c => [...c.children].filter(x => x.matches('[data-tile]:not(.tile-out)')).map(x => x.dataset.tile));
      placeKey = JSON.stringify(cols) + arranging;
      saveCols(cols);
    };
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  });

  // folding cards (remembered on this device)
  root.querySelectorAll('[data-fold-tg]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.foldTg; open[k] = !open[k]; saveOpen(); render(); }));

  // notes
  if (openPlanner) {
    $('#lvDateBtn').addEventListener('click', () => openPlanner());
    $('#lvOpenPlanner').addEventListener('click', () => noteAt ? openPlanner(...noteAt) : openPlanner());
  }
  $('#lvNote').addEventListener('input', e => { if (noteAt) savePlanSoon(...noteAt, e.target.value); });
  $('#lvNote').addEventListener('change', e => { if (noteAt) savePlanNow(...noteAt, e.target.value); });
  $('#lvNoteDone').addEventListener('change', e => { if (noteAt) savePlan(...noteAt, { done: e.target.checked }); });

  onChange(render);
  setInterval(tick, 250);
  setInterval(render, 15000);
  render();
}
