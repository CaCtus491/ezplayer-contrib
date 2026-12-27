// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Adds to the built settings page of Show effects (config/index.html) what the shared settings page has no field for:
 * the status of the machines with the app's latest log lines ({ "type": "panel" }) and a Test button for each machine
 * ({ "type": "test", "machine": n }). The build runs it after making the page (afterBuild in _src/config.json):
 *
 *   node show-effects/_src/panel.mjs show-effects
 *
 * A Test press writes the private document "test" { m, n }; the app reads it every second and runs machine m for a
 * moment (main.mjs). Running it twice changes nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MARK = '// show-effects: the status panel and the Test buttons';
const CSS = `  .sePanel { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 8px 12px; margin-top: 6px; }
  .sePanel div { padding: 3px 0; }
  .sePanel b { color: var(--accent); }
  #se_log { max-height: 220px; margin-top: 8px; }
  .seTest { margin-top: 10px; }
</style>`;
const JS = `  ${MARK}: the app reads the private "test" document every second; each press has a new n
  let seN = Date.now();
  function seTest(m) {
    const note = el('se_note' + m);
    if (!app) { note.textContent = 'Not connected to the player yet.'; return; }
    note.textContent = 'Sent: watch the machine (and the log above).';
    app.put('private', 'test', { m, n: ++seN }).catch((e) => { note.textContent = 'Could not reach the app: ' + e.message; });
  }
  const SE_ICON = { ready: '🟢', on: '💨', resting: '⏳', closed: '🌙', 'done tonight': '🛑', 'not ready': '⚠️', 'not in use': '⚪' };
  function sePanel(s) {
    const box = el('se_machines'); if (!box || !s || !Array.isArray(s.machines)) return;
    box.replaceChildren(...s.machines.map((m) => {
      const d = document.createElement('div'), b = document.createElement('b');
      b.textContent = (SE_ICON[m.state] || '') + ' ' + m.name;
      const more = m.state === 'resting' ? ' for ' + m.rest + ' s' : m.state === 'not ready' ? ' (' + m.why + ')' : m.state === 'closed' ? ' (open ' + m.open + ')' : '';
      d.append(b, ': ' + m.state + more + (m.left !== null && m.left !== undefined && m.on ? ' · ' + m.left + ' runs left tonight' : '') + (m.last ? ' · last: ' + m.last : ''));
      return d;
    }));
    const rules = el('se_rules'); if (rules) rules.textContent = (s.rules || []).length ? 'Rules on: ' + s.rules.join(' · ') : 'No rule is on.';
    const log = el('se_log'); if (log) log.textContent = (s.log || []).slice().reverse().join('\\n') || 'Nothing yet.';
  }
`;
const BUILD = `      if (f.type === 'panel') {
        const wrap = document.createElement('div');
        const l = document.createElement('label'); l.textContent = f.label;
        const p = document.createElement('div'); p.className = 'sePanel'; p.id = 'se_machines'; p.textContent = 'Waiting for the app…';
        const r = document.createElement('p'); r.className = 'hint'; r.id = 'se_rules';
        const g = document.createElement('pre'); g.id = 'se_log'; g.textContent = 'Nothing yet.';
        wrap.append(l, p, r, g); box.append(wrap); row = null;
        continue;
      }
      if (f.type === 'test') {
        const wrap = document.createElement('div'); wrap.className = 'seTest';
        const b = document.createElement('button'); b.type = 'button'; b.id = 'se_test' + f.machine; b.textContent = '▶ ' + f.label; b.style.marginTop = '0';
        b.addEventListener('click', () => seTest(f.machine));
        const n = document.createElement('p'); n.className = 'hint'; n.id = 'se_note' + f.machine;
        wrap.append(b, n); box.append(wrap); row = null;
        if (f.when) WHEN.push([wrap, f.when]);
        continue;
      }
`;
const EDITS = [
    ['</style>', CSS, 1],
    ['  let app;\n', '  let app;\n' + JS, 1],
    ["      if (f.type === 'models') {\n", BUILD + "      if (f.type === 'models') {\n", 1],
    ["      if (f.section || f.type === 'models') continue;\n", "      if (f.section || f.type === 'models' || f.type === 'panel' || f.type === 'test') continue;\n", 2],
    ["app.onStatus((s) => { el('status').textContent = JSON.stringify(s, null, 2); });", "app.onStatus((s) => { el('status').textContent = JSON.stringify(s, null, 2); sePanel(s); });", 1],
];

export function addPanel(appDir) {
    const file = path.join(appDir, 'config', 'index.html');
    let s = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
    if (s.includes(MARK)) return 'already';
    for (const [from, to, n] of EDITS) {
        const found = s.split(from).length - 1;
        if (found !== n) throw new Error(`${file}: "${from.trim().slice(0, 50)}" found ${found} times, not ${n}`);
        s = s.split(from).join(to);
    }
    fs.writeFileSync(file, s);
    return 'added';
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const dir = process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
    console.log(`show-effects panel ${addPanel(path.resolve(dir))}: ${dir}`);
}
