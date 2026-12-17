// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Adds the host's panel to the bingo's built settings page (config/index.html): "New game", "Start drawing", "Draw a
 * number", "Pause" / "Resume" and "End the game", how many have joined, the numbers out and the winners, and the QR code
 * of the visitors' page to print. The shared settings page has no field for buttons, so this runs after the page is
 * built (the build step runs it, from "afterBuild", also on each pack's copy).
 *
 * The buttons write the private document "bingo" ({ what, n }); the app reads it twice a second (player.mjs, game.live)
 * and acts on each new n. Running it twice changes nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MARK = '// the host\'s buttons (bingo)';

const CSS = `  .hostBtns { display: flex; flex-wrap: wrap; gap: 10px; }
  .hostBtns button { margin-top: 8px; }
  .hostBtns button.ghost { color: var(--text); background: #2a2140; border: 1px solid var(--line); }
  #h_draw { font-size: 20px; padding: 14px 26px; }
  #h_info { font-weight: 600; margin-top: 10px; }
  #h_note { color: var(--accent); min-height: 20px; margin-top: 4px; }
  #h_nums { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
  #h_nums span { min-width: 30px; text-align: center; padding: 3px 4px; border-radius: 6px; background: #2a2140; font-weight: 700; font-size: 13px; }
  #h_nums span.last { background: var(--accent); color: #1a1200; }
  #h_past { max-height: 160px; overflow: auto; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 8px 10px; font-size: 14px; margin-top: 6px; }
  #h_qr { background: #fff; padding: 10px; border-radius: 8px; width: 180px; height: 180px; image-rendering: pixelated; margin-top: 8px; }
</style>`;

const qrSource = () => fs.readFileSync(path.join(HERE, '..', 'qr.mjs'), 'utf8').replace(/^\/\/.*\n/gm, '').replace(/^\/\*\*[\s\S]*?\*\/\n/m, '').replace(/^export /gm, '').trim();

const code = () => `  let app;
  ${MARK}: the app reads the private "bingo" document twice a second; each press has a new n
${qrSource().split('\n').map((l) => '  ' + l).join('\n')}
  let hostN = Date.now();
  function hostSend(what, ask, extra) {
    if (ask && !confirm(ask)) return;
    if (!app) { if (el('h_note')) el('h_note').textContent = 'Not connected to the player yet.'; return; }
    if (el('h_note')) el('h_note').textContent = 'Sent…';
    app.put('private', 'bingo', Object.assign({ what, n: ++hostN }, extra || {})).catch((e) => { el('h_note').textContent = 'Could not reach the app: ' + e.message; });
  }
  // the voices of the show's computer (from the app's status), in the list next to "The voice"
  let hostVoices = '';
  function hostVoiceList(s) {
    const sel = el('h_voice'), key = JSON.stringify(s.voices || []) + '|' + (el('f_callVoiceName') ? el('f_callVoiceName').value : '');
    if (!sel || key === hostVoices || sel.dataset.touched) return;   // again when the saved voice has been read; never over a pick
    hostVoices = key;
    const cur = el('f_callVoiceName') ? el('f_callVoiceName').value : '';
    const opts = [['', 'The first voice in the language below']].concat((s.voices || []).map(([n, l]) => [n, n + ' (' + l + ')']));
    if (cur && !opts.some(([v]) => v === cur)) opts.push([cur, cur + ' (not on this computer now)']);
    sel.replaceChildren(...opts.map(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; return o; }));
    sel.value = cur;
  }
  let hostQrFor = null;
  function hostStatus(s) {
    if (el('f_qrUrl') && el('f_qrUrl').value !== hostQrFor) { hostQrFor = el('f_qrUrl').value; hostQr(); }   // the saved address, once the page has read it
    if (s) hostVoiceList(s);
    if (!el('h_info') || !s) return;
    const ph = s.phase, on = ph === 'playing' || ph === 'paused' || ph === 'won';
    el('h_start').disabled = ph !== 'lobby';
    el('h_draw').disabled = !(ph === 'playing' || ph === 'paused' || ph === 'lobby');
    el('h_pause').disabled = !(ph === 'playing' || ph === 'paused');
    el('h_pause').textContent = ph === 'paused' ? '▶️ Resume' : '⏸️ Pause';
    el('h_end').disabled = ph === 'idle' || ph === 'unconfigured';
    const f = s.fmt || { balls: 90 };
    el('h_info').textContent = (ph === 'idle' || ph === 'unconfigured' ? 'No game now. ' : ph === 'lobby' ? 'Open for joining. ' : on ? (s.stage === 'line' ? 'Playing for a LINE. ' : 'Playing for BINGO. ') : '')
      + (s.game ? (s.players || 0) + ' joined · ' + (s.drawn || []).length + ' of ' + f.balls + ' numbers out' : '');
    el('h_note').textContent = s.message || '';
    const d = s.drawn || [];
    el('h_nums').replaceChildren(...d.map((n, i) => { const sp = document.createElement('span'); sp.textContent = n; if (i === d.length - 1) sp.className = 'last'; return sp; }));
    const W = s.winners || [];
    el('h_past').replaceChildren(...W.map((w) => { const x = document.createElement('div'); x.textContent = (w.stage === 'line' ? 'LINE: ' : 'BINGO: ') + w.name; return x; }));
    if (!W.length) el('h_past').textContent = 'No winners yet.';
  }
  function hostUrl() {
    const typed = (el('f_qrUrl') && el('f_qrUrl').value.trim()) || '';
    return typed || (location.origin + location.pathname.replace(/config\\/?[^/]*$/, ''));
  }
  function hostQr() {
    const url = hostUrl(), q = qrCode(url), c = el('h_qr');
    if (!c || !q) return;
    const s = 6; c.width = q.size * s; c.height = q.size * s;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
    for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.dark(x, y)) g.fillRect(x * s, y * s, s, s);
  }
  function hostPrint() {
    hostQr();
    const w = window.open('', '_blank');
    if (!w) { el('h_note').textContent = 'The browser blocked the new window: allow pop-ups for this page.'; return; }
    w.document.write('<!doctype html><title>Bingo</title><body style="font-family:system-ui,sans-serif;text-align:center;padding:40px">'
      + '<h1 style="font-size:52px;margin:0 0 10px">🎱 Play BINGO!</h1><p style="font-size:24px;margin:0 0 30px">Point your phone\\'s camera at the code to get your card</p>'
      + '<img src="' + el('h_qr').toDataURL('image/png') + '" style="width:70vmin;height:70vmin;image-rendering:pixelated">'
      + '<p style="font-size:16px;color:#555;word-break:break-all">' + hostUrl().replace(/[<>&]/g, '') + '</p></body>');
    w.document.close(); setTimeout(() => w.print(), 400);
  }`;

const FIELD = `      if (f.type === 'voicepick') {
        // a list of the computer's voices (it fills the hidden "callVoiceName" field) and a button to hear one
        const wrap = document.createElement('div');
        const l = document.createElement('label'); l.textContent = f.label;
        const line = document.createElement('div'); line.className = 'hostBtns'; line.style.alignItems = 'center';
        const sel = document.createElement('select'); sel.id = 'h_voice'; sel.style.flex = '1';
        const o = document.createElement('option'); o.value = ''; o.textContent = 'Waiting for the app to list the voices…'; sel.append(o);
        sel.addEventListener('change', () => { sel.dataset.touched = '1'; if (el('f_callVoiceName')) el('f_callVoiceName').value = sel.value; });
        const b = document.createElement('button'); b.type = 'button'; b.className = 'ghost'; b.textContent = '▶️ Listen';
        b.addEventListener('click', () => hostSend('say', '', { voice: sel.value, lang: el('f_callLang') ? el('f_callLang').value.trim() : '', text: el('f_callText') ? el('f_callText').value : '' }));
        line.append(sel, b);
        const h = document.createElement('p'); h.className = 'hint'; h.textContent = 'The voices of the computer the show runs on. To add more, on Windows: Settings, Time & language, Speech, Add voices (then restart the app). Listen says the number 42 on the show\\'s speakers.';
        wrap.append(l, line, h); box.append(wrap); row = null;
        continue;
      }
      if (f.type === 'host') {
        const wrap = document.createElement('div');
        const l = document.createElement('label'); l.textContent = f.label;
        const line = document.createElement('div'); line.className = 'hostBtns';
        const mkB = (t, id, fn, ghost) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.textContent = t; if (ghost) b.className = 'ghost'; b.addEventListener('click', fn); return b; };
        line.append(mkB('🆕 New game', 'h_new', () => hostSend('new', 'Start a new game? Everyone joins again and gets a new card.')),
          mkB('▶️ Start drawing', 'h_start', () => hostSend('start')),
          mkB('🎱 Draw a number', 'h_draw', () => hostSend('draw')),
          mkB('⏸️ Pause', 'h_pause', () => hostSend(el('h_pause').textContent.includes('Resume') ? 'resume' : 'pause'), true),
          mkB('⏹️ End the game', 'h_end', () => hostSend('end', 'End this game now?'), true));
        const info = document.createElement('div'); info.id = 'h_info'; info.textContent = 'Waiting for the app…';
        const note = document.createElement('div'); note.id = 'h_note';
        const nl = document.createElement('label'); nl.textContent = 'Numbers out (the last one highlighted)';
        const nums = document.createElement('div'); nums.id = 'h_nums';
        const pl = document.createElement('label'); pl.textContent = 'Winners';
        const past = document.createElement('div'); past.id = 'h_past'; past.textContent = 'No winners yet.';
        const ql = document.createElement('label'); ql.textContent = '🔳 The QR code for the guests (the address under "The QR code", or this player\\'s visitors\\' page)';
        const qr = document.createElement('canvas'); qr.id = 'h_qr';
        const qb = document.createElement('div'); qb.className = 'hostBtns'; qb.append(mkB('🖨️ Print the QR code', 'h_print', hostPrint, true));
        const h = document.createElement('p'); h.className = 'hint'; h.textContent = 'A show button can draw too: map a show input to this app\\'s input "draw" (Apps tile, inputs); before the first number it starts the game. Guests can never draw.';
        wrap.append(l, line, info, note, nl, nums, pl, past, ql, qr, qb, h); box.append(wrap); row = null;
        setTimeout(() => { hostQr(); if (el('f_qrUrl')) el('f_qrUrl').addEventListener('input', hostQr); }, 0);
        continue;
      }
      if (f.type === 'models') {`;

export function addHost(dir) {
    const file = path.join(dir, 'config', 'index.html');
    let s = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
    if (s.includes(MARK)) return false;
    const edits = [
        ['</style>', CSS],
        ['  let app;', code()],
        ["      if (f.type === 'models') {", FIELD],
        ["app.onStatus((s) => { el('status').textContent = JSON.stringify(s, null, 2); });", "app.onStatus((s) => { el('status').textContent = JSON.stringify(s, null, 2); hostStatus(s); });"],
    ];
    for (const [a, b] of edits) {
        if (s.split(a).length !== 2) throw new Error(`${file}: "${a.slice(0, 50)}" not found once`);
        s = s.replace(a, () => b);
    }
    const skip = "if (f.section || f.type === 'models') continue;";
    if (s.split(skip).length !== 3) throw new Error(`${file}: fill/gather not as expected`);
    s = s.split(skip).join("if (f.section || f.type === 'models' || f.type === 'host' || f.type === 'voicepick') continue;");
    fs.writeFileSync(file, s);
    return true;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const dirs = process.argv.slice(2);
    if (!dirs.length) { console.log('usage: node _src/host.mjs <bingo app folder>...'); process.exit(1); }
    for (const d of dirs) console.log(addHost(path.resolve(d)) ? 'host panel added:' : 'already has the host panel:', d);
}
