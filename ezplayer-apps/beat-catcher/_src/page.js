  // Beat Catcher: the phone draws the falling notes and judges its own taps (the network is too slow to judge them on the
  // player), then sends what it hit every 300 ms; the player checks and counts them.
  const choice = { mode: 'solo' };
  const COLS0 = ['ff2a2a', '39d353', 'ffc83c', '2bb7ff'];
  const SHAKE_LAG = 50;   // a shake is felt a little after the wrist moved
  let ctl = 'pads';
  try { ctl = localStorage.getItem('beatcatcher.ctl') === 'shake' ? 'shake' : 'pads'; } catch (e) { /* private mode */ }
  let gameKey = '', judged = new Map(), pending = [], combo = 0, judgeText = '', judgeCol = '#fff', judgeAt = 0, raf = 0;
  const pressed = [0, 0, 0, 0];
  // the player's clock: each status says when it was made; the least delayed of the last 20 s is the best guess
  let skews = [];
  const serverNow = () => Date.now() + (skews.length ? Math.max(...skews.map((x) => x[1])) : skew);
  const lanesOf = (s) => (s.lanes === 3 ? 3 : 4);
  const notesOf = (s) => (Array.isArray(s.notes) ? s.notes.filter((n) => Array.isArray(n) && n.length >= 4) : []);
  onStatus = (old, s) => {
    const t = Date.now();
    skews.push([t, skew]); skews = skews.filter((x) => t - x[0] < 20000);
    if (String(s.game) !== gameKey) { gameKey = String(s.game); judged = new Map(); pending = []; combo = 0; judgeText = ''; }
    loop();
  };
  function showJudge(t, c) { judgeText = t; judgeCol = c; judgeAt = performance.now(); }

  // a tap (lane l, or -1: a shake, any lane): the nearest note not judged yet, within the "good" window
  function tap(l, lag) {
    if (l >= 0) {
      pressed[l] = performance.now();
      const b = el('pads').children[l];
      if (b) { b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 110); }
    }
    const s = status;
    if (meIndex() < 0 || s.phase !== 'playing' || s.t0 == null) return;
    const now = serverNow() - (lag || 0), good = s.goodMs || 140;
    let best = null, bd = 0;
    for (const n of notesOf(s)) {
      if ((l >= 0 && n[2] !== l) || judged.has(n[0])) continue;
      const d = now - (s.t0 + n[1]);
      if (Math.abs(d) <= good && (!best || Math.abs(d) < Math.abs(bd))) { best = n; bd = d; }
    }
    if (!best) return;
    if (l < 0) pressed[best[2]] = performance.now();
    const perfect = Math.abs(bd) <= (s.perfectMs || 70);
    judged.set(best[0], perfect ? 1 : 2); combo++;
    showJudge((perfect ? 'Perfect!' : 'Good') + (combo >= 4 ? ' ×' + combo : ''), perfect ? '#ffffff' : '#9fe0ff');
    pending.push([best[0], Math.round(bd), l]);
  }
  setInterval(() => { if (pending.length) send({ type: 'hits', h: pending.splice(0, 32) }); }, 300);

  function loop() { if (!raf && status.phase === 'playing') raf = requestAnimationFrame(frame); }
  function frame() { raf = 0; paint(); loop(); }
  function paint() {
    const s = status, c = el('lanes'), L = lanesOf(s), cols = (Array.isArray(s.cols) && s.cols.length >= L ? s.cols : COLS0).slice(0, L);
    if (s.phase !== 'playing') return;   // a frame asked for just before the song ended
    const W = c.clientWidth || 320, H = c.clientHeight || 300, dpr = window.devicePixelRatio || 1;
    if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const lw = W / L, hy = Math.round(H * 0.86), now = serverNow(), mine = meIndex() >= 0, bass = Math.max(0, Math.min(1, Number(s.bass) || 0));
    let lastBeat = -1e9;
    for (let l = 0; l < L; l++) {
      g.globalAlpha = 0.08 + 0.22 * bass;   // the lanes breathe with the bass, as on the lights
      g.fillStyle = '#' + cols[l]; g.fillRect(l * lw + 2, 0, lw - 4, H);
      const p = Math.max(0, 1 - (performance.now() - pressed[l]) / 150);
      g.globalAlpha = Math.min(1, 0.45 + p * 0.55);
      g.fillRect(l * lw + 2, hy - 3, lw - 4, 6);
      g.globalAlpha = 1;
    }
    if (s.t0 != null) {
      const nh = Math.max(10, H / 26), good = s.goodMs || 140;
      for (const n of notesOf(s)) {
        const at = s.t0 + n[1], dt = at - now, travel = n[3] || 1600;
        if (dt <= 0) lastBeat = Math.max(lastBeat, at);
        if (dt > travel) continue;
        if (mine && !judged.has(n[0]) && dt < -good) { judged.set(n[0], 3); combo = 0; showJudge('Miss', '#ff7a7a'); }
        if (dt < -400 || judged.get(n[0]) === 1 || judged.get(n[0]) === 2) continue;
        const y = hy - (dt / travel) * hy;
        g.globalAlpha = judged.get(n[0]) === 3 ? 0.3 : 1;
        g.fillStyle = '#' + cols[n[2]];
        g.fillRect(n[2] * lw + 6, y - nh / 2, lw - 12, nh);
        g.globalAlpha = 1;
      }
      const k = Math.max(0, 1 - (now - lastBeat) / 200);   // the line flashes as each note lands
      if (k > 0) { g.globalAlpha = k * 0.5; g.fillStyle = '#fff'; g.fillRect(0, hy - 1, W, 2); g.globalAlpha = 1; }
      el('clock').textContent = now < s.t0 ? 'Get ready…' : s.endsIn != null ? '⏱️ ' + Math.max(0, Math.ceil((s.t0 + s.endsIn - now) / 1000)) + ' s' : '🎵 Until the song ends';
    } else el('clock').textContent = '';
    const age = performance.now() - judgeAt;
    el('judge').textContent = age < 600 ? judgeText : '';
    el('judge').style.color = judgeCol;
    el('judge').style.opacity = String(Math.max(0, 1 - age / 600));
  }

  // the pads (D F J K on a keyboard; with 3 lanes F, space and J)
  const KEYS = { 4: ['d', 'f', 'j', 'k'], 3: ['f', ' ', 'j'] };
  let padCount = 0;
  function makePads(L) {
    if (padCount === L) return;
    padCount = L;
    el('pads').classList.toggle('three', L === 3);
    el('pads').replaceChildren(...Array.from({ length: L }, (_, l) => {
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', 'Lane ' + (l + 1));
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); tap(l); });
      return b;
    }));
  }
  makePads(4);
  document.addEventListener('keydown', (e) => {
    if (e.repeat || document.activeElement === el('name')) return;
    const l = KEYS[padCount].indexOf(e.key.toLowerCase());
    if (l >= 0) { if (e.key === ' ') e.preventDefault(); tap(l); }
  });

  // 📱 shake on the beat: a sharp jolt of the phone catches the nearest note in any lane (the pads still work).
  // Offered only on phones with motion sensors over https; iPhones ask for the permission on a tap.
  const hasMotion = () => typeof DeviceMotionEvent !== 'undefined' && location.protocol === 'https:';
  const needsAsk = () => typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function';
  let grav = [0, 0, 0], joltAt = 0, listening = false, armed = true;
  function onMotion(ev) {
    let a = ev.acceleration && ev.acceleration.x != null ? [ev.acceleration.x, ev.acceleration.y, ev.acceleration.z] : null;
    if (!a) {   // no linear acceleration on this phone: take gravity out with a slow low-pass
      const ag = ev.accelerationIncludingGravity || {}, v = [ag.x || 0, ag.y || 0, ag.z || 0];
      grav = grav.map((x, k) => x * 0.9 + v[k] * 0.1); a = v.map((x, k) => x - grav[k]);
    }
    const m = Math.hypot(a[0], a[1], a[2]), t = Date.now();
    if (m < 6) armed = true;                       // the phone came back to rest: ready for the next shake
    if (ctl !== 'shake' || !armed || m < 13 || t - joltAt < 180) return;
    armed = false; joltAt = t; tap(-1, SHAKE_LAG);
  }
  function motionOn() { if (!listening) { listening = true; addEventListener('devicemotion', onMotion); } }
  async function motionAsk() {
    if (!needsAsk()) { motionOn(); return true; }
    let ok = false; try { ok = (await DeviceMotionEvent.requestPermission()) === 'granted'; } catch (e) { /* refused */ }
    if (ok) motionOn();
    else { ctl = 'pads'; el('note').textContent = 'Motion is not allowed on this phone: tap the pads.'; render(); }
    return ok;
  }
  if (ctl === 'shake' && hasMotion() && !needsAsk()) motionOn();
  const ctlSend = () => { if (me()) send({ type: 'control', control: ctl }); };

  draw = () => {
    const s = status, m = me(), i = meIndex(), ps = Array.isArray(s.players) ? s.players : [], L = lanesOf(s);
    const cols = (Array.isArray(s.cols) && s.cols.length >= L ? s.cols : COLS0).slice(0, L);
    makePads(L);
    const modes = [['solo', '🎵 Alone'], (s.maxPlayers || 4) > 1 && ['group', '👥 With friends (up to ' + (s.maxPlayers || 4) + ')']].filter(Boolean);
    if (!modes.some(([v]) => v === choice.mode)) choice.mode = 'solo';
    seg(el('modes'), modes, choice.mode, (v) => { choice.mode = v; });
    const busy = s.phase === 'waiting' || s.phase === 'playing', playing = s.phase === 'playing';
    el('modes').classList.toggle('hidden', busy || modes.length < 2);
    el('playLabel').classList.toggle('hidden', busy || modes.length < 2);
    // Play with: the pads, or shaking (only where the phone can, and the owner allows it)
    const canShake = !!s.shakeOk && hasMotion();
    if (!canShake && ctl === 'shake') ctl = 'pads';
    const showCtl = canShake && (!busy || (m && !m.left));
    seg(el('ctls'), [['pads', '👆 Pads'], ['shake', '📱 Shake']], ctl, (v) => {
      ctl = v; try { localStorage.setItem('beatcatcher.ctl', v); } catch (e) { /* */ }
      if (v === 'shake') motionAsk().then(ctlSend); else ctlSend();
    });
    el('ctls').classList.toggle('hidden', !showCtl);
    el('ctlLabel').classList.toggle('hidden', !showCtl);
    el('ctlHint').classList.toggle('hidden', !showCtl || ctl !== 'shake');
    el('ctlHint').textContent = 'Shake the phone sharply on each beat: a shake catches the note that reaches the line in any lane. The pads still work.';
    el('go').disabled = !app || busy || s.phase === 'unconfigured';
    el('go').textContent = s.phase === 'over' ? 'Play again' : 'New song';
    el('go').classList.toggle('hidden', busy);
    el('join').classList.toggle('hidden', !(s.phase === 'waiting' && !m && ps.length < (s.maxPlayers || 4)));
    el('startNow').classList.toggle('hidden', !(s.phase === 'waiting' && m));
    el('setup').classList.toggle('hidden', playing && !showCtl);
    el('quit').classList.toggle('hidden', !(m && busy && !m.left));
    el('play').classList.toggle('hidden', s.phase === 'idle' || s.phase === 'unconfigured');
    el('scores').replaceChildren(...ps.map((p, k) => {
      const d = document.createElement('div'), a = document.createElement('span'), b = document.createElement('span');
      a.textContent = (p.name || 'Player') + (app && p.id === app.clientId ? ' (you)' : '') + (p.left ? ' (left)' : '') + (p.shake ? ' 📱' : ''); a.style.color = '#' + cols[k % L];
      b.textContent = String((s.score || [])[k] || 0);
      if (app && p.id === app.clientId) d.className = 'me';
      d.append(a, b); return d;
    }));
    // the show's music: told while the song waits for it
    const waitingMusic = playing && (s.music === 'waiting' || s.music === 'paused');
    el('listen').classList.toggle('hidden', !waitingMusic);
    el('listen').textContent = s.music === 'paused' ? "🎧 Waiting for the show's music… (the music stopped)" : "🎧 Waiting for the show's music…";
    let beat = '';
    if (s.source === 'beat' && s.phase !== 'unconfigured') {
      beat = s.compat ? 'This player has no live audio analysis (an EZPlayer before 0.7.0-dev.6): the notes follow a steady beat of ' + (s.bpm || 110) + ' a minute.'
        : s.why === 'noear' ? "The player did not send the show's music: the notes follow a steady beat of " + (s.bpm || 110) + ' a minute.'
        : 'The notes follow a steady beat of ' + (s.bpm || 110) + ' a minute.';
    }
    el('beatNote').textContent = beat;
    el('beatNote').classList.toggle('hidden', !beat);
    el('stage').classList.toggle('hidden', !playing || s.t0 == null);
    const tapping = playing && m && !m.left && s.t0 != null && s.music !== 'waiting';   // the pads once the song counts
    el('pads').classList.toggle('hidden', !tapping);
    el('howto').classList.toggle('hidden', !tapping);
    el('howto').textContent = 'Tap the pad when a note reaches the line (' + (L === 3 ? 'F, space, J' : 'D F J K') + ' on a keyboard). Bass on the left, treble on the right. Perfect: 3 points, good: 1, more for a long run.';
    [...el('pads').children].forEach((b, l) => { b.style.background = '#' + cols[l]; b.style.color = '#' + cols[l]; });
    if (!playing) el('clock').textContent = '';
    // the results: everyone's points, perfect, good, missed and best run
    const over = s.phase === 'over' && ps.length > 0 && s.counted;
    el('results').classList.toggle('hidden', !over);
    if (over) {
      const order = ps.map((p, k) => k).sort((a, b) => ((s.score || [])[b] || 0) - ((s.score || [])[a] || 0));
      el('resRows').replaceChildren(...order.map((k, r) => {
        const tr = document.createElement('tr'), p = ps[k];
        const top = ((s.score || [])[k] || 0) === ((s.score || [])[order[0]] || 0);
        const cells = [top ? '🏆' : String(r + 1), (p.name || 'Player') + (p.left ? ' (left)' : ''), (s.score || [])[k] || 0, (s.perfect || [])[k] || 0, (s.good || [])[k] || 0, (s.miss || [])[k] || 0, (s.maxCombo || [])[k] || 0];
        for (const v of cells) { const td = document.createElement('td'); td.textContent = String(v); tr.append(td); }
        tr.firstChild.nextSibling.style.color = '#' + cols[k % L];
        if (app && p.id === app.clientId) tr.className = 'me';
        return tr;
      }));
    }
    const best = Array.isArray(s.best) ? s.best : [];
    el('bestBox').classList.toggle('hidden', !best.length);
    el('best').replaceChildren(...best.map((b) => { const li = document.createElement('li'); li.textContent = (b && b.name) + ' — ' + (b && b.score); return li; }));
    let t = s.message || '';
    if (s.phase === 'waiting' && m) t = 'Waiting for friends (' + ps.length + ' of ' + (s.maxPlayers || 4) + '): ask them to open this page and tap Join. Or tap Start now.';
    else if (s.phase === 'waiting') t = (s.message || '') + ' Tap Join the game!';
    if (playing && m && !m.left) t = waitingMusic ? "Waiting for the show's music…" : s.t0 == null || serverNow() < s.t0 ? 'Get ready…' : ctl === 'shake' ? 'Shake (or tap) on the beat as the notes reach the line!' : 'Tap the pads in time with the notes!';
    if (s.phase === 'over' && m) {
      const top = s.counted && (ps.length === 1 || s.winner === i + 1 || (s.draw && (s.score || [])[i] === (s.score || [])[s.winner - 1]));
      t = (top ? '🎉 ' : s.counted ? '👏 ' : '') + (s.message || '');
    }
    say(t);
    loop();
  };
  tickGame = () => status.phase === 'waiting' && status.waitEndsAt ? 'The song starts in ' + secsLeft(status.waitEndsAt) + ' s' : '';
  el('go').addEventListener('click', () => { el('go').disabled = true; if (ctl === 'shake') motionAsk(); send({ type: 'new', mode: choice.mode, name: myName(), control: ctl }); say('Starting…'); setTimeout(render, 1500); });
  el('join').addEventListener('click', () => { if (ctl === 'shake') motionAsk(); send({ type: 'join', name: myName(), control: ctl }); say('Joining…'); });
  el('startNow').addEventListener('click', () => send({ type: 'start' }));
  el('quit').addEventListener('click', () => send({ type: 'quit' }));
