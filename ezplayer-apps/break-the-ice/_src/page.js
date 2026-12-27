  //@include theme.mjs
  // the season's words and colours (theme.mjs; empty for Christmas: the sled, the snowball, the ice)
  const T_PADDLE = THEME.paddle || 'sled';
  const T_PLAY = (THEME.emoji || '🧊') + ' ' + (THEME.play || 'Keep the snowball up and break the ice!');
  const T_CHEER = THEME.cheer || 'Break the ice!';
  if (THEME.sledColor) el('sled').style.background = '#' + THEME.sledColor;
  if (THEME.strip) el('strip').style.background = 'linear-gradient(180deg, #' + THEME.strip[0] + ', #' + THEME.strip[1] + ')';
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
    if (ctl === 'tilt') return tilt.got ? 'Tilt your phone left and right (hold it the way you like: that is the middle).' : 'Tilt: move your phone a little so it can feel the tilt…';
    if (ctl === 'body') return 'Move left and right in front of the lights: the sensor sees you' + (s && s.sensor ? ' (' + s.sensor.n + ' ' + (s.sensor.n === 1 ? 'person' : 'people') + ' seen)' : '') + '.';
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

  const live = () => !!me() && ['ready', 'playing'].includes(status.phase);
  const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
  // the way this phone plays the game on now (the one the game was started with, else the one picked)
  const myCtl = () => (me() && status.ctl) || ctl;
  // hold ◀ / ▶ (or the arrow keys): the sled moves while held
  let held = 0;
  function hold(d) {
    if (d === held) return;
    held = d;
    if (!live()) return;
    if (d) buzz(15);
    send({ type: 'hold', d });
  }
  for (const b of el('holds').querySelectorAll('button')) {
    const d = +b.dataset.d;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (myCtl() !== 'finger') return; b.setPointerCapture(e.pointerId); b.classList.add('on'); hold(d); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => { b.classList.remove('on'); if (held === d) hold(0); });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  const KEYS = { ArrowLeft: -1, ArrowRight: 1 };
  document.addEventListener('keydown', (e) => { if (e.key in KEYS) { e.preventDefault(); if (!e.repeat && myCtl() === 'finger') hold(KEYS[e.key]); } });
  document.addEventListener('keyup', (e) => { if (e.key in KEYS && held === KEYS[e.key]) hold(0); });
  // the slider: the sled goes to where the finger is (at most about 12 sends a second, the app takes 20)
  let goal = 0.5, sentAt = 0, timer = null, lastSent = -1, sentFor = -1, sliding = false;
  function sendGoal() {
    clearTimeout(timer);
    const wait = 80 - (Date.now() - sentAt);
    if (wait > 0) { timer = setTimeout(sendGoal, wait); return; }
    const v = Math.round(goal * 1000) / 1000;
    if (status.game !== sentFor) { sentFor = status.game; lastSent = -1; }
    if (Math.abs(v - lastSent) < 0.005) return;
    sentAt = Date.now(); lastSent = v; send({ type: 'go', x: v });
  }
  function slide(e) {
    if (!live() || myCtl() !== 'finger') return;
    const r = el('strip').getBoundingClientRect();
    goal = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    el('sled').style.left = goal * 100 + '%';
    held = 0;
    sendGoal();
  }
  // tilting the phone moves the sled like the slider does
  onTiltMove((t) => { if (!live() || myCtl() !== 'tilt') return; goal = t.x; el('sled').style.left = goal * 100 + '%'; held = 0; sendGoal(); });
  el('strip').addEventListener('pointerdown', (e) => { if (myCtl() !== 'finger') return; el('strip').setPointerCapture(e.pointerId); sliding = true; buzz(10); slide(e); });
  el('strip').addEventListener('pointermove', (e) => { if (sliding) slide(e); });
  for (const ev of ['pointerup', 'pointercancel']) el('strip').addEventListener(ev, () => { sliding = false; });
  draw = () => {
    const s = status, m = me();
    const busy = s.phase === 'ready' || s.phase === 'playing';
    ctlDraw(el('ctl'), s);
    el('ctlBox').classList.toggle('hidden', el('ctl').classList.contains('hidden'));
    const pc = myCtl();
    el('go').disabled = !app || busy || s.phase === 'unconfigured';
    el('go').textContent = s.phase === 'over' ? 'Play again' : 'New game';
    el('setup').classList.toggle('hidden', !!m && busy);
    el('play').classList.toggle('hidden', s.phase === 'idle' || s.phase === 'unconfigured');
    el('strip').classList.toggle('hidden', !(m && busy) || pc === 'body');
    el('holds').classList.toggle('hidden', !(m && busy) || pc !== 'finger');
    el('tip').textContent = pc === 'tilt' ? 'tilt your phone to move the ' + T_PADDLE : 'slide to move the ' + T_PADDLE;
    el('quit').classList.toggle('hidden', !(m && busy));
    el('score').textContent = s.score || 0; el('best').textContent = s.best || 0;
    el('level').textContent = s.level || 1; el('lives').textContent = s.lives == null ? '' : s.lives;
    el('bonus').textContent = (s.bonus || []).join(' · ');
    if (m && busy && !sliding && typeof s.pos === 'number') el('sled').style.left = s.pos * 100 + '%';
    if (!busy) { held = 0; sliding = false; }
    let t = s.message || '';
    if (m && s.phase === 'ready') t = 'Get ready! Watch the lights.';
    if (m && s.phase === 'playing') t = T_PLAY;
    if (m && busy && pc !== 'finger') t = ctlHint(s) + (s.phase === 'ready' ? ' Get ready!' : ' ' + T_CHEER);
    if (!m && busy) t = (((s.players || [])[0] || {}).name || 'Someone') + ' is playing: ' + (s.score || 0) + ' points, level ' + (s.level || 1) + '.';
    say(t);
  };
  tickGame = () => status.phase === 'ready' && status.startsAt ? 'Starts in ' + secsLeft(status.startsAt) + ' s'
    : status.phase === 'playing' && status.endsAt && secsLeft(status.endsAt) <= 30 ? secsLeft(status.endsAt) + ' s left' : '';
  el('go').addEventListener('click', () => { el('go').disabled = true; lastSent = -1; held = 0; if (ctl === 'tilt') tiltAsk(); tiltCentre(); send({ type: 'new', name: myName(), control: ctl }); say('Starting…'); setTimeout(render, 1500); });
  el('quit').addEventListener('click', () => { held = 0; send({ type: 'quit' }); });
