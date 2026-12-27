  // ---- how a visitor plays: 👆 swipe on the pad (the default), 📱 swing the phone like a sword, 🧍 the body sensor ----
  // Swing needs a phone with a motion sensor and the page opened in https (browsers keep the sensor from plain http
  // pages); on an iPhone the visitor allows it once. The body sensor shows only when the app has one that answers.
  // Swing: the phone is a sword hilt. Its tilt is the aim (left/right tilt moves the aim across the matrix, the top
  // tipped up or down moves it up or down; the way it is held at the start, or when the pad is tapped, is the middle),
  // shown on the lights as a small cross. A quick flick of the wrist (turning faster than about 200 degrees a second)
  // is a swing: a long slash through the aim, level for a sideways flick, upright for a chop, slanted for both.
  const CTL_NAMES = { finger: '👆 Swipe', swing: '📱 Swing', body: '🧍 Body' };
  let ctl = 'finger';
  try { ctl = localStorage.getItem('ezCtl') || 'finger'; } catch (e) { /* private mode */ }
  const ctlClamp = (v) => Math.max(0, Math.min(1, v));
  const swingOk = () => typeof window.DeviceOrientationEvent !== 'undefined' && typeof window.DeviceMotionEvent !== 'undefined' && window.isSecureContext !== false;
  const ctlList = (s) => ['finger', swingOk() && 'swing', s && s.sensor && s.sensor.ok && 'body'].filter(Boolean);
  function ctlDraw(box, s) {
    const l = ctlList(s);
    if (!l.includes(ctl)) ctl = 'finger';
    if (ctl === 'swing' && !tilt.on) motionAsk();   // Swing chosen before (kept on the phone): listen to the sensors now
    box.classList.toggle('hidden', l.length < 2);
    el('ctlLabel').classList.toggle('hidden', l.length < 2);
    seg(box, l.map((k) => [k, CTL_NAMES[k]]), ctl, (v) => { ctl = v; try { localStorage.setItem('ezCtl', v); } catch (e) { /* */ } if (v === 'swing') motionAsk(); });
    const tip = l.length < 2 ? '' : ctl === 'swing' ? 'Hold the phone like the handle of a sword: tilt it to move the aim on the lights, then flick your wrist to slash. Hold it tight!'
      : ctl === 'body' ? 'Stand in front of the lights and move quickly left or right to slice. Step nearer to slice lower, step back to slice higher.' : '';
    el('ctlTip').textContent = tip; el('ctlTip').classList.toggle('hidden', !tip);
  }
  function ctlHint(s) {
    if (ctl === 'swing') return tilt.got ? 'Tilt the phone to move the aim (the small cross on the lights), flick your wrist to slash. Tap the pad to centre the aim.' : 'Swing: move your phone a little so it can feel it…';
    if (ctl === 'body') return 'Move quickly left or right in front of the lights to slice at your row (the marks at the sides): nearer is lower, further is higher' + (s && s.sensor ? ' (' + s.sensor.n + ' ' + (s.sensor.n === 1 ? 'person' : 'people') + ' seen)' : '') + '.';
    return '';
  }
  const tilt = { on: false, got: false, x: 0.5, y: 0.5, cx: null, cy: null, raw: [0, 0], range: 25, hist: [] };
  const SWING_MIN = 200, SWING_GAP = 350;            // degrees a second for a flick; milliseconds between two
  let swungAt = 0;
  async function motionAsk() {
    try {
      const asks = [window.DeviceOrientationEvent, window.DeviceMotionEvent].filter((E) => E && typeof E.requestPermission === 'function')
        .map((E) => E.requestPermission().catch(() => 'later'));
      if ((await Promise.all(asks)).includes('denied')) { el('note').textContent = 'The motion sensor was not allowed: play with a swipe.'; ctl = 'finger'; render(); return false; }
    } catch (e) { /* asked outside a tap, or not needed */ }
    if (!tilt.on) { addEventListener('deviceorientation', onTilt); addEventListener('devicemotion', onMotion); tilt.on = true; }
    return true;
  }
  function onTilt(e) {
    if (e.gamma == null || e.beta == null) return;
    const a = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    let lr = e.gamma, fb = e.beta;
    if (a === 90) { lr = e.beta; fb = -e.gamma; } else if (a === -90 || a === 270) { lr = -e.beta; fb = e.gamma; }
    tilt.raw = [lr, fb]; tilt.got = true;
    if (tilt.cx === null) { tilt.cx = lr; tilt.cy = fb; }
    tilt.x = ctlClamp(0.5 + (lr - tilt.cx) / (2 * tilt.range));
    tilt.y = ctlClamp(0.5 - (fb - tilt.cy) / (2 * tilt.range));   // the top tipped up aims higher
    const now = Date.now();
    tilt.hist.push([tilt.x, tilt.y, now]); while (tilt.hist.length && now - tilt.hist[0][2] > 600) tilt.hist.shift();
  }
  /** the way the phone is held now becomes the middle (at the start of each game, and when the pad is tapped) */
  function tiltCentre() { if (tilt.got) { tilt.cx = tilt.raw[0]; tilt.cy = tilt.raw[1]; } tilt.x = tilt.y = 0.5; tilt.hist = []; }
  /** the aim a moment before the flick (the flick itself turns the phone, which would move the aim) */
  function aimBefore(now) { const old = tilt.hist.find((h) => now - h[2] <= 200); return old ? [old[0], old[1]] : [tilt.x, tilt.y]; }
  function onMotion(e) {
    const r = e.rotationRate;
    let h = 0, v = 0;
    if (r && r.alpha != null) {   // turning around the screen (a wiper) or the long side (a sweep): sideways; the short side: a chop
      const al = r.alpha || 0, ga = r.gamma || 0;
      h = Math.abs(al) >= Math.abs(ga) ? -al : ga; v = -(r.beta || 0);
    } else {                       // no gyroscope: a quick push of the phone (about 7 m/s²) counts, in its direction
      const ac = e.acceleration;
      if (!ac || ac.x == null) return;
      h = ac.x * 30; v = -(ac.y || 0) * 30;
    }
    const now = Date.now();
    if (Math.hypot(h, v) < SWING_MIN || now - swungAt < SWING_GAP || !playing() || ctl !== 'swing' || status.startsIn) return;
    swungAt = now;
    const [x, y] = aimBefore(now), ang = Math.atan2(v, h);
    send({ type: 'swing', x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000, a: Math.round(ang * 1000) / 1000 });
    const dx = Math.cos(ang) * 0.55 / padAspect, dy = Math.sin(ang) * 0.55;
    fade.push({ pts: [[x - dx, y - dy], [x + dx, y + dy]], at: now });
    if (navigator.vibrate) try { navigator.vibrate(30); } catch (err) { /* */ }
  }
  // the aim, for the cross on the lights: at most 5 a second, only when it moved
  let aimSent = [-1, -1];
  setInterval(() => {
    if (!playing() || ctl !== 'swing' || !tilt.got) { if (!playing()) aimSent = [-1, -1]; return; }
    if (Math.abs(tilt.x - aimSent[0]) < 0.01 && Math.abs(tilt.y - aimSent[1]) < 0.01) return;
    aimSent = [tilt.x, tilt.y];
    send({ type: 'aim', x: Math.round(tilt.x * 1000) / 1000, y: Math.round(tilt.y * 1000) / 1000 });
  }, 200);
  // a page reloaded during a game: the motion sensors again (at once where no permission is asked, else at the next tap)
  document.addEventListener('click', () => { if (ctl === 'swing' && !tilt.on) motionAsk(); });

  const choice = { mode: 'solo' };
  // the pad stands for the matrix: a swipe is sent as up to 10 points (0 to 1 across and down), when the finger lifts or
  // every 300 ms during a long swipe; the treats in the air are drawn as the player last told us, with the swipe on top
  const pad = el('pad'), g2 = pad.getContext('2d');
  let stroke = [], strokeAt = 0, drawn = [], fade = [], padAspect = 1;
  function padSize() {
    const a = Math.max(0.4, Math.min(2.5, status.aspect || 1)), W = pad.clientWidth || 340;
    if (a !== padAspect || pad.width !== Math.round(W * 2)) { padAspect = a; pad.width = Math.round(W * 2); pad.height = Math.round(W * 2 / Math.max(0.6, a)); }
  }
  const pt = (e) => { const r = pad.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * 1000) / 1000, Math.round((e.clientY - r.top) / r.height * 1000) / 1000]; };
  function thin(list) { if (list.length <= 10) return list; const out = []; for (let i = 0; i < 10; i++) out.push(list[Math.round(i * (list.length - 1) / 9)]); return out; }
  function sendStroke(final) {
    if (stroke.length < 2) { if (final) stroke = []; return; }
    send({ type: 'cut', p: thin(stroke) });
    fade.push({ pts: stroke.slice(), at: Date.now() });
    stroke = final ? [] : [stroke[stroke.length - 1]]; strokeAt = Date.now();
  }
  const playing = () => meIndex() >= 0 && status.phase === 'playing';
  pad.addEventListener('pointerdown', (e) => { if (!playing()) return; e.preventDefault(); if (ctl !== 'finger') { tiltCentre(); return; } pad.setPointerCapture(e.pointerId); stroke = [pt(e)]; strokeAt = Date.now(); });
  pad.addEventListener('pointermove', (e) => { if (!stroke.length) return; const p = pt(e), q = stroke[stroke.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.02) stroke.push(p); if (Date.now() - strokeAt > 300) sendStroke(false); });
  const up = () => { if (stroke.length) sendStroke(true); };
  pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
  function padDraw() {
    padSize();
    const W = pad.width, H = pad.height, now = Date.now();
    g2.clearRect(0, 0, W, H);
    for (const [x, y, k] of (playing() ? status.air || [] : [])) {
      g2.fillStyle = k === 'c' ? '#6b6b75' : k === 's' ? '#ffc83c' : '#ff5a8a';
      g2.globalAlpha = 0.55; g2.beginPath(); g2.arc(x * W, y * H, W * 0.045, 0, 6.283); g2.fill(); g2.globalAlpha = 1;
    }
    fade = fade.filter((f) => now - f.at < 500);
    for (const f of [...fade, { pts: stroke, at: now }]) {
      if (f.pts.length < 2) continue;
      g2.strokeStyle = 'rgba(255,255,255,' + (1 - (now - f.at) / 500) + ')'; g2.lineWidth = 8; g2.lineCap = 'round'; g2.lineJoin = 'round';
      g2.beginPath(); g2.moveTo(f.pts[0][0] * W, f.pts[0][1] * H); for (const p of f.pts.slice(1)) g2.lineTo(p[0] * W, p[1] * H); g2.stroke();
    }
    if (playing() && ctl === 'swing' && tilt.got) {   // the aim: where a flick slashes
      const ax = tilt.x * W, ay = tilt.y * H, r = W * 0.05;
      g2.strokeStyle = '#ffffff'; g2.lineWidth = 4; g2.beginPath();
      g2.moveTo(ax - r, ay); g2.lineTo(ax + r, ay); g2.moveTo(ax, ay - r); g2.lineTo(ax, ay + r); g2.stroke();
    }
    requestAnimationFrame(padDraw);
  }
  requestAnimationFrame(padDraw);
  draw = () => {
    const s = status, m = me(), i = meIndex(), ps = s.players || [];
    const c = s.colors || ['ff3c3c', '3c8cff'];
    document.documentElement.style.setProperty('--c1', '#' + c[0]); document.documentElement.style.setProperty('--c2', '#' + c[1]);
    const modes = [['solo', '🍬 Alone'], s.friend !== false && ['friend', '🧑‍🤝‍🧑 With a friend']].filter(Boolean);
    if (!modes.some(([v]) => v === choice.mode)) choice.mode = 'solo';
    seg(el('modes'), modes, choice.mode, (v) => { choice.mode = v; });
    el('modes').classList.toggle('hidden', modes.length < 2);
    ctlDraw(el('ctl'), s);
    const busy = s.phase === 'waiting' || s.phase === 'playing';
    el('go').disabled = !app || busy || s.phase === 'unconfigured';
    el('go').textContent = s.phase === 'over' ? 'Play again' : 'New game';
    el('join').classList.toggle('hidden', !(s.phase === 'waiting' && !m));
    el('go').classList.toggle('hidden', s.phase === 'waiting' && !m);
    el('setup').classList.toggle('hidden', !!m && busy);
    el('quit').classList.toggle('hidden', !(m && busy));
    el('play').classList.toggle('hidden', s.phase === 'idle' || s.phase === 'unconfigured');
    const two = ps.length > 1 || s.mode === 'friend';
    el('players').replaceChildren(...(two ? [0, 1] : [0]).map((k) => {
      const p = ps[k], sp = document.createElement('span');
      sp.textContent = (p ? p.name + (app && p.id === app.clientId ? ' (you)' : '') : k === 1 && s.phase === 'waiting' ? 'waiting…' : '—');
      sp.style.color = 'var(--c' + (k + 1) + ')'; return sp;
    }));
    const sc = s.score || [0, 0];
    el('score').innerHTML = two ? '<span style="color:var(--c1)">' + sc[0] + '</span><span>-</span><span style="color:var(--c2)">' + sc[1] + '</span>' : '<span style="color:var(--c1)">' + sc[0] + '</span>';
    el('clock').textContent = s.phase === 'playing' ? (s.startsIn ? 'Get ready… ' + s.startsIn : '⏱️ ' + s.left + ' s   ' + '❤️'.repeat(Math.max(0, s.lives || 0))) : '';
    el('coalHint').classList.toggle('hidden', s.coal === false);
    el('pad').classList.toggle('hidden', !playing() || ctl === 'body');
    el('padHint').classList.toggle('hidden', !playing() || ctl === 'body');
    el('padHint').textContent = ctl === 'swing' ? 'Your aim and your slashes. Tap here to centre the aim.' : 'Swipe across the treats you see on the lights!';
    const best = s.best || [];
    el('bestBox').classList.toggle('hidden', !best.length);
    el('best').replaceChildren(...best.map((b) => { const li = document.createElement('li'); li.textContent = b.name + ' — ' + b.score; return li; }));
    let t = s.message || '';
    if (s.phase === 'waiting' && m) t = 'Waiting for a friend: ask them to open this page and tap Join.';
    if (playing() && ctl !== 'finger') t = ctlHint(s) + ' Not the coal!';
    else if (playing()) t = 'Swipe on the pad across the treats you see on the lights. Not the coal!';
    if (s.phase === 'over' && m) t = (!s.winner ? '' : ps.length === 1 || s.winner === i + 1 ? '🎉 ' : s.winner === 3 ? '🤝 ' : '😅 ') + s.message;
    say(t);
  };
  tickGame = () => status.phase === 'waiting' && status.waitEndsAt ? 'The game is open for ' + secsLeft(status.waitEndsAt) + ' s' : '';
  el('go').addEventListener('click', () => { el('go').disabled = true; if (ctl === 'swing') motionAsk(); tiltCentre(); send({ type: 'new', mode: choice.mode, name: myName(), control: ctl }); say('Starting…'); setTimeout(render, 1500); });
  el('join').addEventListener('click', () => { if (ctl === 'swing') motionAsk(); tiltCentre(); send({ type: 'join', name: myName(), control: ctl }); say('Joining…'); });
  el('quit').addEventListener('click', () => send({ type: 'quit' }));
