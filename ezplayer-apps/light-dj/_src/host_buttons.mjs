// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Adds the host's ⏭ Next DJ and ⏹ Stop buttons to the built settings page (config/index.html): the shared settings
 * page has no buttons, so the field { "type": "djhost" } of _src/config.json is drawn here. build.mjs runs it after
 * every build (the "afterBuild" of _src/config.json); by hand:
 *
 *   node _tools/build.mjs light-dj        (runs this too)
 *   node light-dj/_src/host_buttons.mjs [app folder]
 *
 * The buttons write the private "host" document { cmd: 'next' | 'stop', n }; the app reads it twice a second
 * (multi.mjs: app.live, game.onLive). Next DJ ends the turn at once (no applause) and the next in line starts; Stop
 * also clears the line, so the models go back to the show. Running it twice changes nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MARK = '// light-dj: Next DJ / Stop';
const JS = `  ${MARK}: written to the private "host" document, which the app reads twice a second
  const hostDoc = { n: Date.now() };
  function hostSend(cmd) {
    if (!app) return;
    app.put('private', 'host', { cmd, n: ++hostDoc.n })
      .then(() => { el('dj_note').textContent = cmd === 'stop' ? 'Stopped: the line is cleared and the models go back to the show.' : 'The turn is passed on to the next in line.'; })
      .catch((e) => { el('dj_note').textContent = 'Could not send it: ' + e.message; });
  }
  function hostShow(s) {
    const v = el('dj_state'); if (!v || !s) return;
    const q = Array.isArray(s.queue) ? s.queue.length : 0;
    v.textContent = (s.dj && s.dj.name ? 'On the decks: ' + s.dj.name + '.' : s.stage === 'applause' ? 'Applause.' : 'Nobody on the decks.') + ' ' + q + (q === 1 ? ' waits.' : ' wait.');
  }
`;
const BUILD = `      if (f.type === 'djhost') {
        const wrap = document.createElement('div');
        const l = document.createElement('label'); l.textContent = f.label;
        const line = document.createElement('div'); line.className = 'djRow';
        const mkB = (t, cmd) => { const b = document.createElement('button'); b.type = 'button'; b.id = 'dj_' + cmd; b.textContent = t; b.addEventListener('click', () => hostSend(cmd)); return b; };
        line.append(mkB('⏭ Next DJ', 'next'), mkB('⏹ Stop the DJ and clear the line', 'stop'));
        const st = document.createElement('p'); st.className = 'hint'; st.id = 'dj_state';
        const nt = document.createElement('p'); nt.className = 'hint'; nt.id = 'dj_note';
        wrap.append(l, line, st, nt); box.append(wrap); row = null;
        continue;
      }
`;
const EDITS = [
    ['</style>', '  .djRow { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 6px; }\n</style>', 1],
    ['  let app;\n', '  let app;\n' + JS, 1],
    ["      if (f.type === 'models') {\n", BUILD + "      if (f.type === 'models') {\n", 1],
    ["      if (f.section || f.type === 'models') continue;\n", "      if (f.section || f.type === 'models' || f.type === 'djhost') continue;\n", 2],
    ["app.onStatus((s) => { el('status').textContent = JSON.stringify(s, null, 2); });", "app.onStatus((s) => { el('status').textContent = JSON.stringify(s, null, 2); hostShow(s); });", 1],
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
