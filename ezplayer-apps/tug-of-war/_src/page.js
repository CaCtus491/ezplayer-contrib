  let myTeam = 0, taps = 0, lastSent = 0, timer = null;
  const pullBtn = el('pull');
  // ---- how a visitor pulls: 👆 tap (the default), 📱 shake the phone, 🧍 the body sensor (only when it answers) ----
  // Shaking needs a phone with a motion sensor and the page opened in https; on an iPhone the visitor allows it once
  // (asked while they tap New game or Join). The phone turns the shaking into pulls (the game caps them).
  const CTL_NAMES = { tap: '👆 Tap', shake: '📱 Shake', body: '🧍 Body' };
  let ctl = 'tap';
  try { ctl = localStorage.getItem('tugCtl') || 'tap'; } catch (e) { /* private mode */ }
  const motionOk = () => typeof window.DeviceMotionEvent !== 'undefined' && window.isSecureContext !== false;
  const ctlList = (s) => ['tap', motionOk() && 'shake', s && s.sensor && s.sensor.ok && 'body'].filter(Boolean);
  const myCtl = () => { const m = me(); return (m && m.ctl) || ctl; };
  async function motionAsk() {
    if (!motionOk()) return false;
    if (typeof DeviceMotionEvent.requestPermission === 'function') {
      try { if ((await DeviceMotionEvent.requestPermission()) !== 'granted') return false; } catch (e) { return false; }
    }
    if (!shake.on) { addEventListener('devicemotion', onMotion); shake.on = true; }
    return true;
  }
  // the shaking, like race-to-the-star: half how hard (capped, so violence gives nothing extra), half the rhythm
  // (6 shakes a second = full); effort 0..1 over the last second
  const shake = { on: false, hist: [], peaks: [], g: [0, 0, 0], lastPeak: 0, acc: 0 };
  function onMotion(ev) {
    let a = ev.acceleration && ev.acceleration.x != null ? [ev.acceleration.x, ev.acceleration.y, ev.acceleration.z] : null;
    if (!a) {   // no linear acceleration on this phone: take gravity out with a slow low-pass
      const ag = ev.accelerationIncludingGravity || {}, v = [ag.x || 0, ag.y || 0, ag.z || 0];
      shake.g = shake.g.map((x, i) => x * 0.9 + v[i] * 0.1);
      a = v.map((x, i) => x - shake.g[i]);
    }
    const mag = Math.hypot(a[0], a[1], a[2]), t = performance.now();
    shake.hist.push([t, mag]);
    while (shake.hist.length && t - shake.hist[0][0] > 1000) shake.hist.shift();
    if (mag > 8 && t - shake.lastPeak > 110) { shake.peaks.push(t); shake.lastPeak = t; }
    while (shake.peaks.length && t - shake.peaks[0] > 1000) shake.peaks.shift();
  }
  function effort() {
    const t = performance.now();
    while (shake.hist.length && t - shake.hist[0][0] > 1000) shake.hist.shift();
    while (shake.peaks.length && t - shake.peaks[0] > 1000) shake.peaks.shift();
    const energy = shake.hist.length ? Math.min(1, shake.hist.reduce((a, h) => a + Math.min(h[1], 25), 0) / shake.hist.length / 14) : 0;
    return Math.min(1, 0.5 * energy + 0.5 * Math.min(1, shake.peaks.length / 6));
  }
  function flush() {
    const s = status, m = me();
    if (m && !m.left && s.phase === 'pull' && myCtl() === 'shake') {     // the shaking of the last moment, as pulls
      const e = effort();
      el('meterFill').style.width = Math.round(e * 100) + '%';
      shake.acc += e * (s.shakeRate || 8) * (s.batchMs || 250) / 1000;
      const n = Math.floor(shake.acc); shake.acc -= n; taps += n;
    }
    if (!m || m.left || s.phase !== 'pull' || !taps) return;
    const n = Math.min(taps, s.maxBatch || 8); taps -= n; if (taps > 16) taps = 16;
    lastSent = Date.now(); send({ type: 'pull', n, game: s.game });
  }
  function tap(e) {
    e.preventDefault();
    if (status.phase !== 'pull' || !me() || myCtl() !== 'tap') return;
    taps += 1;
    if (navigator.vibrate) navigator.vibrate(8);
  }
  pullBtn.addEventListener('pointerdown', tap);
  pullBtn.addEventListener('contextmenu', (e) => e.preventDefault());
  function pickTeam(t) {
    myTeam = t;
    if (me() && status.phase === 'lobby') send({ type: 'team', team: t });
    render();
  }
  /** shaking asks for the motion sensor first (inside the tap); refused, the player taps instead */
  async function ready() {
    if (!ctlList(status).includes(ctl)) ctl = 'tap';
    if (ctl === 'shake' && !(await motionAsk())) { ctl = 'tap'; el('note').textContent = 'The motion sensor was not allowed: you pull by tapping.'; render(); }
    shake.acc = 0;
    return ctl;
  }
  el('go').addEventListener('click', async () => { const control = await ready(); send({ type: 'new', name: myName(), team: myTeam || 1, control }); });
  el('join').addEventListener('click', async () => { const control = await ready(); send({ type: 'join', name: myName(), team: myTeam, control }); });
  el('start').addEventListener('click', () => send({ type: 'start' }));
  el('quit').addEventListener('click', () => send({ type: 'quit' }));
  draw = () => {
    const s = status, m = me(), ps = s.players || [], T = s.teams || [['Red team', 'ff2a2a'], ['Blue team', '2a7bff']];
    const busy = !['idle', 'over', 'unconfigured'].includes(s.phase);
    if (m) myTeam = m.team;
    el('teams').replaceChildren(...T.map(([n, c], i) => {
      const b = document.createElement('button'); b.type = 'button'; b.style.background = '#' + c;
      const count = ps.filter((p) => p.team === i + 1 && !p.left).length;
      b.textContent = n + (s.phase === 'lobby' ? ' (' + count + ')' : ''); b.setAttribute('aria-pressed', String(myTeam === i + 1));
      b.addEventListener('click', () => pickTeam(i + 1)); return b;
    }));
    const l = ctlList(s);
    if (!l.includes(ctl)) ctl = 'tap';
    el('ctlBox').classList.toggle('hidden', l.length < 2 || (!!m && !m.left));
    seg(el('ctl'), l.map((k) => [k, CTL_NAMES[k]]), ctl, (v) => { ctl = v; try { localStorage.setItem('tugCtl', v); } catch (e) { /* */ } if (v === 'shake') motionAsk(); });
    el('go').disabled = !app || busy || s.phase === 'unconfigured';
    el('go').textContent = s.phase === 'over' ? 'Play again' : 'New game';
    el('go').classList.toggle('hidden', s.phase === 'lobby');
    el('join').classList.toggle('hidden', !(s.phase === 'lobby' && (!m || m.left) && ps.filter((p) => !p.left).length < (s.maxPlayers || 16)));
    el('start').classList.toggle('hidden', !(s.phase === 'lobby' && ps[0] && app && ps[0].id === app.clientId));
    el('setup').classList.toggle('hidden', busy && s.phase !== 'lobby');
    // the rope: the knot from -1 (team 1's line) to +1 (team 2's line)
    const x = 50 + (s.pos || 0) * 43;
    el('sideA').style.width = x + '%'; el('sideA').style.background = '#' + T[0][1];
    el('sideB').style.width = (100 - x) + '%'; el('sideB').style.background = '#' + T[1][1];
    el('knot').style.left = x + '%';
    el('nameA').textContent = T[0][0] + (s.cpu === 1 ? ' 🤖' : ''); el('nameA').style.color = '#' + T[0][1];
    el('nameB').textContent = (s.cpu === 2 ? '🤖 ' : '') + T[1][0]; el('nameB').style.color = '#' + T[1][1];
    const pulling = m && !m.left && ['count', 'pull'].includes(s.phase);     // a player who left is not pulling
    el('namePanel').classList.toggle('hidden', !!pulling);
    pullBtn.classList.toggle('hidden', !pulling);
    const way = pulling ? myCtl() : 'tap';
    pullBtn.classList.toggle('still', way !== 'tap');
    el('meter').classList.toggle('hidden', !pulling || way !== 'shake');
    if (pulling) {
      pullBtn.style.background = '#' + T[(m.team || 1) - 1][1];
      pullBtn.textContent = s.phase === 'count' ? 'Get ready…' : way === 'shake' ? '📱 SHAKE!' : way === 'body' ? '🧍 MOVE!' : 'PULL!';
      if (!timer) timer = setInterval(flush, s.batchMs || 250);
    } else if (timer) { clearInterval(timer); timer = null; taps = 0; }
    el('board').classList.toggle('hidden', !busy && s.phase !== 'over');
    el('quit').classList.toggle('hidden', !(m && !m.left && busy));
    el('table').replaceChildren(...[1, 2].flatMap((t) => ps.filter((p) => p.team === t).sort((a, b) => b.taps - a.taps).map((p) => {
      const d = document.createElement('div'); if (app && p.id === app.clientId) d.className = 'me'; d.style.borderLeftColor = '#' + T[t - 1][1];
      d.textContent = p.name + (p.left ? ' (left)' : '');
      const sc = document.createElement('span'); sc.textContent = s.phase === 'lobby' ? '' : p.taps + ' pulls'; d.append(sc); return d;
    })));
    let t = s.message || '';
    if (pulling && way === 'shake') t = 'Shake your phone hard and fast (hold it tight!). ' + t;
    if (pulling && way === 'body') t = 'Move, run on the spot, jump about ' + (s.oneBody ? 'in front of the lights' : 'in the ' + (m.team === 1 ? 'left' : 'right') + ' half in front of the lights') +
      (s.sensor ? ' (' + s.sensor.n + ' ' + (s.sensor.n === 1 ? 'person' : 'people') + ' seen)' : '') + '. ' + t;
    if (s.phase === 'pull' && s.until) t += '  ' + secsLeft(s.until) + ' s';
    if (s.phase === 'over' && m && s.winner) t = s.winner === m.team ? '🏆 Your team won!' : s.winner === s.cpu || s.winner ? '💪 ' + s.message : s.message;
    if (s.phase === 'lobby' && !m) t = 'Pick a team and join!';
    say(t);
  };
