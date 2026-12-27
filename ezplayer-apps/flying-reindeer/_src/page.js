  // ---- the season (theme.mjs; empty for Christmas: the reindeer) ----
  //@include theme.mjs
  const EMO = THEME.emoji || '🦌', FLYER = THEME.flyer || 'reindeer', FLY = THEME.fly || 'FLY!';
  if (THEME.fly) { el('flap').childNodes[1].nodeValue = FLY; }
  if (THEME.flyer) el('flap').setAttribute('aria-label', 'Fly the ' + FLYER + ' up');
  if (THEME.button) for (const [k, v] of Object.entries(THEME.button)) if (typeof v === 'string' && /^#?[0-9a-f]{3,8}$/i.test(v)) document.documentElement.style.setProperty('--fl-' + k, v[0] === '#' ? v : '#' + v);
  // ---- how a visitor plays: 👆 tap (the default), 📱 flick the phone, 🧍 the body sensor (step, or near = high) ----
  // A flick needs a phone with a motion sensor and the page opened in https (browsers keep the sensor from plain http
  // pages); on an iPhone the visitor allows it once (asked when Flick or New game is tapped). The body sensor shows only
  // when the app has one that answers.
  const CTL_NAMES = { tap: '👆 Tap', flick: '📱 Flick', body: '🧍 Body' };
  const BODY_NAMES = { step: '👣 A step = a hop', height: '↕️ Near = high' };
  let ctl = 'tap', bodyWay = 'step';
  try { ctl = localStorage.getItem('frCtl') || 'tap'; bodyWay = localStorage.getItem('frBody') === 'height' ? 'height' : 'step'; } catch (e) { /* private mode */ }
  const motionOk = () => typeof window.DeviceMotionEvent !== 'undefined' && window.isSecureContext !== false;
  const ctlList = (s) => ['tap', motionOk() && 'flick', s && s.sensor && s.sensor.ok && 'body'].filter(Boolean);
  // the phone's flick: the movement (without gravity) going over FLICK_HI is one hop; it must calm down under FLICK_LO
  // and FLICK_MS must pass before the next, so one flick (which shakes back and forth) is one hop
  const FLICK_HI = 12, FLICK_LO = 4, FLICK_MS = 280;
  const motion = { on: false, got: false, g: null, armed: true, last: 0 };
  async function motionAsk() {
    try {
      if (window.DeviceMotionEvent && typeof DeviceMotionEvent.requestPermission === 'function') {
        const r = await DeviceMotionEvent.requestPermission();
        if (r === 'denied') { el('note').textContent = 'The motion sensor was not allowed: play with a tap.'; lastNoteAt = Date.now(); ctl = 'tap'; render(); return false; }
      }
    } catch (e) { /* asked outside a tap, or not needed */ }
    if (!motion.on) { addEventListener('devicemotion', onMotion); motion.on = true; }
    return true;
  }
  function onMotion(e) {
    let m = 0;
    const a = e.acceleration;
    if (a && a.x != null) m = Math.hypot(a.x, a.y || 0, a.z || 0);
    else {   // only with gravity: what changes quickly is the movement
      const g = e.accelerationIncludingGravity;
      if (!g || g.x == null) return;
      const v = [g.x, g.y || 0, g.z || 0];
      if (!motion.g) motion.g = v.slice();
      motion.g = motion.g.map((x, i) => x * 0.9 + v[i] * 0.1);
      m = Math.hypot(v[0] - motion.g[0], v[1] - motion.g[1], v[2] - motion.g[2]);
    }
    const r = e.rotationRate;   // a flick of the wrist turns the phone fast too (about 45 degrees a second is like 1 m/s²)
    if (r && r.alpha != null) m = Math.max(m, Math.hypot(r.alpha, r.beta || 0, r.gamma || 0) / 45);
    motion.got = true;
    const t = Date.now();
    if (m < FLICK_LO) motion.armed = true;
    if (ctl !== 'flick' || !motion.armed || m < FLICK_HI || t - motion.last < FLICK_MS) return;
    motion.armed = false; motion.last = t;
    flap(true);
  }
  function ctlDraw(s) {
    const l = ctlList(s);
    if (!l.includes(ctl)) ctl = 'tap';
    if (ctl === 'flick' && !motion.on) motionAsk();   // Flick chosen before (kept on the phone): listen to the sensor now
    el('ctl').classList.toggle('hidden', l.length < 2);
    el('ctlLabel').classList.toggle('hidden', l.length < 2);
    seg(el('ctl'), l.map((k) => [k, CTL_NAMES[k]]), ctl, (v) => { ctl = v; try { localStorage.setItem('frCtl', v); } catch (e) { /* */ } if (v === 'flick') motionAsk(); });
    el('bodyWay').classList.toggle('hidden', ctl !== 'body');
    seg(el('bodyWay'), Object.entries(BODY_NAMES), bodyWay, (v) => { bodyWay = v; try { localStorage.setItem('frBody', v); } catch (e) { /* */ } });
    const info = ctl === 'flick' ? 'Hold the phone and flick it up quickly: one flick, one hop.'
      : ctl === 'body' && bodyWay === 'step' ? 'Stand in front of the lights. Each quick step towards them makes the ' + FLYER + ' hop; step back, then again.'
      : ctl === 'body' ? 'Stand in front of the lights: come nearer to fly high, step back to fly low.' : '';
    el('ctlInfo').textContent = info;
    el('ctlInfo').classList.toggle('hidden', !info || l.length < 2);
  }
  // one button: every tap makes the reindeer hop up (sent at once; the game applies it when it arrives)
  const flying = () => !!me() && ['ready', 'playing'].includes(status.phase);
  const mine = () => status.ctl || 'tap';   // how the game on now is played
  function flap(flicked) {
    if (!flying()) return;
    // with Flick the screen does not count (unless the phone never felt a movement: no motion sensor after all), and a
    // flick counts only with Flick; with the body the sensor flies it
    if (mine() === 'body' || (flicked && mine() !== 'flick') || (!flicked && mine() === 'flick' && motion.got)) return;
    try { navigator.vibrate && navigator.vibrate(12); } catch (e) {}
    el('flap').classList.add('on'); setTimeout(() => el('flap').classList.remove('on'), 90);
    send({ type: 'flap' });
  }
  el('flap').addEventListener('pointerdown', (e) => { e.preventDefault(); flap(); });
  el('flap').addEventListener('contextmenu', (e) => e.preventDefault());
  // a tap anywhere else on the page while flying counts too (but not on the Stop button or the name box)
  document.addEventListener('pointerdown', (e) => {
    if (!flying() || e.target.closest('#flap, #quit, button, input')) return;
    e.preventDefault(); flap();
  });
  document.addEventListener('keydown', (e) => {
    if (e.target && e.target.tagName === 'INPUT') return;
    if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'Enter') { if (!flying()) return; e.preventDefault(); if (!e.repeat) flap(); }
  });
  const LEVEL = { little: 'Little kids', normal: 'Normal', hard: 'Hard' };
  draw = () => {
    const s = status, m = me();
    const busy = s.phase === 'ready' || s.phase === 'playing';
    el('go').disabled = !app || busy || s.phase === 'unconfigured';
    el('go').textContent = s.phase === 'over' ? 'Play again' : 'New game';
    el('setup').classList.toggle('hidden', !!m && busy);
    el('play').classList.toggle('hidden', s.phase === 'idle' || s.phase === 'unconfigured');
    ctlDraw(s);
    const way = mine();
    el('flap').classList.toggle('hidden', !(m && busy) || way === 'body');
    el('flap').classList.toggle('still', way === 'flick');
    el('quit').classList.toggle('hidden', !(m && busy));
    el('score').textContent = s.score || 0;
    el('best').textContent = (s.best || 0) + (s.bestName ? ' (' + s.bestName + ')' : '');
    el('lives').textContent = s.livesMax > 1 && s.phase !== 'idle' ? '❤️'.repeat(Math.max(0, s.lives || 0)) + '🤍'.repeat(Math.max(0, s.livesMax - (s.lives || 0))) : '';
    const start = s.phase === 'ready' || s.floating;
    el('flapHint').textContent = way === 'flick' ? (start ? 'flick the phone up to take off!' : 'flick the phone up') : start ? 'tap to take off!' : 'tap anywhere here';
    const seen = s.sensor ? ' (' + (s.sensor.ok ? s.sensor.n + ' ' + (s.sensor.n === 1 ? 'person' : 'people') + ' seen' : 'the sensor is not answering') + ')' : '';
    const go = way === 'flick' ? 'Flick the phone up' : way === 'body' ? (s.body === 'height' ? 'Take a step' : 'Step towards the lights') : 'Tap ' + FLY.replace(/!$/, '');
    let t = s.message || '';
    if (m && s.phase === 'ready') t = EMO + ' ' + go + ' to take off! (' + (LEVEL[s.level] || 'Normal') + ')' + (way === 'body' ? seen : '');
    if (m && s.phase === 'playing') t = s.floating ? EMO + ' Bump! ' + go + ' to fly again.' : way === 'body' && s.body === 'height' ? EMO + ' Come nearer to fly high, step back to fly low!' + seen
      : way === 'body' ? EMO + ' Quick steps towards the lights to hop!' + seen : EMO + ' Fly through the gaps!';
    if (!m && busy) t = (((s.players || [])[0] || {}).name || 'Someone') + ' is flying: ' + (s.score || 0) + ' points.';
    say(t);
  };
  tickGame = () => status.phase === 'playing' && status.endsAt && secsLeft(status.endsAt) <= 30 ? secsLeft(status.endsAt) + ' s left' : '';
  el('go').addEventListener('click', () => { el('go').disabled = true; if (ctl === 'flick') motionAsk(); send({ type: 'new', name: myName(), control: ctl, body: bodyWay }); say('Starting…'); setTimeout(render, 1500); });
  el('quit').addEventListener('click', () => send({ type: 'quit' }));
