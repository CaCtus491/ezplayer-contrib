// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Adds the host's panel of the game being played to the built settings page (config/index.html): the shared settings
 * page has no live view or buttons, so the field { "type": "host" } of _src/config.json is drawn here. The build runs it
 * after every build (the "afterBuild" of _src/config.json); by hand:
 *
 *   node draw-and-guess/_src/host.mjs [app folder]
 *
 * It shows the drawing and the players from the app's status (never the word: the status does not have it). ⏭ skips the
 * turn, 🧽 clears the drawing, 🚫 takes a player out, ⏹ stops the game: each appends an op { id, gid, turn, op, player }
 * to the private "host" document (read again just before, the last 20 ops kept), which the app reads every second while a
 * game is on; it does each op once, and only in the game and turn it was meant for. Running this twice changes nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MARK = '// draw-and-guess: the game now';
const JS = (ink) => `  ${MARK}: the drawing and the players from the status; the buttons write the private "host" document
${/export function unpackInk[\s\S]*?\n\}\n/.exec(ink)[0].replace('export ', '').replace(/^/gm, '  ').trimEnd()}
  const hg = { s: null, busy: false };
  async function hgOp(op, player, what) {
    const s = hg.s;
    if (!app || !s || !s.gid || hg.busy) return;
    hg.busy = true;
    try {
      let cur = null;
      try { cur = await app.get('private', 'host'); if (typeof cur === 'string') cur = JSON.parse(cur); } catch (e) { cur = null; }
      const ops = cur && Array.isArray(cur.ops) ? cur.ops.slice(-19) : [];
      ops.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), gid: s.gid, turn: s.turn, op, ...(player ? { player } : {}) });
      await app.put('private', 'host', { ops });
      el('hg_note').textContent = what;
    } catch (e) { el('hg_note').textContent = 'Could not do it: ' + e.message; }
    finally { hg.busy = false; }
  }
  function hgShow(s) {
    hg.s = s;
    if (!el('hg_msg')) return;
    const on = ['lobby', 'choose', 'draw', 'reveal'].includes(s && s.phase), turn = on && (s.phase === 'choose' || s.phase === 'draw');
    el('hg_msg').textContent = on ? String(s.message || '') : 'No game is on.';
    el('hg_line').classList.toggle('off', !on);
    el('hg_skip').disabled = !turn; el('hg_clear').disabled = !on || !s.grid;
    const c = el('hg_pic'), g = on && s.grid, ok = g && g.w > 0 && g.h > 0 && g.w * g.h <= 4000;
    c.classList.toggle('off', !ok);
    if (ok) {
      const k = Math.max(3, Math.floor(480 / g.w)), x = c.getContext('2d'), p = unpackInk(s.pic, g.w * g.h);
      c.width = g.w * k; c.height = g.h * k; x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
      p.forEach((v, i) => { if (!v) return; const h = (s.cols || [])[v - 1]; x.fillStyle = /^[0-9a-f]{6}$/i.test(h || '') ? '#' + h : '#fff'; x.fillRect((i % g.w) * k, Math.floor(i / g.w) * k, k, k); });
    }
    el('hg_list').replaceChildren(...(on && Array.isArray(s.players) ? s.players : []).map((p, i) => {
      const row = document.createElement('div'); row.className = 'hgRow';
      const t = document.createElement('span'); t.textContent = (i === s.drawer ? '✏️ ' : '') + p.name + ' · ' + (p.score || 0) + (p.away ? ' (away)' : '');
      const b = document.createElement('button'); b.type = 'button'; b.textContent = '🚫 Take out'; b.setAttribute('aria-label', 'Take ' + p.name + ' out of the game');
      b.addEventListener('click', () => { if (confirm('Take ' + p.name + ' out of this game?')) hgOp('kick', p.id, p.name + ' is taken out.'); });
      row.append(t, b); return row;
    }));
  }
`;
const BUILD = `      if (f.type === 'host') {
        const wrap = document.createElement('div');
        const l = document.createElement('label'); l.textContent = f.label;
        const m = document.createElement('p'); m.className = 'hgMsg'; m.id = 'hg_msg'; m.textContent = 'No game is on.';
        const c = document.createElement('canvas'); c.id = 'hg_pic'; c.className = 'off';
        const list = document.createElement('div'); list.id = 'hg_list';
        const line = document.createElement('div'); line.className = 'hgLine off'; line.id = 'hg_line';
        const mkB = (id, t, fn) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.textContent = t; b.addEventListener('click', fn); return b; };
        line.append(mkB('hg_skip', '⏭ Skip this turn', () => hgOp('skip', '', 'The turn is skipped and the drawing wiped.')), mkB('hg_clear', '🧽 Clear the drawing', () => hgOp('clear', '', 'The drawing is cleared.')),
          mkB('hg_stop', '⏹ Stop the game', () => { if (confirm('Stop this game?')) hgOp('stop', '', 'The game is stopped.'); }));
        const nt = document.createElement('p'); nt.className = 'hint'; nt.id = 'hg_note';
        wrap.append(l, m, c, list, line, nt); box.append(wrap); row = null;
        continue;
      }
`;
const CSS = `  .hgMsg { font-weight: 700; margin: 4px 0; }
  #hg_pic { display: block; max-width: 100%; max-height: 40vh; border: 1px solid var(--line); border-radius: 8px; margin: 8px 0; }
  .hgRow { display: flex; gap: 10px; align-items: center; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 6px 10px; margin-top: 6px; }
  .hgRow span { flex: 1; overflow-wrap: anywhere; }
  .hgRow button { margin: 0; padding: 6px 10px; background: #2a2140; color: var(--text); border: 1px solid var(--line); }
  .hgLine { display: flex; gap: 8px; flex-wrap: wrap; }
  .hgLine button { margin-top: 10px; padding: 10px 14px; }
</style>`;
const edits = (ink) => [
    ['</style>', CSS, 1],
    ['  let app;\n', '  let app;\n' + JS(ink), 1],
    ["      if (f.type === 'models') {\n", BUILD + "      if (f.type === 'models') {\n", 1],
    ["      if (f.section || f.type === 'models') continue;\n", "      if (f.section || f.type === 'models' || f.type === 'host') continue;\n", 2],
    ["app.onStatus((s) => { el('status').textContent = JSON.stringify(s, null, 2); });", "app.onStatus((s) => { el('status').textContent = JSON.stringify(s, null, 2); hgShow(s); });", 1],
];

export function addHost(appDir) {
    const file = path.join(appDir, 'config', 'index.html');
    let s = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
    if (s.includes(MARK)) return 'already';
    const ink = fs.readFileSync(path.join(appDir, 'ink.mjs'), 'utf8').replace(/\r\n/g, '\n');
    for (const [from, to, n] of edits(ink)) {
        const found = s.split(from).length - 1;
        if (found !== n) throw new Error(`${file}: "${from.trim().slice(0, 50)}" found ${found} times, ${n} expected (the shared settings page changed)`);
        s = s.split(from).join(to);
    }
    fs.writeFileSync(file, s);
    return 'patched';
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const dir = path.resolve(process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
    console.log(addHost(dir), path.join(dir, 'config', 'index.html'));
}
