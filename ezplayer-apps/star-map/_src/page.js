  // This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
  // This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

  // ---- the season (theme.mjs; empty for Christmas) ----
  //@include theme.mjs
  const EMO = typeof THEME.emoji === 'string' && THEME.emoji ? THEME.emoji : '⭐';
  if (typeof THEME.button === 'string' && THEME.button) el('send').textContent = THEME.button.slice(0, 30);

  // ---- what the visitor is making: a spot on the map, a kind, a colour ----
  let cursor = null, kind = 'bright', colour = 0, ctl = 'tap';
  try { kind = localStorage.getItem('smKind') || 'bright'; colour = Math.max(0, parseInt(localStorage.getItem('smColour') || '0', 10) || 0); ctl = localStorage.getItem('smCtl') === 'tilt' ? 'tilt' : 'tap'; } catch (e) { /* private mode */ }
  const arr = (v) => (Array.isArray(v) ? v : []);   // a part of the status that is missing or odd: nothing
  const starsOf = (s) => arr(s.stars).filter((st) => Array.isArray(st) && st.length >= 5 && st.every((v) => typeof v === 'number' && Number.isFinite(v)));
  const aspect = () => Math.max(0.25, Math.min(8, Number(status.aspect) || 2));
  const fade = (r) => (r <= 0 ? 1 : Math.max(0.12, 0.55 * Math.pow(0.75, r - 1)));
  /** why a spot cannot take a star tonight ('' when it can): the same rule as the game's */
  function blockedAt(x, y) {
    const s = status, a = aspect(), g = Number(s.gap) || 0.1, m = s.moon && typeof s.moon === 'object' ? s.moon : null;
    if (m && Math.hypot((x - m.x) * a, y - m.y) < m.r + g / 2) return 'That is the moon: pick another spot.';
    for (const st of starsOf(s)) if (st[2] === 0 && Math.hypot((st[0] / 1000 - x) * a, st[1] / 1000 - y) < g) return 'Too close to another star: pick a free spot.';
    return '';
  }
  function freeSpot() {
    for (let i = 0; i < 600; i++) { const x = 0.04 + Math.random() * 0.92, y = 0.06 + Math.random() * 0.88; if (!blockedAt(x, y)) return { x, y }; }
    return null;
  }

  // ---- the map of the sky ----
  const map = el('map'), ctx = map.getContext('2d');
  const PAD = 10;
  let mapW = 300, mapH = 150;
  function mapLayout() {
    const box = el('mapPanel').clientWidth - 28 || 300, a = aspect(), maxH = Math.max(140, innerHeight * 0.5);
    let W = box, H = W / a;
    if (H > maxH) { H = maxH; W = H * a; }
    mapW = Math.round(W); mapH = Math.round(H);
    map.style.width = mapW + 'px'; map.style.height = mapH + 'px';
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    if (map.width !== Math.round(mapW * dpr)) { map.width = Math.round(mapW * dpr); map.height = Math.round(mapH * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const toPx = (x, y) => [PAD + x * (mapW - 2 * PAD), PAD + y * (mapH - 2 * PAD)];
  const fromPx = (px, py) => [Math.max(0, Math.min(1, (px - PAD) / (mapW - 2 * PAD))), Math.max(0, Math.min(1, (py - PAD) / (mapH - 2 * PAD)))];
  const lift = (h, k) => { const n = parseInt(String(h || '000000'), 16) || 0; return 'rgb(' + [16, 8, 0].map((b) => Math.min(255, ((n >> b) & 255) + k)).join(',') + ')'; };
  function drawMap() {
    mapLayout();
    const s = status, sky = s.sky || {}, unit = mapH - 2 * PAD;
    const bg = ctx.createLinearGradient(0, 0, 0, mapH);
    bg.addColorStop(0, lift(sky.top, 10)); bg.addColorStop(1, lift(sky.bottom, 22));
    ctx.fillStyle = bg; ctx.fillRect(0, 0, mapW, mapH);
    if (s.moon && typeof s.moon === 'object' && [s.moon.x, s.moon.y, s.moon.r].every(Number.isFinite)) {   // the moon, where no star can go
      const [mx, my] = toPx(s.moon.x, s.moon.y), r = s.moon.r * unit;
      ctx.fillStyle = '#' + (s.moon.c || 'fff3c4'); ctx.beginPath(); ctx.arc(mx, my, r, 0, 7); ctx.fill();
      if (s.moon.shape === 'crescent') { ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(mx + r * 0.5, my - r * 0.2, r * 0.9, 0, 7); ctx.fill(); }
    }
    const stars = starsOf(s), col = (i) => '#' + (String(arr(s.colors)[i] || 'ffffff').replace(/[^0-9a-f]/gi, '').slice(0, 6) || 'ffffff');
    // tonight's constellation and the space kept round tonight's stars
    ctx.strokeStyle = '#' + (sky.line || '6f8fd0'); ctx.globalAlpha = 0.55; ctx.lineWidth = 1.2;
    for (const ln of arr(s.lines)) {
      const A = stars[arr(ln)[0]], B = stars[arr(ln)[1]];
      if (!A || !B) continue;
      ctx.beginPath(); ctx.moveTo(...toPx(A[0] / 1000, A[1] / 1000)); ctx.lineTo(...toPx(B[0] / 1000, B[1] / 1000)); ctx.stroke();
    }
    ctx.globalAlpha = 0.18; ctx.setLineDash([3, 4]); ctx.strokeStyle = '#ffffff';
    for (const st of stars) if (st[2] === 0) { const [x, y] = toPx(st[0] / 1000, st[1] / 1000); ctx.beginPath(); ctx.ellipse(x, y, (Number(s.gap) || 0.1) * unit, (Number(s.gap) || 0.1) * unit, 0, 0, 7); ctx.stroke(); }
    ctx.setLineDash([]);
    for (const st of stars) {
      const [x, y] = toPx(st[0] / 1000, st[1] / 1000), k = ['small', 'bright', 'twinkle', 'shooting'][st[4]] || 'bright';
      ctx.globalAlpha = fade(st[2]); ctx.fillStyle = col(st[3]); ctx.strokeStyle = col(st[3]);
      const r = k === 'small' ? 1.8 : 3;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      if (k === 'bright' || k === 'twinkle') { ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x + 6, y); ctx.moveTo(x, y - 6); ctx.lineTo(x, y + 6); ctx.stroke(); }
      if (k === 'shooting') { ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 10, y - 5); ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
    if (cursor) {   // the visitor's own star, not hung yet
      const [x, y] = toPx(cursor.x, cursor.y), bad = !!blockedAt(cursor.x, cursor.y);
      ctx.lineWidth = 3; ctx.strokeStyle = bad ? '#ff5a5a' : '#7dffa0';
      ctx.beginPath(); ctx.arc(x, y, 13, 0, 7); ctx.stroke();
      const e = (arr(s.kinds).find((q) => q[0] === kind) || [])[2] || EMO;
      ctx.font = '18px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = col(colour);
      ctx.fillText(e, x, y + 1);
    }
  }
  function pickAt(x, y, quiet) {
    cursor = { x: Math.max(0, Math.min(1, x)), y: Math.max(0, Math.min(1, y)) };
    const why = blockedAt(cursor.x, cursor.y);
    if (why && !quiet) { el('note').textContent = why; lastNoteAt = Date.now(); }
    render();
  }
  map.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (ctl === 'tilt') return;   // with tilt the phone moves the star (a tap on the map still works with 👆 Tap)
    const r = map.getBoundingClientRect();
    pickAt(...fromPx(e.clientX - r.left, e.clientY - r.top));
  });
  map.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-0.03, 0], ArrowRight: [0.03, 0], ArrowUp: [0, -0.05], ArrowDown: [0, 0.05] }[e.key];
    if (d) { e.preventDefault(); const c = cursor || { x: 0.5, y: 0.5 }; pickAt(c.x + d[0], c.y + d[1], true); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hang(); }
  });
  el('lucky').addEventListener('click', () => {
    const f = freeSpot();
    if (!f) { el('note').textContent = 'The sky is full tonight!'; lastNoteAt = Date.now(); return; }
    pickAt(f.x, f.y);
  });
  addEventListener('resize', () => render());

  // ---- 📱 tilt the phone to move the star, shake it to hang it (optional; a tap always works) ----
  // Tilt needs a phone with a motion sensor and the page opened in https (browsers keep the sensor from plain http
  // pages); on an iPhone the visitor allows it once (asked when 📱 Tilt is tapped).
  const tiltOk = () => typeof window.DeviceOrientationEvent !== 'undefined' && window.isSecureContext !== false;
  const tilt = { on: false, got: false, raw: [0, 0], cx: null, cy: null, range: 20 };
  const shake = { on: false, g: null, armed: true, last: 0 };
  const hist = [];   // where the star was a moment ago: a shake moves the phone, so the spot from before it is hung
  async function tiltAsk() {
    try {
      if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') {
        const r = await DeviceOrientationEvent.requestPermission();
        if (r === 'denied') { el('note').textContent = 'The motion sensor was not allowed: tap the map instead.'; lastNoteAt = Date.now(); ctl = 'tap'; render(); return false; }
      }
      if (window.DeviceMotionEvent && typeof DeviceMotionEvent.requestPermission === 'function') await DeviceMotionEvent.requestPermission();
    } catch (e) { /* asked outside a tap, or not needed */ }
    if (!tilt.on) { addEventListener('deviceorientation', onTilt); tilt.on = true; }
    if (!shake.on && window.DeviceMotionEvent) { addEventListener('devicemotion', onShake); shake.on = true; }
    tilt.cx = null;   // the way the phone is held now becomes the middle
    if (!cursor) { const f = freeSpot() || { x: 0.5, y: 0.5 }; cursor = f; }
    if (!looping) { looping = true; lastT = 0; requestAnimationFrame(tiltLoop); }
    return true;
  }
  function onTilt(e) {
    if (e.gamma == null || e.beta == null) return;
    const a = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    let lr = e.gamma, fb = e.beta;
    if (a === 90) { lr = e.beta; fb = -e.gamma; } else if (a === -90 || a === 270) { lr = -e.beta; fb = e.gamma; }
    tilt.raw = [lr, fb]; tilt.got = true;
    if (tilt.cx === null) { tilt.cx = lr; tilt.cy = fb; }
  }
  // the star rolls the way the phone leans (a lean under 3 degrees keeps it still), faster the more it leans
  let lastT = 0, looping = false;
  function tiltLoop(t) {
    if (ctl !== 'tilt') { looping = false; return; }
    const dt = Math.min(0.1, (t - (lastT || t)) / 1000); lastT = t;
    if (tilt.got && cursor && tilt.cx !== null) {
      const lean = (v) => (Math.abs(v) < 3 ? 0 : Math.max(-1, Math.min(1, (v - Math.sign(v) * 3) / tilt.range)));
      const dx = lean(tilt.raw[0] - tilt.cx), dy = lean(tilt.raw[1] - tilt.cy);
      if (dx || dy) {
        cursor = { x: Math.max(0, Math.min(1, cursor.x + dx * dt * 0.5 / aspect() * 2)), y: Math.max(0, Math.min(1, cursor.y + dy * dt * 0.5)) };
        drawMap();
      }
      hist.push([t, cursor.x, cursor.y]);
      while (hist.length && t - hist[0][0] > 600) hist.shift();
    }
    requestAnimationFrame(tiltLoop);
  }
  function onShake(e) {
    let m = 0;
    const a = e.acceleration;
    if (a && a.x != null) m = Math.hypot(a.x, a.y || 0, a.z || 0);
    else {
      const g = e.accelerationIncludingGravity;
      if (!g || g.x == null) return;
      const v = [g.x, g.y || 0, g.z || 0];
      if (!shake.g) shake.g = v.slice();
      shake.g = shake.g.map((x, i) => x * 0.9 + v[i] * 0.1);
      m = Math.hypot(v[0] - shake.g[0], v[1] - shake.g[1], v[2] - shake.g[2]);
    }
    const t = Date.now();
    if (m < 4) shake.armed = true;
    if (ctl !== 'tilt' || !shake.armed || m < 14 || t - shake.last < 1500) return;
    shake.armed = false; shake.last = t;
    if (hist.length) { const h0 = hist[0]; cursor = { x: h0[1], y: h0[2] }; }
    hang();
  }
  const CTL_NAMES = { tap: '👆 Tap the map', tilt: '📱 Tilt and shake' };
  function ctlDraw(s) {
    const l = ['tap', s.tilt !== false && tiltOk() && 'tilt'].filter(Boolean);
    if (!l.includes(ctl)) ctl = 'tap';
    if (ctl === 'tilt' && !tilt.on) tiltAsk();
    el('ctl').classList.toggle('hidden', l.length < 2);
    seg(el('ctl'), l.map((k) => [k, CTL_NAMES[k]]), ctl, (v) => { ctl = v; try { localStorage.setItem('smCtl', v); } catch (e) { /* */ } if (v === 'tilt') tiltAsk(); });
    const info = ctl === 'tilt' ? (tilt.got ? 'Lean the phone to move your star, then shake it (or tap the button) to hang it.' : 'Move your phone a little so it can feel the tilt…') : '';
    el('ctlInfo').textContent = info;
    el('ctlInfo').classList.toggle('hidden', !info);
    el('mapLabel').textContent = ctl === 'tilt' ? 'Lean the phone to move your star' : 'Tap a free spot in the sky for your star';
  }

  // ---- hanging the star ----
  function hang() {
    const n = myName();
    if (!n) { el('note').textContent = 'Write your first name first.'; lastNoteAt = Date.now(); el('name').focus(); return; }
    if (!cursor) { el('note').textContent = 'Tap a spot on the map first.'; lastNoteAt = Date.now(); return; }
    const why = blockedAt(cursor.x, cursor.y);
    if (why) { el('note').textContent = why; lastNoteAt = Date.now(); return; }
    if (!app || el('send').disabled) return;
    try { navigator.vibrate && navigator.vibrate(30); } catch (e) {}
    send({ type: 'star', name: n, x: Math.round(cursor.x * 1000) / 1000, y: Math.round(cursor.y * 1000) / 1000, kind, color: colour });
    cursor = null; el('send').disabled = true; say('Sending…'); setTimeout(render, 1200);
  }
  el('send').addEventListener('click', hang);

  draw = () => {
    const s = status;
    const kinds = arr(s.kinds).filter((q) => Array.isArray(q) && q.length >= 3);
    if (kinds.length && !kinds.some((q) => q[0] === kind)) kind = 'bright';
    el('kinds').replaceChildren(...kinds.map(([k, name, e]) => {
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', String(k === kind));
      const sp = document.createElement('span'); sp.textContent = e; sp.setAttribute('aria-hidden', 'true'); b.append(sp, name);
      b.addEventListener('click', () => { kind = k; try { localStorage.setItem('smKind', k); } catch (er) { /* */ } render(); }); return b;
    }));
    const cols = arr(s.colors).map((c) => String(c).replace(/[^0-9a-f]/gi, '').slice(0, 6));
    if (colour >= cols.length) colour = 0;
    el('colours').replaceChildren(...cols.map((c, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.style.background = '#' + c; b.setAttribute('aria-label', 'Colour ' + (i + 1));
      b.setAttribute('aria-pressed', String(i === colour));
      b.addEventListener('click', () => { colour = i; try { localStorage.setItem('smColour', String(i)); } catch (er) { /* */ } render(); }); return b;
    }));
    ctlDraw(s);
    drawMap();
    el('tonightTitle').textContent = EMO + " Tonight's stars" + (s.count ? ' (' + s.count + ')' : '');
    const list = arr(s.names).filter((x) => x && typeof x === 'object');
    el('names').replaceChildren(...(list.length ? list.map((x) => {
      const sp = document.createElement('span'); sp.style.color = '#' + String(x.c || 'ffffff').replace(/[^0-9a-f]/gi, ''); sp.textContent = String(x.n ?? ''); return sp;
    }) : [Object.assign(document.createElement('span'), { className: 'empty', textContent: 'No stars yet tonight. Hang the first one!' })]));
    el('send').disabled = !app || s.phase === 'unconfigured';
    const mine = arr(s.queue).findIndex((q) => app && q && q.id === app.clientId);
    let t = s.message || '';
    if (s.now && app && s.now.id === app.clientId) t = '✨ Your star is on the lights now!';
    else if (mine >= 0) t = mine === 0 ? 'Your star is next!' : 'Your star is number ' + (mine + 1) + ' in line.';
    say(t);
  };
