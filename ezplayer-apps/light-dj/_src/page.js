  // ---- Light DJ: one visitor on the decks plays the show's models, the others wait in line ----
  // The deck: pads (an effect each), a colour row, the intensity slider, a sweep strip, tap tempo; 📱 Moves (shake = a
  // drop, tilt left / right = the sweep, forward / back = the intensity) and 🧍 Body (the body sensor) when the settings
  // allow them. The motion sensor needs the page opened in https; on an iPhone the visitor allows Motion once.
  // (what the status holds is checked before use: a broken status must not break the page)
  const arr = (v) => (Array.isArray(v) ? v : []);
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const line = () => arr(status.queue).filter((q) => q && typeof q === 'object' && typeof q.id === 'string');
  const isDj = () => !!app && !!status.dj && typeof status.dj === 'object' && status.dj.id === app.clientId;
  const myPos = () => (app ? line().findIndex((q) => q.id === app.clientId) : -1);
  const sendDj = (o) => send({ type: 'dj', ...o });
  const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* */ } };
  const mmss = (s) => (Number.isFinite(s) ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : '');
  const left = (at) => (typeof at === 'number' && Number.isFinite(at) ? secsLeft(at) : 0);
  let padsKey = '', colsKey = '', curPad = null, padAt = 0, curCol = null, colAt = 0, intAt = 0, myTurn = 0;

  // pads: a press picks the effect at once (the status confirms it a moment later)
  el('pads').addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button[data-k]'); if (!b || !isDj()) return;
    e.preventDefault();
    const k = b.dataset.k;
    sendDj({ a: 'pad', k }); buzz(k === 'drop' ? 60 : 20);
    if (k === 'drop') { b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 250); }
    else { curPad = k; padAt = Date.now(); markPads(); }
  });
  el('pads').addEventListener('contextmenu', (e) => e.preventDefault());
  function markPads() {
    const p = Date.now() - padAt < 1500 ? curPad : status.pad;
    for (const b of el('pads').children) b.setAttribute('aria-pressed', String(b.dataset.k === p));
  }
  function buildPads() {
    const ps = arr(status.pads).filter((p) => Array.isArray(p) && p.length >= 3 && p.every((x) => typeof x === 'string')), key = JSON.stringify(ps);
    if (key !== padsKey) {
      padsKey = key;
      el('pads').replaceChildren(...ps.map(([k, e, n]) => {
        const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k; if (k === 'drop') b.className = 'drop';
        const i = document.createElement('span'); i.className = 'e'; i.textContent = e;
        const t = document.createElement('span'); t.textContent = n;
        b.setAttribute('aria-label', n); b.append(i, t); return b;
      }));
    }
    markPads();
  }
  function buildCols() {
    const cs = arr(status.cols).filter((x) => typeof x === 'string' && /^[0-9a-f]{6}$/i.test(x)), key = JSON.stringify(cs), c = Date.now() - colAt < 1500 ? curCol : status.col;
    if (key !== colsKey) {
      colsKey = key;
      el('cols').replaceChildren(...[-1, ...cs.keys()].map((i) => {
        const b = document.createElement('button'); b.type = 'button'; b.dataset.c = i;
        if (i < 0) { b.textContent = '🎨'; b.style.background = 'conic-gradient(' + cs.map((x) => '#' + x).join(', ') + ', #' + (cs[0] || 'fff') + ')'; b.setAttribute('aria-label', 'All the colours'); }
        else { b.style.background = '#' + cs[i]; b.setAttribute('aria-label', 'Colour ' + (i + 1)); }
        b.addEventListener('click', () => { curCol = i; colAt = Date.now(); sendDj({ a: 'col', c: i }); buzz(10); buildCols(); });
        return b;
      }));
    }
    for (const b of el('cols').children) b.setAttribute('aria-pressed', String(+b.dataset.c === c));
  }

  // the intensity slider (tilt forward / back moves it too)
  let intSent = 0, intLast = -1;
  el('int').addEventListener('input', () => {
    intAt = Date.now();
    const v = +el('int').value / 100;
    if (Date.now() - intSent > 120) { intSent = Date.now(); intLast = v; sendDj({ a: 'int', v }); }
    else setTimeout(() => { const w = +el('int').value / 100; if (w !== intLast && Date.now() - intSent >= 120) { intSent = Date.now(); intLast = w; sendDj({ a: 'int', v: w }); } }, 130);
  });

  // the sweep strip: a finger moves a band of colour across the lights
  let swSent = 0, swId = null;
  const swAt = (e) => {
    const r = el('strip').getBoundingClientRect(), x = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
    el('knob').style.left = (x * 82) + '%'; el('strip').setAttribute('aria-valuenow', String(Math.round(x * 100)));
    if (Date.now() - swSent > 120) { swSent = Date.now(); sendDj({ a: 'sweep', x: Math.round(x * 1000) / 1000 }); }
  };
  el('strip').addEventListener('pointerdown', (e) => { e.preventDefault(); swId = e.pointerId; try { el('strip').setPointerCapture(e.pointerId); } catch (er) { /* */ } swSent = 0; swAt(e); });
  el('strip').addEventListener('pointermove', (e) => { if (e.pointerId === swId) swAt(e); });
  const swEnd = (e) => { if (e.pointerId === swId) swId = null; };
  el('strip').addEventListener('pointerup', swEnd); el('strip').addEventListener('pointercancel', swEnd);

  // 🥁 tap tempo: the phone times 4 to 8 taps itself and sends the tempo at the last tap
  let taps = [], localBpm = 0, localBpmAt = 0;
  el('tap').addEventListener('pointerdown', (e) => {
    e.preventDefault(); buzz(10);
    const t = performance.now();
    if (taps.length && t - taps[taps.length - 1] > 2000) taps = [];
    taps.push(t); taps = taps.slice(-8);
    if (taps.length >= 4) {
      const bpm = Math.round(60000 / ((taps[taps.length - 1] - taps[0]) / (taps.length - 1)));
      if (bpm >= 60 && bpm <= 200) { localBpm = bpm; localBpmAt = Date.now(); sendDj({ a: 'bpm', bpm }); }
    }
    el('tap').textContent = taps.length < 4 ? '🥁 Tap ' + (4 - taps.length) + ' more' : '🥁 Tap tempo';
  });

  // 📱 moves: tilt and shake (asked for on a tap: iPhones allow the sensor only then)
  const motionOk = () => (typeof window.DeviceOrientationEvent !== 'undefined' || typeof window.DeviceMotionEvent !== 'undefined') && window.isSecureContext !== false;
  const tilt = { on: false, got: false, cx: null, cy: null, x: 0.5, y: 0.7, sent: 0, lx: -1, ly: -1 };
  let moves = false, listening = false, lastShake = 0, gAvg = null;
  async function movesAsk() {
    try {
      if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') {
        const r = await DeviceOrientationEvent.requestPermission();
        if (r === 'denied') { el('note').textContent = 'The motion sensor was not allowed: play with the pads.'; return false; }
      }
      if (window.DeviceMotionEvent && typeof DeviceMotionEvent.requestPermission === 'function') {
        const r = await DeviceMotionEvent.requestPermission();
        if (r === 'denied') { el('note').textContent = 'The motion sensor was not allowed: play with the pads.'; return false; }
      }
    } catch (e) { /* asked outside a tap, or not needed */ }
    if (!listening) { addEventListener('deviceorientation', onTilt); addEventListener('devicemotion', onShake); listening = true; }
    return true;
  }
  function tiltCentre() { tilt.cx = null; tilt.cy = null; }
  function onTilt(e) {
    if (!moves || !isDj() || !obj(status.ways).tilt || e.gamma == null || e.beta == null) return;
    const a = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    let lr = e.gamma, fb = e.beta;
    if (a === 90) { lr = e.beta; fb = -e.gamma; } else if (a === -90 || a === 270) { lr = -e.beta; fb = e.gamma; }
    tilt.got = true;
    if (tilt.cx === null) { tilt.cx = lr; tilt.cy = fb; tilt.y0 = +el('int').value / 100; }
    tilt.x = Math.max(0, Math.min(1, 0.5 + (lr - tilt.cx) / 50));
    tilt.y = Math.max(0, Math.min(1, tilt.y0 + (tilt.cy - fb) / 50));   // the top tipped away: more
    if (Date.now() - tilt.sent < 200 || (Math.abs(tilt.x - tilt.lx) < 0.02 && Math.abs(tilt.y - tilt.ly) < 0.02)) return;
    tilt.sent = Date.now(); tilt.lx = tilt.x; tilt.ly = tilt.y;
    el('int').value = String(Math.round(tilt.y * 100)); intAt = Date.now();
    el('knob').style.left = (tilt.x * 82) + '%';
    sendDj({ a: 'tilt', x: Math.round(tilt.x * 1000) / 1000, y: Math.round(tilt.y * 1000) / 1000 });
  }
  function onShake(e) {
    if (!moves || !isDj() || !obj(status.ways).shake) return;
    let m = 0;
    const a = e.acceleration;
    if (a && a.x != null) m = Math.hypot(a.x, a.y || 0, a.z || 0);
    else {
      const g = e.accelerationIncludingGravity; if (!g || g.x == null) return;
      const v = [g.x, g.y || 0, g.z || 0];
      if (!gAvg) gAvg = v.slice();
      gAvg = gAvg.map((x, i) => x * 0.9 + v[i] * 0.1);
      m = Math.hypot(v[0] - gAvg[0], v[1] - gAvg[1], v[2] - gAvg[2]);
    }
    if (m > 15 && Date.now() - lastShake > 1200) { lastShake = Date.now(); buzz(80); sendDj({ a: 'shake' }); }
  }
  el('moves').addEventListener('click', async () => {
    if (!moves && !(await movesAsk())) return;
    moves = !moves; tiltCentre(); render();
  });
  el('bodyBtn').addEventListener('click', () => sendDj({ a: 'way', way: status.dj && status.dj.way === 'body' ? 'pads' : 'body' }));

  el('join').addEventListener('click', () => { sendDj({ a: 'join', name: myName() }); say('Joining…'); });
  el('leave').addEventListener('click', () => sendDj({ a: 'leave' }));
  el('done').addEventListener('click', () => sendDj({ a: 'leave' }));
  // this phone says it is still here while it plays or waits (a closed page or a locked phone passes the turn on)
  const hereDj = () => { if ((isDj() || myPos() >= 0) && document.visibilityState !== 'hidden') sendDj({ a: 'here' }); };
  setInterval(hereDj, 4000);
  document.addEventListener('visibilitychange', hereDj);

  // the beat lamp: on every beat of the tempo the lights follow
  function lamp() {
    if (isDj() && Number.isFinite(status.bpm) && status.bpm > 0) {
      const bpm = status.bpm, b = (nowMs() - (status.anchor || 0)) / (60000 / bpm), f = b - Math.floor(b);
      el('lamp').style.opacity = String(0.15 + 0.85 * Math.exp(-f * 5));
    }
    requestAnimationFrame(lamp);
  }
  requestAnimationFrame(lamp);

  draw = () => {
    const s = status, W0 = obj(s.words), W = (k, d) => (typeof W0[k] === 'string' && W0[k] ? W0[k] : d), dj = isDj(), pos = myPos(), q = line();
    el('lobby').classList.toggle('hidden', dj); el('deck').classList.toggle('hidden', !dj);
    el('namePanel').classList.toggle('hidden', dj || pos >= 0);
    if (dj) {
      if (myTurn !== s.until) { myTurn = s.until; tiltCentre(); taps = []; buzz([60, 60, 60]); }
      buildPads(); buildCols();
      if (Date.now() - intAt > 1500) el('int').value = String(Math.round((Number.isFinite(s.int) ? s.int : 0.7) * 100));
      el('bpmShow').textContent = '♩ ' + (Date.now() - localBpmAt < 1500 ? localBpm : s.bpm || '');
      el('tap').classList.toggle('hidden', !s.tapTempo);
      const ways = obj(s.ways), canMove = (ways.tilt || ways.shake) && motionOk();
      el('moves').classList.toggle('hidden', !canMove);
      el('moves').textContent = '📱 Moves: ' + (moves ? 'on' : 'off'); el('moves').setAttribute('aria-pressed', String(moves));
      const bodyOn = s.dj && s.dj.way === 'body';
      el('bodyBtn').classList.toggle('hidden', !(ways.body && obj(s.sensor).ok));
      el('bodyBtn').textContent = '🧍 Body: ' + (bodyOn ? 'on' : 'off'); el('bodyBtn').setAttribute('aria-pressed', String(!!bodyOn));
      const tips = [];
      if (moves && ways.shake) tips.push('shake for a drop');
      if (moves && ways.tilt) tips.push('tilt left / right to sweep, forward / back for intensity' + (tilt.got ? '' : ' (move the phone a little…)'));
      if (bodyOn) tips.push('move left / right in front of the lights to sweep, step towards them for a drop');
      el('deckHint').textContent = (tips.length ? 'Now: ' + tips.join('; ') + '. ' : '') + (s.strobe ? '' : 'Strobes are off tonight: flashes are soft swells.');
      say('🎧 You are the DJ! Play the lights.');
    } else {
      el('head').textContent = s.stage === 'applause' ? '👏 ' + W('applause', 'Give it up for {name}!').replace('{name}', typeof s.last === 'string' && s.last ? s.last : 'the DJ')
        : s.dj && typeof s.dj.name === 'string' ? '🎧 ' + W('onDecks', '{name} is on the decks!').replace('{name}', s.dj.name) : '🎧 ' + W('idle', 'The decks are free: be the next DJ!');
      el('info').textContent = pos >= 0 ? (pos === 0 ? 'You are next! Get ready…' : 'You are number ' + (pos + 1) + ' in line.')
        : 'A turn lasts ' + (Number.isFinite(s.turnSecs) ? s.turnSecs : 45) + ' s' + (q.length ? ' · ' + q.length + ' waiting' : '');
      el('line').replaceChildren(...q.slice(0, 12).map((x, i) => {
        const d = document.createElement('div'); d.textContent = (i + 1) + '. ' + String(x.name ?? '') + (app && x.id === app.clientId ? ' (you)' : '');
        if (app && x.id === app.clientId) d.className = 'me'; return d;
      }));
      el('join').textContent = W('deck', '🎧 Turn on the decks');
      el('join').classList.toggle('hidden', pos >= 0); el('leave').classList.toggle('hidden', pos < 0);
      el('join').disabled = !app || s.phase === 'unconfigured' || q.length >= (s.queueMax || 20);
      say(s.phase === 'unconfigured' ? String(s.message ?? '') : s.stage === 'applause' ? W('greeting', '') : '');
    }
  };
  tickGame = () => {
    const s = status;
    if (isDj()) { el('left').textContent = '⏱️ ' + left(s.until) + ' s'; return ''; }
    const pos = myPos(), ap = Number.isFinite(s.applauseSecs) ? s.applauseSecs : 4, turn = Number.isFinite(s.turnSecs) ? s.turnSecs : 45;
    if (pos >= 0) {
      const now = s.stage === 'applause' ? left(s.endAt) : s.dj ? left(s.until) + ap : 0;
      return '⏳ Your turn in about ' + mmss(now + pos * (turn + ap));
    }
    if (s.dj) return '⏱️ ' + mmss(left(s.until)) + ' left for this DJ';
    return '';
  };
