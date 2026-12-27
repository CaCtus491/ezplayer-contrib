  // ---- how a visitor steers: 👆 a finger on the pad, 📱 swinging the phone like the hilt of a sabre
  // Tilt needs a phone with a motion sensor and the page opened in https (browsers keep the sensor from plain http
  // pages); on an iPhone the visitor allows it once.
  const CTL_NAMES = { pad: '👆 Finger', tilt: '📱 Tilt' };
  let ctl = 'pad';
  try { ctl = localStorage.getItem('sabreCtl') || 'pad'; } catch (e) { /* private mode */ }
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const tiltOk = () => typeof window.DeviceOrientationEvent !== 'undefined' && window.isSecureContext !== false;
  const tilt = { on: false, got: false, x: 0.5, y: 0.5, held: null, centre: null, range: 60 };   // range: degrees from the middle to the edge of the box
  async function tiltAsk() {
    try {
      if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') {
        const r = await DeviceOrientationEvent.requestPermission();
        if (r === 'denied') { el('note').textContent = 'The motion sensor was not allowed: steer with your finger.'; ctl = 'pad'; render(); return false; }
      }
    } catch (e) { /* asked outside a tap, or not needed */ }
    if (!tilt.on) { addEventListener('deviceorientation', onTilt); tilt.on = true; }
    return true;
  }
  /** [left-right, up-down] in degrees, from which way is up for the phone (its roll and pitch): for a phone that does not
   *  say which way it is turned (no alpha). beta and gamma themselves jump when the phone passes upright */
  function tiltOf(beta, gamma, angle) {
    const R = Math.PI / 180, b = beta * R, g = gamma * R;
    const ux = -Math.cos(b) * Math.sin(g), uy = Math.sin(b), uz = Math.cos(b) * Math.cos(g);
    const [sx, sy] = angle === 90 ? [-uy, ux] : angle === -90 || angle === 270 ? [uy, -ux] : [ux, uy];   // as the screen is turned
    return [Math.asin(Math.max(-1, Math.min(1, -sx))) / R, Math.atan2(sy, uz) / R];
  }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  /** the phone as a hilt, in the room (z up): d, where the blade points (out of the phone's top edge), and side, the
   *  phone's own right */
  function hiltOf(alpha, beta, gamma) {
    const R = Math.PI / 180, a = alpha * R, b = beta * R, g = gamma * R;
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
    return { d: [-cb * sa, ca * cb, sb], side: [ca * cg - sa * sb * sg, sa * cg + ca * sb * sg, -cb * sg] };
  }
  /** a pose as the middle: the blade there, and what is right and up from it. Right is level, whichever way the phone is
   *  twisted; with the blade nearly straight up or down nothing is level across it: the phone's own right */
  function centreOf(h) {
    let right = h.side;
    if (Math.abs(h.d[2]) < 0.9) { const n = Math.hypot(h.d[0], h.d[1]); right = [h.d[1] / n, -h.d[0] / n, 0]; }
    return { d: h.d, right, up: cross(right, h.d) };
  }
  /** [right, up]: degrees the blade has swung from the middle (twisting the phone in the hand is no swing) */
  function swingOf(c, h) {
    const x = dot(h.d, c.right), y = dot(h.d, c.up), n = Math.hypot(x, y);
    if (n < 1e-9) return [0, 0];
    const deg = Math.atan2(n, dot(h.d, c.d)) * 180 / Math.PI;
    return [deg * x / n, deg * y / n];
  }
  /** a pose that points at the lights -> which way is right, level (for the sky seen from above). With the blade nearly
   *  straight up it points nowhere: the phone's own right, its screen towards the visitor */
  function facingOf(h) {
    const [x, y] = Math.abs(h.d[2]) < 0.9 ? [h.d[1], -h.d[0]] : h.side, n = Math.hypot(x, y) || 1;
    return [x / n, y / n];
  }
  /** [right, away]: degrees the blade leans from straight up, seen from above */
  function leanOf(f, h) {
    const x = h.d[0] * f[0] + h.d[1] * f[1], y = h.d[1] * f[0] - h.d[0] * f[1], n = Math.hypot(x, y);
    if (n < 1e-9) return h.d[2] > 0 ? [0, 0] : [0, 180];
    const deg = Math.atan2(n, h.d[2]) * 180 / Math.PI;
    return [deg * x / n, deg * y / n];
  }
  /** the same for a phone that does not say which way it is turned: its screen towards the visitor */
  function leanFlat(beta, gamma) {
    const R = Math.PI / 180, b = beta * R, g = gamma * R;
    return leanOf([1, 0], { d: [Math.cos(b) * Math.sin(g), Math.cos(b) * Math.cos(g), Math.sin(b)] });
  }
  /** a point of the round pad, never outside it */
  const inRound = (x, y) => { const r = Math.max(1, Math.hypot(x, y)); return [0.5 + x / r / 2, 0.5 - y / r / 2]; };
  function onTilt(e) {
    if (e.gamma == null || e.beta == null) return;
    const a = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    const first = !tilt.got;
    tilt.held = e.alpha == null ? { flat: tiltOf(e.beta, e.gamma, a), lean: leanFlat(e.beta, e.gamma) } : hiltOf(e.alpha, e.beta, e.gamma);
    tilt.got = true;
    if (!tilt.centre || !tilt.centre.flat !== !tilt.held.flat) tiltHold();
    if (status.sky) {   // the beam leans as the phone does, degree for degree
      const [x, y] = tilt.held.lean || leanOf(tilt.centre.facing, tilt.held);
      [tilt.x, tilt.y] = inRound(x / status.sky, y / status.sky);
    } else {
    let lr, up;
    if (tilt.held.flat) {
      lr = tilt.held.flat[0] - tilt.centre.flat[0];
      up = ((tilt.held.flat[1] - tilt.centre.flat[1] + 540) % 360) - 180;   // (the short way round)
    } else [lr, up] = swingOf(tilt.centre, tilt.held);
    tilt.x = clamp(0.5 + lr / (2 * tilt.range));
    tilt.y = clamp(0.5 - up / (2 * tilt.range));   // the blade up: the beam goes up
    }
    if (ctl === 'tilt' && mine()) { aim.x = tilt.x; aim.y = tilt.y; sendAim(); }
    if (first) render();   // (the hint)
  }
  const tiltHold = () => { tilt.centre = tilt.held.flat ? tilt.held : { ...centreOf(tilt.held), facing: facingOf(tilt.held) }; };
  /** the way the phone is held now becomes the middle (or, for the sky from above, points at the lights) */
  function tiltCentre() {
    if (status.sky && tilt.got) { tiltHold(); return; }   // the next move of the phone steers
    if (tilt.got) tiltHold(); tilt.x = tilt.y = 0.5; aim.x = aim.y = 0.5; sendAim();
  }

  // ---- the game
  let pick = '', colour = 0, prism = false, gobo = 0, wasMine = false;
  try { const v = JSON.parse(localStorage.getItem('sabrePick') || '{}'); pick = v.pick || ''; colour = v.colour || 0; } catch (e) {}
  const keep = () => { try { localStorage.setItem('sabrePick', JSON.stringify({ pick, colour })); } catch (e) {} };
  const aim = { x: 0.5, y: 0.5, sx: -1, sy: -1, at: 0, timer: 0 };
  const button = (text, f) => { const b = document.createElement('button'); b.type = 'button'; if (text) b.textContent = text; b.addEventListener('click', f); return b; };
  const heads = () => status.heads || [];
  const mine = () => app && heads().find((h) => h.now && h.now.id === app.clientId);
  const inLine = () => { const id = app && app.clientId; for (const h of heads()) { const i = (h.queue || []).indexOf(id); if (i >= 0) return [h, i]; } return null; };
  /** the beam's goal, at most about 12 times a second (and once more after the last move) */
  function sendAim() {
    const now = Date.now();
    if (Math.abs(aim.x - aim.sx) < 0.003 && Math.abs(aim.y - aim.sy) < 0.003) return;
    if (now - aim.at < 80) { if (!aim.timer) aim.timer = setTimeout(() => { aim.timer = 0; sendAim(); }, 85); return; }
    aim.at = now; aim.sx = aim.x; aim.sy = aim.y;
    send({ type: 'aimAt', x: Math.round(aim.x * 1000) / 1000, y: Math.round(aim.y * 1000) / 1000 });
    padDraw();
  }
  // still steering while the finger rests: the app ends a turn that stands still too long
  setInterval(() => { if (mine() && Date.now() - aim.at > 4000) { aim.at = Date.now(); send({ type: 'aimAt', x: aim.x, y: aim.y }); } }, 1000);

  // the pad: where the finger is, is where the beam goes (inside the box the host set)
  const pad = el('pad');
  function padAt(e) {
    if (ctl !== 'pad' || !mine()) return;
    const r = pad.getBoundingClientRect();
    aim.x = clamp((e.clientX - r.left) / r.width); aim.y = clamp((e.clientY - r.top) / r.height);
    if (status.sky) [aim.x, aim.y] = inRound(aim.x * 2 - 1, 1 - aim.y * 2);
    padDraw(); sendAim();
  }
  pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); padAt(e); e.preventDefault(); });
  pad.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'touch') padAt(e); });
  function padDraw() {
    const g = pad.getContext('2d'), W = pad.width, H = pad.height, h = mine();
    const c = h ? '#' + ((h.colours || [])[colour] || ['ffffff'])[0] : '#ffffff';
    g.fillStyle = '#05040a'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#2a2140'; g.lineWidth = 1;
    for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(i * W / 4, 0); g.lineTo(i * W / 4, H); g.moveTo(0, i * H / 4); g.lineTo(W, i * H / 4); g.stroke(); }
    if (status.sky) { g.strokeStyle = '#6a5a9a'; for (const q of [1, 0.5]) { g.beginPath(); g.arc(W / 2, H / 2, q * (W / 2 - 1), 0, 6.3); g.stroke(); } }
    if (!h) return;
    const x = aim.x * W, y = aim.y * H, gr = g.createRadialGradient(x, y, 0, x, y, 46);
    gr.addColorStop(0, c); gr.addColorStop(0.25, c + 'aa'); gr.addColorStop(1, c + '00');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, 46, 0, 6.3); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 6, 0, 6.3); g.fill();
  }

  draw = () => {
    el('namePanel').classList.add('hidden');
    const s = status, hs = heads(), m = mine(), line = inLine();
    if (!hs.some((h) => h.id === pick && (h.ok || (m && m.id === h.id)))) pick = (m || hs.find((h) => h.ok && !h.now) || hs.find((h) => h.ok) || {}).id || '';
    if (m) pick = m.id;
    el('heads').replaceChildren(...hs.map((h) => {
      const b = button('', () => { if (mine()) return; pick = h.id; keep(); render(); });
      const e = document.createElement('span'); e.className = 'e'; e.textContent = '🔦'; b.append(e, h.n);
      const z = document.createElement('span'); z.className = 'busy';
      z.textContent = h.setup ? 'being set up' : !h.ok ? 'not ready' : h.now ? (h.now.id === app?.clientId ? 'yours!' : `taken · ${h.now.left} s${h.queue.length ? ` · ${h.queue.length} waiting` : ''}`) : 'free';
      b.append(z); b.disabled = !h.ok && !(m && m.id === h.id); b.setAttribute('aria-pressed', String(h.id === pick)); return b;
    }));
    const ph = hs.find((h) => h.id === pick), cols = (ph && ph.colours) || [];
    if (colour >= cols.length) colour = 0;
    el('colours').replaceChildren(...cols.map(([hex, n], i) => {
      const b = button('', () => { colour = i; keep(); if (mine()) send({ type: 'fx', c: i }); render(); });
      b.style.background = '#' + hex; b.title = n; b.setAttribute('aria-label', n); b.setAttribute('aria-pressed', String(i === colour)); return b;
    }));
    // taking a light, waiting for one, or steering it
    el('take').classList.toggle('hidden', !!m);
    el('take').disabled = !app || s.phase === 'unconfigured' || !ph || !ph.ok || !!(line && line[0].id === pick);
    el('take').textContent = ph && ph.now && ph.now.id !== app?.clientId ? '⏳ Wait for this light' : '⚔️ Take it!';
    el('leaveLine').classList.toggle('hidden', !line || !!m);
    el('play').classList.toggle('hidden', !m);
    // with a light in hand, the lights to pick give way to its name and "Let go"
    el('pickPanel').classList.toggle('hidden', !!m); el('holding').classList.toggle('hidden', !m); el('colourLabel').classList.toggle('hidden', !!m); document.body.classList.toggle('steering', !!m);
    if (m) el('holdName').textContent = `🔦 ${m.n}`;
    if (m && !wasMine) { aim.x = aim.y = 0.5; aim.sx = aim.sy = -1; prism = false; gobo = 0; if (ctl === 'tilt') tiltCentre(); if (navigator.vibrate) navigator.vibrate(80); }
    wasMine = !!m;
    const list = ['pad', tiltOk() && 'tilt'].filter(Boolean);
    if (!list.includes(ctl)) ctl = 'pad';
    el('ctl').classList.toggle('hidden', list.length < 2);
    seg(el('ctl'), list.map((k) => [k, CTL_NAMES[k]]), ctl, (v) => { ctl = v; try { localStorage.setItem('sabreCtl', v); } catch (e) {} if (v === 'tilt') { tiltAsk().then(() => tiltCentre()); } });
    el('centre').classList.toggle('hidden', ctl !== 'tilt');
    el('centre').textContent = s.sky ? '🎯 I am pointing at the lights' : '🎯 Centre my sabre';
    pad.classList.toggle('round', !!s.sky);
    el('ctlHint').textContent = ctl === 'tilt' ? (tilt.got ? s.sky ? 'Hold your phone like a sabre hilt, screen facing you. Point it at the lights and tap the button. Then the beam leans the way your phone does: straight up is straight up!' : 'Hold your phone like a sabre hilt, screen facing you. Point it at the middle, tap Centre, then swing!' : 'Tilt: move your phone a little so it can feel the swing…') : s.sky ? 'The sky from above: the middle is straight up, the top is away from you. Drag your finger and the beam leans that way.' : 'Drag your finger on the square: the beam follows it.';
    el('strobe').classList.toggle('hidden', !s.strobe);
    el('prism').classList.toggle('hidden', !s.prism); el('prism').setAttribute('aria-pressed', String(prism));
    const gl = s.gobos || [];
    el('goboPanel').classList.toggle('hidden', gl.length < 2);
    seg(el('gobos'), gl.map((n, i) => [i, n]), gobo, (v) => { gobo = v; send({ type: 'fx', gobo: v }); });
    padDraw();
    // what the visitor reads
    let t = s.message || '';
    if (m) t = `⚔️ ${m.n} is yours! Move it across the sky.`;
    else if (line) t = line[1] === 0 ? `You are next for ${line[0].n}!` : `You are number ${line[1] + 1} in line for ${line[0].n}.`;
    say(t);
    const n = app && s.notes && s.notes[app.clientId];
    if (n && n !== lastNoteText) { lastNoteText = n; lastNoteAt = Date.now(); el('note').textContent = n; }
  };
  tickGame = () => { const m = mine(); return m && m.now ? `⏱ ${secsLeft(m.now.until)} s left` : ''; };

  el('take').addEventListener('click', () => {
    if (!pick) return;
    if (ctl === 'tilt') tiltAsk();   // asked in the tap (an iPhone allows the sensor only from a tap)
    send({ type: 'take', h: pick, c: colour });
    say('Sending…');
  });
  el('leaveLine').addEventListener('click', () => send({ type: 'leave' }));
  el('letGo').addEventListener('click', () => send({ type: 'leave' }));
  el('centre').addEventListener('click', () => { tiltAsk(); tiltCentre(); });
  el('prism').addEventListener('click', () => { prism = !prism; send({ type: 'fx', prism }); render(); });
  const flash = (on) => { el('strobe').classList.toggle('on', on); send({ type: 'fx', strobe: on }); };
  el('strobe').addEventListener('pointerdown', (e) => { e.preventDefault(); flash(true); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el('strobe').addEventListener(ev, () => { if (el('strobe').classList.contains('on')) flash(false); });
