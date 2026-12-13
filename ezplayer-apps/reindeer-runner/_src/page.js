  // This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
  // This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

  // ---- the season (theme.mjs; empty for Christmas: the reindeer) ----
  //@include theme.mjs
  const EMO = THEME.emoji || '🦌', RUNNER = THEME.runner || 'reindeer', JUMPW = THEME.jumpWord || 'JUMP!', DUCKW = THEME.duckWord || 'DUCK';
  el('jumpWord').textContent = JUMPW; el('duckWord').textContent = DUCKW;
  el('jump').setAttribute('aria-label', 'Make the ' + RUNNER + ' jump');
  el('duck').setAttribute('aria-label', 'Make the ' + RUNNER + ' duck');
  if (THEME.button) for (const [k, v] of Object.entries(THEME.button)) if (typeof v === 'string' && /^#?[0-9a-f]{3,8}$/i.test(v)) document.documentElement.style.setProperty('--fl-' + k, v[0] === '#' ? v : '#' + v);

  // ---- how a visitor plays: 👆 tap (always), 📱 the phone's motion, 🧍 the body sensor (steps, or hops) ----
  // Motion needs a phone with a motion sensor and the page opened in https (browsers keep the sensor from plain http
  // pages); on an iPhone the visitor allows it once (asked when Motion or New game is tapped). The settings say which
  // ways are offered; the body sensor shows only when it answers.
  const CTL_NAMES = { tap: '👆 Tap', motion: '📱 Motion', body: '🧍 Body' };
  const BODY_NAMES = { step: '👣 Steps', hop: '🦘 Hops' };
  let ctl = 'tap', bodyWay = 'step';
  try { ctl = localStorage.getItem('rrCtl') || 'tap'; bodyWay = localStorage.getItem('rrBody') === 'hop' ? 'hop' : 'step'; } catch (e) { /* private mode */ }
  const motionOk = () => typeof window.DeviceMotionEvent !== 'undefined' && window.isSecureContext !== false;
  const ctlList = (s) => {
    const w = (s && s.ways) || {};
    return ['tap', w.motion !== false && motionOk() && 'motion', w.body && s.sensor && s.sensor.ok && 'body'].filter(Boolean);
  };
  // a flick or a shake: the movement (without gravity) going over FLICK_HI is one jump; it must calm down under FLICK_LO
  // and FLICK_MS must pass before the next. Tilting the phone forward (its top away from you) by TILT_DEG from the way it
  // was held at the start is ducking, as long as it stays tilted.
  const FLICK_HI = 12, FLICK_LO = 4, FLICK_MS = 280, TILT_DEG = 25;
  const motion = { on: false, got: false, g: null, armed: true, last: 0, fb: null, cfb: null, tilted: false };
  async function motionAsk() {
    try {
      for (const E of [window.DeviceMotionEvent, window.DeviceOrientationEvent]) {
        if (E && typeof E.requestPermission === 'function') {
          const r = await E.requestPermission();
          if (r === 'denied') { el('note').textContent = 'The motion sensor was not allowed: play with a tap.'; lastNoteAt = Date.now(); ctl = 'tap'; render(); return false; }
        }
      }
    } catch (e) { /* asked outside a tap, or not needed */ }
    if (!motion.on) { addEventListener('devicemotion', onMotion); addEventListener('deviceorientation', onTilt); motion.on = true; }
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
    motion.got = true;
    const t = Date.now();
    if (m < FLICK_LO) motion.armed = true;
    if (myCtl() !== 'motion' || motion.tilted || !motion.armed || m < FLICK_HI || t - motion.last < FLICK_MS) return;
    motion.armed = false; motion.last = t;
    jump(true);
  }
  function onTilt(e) {
    if (e.beta == null || e.gamma == null) return;
    const a = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    let fb = e.beta;
    if (a === 90) fb = -e.gamma; else if (a === -90 || a === 270) fb = e.gamma;
    motion.fb = fb;
    if (motion.cfb === null) motion.cfb = fb;
    const t = fb - motion.cfb < -TILT_DEG;
    if (t !== motion.tilted) { motion.tilted = t; if (myCtl() === 'motion') duckHold('tilt', t); }
  }
  /** the way the phone is held now is upright (at the start of each run) */
  function tiltCentre() { motion.cfb = motion.fb; motion.tilted = false; duckHold('tilt', false); }
  function ctlDraw(s) {
    const l = ctlList(s);
    if (!l.includes(ctl)) ctl = 'tap';
    if (ctl === 'motion' && !motion.on) motionAsk();   // Motion chosen before (kept on the phone): listen to the sensor now
    el('ctl').classList.toggle('hidden', l.length < 2);
    el('ctlLabel').classList.toggle('hidden', l.length < 2);
    seg(el('ctl'), l.map((k) => [k, CTL_NAMES[k]]), ctl, (v) => { ctl = v; try { localStorage.setItem('rrCtl', v); } catch (e) { /* */ } if (v === 'motion') motionAsk(); });
    el('bodyWay').classList.toggle('hidden', ctl !== 'body');
    seg(el('bodyWay'), Object.entries(BODY_NAMES), bodyWay, (v) => { bodyWay = v; try { localStorage.setItem('rrBody', v); } catch (e) { /* */ } });
    const info = ctl === 'motion' ? 'Flick the phone up (or shake it) to jump; tilt it forward to duck. The buttons work too.'
      : ctl === 'body' && bodyWay === 'step' ? 'Stand in front of the lights. A quick step towards them is a jump; step back to duck, then come back.'
      : ctl === 'body' ? 'Stand in front of the lights and jump on the spot to jump; step back to duck.' : '';
    el('ctlInfo').textContent = info;
    el('ctlInfo').classList.toggle('hidden', !info || l.length < 2);
  }

  // ---- the run ----
  const choice = { mode: 'one' };
  const myCtl = () => (me() || {}).ctl || ctl;
  const running = () => !!me() && !me().out && ['ready', 'playing'].includes(status.phase);
  function jump(moved) {
    if (!running()) return;
    if (moved && myCtl() !== 'motion') return;
    try { navigator.vibrate && navigator.vibrate(12); } catch (e) {}
    el('jump').classList.add('on'); setTimeout(() => el('jump').classList.remove('on'), 90);
    send({ type: 'jump' });
  }
  // ducking: held while any of these holds it (the DUCK button, the down key, the tilt); said again every 0.6 s while
  // held (the app lets go by itself if it hears nothing, so a lost "let go" never keeps the runner down)
  const holds = new Set();
  let duckT = null;
  function duckHold(who, on) {
    const was = holds.size > 0;
    if (on) holds.add(who); else holds.delete(who);
    const now = holds.size > 0;
    el('duck').classList.toggle('on', now);
    if (now === was) return;
    clearInterval(duckT); duckT = null;
    if (!running()) { if (!now) holds.clear(); return; }
    send({ type: 'duck', on: now });
    if (now) duckT = setInterval(() => { if (holds.size && running()) send({ type: 'duck', on: true }); else { clearInterval(duckT); duckT = null; } }, 600);
  }
  el('jump').addEventListener('pointerdown', (e) => { e.preventDefault(); jump(false); });
  el('jump').addEventListener('contextmenu', (e) => e.preventDefault());
  el('duck').addEventListener('pointerdown', (e) => { e.preventDefault(); try { el('duck').setPointerCapture(e.pointerId); } catch (x) {} duckHold('button', true); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el('duck').addEventListener(ev, () => duckHold('button', false));
  el('duck').addEventListener('contextmenu', (e) => e.preventDefault());
  // a swipe down anywhere on the play panel (not starting on the JUMP button) is a short duck
  let sy = 0, sx = 0, onJump = false;
  el('play').addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; onJump = !!e.target.closest('#jump, #quit'); }, { passive: true });
  el('play').addEventListener('touchend', (e) => {
    if (onJump || !running()) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (dy < 40 || Math.abs(dx) > dy) return;
    send({ type: 'duck', on: true, ms: 700 });
  });
  document.addEventListener('keydown', (e) => {
    if (e.target && /input|textarea/i.test(e.target.tagName)) return;
    if ([' ', 'ArrowUp', 'Enter', 'w', 'W'].includes(e.key)) { if (!running()) return; e.preventDefault(); if (!e.repeat) jump(false); }
    if (['ArrowDown', 's', 'S'].includes(e.key)) { if (!running()) return; e.preventDefault(); if (!e.repeat) duckHold('key', true); }
  });
  document.addEventListener('keyup', (e) => { if (['ArrowDown', 's', 'S'].includes(e.key)) duckHold('key', false); });

  // ---- the waiting line: a phone in line says it is still there every 5 s (else it loses its turn) ----
  const myPlace = () => (app ? (status.line || []).findIndex((x) => x.id === app.clientId) : -1);
  setInterval(() => { if (myPlace() >= 0 && document.visibilityState !== 'hidden') send({ type: 'still' }); }, 5000);

  const LEVEL = { little: 'Little kids', normal: 'Normal', hard: 'Hard' };
  draw = () => {
    const s = status, m = me(), i = meIndex(), place = myPlace();
    const busy = ['waiting', 'ready', 'playing'].includes(s.phase);
    const queued = (s.line || []).length > 0;
    seg(el('modes'), [['one', EMO + ' Alone'], ['two', EMO + EMO + ' Race a friend']], choice.mode, (v) => { choice.mode = v; });
    if (!s.two) choice.mode = 'one';
    el('modeBox').classList.toggle('hidden', !s.two || (!!m && busy) || place >= 0);
    const lineNext = s.useLine !== false && (busy || queued);
    el('go').disabled = !app || s.phase === 'unconfigured' || (!!m && busy) || place >= 0 || (busy && s.useLine === false);
    el('go').textContent = lineNext ? 'Get in line' : s.phase === 'over' && m ? 'Play again' : 'New game';
    el('go').classList.toggle('hidden', place >= 0 || (!!m && busy));
    el('join').classList.toggle('hidden', !(s.phase === 'waiting' && !m));
    el('alone').classList.toggle('hidden', !(s.phase === 'waiting' && i === 0));
    el('lineBox').classList.toggle('hidden', place < 0);
    el('lineText').textContent = place === 0 ? 'You are next in line!' : 'You are number ' + (place + 1) + ' in line (' + place + ' before you).';
    el('setup').classList.toggle('hidden', !!m && busy && s.phase !== 'waiting');
    el('play').classList.toggle('hidden', s.phase === 'idle' || s.phase === 'unconfigured');
    ctlDraw(s);
    const way = myCtl(), run = !!m && !m.out && (s.phase === 'ready' || s.phase === 'playing');
    el('jump').classList.toggle('hidden', !run || way === 'body');
    el('duck').classList.toggle('hidden', !run || way === 'body');
    el('quit').classList.toggle('hidden', !(m && busy));
    el('quit').textContent = s.phase === 'waiting' ? 'Cancel' : 'Stop';
    const start = s.phase === 'ready' && s.mode === 'one';
    el('jumpHint').textContent = start ? 'tap to start running!' : way === 'motion' ? 'or flick the phone up' : 'tap twice for a double jump';
    const hint = !run ? '' : way === 'body' ? (bodyWay === 'hop' || (m && m.body === 'hop') ? 'Jump on the spot to jump; step back to duck.' : 'A quick step towards the lights: jump. A step back: duck.')
      + (s.sensor ? ' (' + (s.sensor.ok ? s.sensor.n + ' ' + (s.sensor.n === 1 ? 'person' : 'people') + ' seen' : 'the sensor is not answering') + ')' : '')
      : way === 'motion' ? 'Flick up: jump. Tilt forward: duck.' : 'Swipe down or hold DUCK to duck. Keys: space, ↓.';
    el('playHint').textContent = hint;
    el('playHint').classList.toggle('hidden', !hint);
    const ps = s.players || [];
    el('racers').replaceChildren(...ps.map((p) => {
      const sp = document.createElement('span'), n = document.createElement('small'), b = document.createElement('b'), l = document.createElement('small');
      n.textContent = p.name + (app && p.id === app.clientId ? ' (you)' : '') + (p.bells ? ' 🔔' + p.bells : '');
      b.textContent = p.score || 0;
      l.textContent = p.out ? 'out' : s.livesMax > 1 ? '❤️'.repeat(Math.max(0, Math.min(3, p.lives || 0))) + '🤍'.repeat(Math.max(0, (s.livesMax || 1) - (p.lives || 0))) : '';
      if (p.out) sp.className = 'out';
      sp.append(n, b, l); return sp;
    }), ...[['Best tonight', s.best, s.bestName], ['Record', s.record, s.recordName]].map(([k, v, nm]) => {
      const sp = document.createElement('span'), n = document.createElement('small'), b = document.createElement('b'), l = document.createElement('small');
      n.textContent = k; b.textContent = v || 0; l.textContent = nm || ''; sp.append(n, b, l); return sp;
    }));
    let t = s.message || '';
    if (s.phase === 'waiting') t = m ? 'Waiting for a friend: ask them to open this page and tap Join the race.' : ((ps[0] || {}).name || 'Someone') + ' wants to race: tap Join the race!';
    if (m && s.phase === 'ready') t = s.mode === 'two' ? EMO + ' Get ready! Watch the lights.' : EMO + ' Your turn! ' + (way === 'body' ? 'Jump (or step) to start running.' : 'Tap ' + JUMPW.replace(/!$/, '') + ' to start running.') + ' (' + (LEVEL[s.level] || 'Normal') + ')';
    if (m && s.phase === 'playing') t = m.out ? 'Your ' + RUNNER + ' is out. Watch the race!' : EMO + ' Jump over, duck under, grab the bells!';
    if (!m && (s.phase === 'ready' || s.phase === 'playing')) t = ps.map((p) => p.name + ': ' + (p.score || 0)).join(' – ') + (queued ? ' · ' + s.line.length + ' in line' : '');
    if (m && s.phase === 'over' && s.mode === 'two' && ps.length === 2) t = s.winner === 2 ? '🤝 ' + t : s.winner === i ? '🎉 You win! ' + t : '😅 ' + t;
    say(t);
  };
  tickGame = () => status.phase === 'ready' && status.startsAt ? 'Starts in ' + secsLeft(status.startsAt) + ' s'
    : status.phase === 'waiting' && status.waitEndsAt ? 'Waiting ' + secsLeft(status.waitEndsAt) + ' s for a friend'
    : status.phase === 'playing' && status.endsAt && secsLeft(status.endsAt) <= 30 ? secsLeft(status.endsAt) + ' s left' : '';
  let cheered = 0, turnFor = 0;
  onStatus = (o, s) => {
    const k = meIndex();
    if (k < 0) return;
    if (s.game !== turnFor && ['ready', 'waiting'].includes(s.phase)) {   // a new run of mine: the phone is upright now
      turnFor = s.game; tiltCentre();
      try { navigator.vibrate && navigator.vibrate([150, 80, 150]); } catch (e) {}
    }
    const was = ((o.players || [])[k] || {}).lives, now = ((s.players || [])[k] || {}).lives;
    if (o.game === s.game && typeof was === 'number' && typeof now === 'number' && now < was) { try { navigator.vibrate && navigator.vibrate([200, 60, 200]); } catch (e) {} }
    if (s.phase === 'over' && cheered !== s.game && (s.winner === k || s.newBest || s.newRecord)) { cheered = s.game; try { navigator.vibrate && navigator.vibrate([120, 80, 120, 80, 300]); } catch (e) {} }
  };
  el('go').addEventListener('click', () => { el('go').disabled = true; if (ctl === 'motion') motionAsk(); send({ type: 'new', name: myName(), control: ctl, body: bodyWay, mode: choice.mode }); say('Starting…'); setTimeout(render, 1500); });
  el('join').addEventListener('click', () => { if (ctl === 'motion') motionAsk(); send({ type: 'join', name: myName(), control: ctl, body: bodyWay }); say('Joining…'); });
  el('alone').addEventListener('click', () => send({ type: 'start' }));
  el('leave').addEventListener('click', () => send({ type: 'leave' }));
  el('quit').addEventListener('click', () => { holds.clear(); send({ type: 'quit' }); });
