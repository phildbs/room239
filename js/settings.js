// Settings: projector look, name privacy, cold call options, clicker keys, backup.
import { S, onChange, patchConfig, exportAll, replaceAll, getDownloads, changePassword, signOutAll } from './store.js';
import { esc } from './util.js';

const ACTS = { call: 'Cold call', pass: 'Pass and roll again', clear: 'Close the spotlight', timer: 'Start / pause timer', black: 'Blank the screen' };
const keyName = k => ({ ' ': 'Space', ArrowRight: '→', ArrowLeft: '←', ArrowUp: '↑', ArrowDown: '↓', Escape: 'Esc', PageDown: 'Page Down', PageUp: 'Page Up', '.': 'Period (.)' }[k] || (k.length === 1 ? k.toUpperCase() : k));

export function mountSettings(root, ctx) {
  let learning = null;
  root.innerHTML = `
  <div class="st-wrap">
    <section class="card"><h3>Classroom</h3>
      <div class="grid2"><div class="fld"><label for="stTeacher">Teacher name (printed on sub charts)</label><input id="stTeacher" placeholder="e.g. Mr. Smith"></div>
      <div class="fld"><label for="stRoom">Room</label><input id="stRoom" placeholder="Room 239"></div></div>
    </section>
    <section class="card"><h3>Projector</h3>
      <div class="fld"><label>Look</label><div class="seg" id="stTheme"><button data-v="chalk">Chalkboard</button><button data-v="day">Daylight</button><button data-v="hc">High contrast</button></div></div>
      <div class="fld"><label>Names on the projector</label><div class="seg" id="stNames"><button data-v="first">First name</button><button data-v="nick">Nickname if set</button><button data-v="initial">Name + last initial</button></div>
      <p class="muted small">Last names, participation counts and skip/front-row flags never appear on the projector.</p></div>
      <label class="sw"><input type="checkbox" id="stSound"><span>Chime when the timer ends</span></label>
    </section>
    <section class="card"><h3>Cold call</h3>
      <label class="sw"><input type="checkbox" id="stFair"><span>Visible fairness: fade students already called and show how many are left</span></label>
      <label class="sw"><input type="checkbox" id="stPass"><span>Allow pass and roll again</span></label>
      <label class="sw"><input type="checkbox" id="stNear"><span>Near-miss suspense</span></label>
      <div class="fld"><label for="stLen">Roll length <output id="stLenOut"></output></label><input type="range" id="stLen" min="2" max="6" step="0.5"></div>
      <div class="fld"><label>Roll style</label><div class="seg" id="stStyle"><button data-v="wheel">Around the room</button><button data-v="scatter">Random hops</button></div></div>
    </section>
    <section class="card"><h3>Clicker and keyboard</h3>
      <p class="muted small">Works on the projector window and this workspace. To teach the app a clicker button, tap "Add key", then press the button.</p>
      <div class="keys" id="stKeys"></div>
    </section>
    <section class="card" id="stAcct" hidden><h3>Account</h3>
      <p>Signed in as <b id="stEmail"></b></p>
      <form class="pairadd" id="stPwForm"><input type="password" id="stPw" autocomplete="new-password" placeholder="New password (8+ characters)" aria-label="New password"><button class="btn small" type="submit">Change password</button></form>
      <div class="btnrow"><button class="btn" id="stSignOut">Sign out on this device</button></div>
      <p class="muted small" id="stAcctMsg" role="status">Signing out also clears the class data saved on this computer.</p>
    </section>
    <section class="card"><h3>Links</h3>
      <div class="links" id="stLinks"></div>
    </section>
    <section class="card"><h3>Backup</h3>
      <p class="muted small">Everything (classes, rosters, rooms, seating, schedule, settings) in one file.</p>
      <div class="btnrow"><button class="btn" id="stExport">Download backup (.json)</button><button class="btn" id="stCopy">Copy backup</button>
      <label class="btn" for="stImport">Restore from file (replaces everything)…</label><input type="file" id="stImport" accept=".json,application/json" hidden></div>
      <p class="muted small" id="stDataMsg" role="status"></p>
    </section>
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
    press('#stTheme', s.theme || 'chalk'); press('#stNames', s.names || 'nick'); press('#stStyle', s.rollStyle || 'wheel');
    $('#stSound').checked = s.timerSound !== false; $('#stFair').checked = s.fair !== false; $('#stPass').checked = s.pass !== false; $('#stNear').checked = s.near !== false;
    $('#stLen').value = s.rollLen || 3.5; $('#stLenOut').textContent = `${s.rollLen || 3.5} s`;
    const keys = s.keys || {};
    $('#stKeys').innerHTML = Object.entries(ACTS).map(([a, label]) => `<div class="keyrow"><span class="kact">${label}</span><span class="kchips">${(keys[a] || []).map((k, i) => `<button class="kchip" data-act="${a}" data-i="${i}" title="Remove">${esc(keyName(k))} ✕</button>`).join('')}<button class="chipbtn${learning === a ? ' learn' : ''}" data-learn="${a}">${learning === a ? 'Press a key…' : 'Add key'}</button></span></div>`).join('');
    $('#stLinks').innerHTML = ctx.linksHTML();
    $('#stAcct').hidden = S.mode !== 'firebase';
    $('#stEmail').textContent = S.email || '';
  }

  root.querySelectorAll('.seg').forEach(seg => seg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const k = { stTheme: 'theme', stNames: 'names', stStyle: 'rollStyle' }[seg.id];
    set(s => { s[k] = b.dataset.v; });
  }));
  $('#stTeacher').addEventListener('change', e => patchConfig(c => { c.teacher = e.target.value.trim(); }));
  $('#stRoom').addEventListener('change', e => patchConfig(c => { c.room = e.target.value.trim(); }));
  [['stSound', 'timerSound'], ['stFair', 'fair'], ['stPass', 'pass'], ['stNear', 'near']].forEach(([id, k]) => $('#' + id).addEventListener('change', e => set(s => { s[k] = e.target.checked; })));
  $('#stLen').addEventListener('input', e => set(s => { s.rollLen = +e.target.value; }));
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
    if (dl) { try { await dl.save({ filename: name, data }); msg('Backup saved.'); } catch (err) { msg(err?.code === 'declined' ? 'Cancelled.' : 'Could not save here. Use "Copy backup" instead.'); } }
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = name; a.click(); msg('Backup downloaded.'); }
  });
  $('#stCopy').addEventListener('click', () => {
    navigator.clipboard.writeText(JSON.stringify(exportAll())).then(() => msg('Backup copied. Paste it into a note or email to keep it.'), () => msg('Copy was blocked by the browser.'));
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
