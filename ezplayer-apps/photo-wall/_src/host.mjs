// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Adds the host's panel to the photo wall's built settings page (config/index.html): the photos waiting for approval
 * (approve or delete each, or all), every photo on the wall (tap one to delete it), "Delete all the photos", and the QR
 * code of the visitors' page, to print. The shared settings page has no field for this, so it runs after the page is
 * built (the build step runs it, from "afterBuild", also on each pack's copy). By hand:
 *
 *   node ezplayer-apps/photo-wall/_src/host.mjs ezplayer-apps/photo-wall
 *
 * The panel reads the app's photo documents ("wall-meta", "wall-0"…) and writes its commands in "wall-cmd"
 * ({ what, id, n }); the app reads it twice a second (player.mjs, game.live). Running it twice changes nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MARK = '// the host\'s panel (photo wall)';

const CSS = `  .hostBtns { display: flex; flex-wrap: wrap; gap: 10px; }
  .hostBtns button { margin-top: 8px; }
  .hostBtns button.ghost { color: var(--text); background: #2a2140; border: 1px solid var(--line); }
  .photoGrid { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; max-height: 420px; overflow: auto; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 8px; }
  .photoGrid figure { margin: 0; display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .photoGrid canvas { width: 64px; height: 64px; image-rendering: pixelated; border-radius: 4px; cursor: pointer; background: #000; }
  .photoGrid figure div { display: flex; gap: 4px; }
  .photoGrid figure button { margin: 0; padding: 2px 8px; font-size: 13px; min-height: 0; }
  #h_info { font-weight: 600; margin-top: 10px; }
  #h_note { color: var(--accent); min-height: 20px; margin-top: 4px; }
  #h_qr { background: #fff; padding: 10px; border-radius: 8px; width: 200px; height: 200px; image-rendering: pixelated; margin-top: 8px; }
  #h_qrUrl { font-size: 13px; word-break: break-all; color: var(--dim); }
</style>`;

const qrSource = () => fs.readFileSync(path.join(HERE, '..', 'qr.mjs'), 'utf8').replace(/^\/\/.*\n/gm, '').replace(/^\/\*\*[\s\S]*?\*\/\n/m, '').replace(/^export /gm, '').trim();

const code = () => `  let app;
  ${MARK}: the photos are read from the app's documents; each press writes "wall-cmd" with a new n
${qrSource().split('\n').map((l) => '  ' + l).join('\n')}
  let hostN = Date.now(), hostShown = '', hostBusy = false, hostCount = -1;
  function hostSend(what, id, ask) {
    if (ask && !confirm(ask)) return;
    if (!app) { el('h_note').textContent = 'Not connected to the player yet.'; return; }
    el('h_note').textContent = 'Sent…';
    app.put('private', 'wall-cmd', { what, id, n: ++hostN }).then(() => setTimeout(hostLoad, 2600), (e) => { el('h_note').textContent = 'Could not reach the app: ' + e.message; });
  }
  // a kept photo: n x n (48 to 192) RGB, compressed (deflate) when p.z
  async function hostPixels(p) {
    const raw = Uint8Array.from(atob(p.px), (ch) => ch.charCodeAt(0));
    if (!p.z) return raw;
    const st = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(st).arrayBuffer());
  }
  async function hostCanvas(p) {
    const n = p.n || 48, c = document.createElement('canvas'); c.width = n; c.height = n;
    const px = await hostPixels(p).catch(() => null), g = c.getContext('2d'), d = g.createImageData(n, n);
    if (!px || px.length !== n * n * 3) return c;
    for (let i = 0; i < n * n; i++) { d.data[i * 4] = px[i * 3]; d.data[i * 4 + 1] = px[i * 3 + 1]; d.data[i * 4 + 2] = px[i * 3 + 2]; d.data[i * 4 + 3] = 255; }
    g.putImageData(d, 0, 0); return c;
  }
  const hostShow = (id, on) => { const e = el(id); if (e) e.style.display = on ? '' : 'none'; };
  function hostWhen(at) { const d = new Date(at); return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
  async function hostLoad() {
    if (!app || hostBusy || !el('h_wait')) return;
    hostBusy = true;
    try {
      const meta = await app.get('private', 'wall-meta').catch(() => null);
      const photos = [];
      for (let c = 0; meta && c < meta.chunks; c++) { const d = await app.get('private', 'wall-' + c).catch(() => null); if (d && d.photos) photos.push(...d.photos); }
      const key = photos.map((p) => p.id + (p.ok ? 'y' : 'n')).join(',');
      if (key === hostShown) return;
      hostShown = key;
      const wait = photos.filter((p) => !p.ok), ok = photos.filter((p) => p.ok).reverse();
      el('h_waitL').textContent = wait.length ? 'Waiting for your approval (' + wait.length + ')' : 'No photo is waiting for approval.';
      const waitC = await Promise.all(wait.map(hostCanvas)), okC = await Promise.all(ok.map(hostCanvas));
      el('h_wait').replaceChildren(...wait.map((p, i) => {
        const f = document.createElement('figure'), c = waitC[i], row = document.createElement('div');
        c.title = hostWhen(p.at);
        const yes = document.createElement('button'); yes.type = 'button'; yes.textContent = '✅'; yes.title = 'Approve'; yes.addEventListener('click', () => hostSend('approve', p.id));
        const no = document.createElement('button'); no.type = 'button'; no.textContent = '🗑️'; no.title = 'Delete'; no.className = 'ghost'; no.addEventListener('click', () => hostSend('reject', p.id));
        row.append(yes, no); f.append(c, row); return f;
      }));
      hostShow('h_wait', wait.length); hostShow('h_all', wait.length);
      el('h_okL').textContent = ok.length ? 'On the wall (' + ok.length + ', newest first): tap a photo to delete it' : 'No photos on the wall yet.';
      el('h_ok').replaceChildren(...ok.map((p, i) => {
        const f = document.createElement('figure'), c = okC[i];
        c.title = hostWhen(p.at) + ' · tap to delete';
        c.addEventListener('click', () => hostSend('delete', p.id, 'Delete this photo from the wall?'));
        f.append(c); return f;
      }));
      hostShow('h_ok', ok.length);
    } finally { hostBusy = false; }
  }
  function hostUrl() {
    const typed = (el('f_qrUrl') && el('f_qrUrl').value.trim()) || '';
    return typed || (location.origin + location.pathname.replace(/config\\/?[^/]*$/, ''));
  }
  function hostQr() {
    const url = hostUrl(), q = qrCode(url), c = el('h_qr');
    if (!c) return;
    el('h_qrUrl').textContent = q ? url : 'That address is too long for a QR code.';
    if (!q) return;
    const s = 6; c.width = q.size * s; c.height = q.size * s;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
    for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.dark(x, y)) g.fillRect(x * s, y * s, s, s);
  }
  function hostPrint() {
    hostQr();
    const w = window.open('', '_blank');
    if (!w) { el('h_note').textContent = 'The browser blocked the new window: allow pop-ups for this page.'; return; }
    const img = el('h_qr').toDataURL('image/png');
    w.document.write('<!doctype html><title>Photo wall</title><body style="font-family:system-ui,sans-serif;text-align:center;padding:40px">'
      + '<h1 style="font-size:48px;margin:0 0 10px">📸 Take a photo for the wall!</h1><p style="font-size:24px;margin:0 0 30px">Point your phone\\'s camera at the code</p>'
      + '<img src="' + img + '" style="width:70vmin;height:70vmin;image-rendering:pixelated">'
      + '<p style="font-size:16px;color:#555;word-break:break-all">' + hostUrl().replace(/[<>&]/g, '') + '</p></body>');
    w.document.close(); setTimeout(() => w.print(), 400);
  }
  let hostQrFor = null;
  function hostStatus(s) {
    if (el('f_qrUrl') && el('f_qrUrl').value !== hostQrFor) { hostQrFor = el('f_qrUrl').value; hostQr(); }   // the saved address, once the page has read it
    if (!el('h_info') || !s) return;
    el('h_info').textContent = (s.stored || 0) + ' of ' + (s.max || '?') + ' photos kept' + (s.waiting ? ', ' + s.waiting + ' waiting for approval' : '') + (s.closed ? ' · the wall is closed (the day to keep them until has passed)' : '');
    el('h_note').textContent = s.storeError ? 'Could not save the photos: ' + s.storeError : '';
    if (s.stored !== hostCount) { hostCount = s.stored; setTimeout(hostLoad, 2600); }
  }
  setInterval(hostLoad, 15000);`;

const FIELD = `      if (f.type === 'host') {
        const wrap = document.createElement('div');
        const mk = (tag, id, cls, text) => { const e = document.createElement(tag); if (id) e.id = id; if (cls) e.className = cls; if (text) e.textContent = text; return e; };
        const mkB = (t, id, fn, ghost) => { const b = mk('button', id, ghost ? 'ghost' : '', t); b.type = 'button'; b.addEventListener('click', fn); return b; };
        const info = mk('div', 'h_info', '', 'Waiting for the app…'), note = mk('div', 'h_note');
        const waitL = mk('label', 'h_waitL', '', 'No photo is waiting for approval.'), wait = mk('div', 'h_wait', 'photoGrid');
        const all = mk('div', 'h_all', 'hostBtns'); all.append(mkB('✅ Approve all the waiting photos', 'h_okAll', () => hostSend('approveAll', 0, 'Approve every waiting photo?')));
        const okL = mk('label', 'h_okL', '', 'No photos on the wall yet.'), ok = mk('div', 'h_ok', 'photoGrid');
        wait.style.display = 'none'; all.style.display = 'none'; ok.style.display = 'none';
        const btns = mk('div', '', 'hostBtns');
        btns.append(mkB('🔄 Refresh', 'h_refresh', () => { hostShown = ''; hostLoad(); }, true),
          mkB('🗑️ Delete all the photos', 'h_delAll', () => hostSend('deleteAll', 0, 'Delete ALL the photos from the wall? This cannot be undone.'), true));
        const qrL = mk('label', '', '', '🔳 The QR code for visitors (it opens the address under "The QR code", or this player\\'s visitors\\' page)');
        const qr = mk('canvas', 'h_qr'), qrUrl = mk('div', 'h_qrUrl');
        const qrB = mk('div', '', 'hostBtns'); qrB.append(mkB('🖨️ Print the QR code', 'h_print', hostPrint));
        const h = mk('p', '', 'hint', 'Photos are shown in public: put up a small sign by the code, and delete any photo you do not want on the wall here.');
        wrap.append(info, note, waitL, wait, all, okL, ok, btns, qrL, qr, qrUrl, qrB, h); box.append(wrap); row = null;
        setTimeout(() => { hostQr(); if (el('f_qrUrl')) el('f_qrUrl').addEventListener('input', hostQr); hostLoad(); }, 0);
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
    // the panel has no value to load or save
    const skip = "if (f.section || f.type === 'models') continue;";
    if (s.split(skip).length !== 3) throw new Error(`${file}: fill/gather not as expected`);
    s = s.split(skip).join("if (f.section || f.type === 'models' || f.type === 'host') continue;");
    fs.writeFileSync(file, s);
    return true;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const dirs = process.argv.slice(2);
    if (!dirs.length) { console.log('usage: node _src/host.mjs <photo wall app folder>...'); process.exit(1); }
    for (const d of dirs) console.log(addHost(path.resolve(d)) ? 'host panel added:' : 'already has the host panel:', d);
}
