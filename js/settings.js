// Settings: classroom, projector look, name privacy, cold call, clicker keys, account, backup.
import { S, onChange, patchConfig, exportAll, replaceAll, getDownloads, changePassword, signOutAll } from './store.js';
import { esc, keyName, classColor, setClassLook } from './util.js';
import { liveClass } from './actions.js';
import { icon, flashLabel, getAppearance, setAppearance, foldOpen } from './ui.js';

const THEMES = { chalk: 'Chalkboard', day: 'Daylight', hc: 'High contrast', ocean: 'Ocean', paper: 'Paper', grape: 'Grape', slate: 'Slate', cbold: 'Class colour · bold', clight: 'Class colour · light' };
const ACTS = { call: 'Cold call', pass: 'Pass and roll again', clear: 'Close the spotlight', timer: 'Start / pause timer', black: 'Blank the screen' };
// One choice instead of a length slider plus a suspense switch.
const ROLLS = { instant: { rollLen: 0, near: false }, quick: { rollLen: 2, near: false }, standard: { rollLen: 3.5, near: true }, dramatic: { rollLen: 5.5, near: true } };
const rollOf = s => { const l = s.rollLen ?? 3.5; return l <= 0 ? 'instant' : l <= 2.5 ? 'quick' : l <= 4.5 ? 'standard' : 'dramatic'; };

export function mountSettings(root) {
  let learning = null, editingKeys = false;
  root.innerHTML = `
  <div class="st-wrap">
    <details class="card set fold" data-fold-key="st-classroom"${foldOpen('st-classroom', false) ? ' open' : ''}><summary><h3>Classroom</h3><span class="fold-sum" id="stSum-classroom"></span>${icon('chev')}</summary><div class="fold-body">
      <div class="srow"><label class="stx" for="stTeacher"><b>Your name</b><span>As students know you. Printed on sub charts.</span></label><input id="stTeacher" placeholder="e.g. Mr. Smith"></div>
      <div class="srow"><label class="stx" for="stRoom"><b>Room</b><span>Shown at the top of this workspace.</span></label><input id="stRoom" placeholder="Room 239"></div>
    </div></details>

    <details class="card set fold" data-fold-key="st-device"${foldOpen('st-device', false) ? ' open' : ''}><summary><h3>This device</h3><span class="fold-sum" id="stSum-device"></span>${icon('chev')}</summary><div class="fold-body">
      <div class="srow"><div class="stx"><b>Appearance</b><span>Light or dark for this workspace and the phone remote on this device. Automatic follows the device's setting.</span></div><div class="seg" id="stLook"><button data-v="auto">Automatic</button><button data-v="light">Light</button><button data-v="dark">Dark</button></div></div>
    </div></details>

    <details class="card set fold" data-fold-key="st-projector"${foldOpen('st-projector', false) ? ' open' : ''}><summary><h3>Projector</h3><span class="fold-sum" id="stSum-projector"></span>${icon('chev')}</summary><div class="fold-body">
      <div class="srow wide"><div class="stx"><b>Look</b><span>Colours of the student screen. Each class's colour also shows as a stripe across the top. The two class colour looks change with each class.</span></div><div class="themes" id="stTheme" role="group" aria-label="Projector look"><button data-v="chalk" data-pt="chalk"><i><b></b><b></b><b></b></i>Chalkboard</button><button data-v="day" data-pt="day"><i><b></b><b></b><b></b></i>Daylight</button><button data-v="hc" data-pt="hc"><i><b></b><b></b><b></b></i>High contrast</button><button data-v="ocean" data-pt="ocean"><i><b></b><b></b><b></b></i>Ocean</button><button data-v="paper" data-pt="paper"><i><b></b><b></b><b></b></i>Paper</button><button data-v="grape" data-pt="grape"><i><b></b><b></b><b></b></i>Grape</button><button data-v="slate" data-pt="slate"><i><b></b><b></b><b></b></i>Slate</button><button data-v="cbold" data-pt="cbold" class="cl-look"><i><b></b><b></b><b></b></i>Class colour · bold</button><button data-v="clight" data-pt="clight" class="cl-look"><i><b></b><b></b><b></b></i>Class colour · light</button></div></div>
      <div class="srow"><div class="stx"><b>Names on desks</b><span>Last names, participation and flags never appear on the projector.</span></div><div class="seg" id="stNames"><button data-v="first">First name</button><button data-v="nick">Nickname</button><button data-v="initial">Name + initial</button></div></div>
      <div class="srow"><label class="stx" for="stSound"><b>Chime when the timer ends</b><span>Plays on the projector computer.</span></label><label class="sw"><input type="checkbox" id="stSound"></label></div>
    </div></details>

    <details class="card set fold" data-fold-key="st-coldcall"${foldOpen('st-coldcall', false) ? ' open' : ''}><summary><h3>Cold call</h3><span class="fold-sum" id="stSum-coldcall"></span>${icon('chev')}</summary><div class="fold-body">
      <div class="srow"><div class="stx"><b>Roll animation</b><span id="stRollHint"></span></div><div class="seg" id="stRoll"><button data-v="instant">Instant</button><button data-v="quick">Quick</button><button data-v="standard">Standard</button><button data-v="dramatic">Dramatic</button></div></div>
      <div class="srow" id="stStyleRow"><div class="stx"><b>Roll style</b><span>How the highlight moves before it lands.</span></div><div class="seg" id="stStyle"><button data-v="wheel">Around the room</button><button data-v="scatter">Random hops</button></div></div>
      <div class="srow"><label class="stx" for="stFair"><b>Show who has been called</b><span>Fade their desks and show how many are left this round.</span></label><label class="sw"><input type="checkbox" id="stFair"></label></div>
      <div class="srow"><label class="stx" for="stCallColor"><b>Use the class colour</b><span>The roll and the chosen student light up in the class's colour instead of the look's highlight colour.</span></label><label class="sw"><input type="checkbox" id="stCallColor"></label></div>
      <div class="srow"><label class="stx" for="stPass"><b>Allow pass</b><span>A student can pass and the roll goes again.</span></label><label class="sw"><input type="checkbox" id="stPass"></label></div>
    </div></details>

    <details class="card set fold" data-fold-key="st-keys"${foldOpen('st-keys', false) ? ' open' : ''}><summary><h3>Clicker and keyboard</h3><span class="fold-sum" id="stSum-keys"></span>${icon('chev')}</summary><div class="fold-body">
      <div class="srow"><div class="stx"><b>Keys</b><span>Work in the projector window and in this workspace.</span></div><button class="btn small" id="stKeysEdit"></button></div>
      <div class="keys" id="stKeys"></div>
    </div></details>

    <details class="card set fold" data-fold-key="st-account" id="stAcct" hidden${foldOpen('st-account', false) ? ' open' : ''}><summary><h3>Account</h3><span class="fold-sum" id="stSum-account"></span>${icon('chev')}</summary><div class="fold-body">
      <div class="srow"><div class="stx"><b>Signed in as</b><span id="stEmail"></span></div><button class="btn small" id="stSignOut">Sign out</button></div>
      <div class="srow"><div class="stx"><b>Password</b><span id="stAcctMsg" role="status">Signing out also clears the class data saved on this computer.</span></div>
        <form class="inlrow" id="stPwForm"><input type="password" id="stPw" autocomplete="new-password" placeholder="New password" aria-label="New password"><button class="btn small" type="submit">Change</button></form></div>
    </div></details>

    <details class="card set fold" data-fold-key="st-backup"${foldOpen('st-backup', false) ? ' open' : ''}><summary><h3>Backup</h3><span class="fold-sum" id="stSum-backup"></span>${icon('chev')}</summary><div class="fold-body">
      <div class="srow"><div class="stx"><b>Download a backup</b><span>Classes, rosters, rooms, seating, schedule and settings in one file.</span></div>
        <div class="btnrow"><button class="btn small" id="stCopy">${icon('copy')}Copy</button><button class="btn small" id="stExport">${icon('download')}Download</button></div></div>
      <div class="srow"><div class="stx"><b>Restore from a backup</b><span id="stDataMsg" role="status">Replaces everything in this classroom.</span></div>
        <label class="btn small" for="stImport">${icon('upload')}Choose file…</label><input type="file" id="stImport" accept=".json,application/json" hidden></div>
    </div></details>
  </div>`;
  const $ = s => root.querySelector(s);
  const st = () => S.config?.settings || {};
  const set = fn => patchConfig(c => fn(c.settings));
  const msg = m => { $('#stDataMsg').textContent = m; };

  function render() {
    if (!S.config) return;
    const s = st();
    if (document.activeElement !== $('#stTeacher')) $('#stTeacher').value = S.config.teacher || '';
    if (document.activeElement !== $('#stRoom')) $('#stRoom').value = S.config.room || '';
    const press = (sel, v) => root.querySelectorAll(sel + ' button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
    const roll = rollOf(s);
    root.querySelectorAll('.cl-look').forEach(b => setClassLook(b, classColor(liveClass()))); // preview in the colour of the class on the projector
    press('#stLook', getAppearance()); press('#stTheme', THEMES[s.theme] ? s.theme : 'chalk'); press('#stNames', s.names || 'nick'); press('#stStyle', s.rollStyle || 'wheel'); press('#stRoll', roll);
    $('#stRollHint').textContent = { instant: 'The name appears right away.', quick: 'A two-second roll.', standard: 'About three and a half seconds, with a near miss.', dramatic: 'A long roll with a near miss. Good for fun days.' }[roll];
    $('#stStyleRow').hidden = roll === 'instant';
    $('#stSound').checked = s.timerSound !== false; $('#stFair').checked = s.fair !== false; $('#stPass').checked = s.pass !== false; $('#stCallColor').checked = !!s.callColor;
    const keys = s.keys || {};
    $('#stKeysEdit').innerHTML = editingKeys ? 'Done' : `${icon('pencil')}Edit`;
    $('#stKeys').innerHTML = Object.entries(ACTS).map(([a, label]) => `<div class="keyrow"><span class="kact">${label}</span><span class="kchips">${
      editingKeys
        ? (keys[a] || []).map((k, i) => `<button class="kchip" data-act="${a}" data-i="${i}" aria-label="Remove ${esc(keyName(k))}">${esc(keyName(k))}${icon('x')}</button>`).join('') + `<button class="chipbtn${learning === a ? ' learn' : ''}" data-learn="${a}">${learning === a ? 'Press a key…' : `${icon('plus')}Add key`}</button>`
        : (keys[a] || []).map(k => `<kbd>${esc(keyName(k))}</kbd>`).join('') || '<span class="muted small">None</span>'
    }</span></div>`).join('');
    $('#stAcct').hidden = S.mode !== 'firebase';
    const sum = (k, t) => { root.querySelector('#stSum-' + k).textContent = t; };
    const keyCount = Object.values(keys).reduce((n, list) => n + (list || []).length, 0);
    sum('classroom', [S.config.teacher, S.config.room].filter(Boolean).join(' · ') || 'Add your name and room');
    sum('device', { auto: 'Automatic', light: 'Light', dark: 'Dark' }[getAppearance()]);
    sum('projector', [THEMES[s.theme] || THEMES.chalk, { first: 'first names', nick: 'nicknames', initial: 'name + initial' }[s.names || 'nick'], s.timerSound !== false ? 'chime on' : 'no chime'].join(' · '));
    sum('coldcall', [{ instant: 'Instant', quick: 'Quick', standard: 'Standard', dramatic: 'Dramatic' }[roll] + ' roll', s.pass !== false ? 'passes allowed' : 'no passes'].join(' · '));
    sum('keys', keyCount ? `${keyCount} key${keyCount === 1 ? '' : 's'} set` : 'No keys set');
    sum('account', S.email || '');
    sum('backup', 'Download or restore everything');
    $('#stEmail').textContent = S.email || '';
  }

  $('#stTheme').addEventListener('click', e => { const b = e.target.closest('button'); if (b) set(s => { s.theme = b.dataset.v; }); });
  root.querySelectorAll('.seg').forEach(seg => seg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (seg.id === 'stLook') { setAppearance(b.dataset.v); render(); return; }
    if (seg.id === 'stRoll') { set(s => { Object.assign(s, ROLLS[b.dataset.v]); }); return; }
    const k = { stTheme: 'theme', stNames: 'names', stStyle: 'rollStyle' }[seg.id];
    set(s => { s[k] = b.dataset.v; });
  }));
  $('#stTeacher').addEventListener('change', e => patchConfig(c => { c.teacher = e.target.value.trim(); }));
  $('#stRoom').addEventListener('change', e => patchConfig(c => { c.room = e.target.value.trim(); }));
  [['stSound', 'timerSound'], ['stFair', 'fair'], ['stPass', 'pass'], ['stCallColor', 'callColor']].forEach(([id, k]) => $('#' + id).addEventListener('change', e => set(s => { s[k] = e.target.checked; })));
  $('#stKeysEdit').addEventListener('click', () => { editingKeys = !editingKeys; learning = null; render(); });
  $('#stKeys').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.learn) { learning = learning === b.dataset.learn ? null : b.dataset.learn; render(); return; }
    if (b.dataset.act) { const a = b.dataset.act, i = +b.dataset.i; set(s => { s.keys[a] = (s.keys[a] || []).filter((_, j) => j !== i); }); }
  });
  document.addEventListener('keydown', e => {
    if (!learning || root.hidden) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const a = learning; learning = null;
    if (['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) { render(); return; }
    set(s => {
      s.keys = s.keys || {};
      Object.keys(s.keys).forEach(k => { s.keys[k] = (s.keys[k] || []).filter(x => x !== e.key); });
      s.keys[a] = (s.keys[a] || []).concat(e.key);
    });
  }, true);

  $('#stExport').addEventListener('click', async () => {
    const data = JSON.stringify(exportAll(), null, 2);
    const name = `classroom-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const dl = await getDownloads();
    if (dl) { try { await dl.save({ filename: name, data }); flashLabel($('#stExport'), 'Saved'); } catch (err) { msg(err?.code === 'declined' ? 'Cancelled.' : 'Could not save here. Use Copy instead.'); } }
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = name; a.click(); flashLabel($('#stExport'), 'Downloaded'); }
  });
  $('#stCopy').addEventListener('click', () => {
    navigator.clipboard.writeText(JSON.stringify(exportAll())).then(() => flashLabel($('#stCopy'), 'Copied'), () => flashLabel($('#stCopy'), 'Copy blocked'));
  });
  $('#stImport').addEventListener('change', async e => {
    const f = e.target.files?.[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (data.app !== 'room239-classroom' || !data.config) throw new Error('bad');
      replaceAll(data); msg(`Restored ${Object.keys(data.classes || {}).length} classes from ${f.name}.`);
    } catch (err) { msg("That file isn't a backup from this app."); }
    e.target.value = '';
  });

  $('#stPwForm').addEventListener('submit', async e => {
    e.preventDefault(); const pw = $('#stPw').value;
    const m = t => { $('#stAcctMsg').textContent = t; };
    if (pw.length < 8) return m('Use at least 8 characters.');
    try { await changePassword(pw); $('#stPw').value = ''; m('Password changed.'); }
    catch (err) { m(err?.code === 'auth/requires-recent-login' ? 'For safety, sign out and back in, then change it.' : 'Could not change the password.'); }
  });
  $('#stSignOut').addEventListener('click', () => signOutAll());
  onChange(() => { if (!root.hidden) render(); });
  return { render };
}
