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

  // the season (theme.mjs: empty for Christmas, a sleigh dodging trees and grabbing presents)
  //@include theme.mjs
  const VEH = THEME.vehicle || 'sleigh', VEH_ICON = THEME.icon || '🛷', GOAL = THEME.goal || 'Dodge the trees, grab the presents!';
  const choice = { mode: 'one' };
  // the way this phone plays in the race it is in (what it sent with new / join), else the choice on the page
  const myCtl = () => (me() || {}).ctl || ctl;
  const racingNow = () => !!me() && !me().out && ['ready', 'playing'].includes(status.phase);
  // 📱 tilting the phone: where it points across the road (0 = left, 1 = right) is sent, at most about 8 a second;
  // the app turns it into a lane (with a little stickiness at the lanes' edges) and slides the sleigh there
  let sentAt = 0, sendT = null, lastX = -1, sentFor = -1;
  function sendTilt() {
    clearTimeout(sendT);
    if (!racingNow() || myCtl() !== 'tilt') return;
    const wait = 120 - (Date.now() - sentAt);
    if (wait > 0) { sendT = setTimeout(sendTilt, wait); return; }
    const x = Math.round(tilt.x * 1000) / 1000;
    if (status.game !== sentFor) { sentFor = status.game; lastX = -1; }   // a new race: send it even if the phone has not moved
    if (Math.abs(x - lastX) < 0.01) return;
    sentAt = Date.now(); lastX = x; send({ type: 'go', x });
  }
  onTiltMove(sendTilt);
  let flashT = 0;
  function steer(d) {
    if (myCtl() !== 'finger') return;
    if (!me() || !['ready', 'playing'].includes(status.phase) || (me() || {}).out) return;
    try { navigator.vibrate && navigator.vibrate(15); } catch (e) {}
    const b = el('pad').querySelector('[data-d="' + d + '"]');
    if (b) { b.classList.add('on'); clearTimeout(flashT); flashT = setTimeout(() => b.classList.remove('on'), 120); }
    send({ type: 'move', d });
  }
  for (const b of el('pad').querySelectorAll('button')) b.addEventListener('pointerdown', (e) => { e.preventDefault(); steer(+b.dataset.d); });
  let sx = 0, sy = 0, onButton = false;  // a swipe left or right anywhere on the play panel (one that starts on a button is that button's tap only)
  el('play').addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; onButton = !!e.target.closest('button'); }, { passive: true });
  el('play').addEventListener('touchend', (e) => {
    if (onButton) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) < 30 || Math.abs(dx) < Math.abs(dy)) return;
    steer(dx > 0 ? 1 : -1);
  });
  document.addEventListener('keydown', (e) => {
    if (e.target && /input|textarea/i.test(e.target.tagName)) return;
    const d = { ArrowLeft: -1, ArrowRight: 1, a: -1, d: 1, A: -1, D: 1 }[e.key];
    if (d !== undefined && !e.repeat) { e.preventDefault(); steer(d); }
  });
  draw = () => {
    const s = status, m = me(), i = meIndex();
    const c = s.colors || ['ff2020', '2bb7ff'];
    const busy = s.phase === 'waiting' || s.phase === 'ready' || s.phase === 'playing';
    const modes = [['one', VEH_ICON + ' Alone'], ['two', VEH_ICON + VEH_ICON + ' With a friend']];
    if (s.two === false) choice.mode = 'one';
    seg(el('modes'), modes, choice.mode, (v) => { choice.mode = v; });
    el('go').disabled = !app || busy || s.phase === 'unconfigured';
    el('go').textContent = s.phase === 'over' ? 'Race again' : 'New race';
    el('go').classList.toggle('hidden', s.phase === 'waiting');
    el('modeBox').classList.toggle('hidden', s.two === false || busy);
    ctlDraw(el('ctl'), s);
    el('ctlBox').classList.toggle('hidden', el('ctl').classList.contains('hidden') || (!!m && busy));
    el('join').classList.toggle('hidden', !(s.phase === 'waiting' && !m));
    el('alone').classList.toggle('hidden', !(s.phase === 'waiting' && i === 0));
    el('setup').classList.toggle('hidden', !!m && s.phase !== 'waiting' && busy);
    el('play').classList.toggle('hidden', s.phase === 'idle' || s.phase === 'unconfigured');
    const racing = !!m && (s.phase === 'ready' || s.phase === 'playing');
    const fing = myCtl() === 'finger';
    el('pad').classList.toggle('hidden', !racing || !!m.out || !fing);
    el('hint2').classList.toggle('hidden', !racing || !!m.out || !fing);
    el('quit').classList.toggle('hidden', !(m && busy));
    el('quit').textContent = s.phase === 'waiting' ? 'Cancel' : 'Stop';
    const ps = s.players || [];
    el('racers').replaceChildren(...ps.map((p, k) => {
      const sp = document.createElement('span'), n = document.createElement('small'), b = document.createElement('b'), l = document.createElement('small');
      n.textContent = '● ' + p.name + (app && p.id === app.clientId ? ' (you)' : ''); n.style.color = '#' + (c[k] || c[0]);
      b.textContent = p.score || 0; l.textContent = p.out ? 'out' : '❤️'.repeat(Math.max(0, Math.min(9, p.lives || 0)));
      if (p.out) sp.className = 'out';
      sp.append(n, b, l); return sp;
    }), Object.assign(document.createElement('span'), { textContent: 'Best ' + (s.best || 0) }));
    let t = s.message || '';
    if (s.phase === 'waiting') t = m ? 'Waiting for a friend: ask them to open this page and tap Join.' : ((ps[0] || {}).name || 'Someone') + ' wants to race: tap Join the race!';
    if (m && s.phase === 'ready') t = 'Get ready! Watch the lights.';
    if (m && s.phase === 'playing') t = m.out ? 'Your ' + VEH + ' is out. Watch the race!' : VEH_ICON + ' ' + GOAL;
    if (racing && !m.out && !fing) t = ctlHint(s) + (s.phase === 'ready' ? ' Get ready!' : ' ' + GOAL);
    if (!m && (s.phase === 'ready' || s.phase === 'playing')) t = ps.map((p) => p.name + ': ' + (p.score || 0)).join(' – ');
    if (m && s.phase === 'over' && s.mode === 'two' && ps.length === 2) t = s.winner === 2 ? '🤝 ' + t : s.winner === i ? '🎉 You win! ' + t : '😅 ' + t;
    say(t);
  };
  tickGame = () => status.phase === 'ready' && status.startsAt ? 'Starts in ' + secsLeft(status.startsAt) + ' s'
    : status.phase === 'waiting' && status.waitEndsAt ? 'Waiting ' + secsLeft(status.waitEndsAt) + ' s for a second ' + VEH
    : status.phase === 'playing' && status.endsAt && secsLeft(status.endsAt) <= 30 ? secsLeft(status.endsAt) + ' s left' : '';
  let cheered = 0;
  onStatus = (o, s) => {
    const k = meIndex(); if (k < 0) return;
    const was = ((o.players || [])[k] || {}).lives, now = ((s.players || [])[k] || {}).lives;
    if (o.game === s.game && typeof was === 'number' && typeof now === 'number' && now < was) { try { navigator.vibrate && navigator.vibrate([200, 60, 200]); } catch (e) {} }
    if (s.phase === 'over' && s.winner === k && cheered !== s.game) { cheered = s.game; try { navigator.vibrate && navigator.vibrate([120, 80, 120, 80, 300]); } catch (e) {} }
  };
  el('go').addEventListener('click', () => { el('go').disabled = true; lastX = -1; if (ctl === 'tilt') tiltAsk(); tiltCentre(); send({ type: 'new', mode: choice.mode, name: myName(), control: ctl }); say('Starting…'); setTimeout(render, 1500); });
  el('join').addEventListener('click', () => { lastX = -1; if (ctl === 'tilt') tiltAsk(); tiltCentre(); send({ type: 'join', name: myName(), control: ctl }); say('Joining…'); });
  el('alone').addEventListener('click', () => send({ type: 'start' }));
  el('quit').addEventListener('click', () => send({ type: 'quit' }));
