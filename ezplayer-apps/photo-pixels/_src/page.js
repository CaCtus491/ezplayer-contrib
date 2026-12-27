  //@include frames.mjs
  const FRAME_E = { snow: '❄️', hearts: '💖', stars: '⭐', santa: '🎅', rainbow: '🌈', confetti: '🎊', gold: '🥇', silver: '🥈', leaves: '🍂', petals: '🌸', spooky: '🎃', pastel: '🍭', babyblue: '💙', babypink: '🩷', night: '🌙', usa: '🇺🇸' };
  let view = null;   // where the cut is centred, as fractions of the photo ({ fx, fy }); null = the middle, a little above
  let cut = null;    // the last cut: { cw, chh, iw, ih, pan } (pan: there is photo left to move to)
  let img = null, frame = null, framePicked = false, style = '', pw = 0, ph = 0, px = null, mw = 0, mh = 0, art = null;
  el('namePanel').classList.add('hidden');
  el('cam').addEventListener('click', () => el('fileCam').click());
  el('pick').addEventListener('click', () => el('filePick').click());
  for (const id of ['fileCam', 'filePick']) el(id).addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    try { img = await createImageBitmap(f, { imageOrientation: 'from-image' }); } catch (err) {
      img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(f); }).catch(() => null);
    }
    if (!img) { el('note').textContent = 'That photo could not be opened.'; return; }
    el('mirror').checked = id === 'fileCam';
    // a photo of a very different shape from the lights (upright on a wide matrix) opens whole, else cut to the lights' shape
    const ar = pw && ph ? (img.width / img.height) / (pw / ph) : 1;
    el('whole').checked = ar > 1.6 || ar < 1 / 1.6;
    el('zoom').value = 1;
    view = null;
    shrink(); render();
  });
  el('zoom').addEventListener('input', () => { shrink(); render(); });
  el('mirror').addEventListener('change', () => { shrink(); render(); });
  el('whole').addEventListener('change', () => { shrink(); render(); });
  // the look, as the lights will show it (the same as the app's)
  function styled(r, g, b) {
    if (style === 'bw') { const v = Math.round(0.3 * r + 0.59 * g + 0.11 * b); return [v, v, v]; }
    if (style === 'warm') { const v = 0.3 * r + 0.59 * g + 0.11 * b; return [Math.min(255, v * 1.15 + 20), Math.min(255, v * 0.95 + 8), Math.max(0, v * 0.7)]; }
    if (style === 'pop') { const q = (v) => (v < 70 ? 0 : v < 170 ? 140 : 255); return [q(r), q(g), q(b)]; }
    const m = (r + g + b) / 3; return [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round((m + (v - m) * 1.25) * 1.1))));
  }
  /** the photo shrunk to pw x ph squares: cut to the matrix's shape (the middle, zoomed in), or whole on a blurred,
      darker copy of itself filling the rest */
  function shrink() {
    if (!img || !pw) return;
    const whole = el('whole').checked, z = whole ? 1 : +el('zoom').value, iw = img.width, ih = img.height, want = pw / ph;
    el('zoom').disabled = whole;
    let cw = iw, chh = iw / want; if (chh > ih) { chh = ih; cw = ih * want; }
    cw /= z; chh /= z;
    // the cut: where it was dragged to, else a little above the middle, where faces are; never past the photo's edges
    const fx = view ? view.fx : 0.5, fy = view ? view.fy : ((ih - chh) / 2.4 + chh / 2) / ih;
    const sx = Math.max(0, Math.min(iw - cw, fx * iw - cw / 2)), sy = Math.max(0, Math.min(ih - chh, fy * ih - chh / 2));
    cut = { cw, chh, iw, ih, pan: !whole && (iw - cw > 1 || ih - chh > 1) };
    el('canvas').classList.toggle('pan', cut.pan);
    el('panHint').classList.toggle('hidden', !cut.pan);
    const c = document.createElement('canvas'); c.width = pw; c.height = ph;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    if (el('mirror').checked) { g.translate(pw, 0); g.scale(-1, 1); }
    if (whole) {
      // the blur: the photo made tiny, then stretched back (works on every phone), darkened
      const tw = Math.max(2, Math.round(pw / 10)), th = Math.max(2, Math.round(ph / 10)), t = document.createElement('canvas');
      t.width = tw; t.height = th; t.getContext('2d').drawImage(img, sx, Math.max(0, sy), cw, chh, 0, 0, tw, th);
      g.drawImage(t, 0, 0, pw, ph);
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, 0, pw, ph);
      const k = Math.min(pw / iw, ph / ih), dw = iw * k, dh = ih * k;
      g.drawImage(img, 0, 0, iw, ih, (pw - dw) / 2, (ph - dh) / 2, dw, dh);
    } else g.drawImage(img, sx, Math.max(0, sy), cw, chh, 0, 0, pw, ph);
    px = g.getImageData(0, 0, pw, ph).data;
  }
  // dragging the preview moves the cut over the photo; two fingers pinch the zoom
  const pointers = new Map();
  let pinch = null, queued = false;
  const redraw = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; shrink(); render(); }); };
  el('canvas').addEventListener('pointerdown', (e) => {
    if (!cut || !cut.pan) return;
    el('canvas').setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: +el('zoom').value }; }
  });
  el('canvas').addEventListener('pointermove', (e) => {
    const was = pointers.get(e.pointerId);
    if (!was || !cut || el('whole').checked) return;
    const now = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, now);
    if (pointers.size >= 2 && pinch) {
      const [a, b] = [...pointers.values()];
      const z = Math.max(1, Math.min(3, pinch.z * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d)));
      el('zoom').value = z; redraw(); return;
    }
    // screen pixels -> photo pixels: the canvas shows W squares across, the photo fills W - 2 * border of them
    const c = el('canvas'), r = c.getBoundingClientRect(), W = c.width, H = c.height;
    const b = frame && art ? art.bw : 0;
    const kx = (W / r.width) * (cut.cw / Math.max(1, W - 2 * b)), ky = (H / r.height) * (cut.chh / Math.max(1, H - 2 * b));
    const dx = (now.x - was.x) * kx * (el('mirror').checked ? 1 : -1), dy = -(now.y - was.y) * ky;
    const cur = view || { fx: 0.5, fy: ((cut.ih - cut.chh) / 2.4 + cut.chh / 2) / cut.ih };
    // kept inside the photo, so a drag back the other way moves at once
    const hx = cut.cw / 2 / cut.iw, hy = cut.chh / 2 / cut.ih;
    view = { fx: Math.max(hx, Math.min(1 - hx, cur.fx + dx / cut.iw)), fy: Math.max(hy, Math.min(1 - hy, cur.fy + dy / cut.ih)) };
    redraw();
  });
  const up = (e) => { pointers.delete(e.pointerId); if (pointers.size < 2) pinch = null; };
  el('canvas').addEventListener('pointerup', up);
  el('canvas').addEventListener('pointercancel', up);
  /** the preview: the matrix as the lights will show it, square for square: the photo in its look, inside the frame picked */
  function drawPreview() {
    const W = mw || pw, H = mh || ph, c = el('canvas');
    if (frame && (!art || art.w !== W || art.h !== H || art.style !== frame)) art = new FrameArt(W, H, frame);
    const fa = frame ? art : null, b = fa ? fa.bw : 0, iw = W - 2 * b, ih = H - 2 * b;
    c.width = W; c.height = H;
    c.style.width = 'min(100%, ' + (48 * W / H).toFixed(1) + 'vh)'; c.style.height = 'auto';
    const g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data;
    for (let i = 3; i < d.length; i += 4) d[i] = 255;
    const put = (x, y, q) => { const o = (y * W + x) * 4; d[o] = q[0]; d[o + 1] = q[1]; d[o + 2] = q[2]; };
    for (let y = 0; y < ih; y++) for (let x = 0; x < iw; x++) {
      const i = (Math.floor(y * ph / ih) * pw + Math.floor(x * pw / iw)) * 4;
      put(x + b, y + b, styled(px[i], px[i + 1], px[i + 2]));
    }
    if (fa) fa.draw(1.3, put);
    g.putImageData(im, 0, 0);
  }
  function chips(box, list, cur, set) {
    box.replaceChildren(...list.map(([k, n]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n;
      b.setAttribute('aria-pressed', String(k === cur)); b.addEventListener('click', () => { set(k); render(); }); return b; }));
  }
  draw = () => {
    const s = status;
    if (s.matrix) [mw, mh] = s.matrix;
    if (s.size && (s.size[0] !== pw || s.size[1] !== ph)) { [pw, ph] = s.size; shrink(); }
    const fl = (s.frames || []).map(([k, n]) => [k, (FRAME_E[k] || '🖼️') + ' ' + n]);
    if (s.noFrame !== false) fl.push(['', '⬛ No frame']);
    if (!framePicked || !fl.some(([k]) => k === frame)) frame = fl.length ? fl[0][0] : '';
    chips(el('frames'), fl, frame, (v) => { frame = v; framePicked = true; });
    const sl = s.styles || [['natural', 'Natural colours']];
    if (!sl.some(([k]) => k === style)) style = sl[0][0];
    chips(el('styles'), sl, style, (v) => { style = v; });
    el('pv').classList.toggle('hidden', !px); el('tools').classList.toggle('hidden', !px);
    if (px) drawPreview();
    el('send').disabled = !app || !px || s.phase === 'unconfigured';
    const mine = (s.queue || []).findIndex((q) => app && q.id === app.clientId);
    let t = s.message || '';
    if (s.now && app && s.now.id === app.clientId) t = '📸 Your photo is on the lights now!';
    else if (mine >= 0) t = mine === 0 ? 'Your photo is next!' : 'Your photo is number ' + (mine + 1) + ' in line.';
    else if (!px) t = 'Take a selfie or pick a photo.';
    say(t);
  };
  el('send').addEventListener('click', () => {
    if (!px) return;
    const rgb = new Uint8Array(pw * ph * 3);
    for (let i = 0, j = 0; i < px.length; i += 4) { rgb[j++] = px[i]; rgb[j++] = px[i + 1]; rgb[j++] = px[i + 2]; }
    let bin = ''; for (let i = 0; i < rgb.length; i++) bin += String.fromCharCode(rgb[i]);
    send({ type: 'photo', w: pw, h: ph, px: btoa(bin), frame, style });
    el('send').disabled = true; say('Sending…'); setTimeout(render, 1200);
  });
