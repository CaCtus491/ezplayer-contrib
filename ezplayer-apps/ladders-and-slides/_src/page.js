  //@include theme.mjs
  // the season's colours on the phone's board (theme.mjs; Christmas when empty)
  const hx = (c) => '#' + c, brighter = (c) => '#' + [0, 2, 4].map((j) => Math.min(255, Math.round(parseInt(c.slice(j, j + 2), 16) * 2.3)).toString(16).padStart(2, '0')).join('');
  const PH = { sq: THEME.phoneSquares ? THEME.phoneSquares.map(hx) : THEME.squares ? THEME.squares.map(brighter) : ['#3a1450', '#1c2280'],
    goal: THEME.goal && THEME.goal.phone ? hx(THEME.goal.phone) : '#ffc83c',
    lad: THEME.ladder ? [hx(THEME.ladder[0]), hx(THEME.ladder[1])] : ['#ff2a2a', '#39d353'],
    sl: THEME.slide ? [hx(THEME.slide[0]), hx(THEME.slide[2])] : ['#64c8ff', '#dff5ff'],
    tokens: THEME.tokens || ['ffd23f', 'ff4fd8', 'ff7a1a', 'ffffff'] };
  const choice = { board: '', seats: 0 };
  const FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
  let pend = null;   // a roll sent and not yet confirmed: { game, n, at }; the button stays locked until the app answers
  let spinUntil = 0, face = '🎲', seenRoll = 0, shakeOn = false;   // shakeOn: 📱 shake to roll is switched on
  function myTurn() { const i = meIndex(); return !pend && i >= 0 && status.phase === 'playing' && status.turn === i && !status.busy; }
  function roll() {
    if (!myTurn()) return;
    pend = { game: status.game, n: status.n, at: Date.now() };
    spinUntil = Date.now() + 2000;
    try { navigator.vibrate && navigator.vibrate(40); } catch (e) {}
    send({ type: 'roll', game: status.game, n: status.n }).then(() => { if (pend && Date.now() - pend.at > 3000) pend = null; });
    render();      // wait for the app; it rolls the dice
  }
  // a status from before the roll (it crossed the roll on its way) does not unlock the button; a newer one, or a refusal, does
  const settle = (s) => { if (!pend) return; const refused = app && s.notices && s.notices[app.clientId];
    if (refused) spinUntil = 0;
    if (refused || s.game !== pend.game || s.n !== pend.n || s.phase !== 'playing' || Date.now() - pend.at > 4000) pend = null; };
  function drawBoard(s) {
    const cv = el('board'), N = s.N || 10, L = s.layout || { ladders: [], slides: [] }, cols = s.colors || [];
    const px = Math.round((cv.clientWidth || 300) * (window.devicePixelRatio || 1));
    if (cv.width !== px) { cv.width = px; cv.height = px; }
    const g = cv.getContext('2d'), c = px / N;
    const at = (k) => { const i = Math.max(0, Math.min(N * N - 1, k - 1)), row = Math.floor(i / N), col = row % 2 ? N - 1 - (i % N) : i % N; return [col * c + c / 2, (N - 1 - row) * c + c / 2]; };
    g.clearRect(0, 0, px, px);
    for (let k = 1; k <= N * N; k++) {
      const [x, y] = at(k); g.fillStyle = k === N * N ? PH.goal : (Math.floor((k - 1) / N) + k - 1) % 2 ? PH.sq[1] : PH.sq[0];
      g.fillRect(x - c / 2 + 1, y - c / 2 + 1, c - 2, c - 2);
      if (c > 22) { g.fillStyle = 'rgba(255,255,255,.45)'; g.font = Math.round(c * 0.28) + 'px system-ui'; g.fillText(String(k), x - c / 2 + 3, y - c / 2 + c * 0.3); }
    }
    const line = (a, b, w, col) => { const p = at(a), q = at(b); g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); };
    for (const [a, b] of L.slides) { line(a, b, c * 0.42, PH.sl[0]); line(a, b, c * 0.14, PH.sl[1]); }
    for (const [a, b] of L.ladders) { g.setLineDash([c * 0.3, c * 0.3]); line(a, b, c * 0.3, PH.lad[0]); g.lineDashOffset = c * 0.3; line(a, b, c * 0.3, PH.lad[1]); g.setLineDash([]); g.lineDashOffset = 0; }
    const by = {};
    (s.players || []).forEach((p, i) => { (by[p.pos] = by[p.pos] || []).push(i); });
    for (const sq in by) {
      const list = by[sq], [x, y] = at(+sq);
      list.forEach((i, k) => {
        const off = list.length === 1 ? [0, 0] : [[-1, -1], [1, -1], [-1, 1], [1, 1]][k];
        g.fillStyle = '#' + (cols[i] || 'ffffff'); g.strokeStyle = '#000'; g.lineWidth = Math.max(1, c * 0.06);
        g.beginPath(); g.arc(x + off[0] * c / 4, y + off[1] * c / 4, list.length === 1 ? c * 0.34 : c * 0.22, 0, Math.PI * 2); g.fill(); g.stroke();
      });
    }
  }
  draw = () => {
    const s = status, m = me(), i = meIndex(), cols = s.colors || PH.tokens;
    const boards = [['auto', '✨ Fits the lights'], ['10', 'Long (100)'], ['8', 'Medium (64)'], ['6', 'Short (36)']];
    if (!choice.board && s.board) choice.board = s.board;
    const cur = choice.board || 'auto';
    seg(el('boards'), boards.slice(0, 2), cur, (v) => { choice.board = v; });
    // two rows of two: easier to tap on a narrow phone
    if (!el('boards2')) { const b2 = document.createElement('div'); b2.className = 'seg'; b2.id = 'boards2'; el('boards').after(b2); }
    seg(el('boards2'), boards.slice(2), cur, (v) => { choice.board = v; });
    const max = s.maxPlayers || 4, seats = [];
    if (s.cpuFill !== false) seats.push([1, '🤖 Me vs CPU']);
    for (let k = 2; k <= max; k++) seats.push([k, k + ' players']);
    if (!seats.some(([v]) => v === choice.seats)) choice.seats = max;
    seg(el('seats'), seats, choice.seats, (v) => { choice.seats = v; });
    const busy = s.phase === 'waiting' || s.phase === 'playing';
    el('go').disabled = !app || busy || s.phase === 'unconfigured';
    el('go').textContent = s.phase === 'finished' ? 'Play again' : 'New game';
    el('join').classList.toggle('hidden', !(s.phase === 'waiting' && !m));
    el('go').classList.toggle('hidden', s.phase === 'waiting' && !m);
    el('setup').classList.toggle('hidden', !!m && busy);
    el('quit').classList.toggle('hidden', !(m && busy));
    el('start').classList.toggle('hidden', !(m && i === 0 && s.phase === 'waiting'));
    el('start').textContent = s.cpuFill === false ? 'Start now' : 'Start now (the computer fills the empty seats)';
    el('roll').classList.toggle('hidden', !(m && s.phase === 'playing'));
    const mine = myTurn();
    el('roll').disabled = !mine;
    el('shakeRow').classList.toggle('hidden', !(el('shakeRow').dataset.ok && m && s.phase === 'playing'));
    el('roll').textContent = mine ? '🎲 Roll' : status.busy || pend ? '🎲 …' : '⏳ Wait';
    el('play').classList.toggle('hidden', s.phase === 'idle' || s.phase === 'unconfigured');
    const ps = s.players || [], last = (s.N || 10) ** 2;
    el('players').replaceChildren(...ps.map((p, k) => {
      const row = document.createElement('div'); row.className = 'p' + (s.phase === 'playing' && s.turn === k ? ' turn' : '');
      const dot = document.createElement('span'); dot.className = 'dot'; dot.style.background = '#' + (cols[k] || 'fff');
      const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = p.name + (app && p.id === app.clientId ? ' (you)' : '');
      const sq = document.createElement('span'); sq.className = 'sq'; sq.textContent = p.pos + ' / ' + last;
      const bar = document.createElement('div'); bar.className = 'bar'; const fill = document.createElement('i');
      fill.style.width = Math.round(100 * p.pos / last) + '%'; fill.style.background = '#' + (cols[k] || 'fff'); bar.append(fill);
      row.append(dot, nm, sq, bar); return row;
    }));
    if (s.phase === 'waiting') for (let k = ps.length; k < (s.want || 2); k++) {
      const row = document.createElement('div'); row.className = 'p'; row.textContent = '… a free seat' + (s.cpuFill !== false ? ' (or the computer)' : '');
      el('players').append(row);
    }
    if (s.phase !== 'idle' && s.phase !== 'unconfigured') drawBoard(s);
    el('news').textContent = s.phase === 'playing' || s.phase === 'finished' ? s.news || '' : '';
    let t = s.message || '';
    if (s.phase === 'playing' && m) t = mine ? (shakeOn ? 'Your turn! Shake the phone or tap 🎲 Roll.' : 'Your turn! Tap 🎲 Roll.') : s.busy ? s.news || '' : ((ps[s.turn] || {}).name || 'The other player') + (ps[s.turn] && ps[s.turn].cpu ? ' is rolling…' : '’s turn…');
    if (s.phase === 'finished' && m) t = s.winner === i + 1 ? '🎉 You win! Watch the lights!' : s.winner ? '😅 ' + s.message : s.message;
    if (s.phase === 'waiting' && m) t = i === 0 ? 'Waiting for friends: ask them to open this page and tap Join, or tap Start now.' : 'You are in! Waiting for the game to start…';
    say(t);
  };
  function spin() {
    const d = el('dice'), on = Date.now() < spinUntil;
    d.classList.toggle('spin', on);
    d.textContent = on ? FACES[Math.floor(Math.random() * 6)] : face;
  }
  setInterval(spin, 80);
  tickGame = () => status.phase === 'playing' && status.turnEndsAt && !status.busy ? secsLeft(status.turnEndsAt) + ' s left, then the dice roll by themselves'
    : status.phase === 'waiting' && status.waitEndsAt ? 'The game starts in ' + secsLeft(status.waitEndsAt) + ' s' : '';
  let cheered = 0;
  onStatus = (o, s) => {
    settle(s);
    const r = s.roll;
    if (r && r.id !== seenRoll) { seenRoll = r.id; face = FACES[r.d - 1] || '🎲'; spinUntil = Date.now() + 450; }
    if (!r) face = '🎲';
    const i = meIndex();
    if (s.phase === 'playing' && i >= 0 && s.turn === i && !s.busy && (o.turn !== i || o.busy || o.phase !== 'playing')) { try { navigator.vibrate && navigator.vibrate([60, 60, 60]); } catch (e) {} }
    if (s.phase === 'finished' && i >= 0 && s.winner === i + 1 && cheered !== s.game) { cheered = s.game; try { navigator.vibrate && navigator.vibrate([120, 80, 120, 80, 300]); } catch (e) {} }
  };
  el('go').addEventListener('click', () => { el('go').disabled = true; send({ type: 'new', seats: choice.seats, board: choice.board || 'auto', name: myName() }); say('Starting…'); setTimeout(render, 1500); });
  el('join').addEventListener('click', () => { try { navigator.vibrate && navigator.vibrate(30); } catch (e) {} send({ type: 'join', name: myName() }); say('Joining…'); });
  el('start').addEventListener('click', () => { try { navigator.vibrate && navigator.vibrate(30); } catch (e) {} send({ type: 'start' }); });
  el('roll').addEventListener('click', roll);
  // 📱 shake to roll: on your turn a clear shake of the phone rolls the dice, like the Roll button (both always work).
  // Offered only on phones with motion sensors over https; iPhones ask for the permission on the tap of the toggle.
  const hasMotion = () => typeof DeviceMotionEvent !== 'undefined' && location.protocol === 'https:';
  const needsAsk = () => typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function';
  let shakeTurn = '', peaks = [], grav = [0, 0, 0];
  function onMotion(ev) {
    let a = ev.acceleration && ev.acceleration.x != null ? [ev.acceleration.x, ev.acceleration.y, ev.acceleration.z] : null;
    if (!a) {   // no linear acceleration on this phone: take gravity out with a slow low-pass
      const ag = ev.accelerationIncludingGravity || {}, v = [ag.x || 0, ag.y || 0, ag.z || 0];
      grav = grav.map((x, k) => x * 0.9 + v[k] * 0.1); a = v.map((x, k) => x - grav[k]);
    }
    const t = Date.now();
    if (Math.hypot(a[0], a[1], a[2]) > 14 && (!peaks.length || t - peaks[peaks.length - 1] > 120)) peaks.push(t);
    while (peaks.length && t - peaks[0] > 800) peaks.shift();
    if (peaks.length < 2 || !myTurn()) return;      // a clear shake: two hard jolts within 0.8 s
    const key = status.game + ':' + status.n;
    if (key === shakeTurn) return;                  // once per turn
    shakeTurn = key; peaks = []; roll();
  }
  function setShake(on) {
    shakeOn = on; el('shake').checked = on;
    removeEventListener('devicemotion', onMotion);
    if (on) addEventListener('devicemotion', onMotion);
    try { localStorage.setItem('ladders.shake', on ? '1' : ''); } catch (e) {}
  }
  if (hasMotion()) {
    el('shakeRow').dataset.ok = '1';
    let saved = false; try { saved = localStorage.getItem('ladders.shake') === '1'; } catch (e) {}
    if (saved && !needsAsk()) setShake(true);
  }
  el('shake').addEventListener('change', async () => {
    if (!el('shake').checked) { setShake(false); return; }
    if (needsAsk()) {
      let ok = false; try { ok = (await DeviceMotionEvent.requestPermission()) === 'granted'; } catch (e) {}
      if (!ok) { setShake(false); say('Motion is not allowed on this phone: tap 🎲 Roll instead.'); return; }
    }
    setShake(true);
  });
  document.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && document.activeElement !== el('name')) { e.preventDefault(); roll(); } });
  el('quit').addEventListener('click', () => send({ type: 'quit' }));
