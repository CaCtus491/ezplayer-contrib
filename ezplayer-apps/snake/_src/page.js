  // ---- how a visitor plays (the same in every game that moves): 👆 finger, 📱 tilting the phone, 🧍 the body sensor ----
  // Tilt needs a phone with a motion sensor and the page opened in https (browsers keep the sensor from plain http
  // pages); on an iPhone the visitor allows it once. The body sensor shows only when the app has one that answers.
  const CTL_NAMES = { finger: '👆 Finger', tilt: '📱 Tilt', body: '🧍 Body' };
  let ctl = 'finger';
  try { ctl = localStorage.getItem('ezCtl') || 'finger'; } catch (e) { /* private mode */ }
  const ctlClamp = (v) => Math.max(0, Math.min(1, v));
  const tiltOk = () => typeof window.DeviceOrientationEvent !== 'undefined' && window.isSecureContext !== false;
  const ctlList = (s) => ['finger', tiltOk() && 'tilt', s && s.sensor && s.sensor.ok && 'body'].filter(Boolean);
  function ctlDraw(box, s) {
    const l = ctlList(s);
    if (!l.includes(ctl)) ctl = 'finger';
    if (ctl === 'tilt' && !tilt.on) tiltAsk();   // Tilt chosen before (kept on the phone): listen to the sensor now
    box.classList.toggle('hidden', l.length < 2);
    seg(box, l.map((k) => [k, CTL_NAMES[k]]), ctl, (v) => { ctl = v; try { localStorage.setItem('ezCtl', v); } catch (e) { /* */ } if (v === 'tilt') tiltAsk(); });
  }
  function ctlHint(s) {
    if (ctl === 'tilt') return tilt.got ? 'Tilt your phone towards a side to turn, then back to the middle (the way you held it at the start).' : 'Tilt: move your phone a little so it can feel the tilt…';
    if (ctl === 'body') return 'Take a step left, right, back or forward to turn: the sensor sees you' + (s && s.sensor ? ' (' + s.sensor.n + ' ' + (s.sensor.n === 1 ? 'person' : 'people') + ' seen)' : '') + '.';
    return '';
  }
  const tilt = { on: false, got: false, x: 0.5, y: 0.5, cx: null, cy: null, raw: [0, 0], range: 22, fns: [] };
  async function tiltAsk() {
    try {
      if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') {
        const r = await DeviceOrientationEvent.requestPermission();
        if (r === 'denied') { el('note').textContent = 'The motion sensor was not allowed: play with the finger.'; ctl = 'finger'; render(); return false; }
      }
    } catch (e) { /* asked outside a tap, or not needed */ }
    if (!tilt.on) { addEventListener('deviceorientation', onTilt); tilt.on = true; }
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
    tilt.y = ctlClamp(0.5 + (fb - tilt.cy) / (2 * tilt.range));
    if (ctl === 'tilt') for (const f of tilt.fns) f(tilt);
  }
  /** the way the phone is held now becomes the middle (at the start of each game) */
  function tiltCentre() { if (tilt.got) { tilt.cx = tilt.raw[0]; tilt.cy = tilt.raw[1]; } tilt.x = tilt.y = 0.5; }
  function onTiltMove(f) { tilt.fns.push(f); }
  /** for games that turn (Snake): a tilt past about 18 degrees from the middle is a direction */
  function tiltDir() {
    const dx = tilt.raw[0] - (tilt.cx ?? tilt.raw[0]), dy = tilt.raw[1] - (tilt.cy ?? tilt.raw[1]);
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return null;
    return Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  }
  function turn(d) {
    if (!me() || !['ready', 'playing'].includes(status.phase)) return;
    try { navigator.vibrate && navigator.vibrate(15); } catch (e) {}
    send({ type: 'dir', d });
  }
  // tilting the phone clearly towards a side (past about 18 degrees) is that turn; it must come back near the middle
  // (under 9 degrees) before the next one
  const TILT_D = { up: 0, right: 1, down: 2, left: 3 };
  let tiltArmed = true;
  onTiltMove(() => {
    const dx = tilt.raw[0] - (tilt.cx ?? tilt.raw[0]), dy = tilt.raw[1] - (tilt.cy ?? tilt.raw[1]);
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 9) { tiltArmed = true; return; }
    const d = tiltDir();
    if (d === null || !tiltArmed || !me() || !['ready', 'playing'].includes(status.phase)) return;
    tiltArmed = false;
    const b = el('pad').querySelector('[data-d="' + TILT_D[d] + '"]');
    if (b) { b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 250); }
    turn(TILT_D[d]);
  });
  for (const b of el('pad').querySelectorAll('button')) b.addEventListener('pointerdown', (e) => { e.preventDefault(); turn(+b.dataset.d); });
  let sx = 0, sy = 0, onButton = false;  // swipes anywhere on the pad (one that starts on an arrow is that arrow's tap only)
  el('pad').addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; onButton = !!e.target.closest('button'); }, { passive: true });
  el('pad').addEventListener('touchend', (e) => {
    if (onButton) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 30) return;
    turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0));
  });
  document.addEventListener('keydown', (e) => { const d = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 }[e.key]; if (d !== undefined) { e.preventDefault(); turn(d); } });
  draw = () => {
    const s = status, m = me();
    const busy = s.phase === 'ready' || s.phase === 'playing';
    ctlDraw(el('ctl'), s);
    el('ctlLabel').classList.toggle('hidden', el('ctl').classList.contains('hidden'));
    el('go').disabled = !app || busy || s.phase === 'unconfigured';
    el('go').textContent = s.phase === 'over' ? 'Play again' : 'New game';
    el('setup').classList.toggle('hidden', !!m && busy);
    el('play').classList.toggle('hidden', s.phase === 'idle' || s.phase === 'unconfigured');
    el('pad').classList.toggle('hidden', !(m && busy) || s.ctl === 'body');
    el('quit').classList.toggle('hidden', !(m && busy));
    el('score').textContent = s.score || 0; el('best').textContent = s.best || 0;
    let t = s.message || '';
    if (m && s.phase === 'ready') t = 'Get ready! Watch the lights.';
    if (m && s.phase === 'playing') t = '🐍 Eat the red apples!';
    if (m && busy && s.ctl && s.ctl !== 'finger') t = ctlHint(s) + (s.phase === 'ready' ? ' Get ready!' : ' 🐍 Eat the red apples!');
    if (!m && busy) t = (((s.players || [])[0] || {}).name || 'Someone') + ' is playing: ' + (s.score || 0) + ' points.';
    say(t);
  };
  tickGame = () => status.phase === 'ready' && status.startsAt ? 'Starts in ' + secsLeft(status.startsAt) + ' s'
    : status.phase === 'playing' && status.endsAt && secsLeft(status.endsAt) <= 30 ? secsLeft(status.endsAt) + ' s left' : '';
  el('go').addEventListener('click', () => { el('go').disabled = true; if (ctl === 'tilt') tiltAsk(); tiltCentre(); tiltArmed = true; send({ type: 'new', name: myName(), control: ctl }); say('Starting…'); setTimeout(render, 1500); });
  el('quit').addEventListener('click', () => send({ type: 'quit' }));
