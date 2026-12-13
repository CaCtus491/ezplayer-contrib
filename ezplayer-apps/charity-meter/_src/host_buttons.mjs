// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Adds the host's "given so far" box to the built settings page (config/index.html): the shared settings page has no
 * buttons, so the field { "type": "raised" } of _src/config.json is drawn here. build.mjs runs it after every build
 * (the "afterBuild" of _src/config.json); by hand:
 *
 *   node _tools/build.mjs charity-meter        (runs this too)
 *   node charity-meter/_src/host_buttons.mjs [app folder]
 *
 * The box has an amount, ➕ Add, ✎ Set the total, ↶ Undo and quick ➕ buttons (the "quick" setting). Each writes the
 * private "raised" document { total, prev, add, n } (the document is read again just before, so two pages open at once
 * add up); the app reads it twice a second (multi.mjs: app.live, game.onLive). No money passes here: the host only
 * types what was given in person. Running it twice changes nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MARK = '// charity-meter: given so far';
const JS = `  ${MARK}: written to the private "raised" document, which the app reads twice a second
  const cmDoc = { n: Date.now(), last: null, quick: '' };
  const cmNum = (v) => { if (String(v ?? '').trim() === '') return NaN; const x = Number(String(v ?? '').trim().replace(/\\s/g, '').replace(',', '.')); return Number.isFinite(x) ? Math.round(x * 100) / 100 : NaN; };
  function cmMoney(v) {
    const c = el('f_currency') ? el('f_currency').value.trim() : '', a = Math.round(v * 100) / 100, t = Number.isInteger(a) ? String(a) : a.toFixed(2);
    return !c ? t : el('f_curPos') && el('f_curPos').value === 'after' ? t + ' ' + c : c + t;
  }
  const cmNote = (t) => { const n = el('cm_note'); if (n) n.textContent = t; };
  let cmBusy = false;
  async function cmSend(kind, v) {
    if (!app || cmBusy) return;
    if ((kind === 'add' || kind === 'set') && !(Number.isFinite(v) && v >= 0 && v <= 1e9 && (kind === 'set' || v > 0))) { cmNote('Type an amount first (e.g. 20 or 12.50).'); return; }
    cmBusy = true;
    try {
      let cur = null;
      try { cur = await app.get('private', 'raised'); } catch (e) { cur = null; }
      const ok = !!cur && typeof cur === 'object' && Number.isFinite(cur.total);
      const t0 = ok ? cur.total : (cmDoc.last ?? 0);
      let total = t0;
      if (kind === 'add') total = t0 + v;
      else if (kind === 'set') total = v;
      else if (kind === 'undo') { if (!ok || !Number.isFinite(cur.prev)) { cmNote('Nothing to undo.'); return; } total = cur.prev; }
      total = Math.max(0, Math.min(1e9, Math.round(total * 100) / 100));
      await app.put('private', 'raised', { total, prev: kind === 'undo' ? null : t0, add: Math.round((total - t0) * 100) / 100, n: ++cmDoc.n });
      cmDoc.last = total;
      cmNote(kind === 'undo' ? 'Undone: the total is ' + cmMoney(total) + '.' : kind === 'set' ? 'The total is now ' + cmMoney(total) + '.' : 'Added ' + cmMoney(v) + ': the total is ' + cmMoney(total) + '.');
      if (el('cm_amount')) el('cm_amount').value = '';
    } catch (e) { cmNote('Could not send it: ' + e.message); }
    finally { cmBusy = false; }
  }
  function cmQuick() {
    const box = el('cm_quick'), q = el('f_quick'); if (!box) return;
    const list = [];
    for (const p of String(q ? q.value : '5, 10, 20, 50, 100').split(/[,;\\s]+/)) { const v = cmNum(p); if (v > 0 && v <= 1e9 && !list.includes(v)) list.push(v); if (list.length >= 8) break; }
    const key = list.join('|') + '|' + (el('f_currency') ? el('f_currency').value : '') + (el('f_curPos') ? el('f_curPos').value : '');
    if (key === cmDoc.quick) return;
    cmDoc.quick = key;
    box.replaceChildren(...list.map((v) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = '➕ ' + cmMoney(v); b.addEventListener('click', () => cmSend('add', v)); return b; }));
  }
  document.addEventListener('input', (e) => { if (e.target && ['f_quick', 'f_currency', 'f_curPos'].includes(e.target.id)) cmQuick(); });
  document.addEventListener('change', (e) => { if (e.target && e.target.id === 'f_curPos') cmQuick(); });
  function cmShow(s) {
    cmQuick();
    const v = el('cm_state'); if (!v || !s) return;
    if (typeof s.total === 'number' && Number.isFinite(s.total)) cmDoc.last = s.total;
    const pct = typeof s.pct === 'number' && Number.isFinite(s.pct) ? Math.floor(s.pct) : 0;
    v.textContent = 'Given so far: ' + (s.totalText ? s.totalText + ' of ' + s.goalText + ' (' + pct + '%)' : pct + '% of the goal') + '.'
      + (s.cel && s.cel.kind ? ' 🎉 Celebrating on the lights now.' : s.stage === 'showing' ? ' The meter is on the lights.' : '')
      + (typeof s.cheerCount === 'number' && s.cheerCount > 0 ? ' 💖 ' + s.cheerCount + ' cheer' + (s.cheerCount === 1 ? '' : 's') + ' tonight.' : '');
  }
`;
const BUILD = `      if (f.type === 'raised') {
        const wrap = document.createElement('div');
        const l = document.createElement('label'); l.textContent = f.label; l.htmlFor = 'cm_amount';
        const st = document.createElement('p'); st.className = 'cmState'; st.id = 'cm_state'; st.textContent = 'Given so far: …';
        const line = document.createElement('div'); line.className = 'cmRow';
        const amt = document.createElement('input'); amt.type = 'text'; amt.id = 'cm_amount'; amt.inputMode = 'decimal'; amt.placeholder = 'Amount, e.g. 20'; amt.autocomplete = 'off';
        amt.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); cmSend('add', cmNum(amt.value)); } });
        const mkB = (t, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.addEventListener('click', fn); return b; };
        line.append(amt, mkB('➕ Add', () => cmSend('add', cmNum(amt.value))), mkB('✎ Set the total', () => {
          const v = cmNum(amt.value);
          if (Number.isFinite(v) && v >= 0 && (typeof confirm !== 'function' || confirm('Set the total given so far to ' + cmMoney(v) + '?'))) cmSend('set', v);
          else if (!Number.isFinite(v)) cmNote('Type the new total first.');
        }), mkB('↶ Undo', () => cmSend('undo')));
        const qk = document.createElement('div'); qk.className = 'cmRow'; qk.id = 'cm_quick';
        const nt = document.createElement('p'); nt.className = 'hint'; nt.id = 'cm_note';
        const h = document.createElement('p'); h.className = 'hint'; h.textContent = 'Type what was given in person (the box, the table) as it comes in: each amount added is celebrated on the lights. Set the total corrects it (no celebration when it goes down); Undo takes back the last change. No money passes through the app.';
        wrap.append(l, st, line, qk, nt, h); box.append(wrap); row = null;
        continue;
      }
`;
const EDITS = [
    ['</style>', '  .cmRow { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 6px; align-items: center; }\n  .cmRow button { margin-top: 0; }\n  .cmRow input { flex: 1 1 140px; width: auto; }\n  .cmState { font-weight: 700; font-size: 18px; margin: 4px 0; }\n</style>', 1],
    ['  let app;\n', '  let app;\n' + JS, 1],
    ["      if (f.type === 'models') {\n", BUILD + "      if (f.type === 'models') {\n", 1],
    ["      if (f.section || f.type === 'models') continue;\n", "      if (f.section || f.type === 'models' || f.type === 'raised') continue;\n", 2],
    ["app.onStatus((s) => { el('status').textContent = JSON.stringify(s, null, 2); });", "app.onStatus((s) => { el('status').textContent = JSON.stringify(s, null, 2); cmShow(s); });", 1],
];

export function addButtons(appDir) {
    const file = path.join(appDir, 'config', 'index.html');
    let s = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
    if (s.includes(MARK)) return 'already';
    for (const [from, to, n] of EDITS) {
        const found = s.split(from).length - 1;
        if (found !== n) throw new Error(`${file}: "${from.trim().slice(0, 50)}" found ${found} times, ${n} expected (the shared settings page changed)`);
        s = s.split(from).join(to);
    }
    fs.writeFileSync(file, s);
    return 'patched';
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const dir = path.resolve(process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
    console.log(addButtons(dir), path.join(dir, 'config', 'index.html'));
}
