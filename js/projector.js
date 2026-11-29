// Student-facing projector view. Shows only display names — never full rosters, tallies or flags.
import { S, onChange, patchClass } from './store.js';
import { esc, mdInline, displayNames, detectPeriod, fmtClock, fmtDur, serpentine, center, todayStr, classColor, lum, inkOn, agendaFor, editAgenda, groupLists, setClassLook } from './util.js';
import { liveClassId, roomOf, absentToday, leftThisRound, settings, keyAction, runKeyAction, clearSpot } from './actions.js';
import { roomItemsHTML, nameSize } from './roomview.js';

const $ = (r, s) => r.querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));

export function mountProjector(root) {
  root.innerHTML = `
  <div class="pj" id="pj">
    <header class="pj-top">
      <div class="pj-title"><h1 id="pjClass">Classroom</h1><p id="pjPeriod"></p></div>
      <span class="pj-chip" id="pjLeft" hidden></span>
      <span class="pj-clock" id="pjClock"></span>
      <button class="pj-fs" id="pjFs" aria-label="Full screen" title="Full screen (F)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button>
    </header>
    <div class="pj-banner" id="pjBanner" hidden></div>
    <main class="pj-main" id="pjMain">
      <section class="pj-chart" id="pjChart"><div class="room pj-room" id="pjRoom"></div></section>
      <section class="pj-groups" id="pjGroups" hidden></section>
      <aside class="pj-side" id="pjSide">
        <div class="pj-card pj-timer" id="pjTimer"><div class="pj-tlabel" id="pjTLabel">Timer</div><div class="pj-tval" id="pjTVal">5:00</div><div class="pj-tbar"><i id="pjTBar"></i></div></div>
        <div class="pj-card pj-agenda" id="pjAgenda"></div>
      </aside>
    </main>
    <div class="pj-msg" id="pjMsg" hidden></div>
    <div class="pj-black" id="pjBlack" hidden></div>
  </div>`;

  const el = id => root.querySelector('#' + id);
  const pj = el('pj'), roomEl = el('pjRoom');
  let booted = false, roomKey = '', deskEl = {}, deskOf = {}, seenRoll = null, animating = false, spotKey = '', doneFor = 0;

  // ---------- sound (timer only) ----------
  let ac = null;
  const unlock = () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) {} };
  window.addEventListener('pointerdown', unlock, { once: false });
  window.addEventListener('keydown', unlock);
  const chime = () => {
    if (!ac || settings().timerSound === false) return;
    try {
      const t0 = ac.currentTime;
      [0, .35, .7].forEach((d, k) => [880, 1320].forEach(f => {
        const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f * (k === 2 ? 1.12 : 1);
        g.gain.setValueAtTime(.0001, t0 + d); g.gain.exponentialRampToValueAtTime(.22, t0 + d + .01); g.gain.exponentialRampToValueAtTime(.0001, t0 + d + .6);
        o.connect(g); g.connect(ac.destination); o.start(t0 + d); o.stop(t0 + d + .7);
      }));
    } catch (e) {}
  };

  // ---------- render ----------
  function render() {
    const st = settings();
    document.documentElement.dataset.pt = st.theme || 'chalk';
    const cid = liveClassId(); const cls = S.classes[cid];
    const room = roomOf(cls);
    const live = S.live;
    const w = live.widgets || {};

    if (!S.config || !cls || !room) {
      el('pjClass').textContent = S.config?.room || 'Classroom';
      el('pjMsg').hidden = false;
      el('pjMsg').textContent = !S.ready ? 'Connecting…' : 'Set up a class in the teacher workspace to fill this screen.';
      el('pjMain').hidden = true; el('pjBanner').hidden = true; el('pjLeft').hidden = true;
      el('pjBlack').hidden = !live.black;
      clock(); return;
    }
    el('pjMsg').hidden = true; el('pjMain').hidden = false;
    el('pjClass').textContent = cls.name || 'Class';
    const col = classColor(cls);
    el('pj').classList.toggle('has-blk', !!col);
    if (col) el('pj').style.setProperty('--blk', col);
    // Cold call highlight in the class colour (Settings → Cold call). Skipped when the colour
    // would vanish into the look's background (black on a dark look, very pale on a light one).
    setClassLook(document.documentElement, col); // for the class colour looks
    const darkLook = !['day', 'paper', 'clight'].includes(st.theme);
    const useCol = st.callColor && col && (darkLook ? lum(col) > .04 : lum(col) < .75);
    const chart = el('pjChart');
    if (useCol) { chart.style.setProperty('--pacc', col); chart.style.setProperty('--paccInk', inkOn(col)); }
    else { chart.style.removeProperty('--pacc'); chart.style.removeProperty('--paccInk'); }

    // banner
    const b = cls.banner || {};
    const showBanner = w.banner !== false && b.on && (b.text || '').trim();
    el('pjBanner').hidden = !showBanner;
    if (showBanner) el('pjBanner').innerHTML = mdInline(b.text).replace(/\n/g, '<br>');

    // agenda
    const ag = agendaFor(cls);
    const items = (ag.items || []);
    const showAgenda = w.agenda !== false && ag.on !== false && items.length > 0;
    el('pjAgenda').hidden = !showAgenda;
    if (showAgenda) {
      el('pjAgenda').innerHTML = `<h2>${esc(ag.title || 'Today')}</h2><ul>${items.map(it => `<li class="${it.done ? 'done' : ''} ${it.indent ? 'ind' : ''}"><button class="pj-check" data-ag="${esc(it.id)}" aria-pressed="${!!it.done}" aria-label="Mark done"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button><span>${mdInline(it.text)}</span></li>`).join('')}</ul>`;
    }
    el('pjTimer').hidden = w.timer === false;
    // random groups take the seating chart's place while they're on
    const gr = live.groups, showGroups = !!(gr?.show && gr.cls === cid && (gr.list || []).length);
    el('pjGroups').hidden = !showGroups;
    if (showGroups) {
      const nm = displayNames(cls.students || [], st.names || 'nick');
      const gl = groupLists(gr);
      const html = `<ol style="--gn:${gl.length}">${gl.map((g, i) => `<li><h2>Group ${i + 1}</h2><ul>${g.filter(id => nm[id]).map(id => `<li>${esc(nm[id])}</li>`).join('')}</ul></li>`).join('')}</ol>`;
      if (el('pjGroups').dataset.h !== html) { el('pjGroups').innerHTML = html; el('pjGroups').dataset.h = html; }
    }
    const showChart = w.chart !== false && !showGroups;
    el('pjChart').hidden = !showChart;
    el('pjSide').hidden = !showAgenda && w.timer === false;
    pj.classList.toggle('no-chart', !showChart && !showGroups);

    // fairness chip
    const { left, total } = leftThisRound(cls);
    el('pjLeft').hidden = st.fair === false || !total || !showChart;
    el('pjLeft').textContent = `${left} of ${total} left this round`;

    // room: rebuild only when layout/seating/names change
    const names = displayNames(cls.students || [], st.names || 'nick');
    const seats = cls.seats || {};
    const key = JSON.stringify([room.items, room.h, seats, names, cid]);
    if (key !== roomKey) {
      roomKey = key;
      roomEl.style.aspectRatio = `100 / ${room.h || 62}`;
      roomEl.style.setProperty('--rh', room.h || 62);
      deskOf = {};
      Object.entries(seats).forEach(([d, sid]) => { deskOf[sid] = d; });
      roomEl.innerHTML = roomItemsHTML(room, {
        inner: it => {
          if (it.kind !== 'desk') return `<span class="lbl">${esc(it.label || '')}</span>`;
          const sid = seats[it.id]; const n = sid ? names[sid] : '';
          return n ? `<span class="nm" style="font-size:${nameSize(n, it)}cqw">${esc(n)}</span>` : '';
        },
        cls: it => it.kind === 'desk' && !seats[it.id] ? 'emptyd' : ''
      }) + `<div class="reveal" id="pjReveal" hidden><div class="who" id="pjWho"></div><div class="sub" id="pjSub"></div></div>`;
      deskEl = {};
      roomEl.querySelectorAll('.it.k-desk').forEach(d => deskEl[d.dataset.id] = d);
      spotKey = '';
    }
    const called = st.fair === false ? [] : (cls.called || []);
    const abs = absentToday(cls);
    Object.entries(deskEl).forEach(([d, node]) => {
      const sid = seats[d];
      node.classList.toggle('called', !!sid && called.includes(sid));
      node.classList.toggle('absent', !!sid && abs.includes(sid));
    });
    roomEl.style.setProperty('--rh', room.h || 62);

    el('pjBlack').hidden = !live.black;
    handleSpot(cls, names, room);
    timerTick();
    clock();
  }

  function clock() {
    el('pjClock').textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const p = detectPeriod(S.config, new Date(), S.classes);
    let t = '';
    if (p.exception && !p.schedule) t = p.exception.note || 'No school today';
    else if (p.now) t = `${p.now.name} · until ${fmtClock(p.now.end)}`;
    else if (p.next) t = `Next: ${p.next.name} at ${fmtClock(p.next.start)}`;
    const date = new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
    el('pjPeriod').textContent = t ? `${date} · ${t}` : date;
  }

  // ---------- cold call spotlight ----------
  function clearWin() {
    roomEl.classList.remove('spot');
    roomEl.querySelectorAll('.win,.hop').forEach(n => n.classList.remove('win', 'hop'));
    const r = roomEl.querySelector('#pjReveal'); if (r) r.hidden = true;
  }

  function showReveal(ids, names, cls) {
    const r = roomEl.querySelector('#pjReveal'); if (!r) return;
    roomEl.classList.add('spot');
    ids.forEach(id => deskEl[deskOf[id]]?.classList.add('win'));
    el('pjWho').textContent = ids.map(id => names[id] || '').join(' & ');
    const st = settings();
    const { left } = leftThisRound(S.classes[liveClassId()] || cls);
    el('pjSub').textContent = st.fair === false ? '' : (left ? `${left} left this round` : 'Everyone has had a turn');
    // place the card where it covers no chosen desk
    const H = parseFloat(roomEl.style.getPropertyValue('--rh')) || 62;
    const rects = ids.map(id => deskEl[deskOf[id]]).filter(Boolean).map(n => {
      const top = parseFloat(n.style.top), h = parseFloat(n.style.height); return [top - 2, top + h + 2];
    });
    const bands = { mid: [33, 63], bot: [66, 97], top: [3, 34] };
    let best = 'mid', bestO = 1e9;
    for (const [k, [a, b]] of Object.entries(bands)) {
      const o = rects.reduce((s, [p, q]) => s + Math.max(0, Math.min(b, q) - Math.max(a, p)), 0);
      if (o < bestO - .01) { bestO = o; best = k; }
    }
    r.className = 'reveal r-' + best; r.hidden = false;
    void H;
  }

  async function animate(roll, names, room, cls) {
    animating = true;
    clearWin();
    const target = deskOf[roll.ids[0]];
    const seatsWithKids = Object.keys(deskEl).filter(d => (cls.seats || {})[d] && !absentToday(cls).includes(cls.seats[d]));
    const order = serpentine(room.items, seatsWithKids);
    // Clocks on two devices can disagree, so never trust more than part of the age.
    const ms = roll.len - Math.min(Math.max(0, Date.now() - roll.at), roll.len * 0.6) - 100;
    if (!target || !deskEl[target] || order.length < 2 || ms < 400) {
      animating = false; showReveal(roll.ids, names, cls); return;
    }
    let k = 6, ds = [];
    for (; k < 90; k++) { ds = Array.from({ length: k }, (_, i) => 45 + 385 * (i / (k - 1)) ** 2.4); if (ds.reduce((a, b) => a + b, 0) >= ms) break; }
    let path = [];
    if (roll.style === 'scatter') {
      let prev = null;
      for (let i = 0; i < k - 1; i++) { const c = order.filter(id => id !== prev && id !== target); prev = c[Math.floor(Math.random() * c.length)]; path.push(prev); }
      if (roll.near && k > 1) {
        const tc = center(room.items.find(i => i.id === target));
        let bestD = 1e9, nb = null;
        order.forEach(id => { if (id === target) return; const c = center(room.items.find(i => i.id === id)); const dd = Math.hypot(c.x - tc.x, (c.y - tc.y) * .7); if (dd < bestD) { bestD = dd; nb = id; } });
        if (nb) path[k - 2] = nb;
      }
      path.push(target);
    } else {
      const L = order.length, ti = order.indexOf(target);
      path = ds.map((_, i) => order[((ti - (k - 1 - i)) % L + L) % L]);
    }
    if (roll.near && k > 2) ds[k - 2] *= 1.7;
    let cur = null;
    for (let i = 0; i < path.length; i++) {
      if (S.live.roll?.seq !== roll.seq) { cur?.classList.remove('hop'); animating = false; return; }
      cur?.classList.remove('hop');
      cur = deskEl[path[i]]; cur?.classList.add('hop');
      if (i < path.length - 1) await sleep(ds[i]);
    }
    cur?.classList.remove('hop');
    animating = false;
    if (S.live.roll?.seq === roll.seq) showReveal(roll.ids, names, cls);
  }

  function handleSpot(cls, names, room) {
    const live = S.live; const cid = liveClassId();
    const roll = live.roll && live.roll.cls === cid ? live.roll : null;
    const spot = live.spot && live.spot.cls === cid ? live.spot : null;
    if (roll && roll.seq !== seenRoll) {
      const fresh = booted;
      seenRoll = roll.seq;
      if (fresh) { spotKey = 'r' + roll.seq; animate(roll, names, room, cls); return; }
    }
    if (S.ready) booted = true;
    if (animating) return;
    const k = spot ? spot.ids.join(',') + '|' + roomKey.length : '';
    if (k === spotKey && (spot ? roomEl.classList.contains('spot') : !roomEl.classList.contains('spot'))) {
      if (spot) { const { left } = leftThisRound(cls); const sub = el('pjSub'); if (sub && settings().fair !== false) sub.textContent = left ? `${left} left this round` : 'Everyone has had a turn'; }
      return;
    }
    spotKey = k;
    clearWin();
    if (spot) showReveal(spot.ids, names, cls);
  }

  // ---------- timer ----------
  function timerTick() {
    const t = S.live.timer; if (!t) return;
    const now = Date.now();
    const v = t.mode === 'up' ? (t.base || 0) + (t.running ? now - t.startedAt : 0) : (t.running ? t.endsAt - now : (t.remaining ?? t.dur));
    const done = t.mode !== 'up' && t.running && v <= 0;
    el('pjTLabel').textContent = t.mode === 'up' ? 'Stopwatch' : (done ? "Time's up" : (t.running ? 'Timer' : 'Timer · paused'));
    el('pjTVal').textContent = fmtDur(Math.max(0, t.mode === 'up' ? v : Math.ceil(v / 1000) * 1000));
    el('pjTBar').style.width = t.mode === 'up' ? '0%' : `${Math.max(0, Math.min(100, (v / (t.dur || 1)) * 100))}%`;
    el('pjTimer').classList.toggle('done', done);
    el('pjTimer').classList.toggle('run', !!t.running && !done);
    if (done && doneFor !== t.endsAt) { doneFor = t.endsAt; if (now - t.endsAt < 5000) chime(); }
  }

  // ---------- interactions ----------
  roomEl.addEventListener('click', () => {});
  el('pjAgenda').addEventListener('click', e => {
    const b = e.target.closest('[data-ag]'); if (!b) return;
    const cid = liveClassId();
    patchClass(cid, c => editAgenda(c, todayStr(), a => { const it = a.items.find(x => x.id === b.dataset.ag); if (it) it.done = !it.done; }));
  });
  el('pjBlack').addEventListener('dblclick', () => runKeyAction('black'));
  const fs = () => { try { const d = document; if (d.fullscreenElement) d.exitFullscreen(); else d.documentElement.requestFullscreen().catch(() => {}); } catch (e) {} };
  el('pjFs').addEventListener('click', fs);

  document.addEventListener('keydown', e => {
    if (e.target.closest?.('input,textarea,select,[contenteditable]')) return;
    if (e.target.tagName === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;
    const act = keyAction(e);
    if (act) { e.preventDefault(); runKeyAction(act); return; }
    if (e.key === 'f' || e.key === 'F') { e.preventDefault(); fs(); }
  });
  void clearSpot; void todayStr;

  onChange(render);
  setInterval(timerTick, 250);
  setInterval(render, 15000);
  render();
}
