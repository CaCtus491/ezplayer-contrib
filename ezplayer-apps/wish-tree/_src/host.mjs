// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Adds the host's list of tonight's wishes to the built settings page (config/index.html): the shared settings page has
 * no lists or buttons, so the field { "type": "wishes" } of _src/config.json is drawn here. The build step runs it after
 * every build (the "afterBuild" of _src/config.json); by hand:
 *
 *   node wish-tree/_src/host.mjs [app folder]
 *
 * The list is read from the instance's private "state" document (the app keeps the wishes there), again every few
 * seconds while the page is open. 🗑 takes one wish off, 🧹 Clear the tree takes off every wish the list shows: both
 * append an op { n, del: [ids] } to the private "admin" document (read again just before, the last 20 ops kept), which
 * the app reads twice a second (multi.mjs: app.live, onLive). Taking off an id twice changes nothing. Running this
 * script twice changes nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MARK = '// wish-tree: tonight\'s wishes';
const JS = `  ${MARK}: read from the private "state" document; taking off writes the private "admin" document
  const wt = { at: 0, ids: [], adminN: 0, busy: false, status: null };
  const wtNote = (t) => { const n = el('wt_note'); if (n) n.textContent = t; };
  const wtTime = (ms) => { const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  async function wtLoad(force) {
    if (!app || !el('wt_list') || (!force && Date.now() - wt.at < 4000)) return;
    wt.at = Date.now();
    let st = null;
    try { st = await app.get('private', 'state'); if (typeof st === 'string') st = JSON.parse(st); } catch (e) { wtNote('Could not read the wishes: ' + e.message); return; }
    const list = st && Array.isArray(st.wishes) ? st.wishes.filter((w) => w && typeof w.id === 'string' && typeof w.t === 'string') : [];
    if (st && Number.isFinite(st.adminN)) wt.adminN = st.adminN;
    wt.ids = list.map((w) => w.id);
    const s = wt.status || {};
    el('wt_sum').textContent = (list.length ? list.length + ' wish' + (list.length === 1 ? '' : 'es') + ' kept' : 'No wish yet this evening.')
      + (Number.isFinite(st && st.tonight) && st.tonight ? ' · ' + st.tonight + ' made this evening' : '')
      + (Number.isFinite(s.count) ? ' · ' + s.count + ' lit of ' + (s.room || 0) + ' places on the tree' : '');
    el('wt_clear').disabled = !list.length;
    el('wt_list').replaceChildren(...list.slice().sort((a, b) => (b.at || 0) - (a.at || 0)).map((w) => {
      const row = document.createElement('div'); row.className = 'wtRow';
      const dot = document.createElement('i'); dot.style.background = /^[0-9a-f]{6}$/i.test(w.c || '') ? '#' + w.c : '#fff';
      const t = document.createElement('span'); t.textContent = w.t;
      const tm = document.createElement('small'); tm.textContent = Number.isFinite(w.at) ? wtTime(w.at) : '';
      const b = document.createElement('button'); b.type = 'button'; b.textContent = '🗑'; b.title = 'Take this wish off'; b.setAttribute('aria-label', 'Take off: ' + w.t);
      b.addEventListener('click', () => wtDel([w.id], 'Taken off: "' + w.t + '".'));
      row.append(dot, t, tm, b); return row;
    }));
  }
  async function wtDel(ids, what) {
    if (!app || wt.busy || !ids.length) return;
    wt.busy = true;
    try {
      let cur = null;
      try { cur = await app.get('private', 'admin'); if (typeof cur === 'string') cur = JSON.parse(cur); } catch (e) { cur = null; }
      const ops = cur && Array.isArray(cur.ops) ? cur.ops.filter((o) => o && Number.isFinite(o.n)).slice(-19) : [];
      const n = Math.max(Date.now(), wt.adminN + 1, ...ops.map((o) => o.n + 1));
      ops.push({ n, del: ids.slice(0, 1000) });
      await app.put('private', 'admin', { ops });
      wtNote(what + ' The tree follows within a second.');
      setTimeout(() => wtLoad(true), 1500);
    } catch (e) { wtNote('Could not do it: ' + e.message); }
    finally { wt.busy = false; }
  }
`;
const BUILD = `      if (f.type === 'wishes') {
        const wrap = document.createElement('div');
        const l = document.createElement('label'); l.textContent = f.label;
        const sum = document.createElement('p'); sum.className = 'wtSum'; sum.id = 'wt_sum'; sum.textContent = 'Loading…';
        const list = document.createElement('div'); list.className = 'wtList'; list.id = 'wt_list';
        const line = document.createElement('div'); line.className = 'wtLine';
        const mkB = (id, t, fn) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.textContent = t; b.addEventListener('click', fn); return b; };
        line.append(mkB('wt_reload', '↻ Refresh', () => wtLoad(true)), mkB('wt_clear', '🧹 Clear the tree', () => {
          if (!wt.ids.length) return;
          if (typeof confirm !== 'function' || confirm('Take all ' + wt.ids.length + ' wishes off the tree? This cannot be undone.')) wtDel(wt.ids.slice(), 'The tree is cleared.');
        }));
        const nt = document.createElement('p'); nt.className = 'hint'; nt.id = 'wt_note';
        const h = document.createElement('p'); h.className = 'hint'; h.textContent = 'The wishes of this evening, newest first (kept until the reset hour). 🗑 takes one off the tree and the phones; a word added to the blocked words takes every wish with it off too (it stays in this list).';
        wrap.append(l, sum, list, line, nt, h); box.append(wrap); row = null;
        continue;
      }
`;
const EDITS = [
    ['</style>', '  .wtSum { font-weight: 700; margin: 4px 0; }\n  .wtList { display: flex; flex-direction: column; gap: 6px; max-height: 50vh; overflow: auto; }\n  .wtRow { display: flex; gap: 10px; align-items: center; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 6px 10px; }\n  .wtRow i { flex: none; width: 14px; height: 14px; border-radius: 50%; }\n  .wtRow span { flex: 1; overflow-wrap: anywhere; }\n  .wtRow small { color: var(--dim); }\n  .wtRow button { margin: 0; padding: 6px 10px; background: #2a2140; color: var(--text); border: 1px solid var(--line); }\n  .wtLine { display: flex; gap: 8px; flex-wrap: wrap; }\n</style>', 1],
    ['  let app;\n', '  let app;\n' + JS, 1],
    ["      if (f.type === 'models') {\n", BUILD + "      if (f.type === 'models') {\n", 1],
    ["      if (f.section || f.type === 'models') continue;\n", "      if (f.section || f.type === 'models' || f.type === 'wishes') continue;\n", 2],
    ["app.onStatus((s) => { el('status').textContent = JSON.stringify(s, null, 2); });", "app.onStatus((s) => { el('status').textContent = JSON.stringify(s, null, 2); wt.status = s; wtLoad(false); });", 1],
];

export function addWishes(appDir) {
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
    console.log(addWishes(dir), path.join(dir, 'config', 'index.html'));
}
