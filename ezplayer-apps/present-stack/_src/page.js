//@include rules.mjs
  // ---- Present Stack on the phone: it sends what to do (act), the app decides; the next presents and the one held are
  // drawn here from the status. Ways to play: 👆 finger (buttons, swipes on the pad, keys), 📱 tilt (tilt to move, shake
  // to drop; https only, an iPhone asks once) and 🧍 body (the sensor moves the present, the buttons turn and drop it).
  const choice = { mode: 'alone' };
  const CTL_NAMES = { finger: '👆 Finger', tilt: '📱 Tilt', body: '🧍 Body' };
  const DEF_COLS = ['e8302e', '2fbf5a', 'f2c12e', '3a7bff', 'a35cff', 'ff6fb5', 'd8dde6'];
  let ctl = 'finger';
  try { ctl = localStorage.getItem('ezCtl') || 'finger'; } catch (e) { /* private mode */ }
  const tiltOk = () => typeof window.DeviceOrientationEvent !== 'undefined' && window.isSecureContext !== false;
  const ctlList = (s) => ['finger', s && s.tilt !== false && tiltOk() && 'tilt', s && s.sensor && s.sensor.ok && 'body'].filter(Boolean);
  const playersOf = (s) => (Array.isArray(s.players) ? s.players.filter((p) => p && typeof p === 'object') : []);
  const colsOf = (s) => (Array.isArray(s.colors) && s.colors.length === 7 && s.colors.every((c) => /^[0-9a-f]{6}$/i.test(String(c))) ? s.colors : DEF_COLS);
  const wordsOf = (s) => ({ look: 'presents', one: 'present', junk: 'coal', place: 'sleigh', ...(s.words && typeof s.words === 'object' ? s.words : {}) });
  function ctlDraw(box, s) {
    const l = ctlList(s);
    if (!l.includes(ctl)) ctl = 'finger';
    box.hidden = l.length < 2;
    seg(box, l.map((k) => [k, CTL_NAMES[k]]), ctl, (v) => { ctl = v; try { localStorage.setItem('ezCtl', v); } catch (e) { /* */ } if (v === 'tilt') tiltAsk(); });
  }
  const myCtl = () => { const m = me(); return m && typeof m.ctl === 'string' ? m.ctl : ctl; };
  const playing = () => { const m = me(); return !!m && !m.left && status.phase === 'playing'; };

  // what to do: sent at once (the app answers with the new status); a short buzz and a flash of the button
  function act(a, b) {
    if (!playing()) return;
    if (a !== 'softOn' && a !== 'softOff') { try { navigator.vibrate && navigator.vibrate(12); } catch (e) { /* */ } }
    if (b) { b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 120); }
    send({ type: 'act', a });
  }

  // ---- the buttons: ◀ ▶ repeat while held, ▼ falls faster while held, ⟳ ⤓ Hold once
  let repeat = null, softTimer = null;
  const stopRepeat = () => { clearTimeout(repeat); clearInterval(repeat); repeat = null; };
  const softStop = () => { if (softTimer) { clearInterval(softTimer); softTimer = null; act('softOff'); } };
  for (const b of el('keys').querySelectorAll('button')) {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const a = b.dataset.a;
      if (a === 'left' || a === 'right') {
        act(a, b); stopRepeat();
        repeat = setTimeout(() => { repeat = setInterval(() => act(a, b), 90); }, 200);
      } else if (a === 'soft') {
        act('softOn', b); clearInterval(softTimer);
        softTimer = setInterval(() => act('softOn'), 300);
      } else act(a, b);
    });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => { if (b.dataset.a === 'soft') softStop(); else stopRepeat(); });
  }

  // ---- the pad: drag left and right to move (a column every 28 px), tap to turn, swipe down to drop, up to hold
  const STEP = 28;
  let sw = null;
  el('pad').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { el('pad').setPointerCapture(e.pointerId); } catch (x) { /* */ }
    sw = { x: e.clientX, y: e.clientY, lx: e.clientX, t: Date.now(), moved: false };
    el('pad').classList.add('on');
  });
  el('pad').addEventListener('pointermove', (e) => {
    if (!sw) return;
    while (e.clientX - sw.lx >= STEP) { sw.lx += STEP; sw.moved = true; act('right'); }
    while (sw.lx - e.clientX >= STEP) { sw.lx -= STEP; sw.moved = true; act('left'); }
  });
  const padEnd = (e) => {
    if (!sw) return;
    const dx = e.clientX - sw.x, dy = e.clientY - sw.y, quick = Date.now() - sw.t < 600;
    if (!sw.moved && Math.abs(dx) < 14 && Math.abs(dy) < 14) act('cw');
    else if (quick && dy > 45 && dy > Math.abs(dx)) act('drop');
    else if (quick && dy < -45 && -dy > Math.abs(dx)) act('hold');
    sw = null;
    el('pad').classList.remove('on');
  };
  el('pad').addEventListener('pointerup', padEnd);
  el('pad').addEventListener('pointercancel', () => { sw = null; el('pad').classList.remove('on'); });

  // ---- the keyboard: ← → move, ↑ or X turns, Z turns back, ↓ falls faster, space drops, C holds
  let keyAt = 0, softKey = false;
  document.addEventListener('keydown', (e) => {
    if (document.activeElement === el('name') || !playing()) return;
    const k = e.key, now = Date.now();
    let a = null;
    if (k === 'ArrowLeft') a = 'left'; else if (k === 'ArrowRight') a = 'right';
    else if (k === 'ArrowUp' || k === 'x' || k === 'X') a = 'cw'; else if (k === 'z' || k === 'Z') a = 'ccw';
    else if (k === ' ' || k === 'Spacebar') a = 'drop'; else if (k === 'c' || k === 'C' || k === 'Shift') a = 'hold';
    else if (k === 'ArrowDown') a = 'softOn';
    if (!a) return;
    e.preventDefault();
    if (e.repeat && (a === 'drop' || a === 'hold' || a === 'cw' || a === 'ccw')) return;
    if (e.repeat && now - keyAt < (a === 'softOn' ? 300 : 70)) return;
    keyAt = now;
    if (a === 'softOn') softKey = true;
    act(a);
  });
  document.addEventListener('keyup', (e) => { if (e.key === 'ArrowDown' && softKey) { softKey = false; act('softOff'); } });

  // ---- 📱 tilt to move, shake to drop
  const tilt = { on: false, got: false, raw: 0, cx: null, armed: true, at: 0 };
  async function tiltAsk() {
    try {
      if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') {
        const r = await DeviceOrientationEvent.requestPermission();
        if (r === 'denied') { el('note').textContent = 'The motion sensor was not allowed: play with the finger.'; ctl = 'finger'; render(); return false; }
      }
      if (window.DeviceMotionEvent && typeof DeviceMotionEvent.requestPermission === 'function') await DeviceMotionEvent.requestPermission();
    } catch (e) { /* asked outside a tap, or not needed */ }
    if (!tilt.on) { addEventListener('deviceorientation', onTilt); addEventListener('devicemotion', onShake); tilt.on = true; }
    return true;
  }
  function onTilt(e) {
    if (e.gamma == null || e.beta == null) return;
    const a = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    let lr = e.gamma;
    if (a === 90) lr = e.beta; else if (a === -90 || a === 270) lr = -e.beta;
    tilt.raw = lr; tilt.got = true;
    if (tilt.cx === null) tilt.cx = lr;
    if (myCtl() !== 'tilt' || !playing()) return;
    const d = lr - tilt.cx, now = Date.now();
    if (Math.abs(d) < 7) { tilt.armed = true; return; }
    if (Math.abs(d) < 14) return;
    if (tilt.armed || now - tilt.at > (Math.abs(d) > 26 ? 140 : 260)) {   // tilted further: it moves faster
      tilt.armed = false; tilt.at = now;
      act(d > 0 ? 'right' : 'left', el('keys').querySelector(d > 0 ? '[data-a="right"]' : '[data-a="left"]'));
    }
  }
  /** the way the phone is held now becomes the middle (at the start of each game) */
  function tiltCentre() { if (tilt.got) tilt.cx = tilt.raw; tilt.armed = true; }
  let grav = [0, 0, 0], joltAt = 0, joltArmed = true;
  function onShake(ev) {
    let a = ev.acceleration && ev.acceleration.x != null ? [ev.acceleration.x, ev.acceleration.y, ev.acceleration.z] : null;
    if (!a) {   // no linear acceleration on this phone: take gravity out with a slow low-pass
      const ag = ev.accelerationIncludingGravity || {}, v = [ag.x || 0, ag.y || 0, ag.z || 0];
      grav = grav.map((x, k) => x * 0.9 + v[k] * 0.1); a = v.map((x, k) => x - grav[k]);
    }
    const m = Math.hypot(a[0], a[1], a[2]), t = Date.now();
    if (m < 6) joltArmed = true;
    if (myCtl() !== 'tilt' || !joltArmed || m < 15 || t - joltAt < 400) return;
    joltArmed = false; joltAt = t; act('drop', el('keys').querySelector('[data-a="drop"]'));
  }
  if (ctl === 'tilt' && tiltOk()) tiltAsk();

  // ---- the next presents and the one held
  function piece(g, k, x, y, sz, alpha, cols) {
    if (!(Number.isInteger(k) && k >= 0 && k < 7)) return;
    const cells = SHAPES[k][0], mx = Math.min(...cells.map((c) => c[0])), my = Math.min(...cells.map((c) => c[1]));
    g.globalAlpha = alpha;
    for (const [a, b] of cells) {
      const px = x + (a - mx) * sz, py = y + (b - my) * sz;
      g.fillStyle = '#' + cols[k]; g.fillRect(px, py, sz - 1, sz - 1);
      g.fillStyle = 'rgba(255,255,255,.55)';
      g.fillRect(px + Math.floor(sz / 2) - 1, py, 2, sz - 1); g.fillRect(px, py + Math.floor(sz / 2) - 1, sz - 1, 2);
    }
    g.globalAlpha = 1;
  }
  function drawMine(p, s) {
    const cv = el('next'), g = cv.getContext('2d'), cols = colsOf(s);
    g.clearRect(0, 0, cv.width, cv.height);
    g.fillStyle = '#bfb3d4'; g.font = '600 13px system-ui, sans-serif';
    g.fillText('Hold', 10, 16); g.fillText('Next', 104, 16);
    g.strokeStyle = '#3a2d52'; g.beginPath(); g.moveTo(92, 8); g.lineTo(92, 78); g.stroke();
    piece(g, p.hold, 10, 28, 16, p.holdUsed ? 0.35 : 1, cols);
    (Array.isArray(p.next) ? p.next : []).slice(0, 3).forEach((k, i) => piece(g, k, i === 0 ? 104 : 178 + (i - 1) * 60, i === 0 ? 28 : 34, i === 0 ? 16 : 11, i === 0 ? 1 : 0.6, cols));
    const w = wordsOf(s);
    el('lv').innerHTML = '';
    const line = (t, v) => { const d = document.createElement('div'); d.append(t + ' '); const b = document.createElement('b'); b.textContent = v; d.append(b); el('lv').append(d); };
    line('Level', p.level || 1); line('Rows', p.lines || 0);
    if (p.pending > 0) { const d = document.createElement('div'); d.textContent = '⚠️ ' + p.pending + ' ' + w.junk; el('lv').append(d); }
  }

  draw = () => {
    const s = status, m = me(), i = meIndex(), ps = playersOf(s), w = wordsOf(s);
    const busy = s.phase === 'lobby' || s.phase === 'ready' || s.phase === 'playing';
    const modes = [['alone', '🎁 Alone'], s.versus !== false && ['versus', '👥 Versus']].filter(Boolean);
    if (!modes.some(([v]) => v === choice.mode)) choice.mode = 'alone';
    seg(el('modes'), modes, choice.mode, (v) => { choice.mode = v; });
    const joining = s.phase === 'lobby' && !m;
    el('modes').hidden = modes.length < 2 || joining; el('modeLabel').hidden = el('modes').hidden;
    ctlDraw(el('ctl'), s); el('ctlLabel').hidden = el('ctl').hidden;
    // pre-game: the setup; in a lobby someone else opened: Join; while a game is on: watching (nothing to press)
    el('setup').hidden = busy && !(joining && ps.length < 2);
    el('join').hidden = !(joining && ps.length < 2);
    el('go').hidden = joining;
    el('go').disabled = !app || busy || s.phase === 'unconfigured';
    el('go').textContent = s.phase === 'over' ? 'Play again' : 'New game';
    el('play').hidden = !(busy || s.phase === 'over') || !ps.length;
    el('scores').className = 'scores' + (ps.length < 2 ? ' one' : '');
    el('scores').replaceChildren(...ps.map((p, k) => {
      const d = document.createElement('div'); if (k === i) d.className = 'me'; if (p.left || (s.phase === 'playing' && p.alive === false)) d.classList.add('out');
      const n = document.createElement('span'); n.textContent = (s.winner === k + 1 ? '🏆 ' : '') + String(p.name || 'Player') + (k === i ? ' (you)' : '') + (p.left ? ' (left)' : '');
      const sc = document.createElement('span'); sc.textContent = s.phase === 'lobby' ? '' : String(Number(p.score) || 0);
      d.append(n, sc); return d;
    }));
    if (s.phase === 'lobby' && ps.length < 2) { const d = document.createElement('div'); d.textContent = 'waiting…'; d.className = 'out'; el('scores').append(d); el('scores').className = 'scores'; }
    el('startNow').hidden = !(m && s.phase === 'lobby');
    const inGame = !!m && !m.left && (s.phase === 'ready' || s.phase === 'playing');
    const c = myCtl();
    el('mine').hidden = !inGame;
    if (inGame) drawMine(m, s);
    el('pad').hidden = !playing() || c !== 'finger';
    el('keys').hidden = !playing();
    for (const b of el('keys').querySelectorAll('[data-a="left"], [data-a="right"]')) b.hidden = c === 'body';
    const how = c === 'tilt' ? 'Tilt the phone to move, shake it to drop; ⟳ turns.' : c === 'body' ? 'Step left or right: the ' + w.one + ' follows you. ⟳ turns it, ⤓ drops it.'
      : 'Keys: ← → move, ↑ turns, ↓ faster, space drops, C holds.';
    el('howto').textContent = how;
    el('howto').hidden = !playing();
    el('quit').hidden = !(m && busy && !m.left);
    const best = Array.isArray(s.best) ? s.best.filter((b) => b && typeof b === 'object') : [];
    el('bestBox').hidden = !(s.phase === 'over' && best.length);
    el('best').replaceChildren(...best.map((b) => { const li = document.createElement('li'); li.textContent = String(b.name || '') + ': ' + (Number(b.score) || 0); return li; }));
    let t = s.message || '';
    if (s.phase === 'idle') t = 'Stack the ' + w.look + '! Fill whole rows to deliver them.';
    if (s.phase === 'lobby') t = m ? 'Waiting for a friend: ask them to open this page and tap Join the game. Start now plays alone.' : (ps[0] ? ps[0].name : 'Someone') + ' wants a versus game: tap Join the game!';
    if (s.phase === 'ready' && m) t = 'Get ready! Watch the lights.';
    if (s.phase === 'playing' && m && !m.left) t = ps.length > 1 ? 'Fill rows: 2 or more at once send ' + w.junk + ' to the other ' + w.place + '!' : 'Fill whole rows to deliver the ' + w.look + '!';
    if (m && m.left && busy) t = 'You left the game.';
    if (s.phase === 'over' && m && s.counted) t = (s.winner === i + 1 ? '🎉 You win! ' : s.winner ? '😅 ' : s.newBest ? '🏆 New best of the day! ' : '') + (s.message || '');
    say(t);
  };
  tickGame = () => status.phase === 'lobby' && status.lobbyEndsAt ? 'The game is open for ' + secsLeft(status.lobbyEndsAt) + ' s'
    : status.phase === 'ready' && status.startsAt ? 'Starts in ' + secsLeft(status.startsAt) + ' s' : '';
  el('go').addEventListener('click', () => {
    el('go').disabled = true; if (ctl === 'tilt') tiltAsk(); tiltCentre();
    send({ type: 'new', mode: choice.mode, name: myName(), control: ctl }); say('Starting…'); setTimeout(render, 1500);
  });
  el('join').addEventListener('click', () => { if (ctl === 'tilt') tiltAsk(); tiltCentre(); send({ type: 'join', name: myName(), control: ctl }); say('Joining…'); });
  el('startNow').addEventListener('click', () => send({ type: 'start' }));
  el('quit').addEventListener('click', () => { softStop(); stopRepeat(); send({ type: 'quit' }); });
