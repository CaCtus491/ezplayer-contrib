  //@include theme.mjs
  // the season's dice on the phone (theme.mjs; Christmas when empty)
  const hexOk = (c) => typeof c === 'string' && /^[0-9a-f]{6}$/i.test(c);
  const css = document.documentElement.style;
  css.setProperty('--die', '#' + (hexOk(THEME.phoneDie) ? THEME.phoneDie : hexOk(THEME.dieBody) ? THEME.dieBody : 'f2f0e6'));
  css.setProperty('--pip', '#' + (hexOk(THEME.phonePip) ? THEME.phonePip : hexOk(THEME.diePip) ? THEME.diePip : 'c00018'));
  css.setProperty('--held', '#' + (hexOk(THEME.heldBody) ? THEME.heldBody : 'ffd86a'));
  const ROLL = typeof THEME.rollWord === 'string' && THEME.rollWord ? THEME.rollWord : 'Roll';
  const PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];   // cells of a 3 x 3 grid
  const choice = { seats: 0 };
  let pend = null;          // a roll or a pick sent and not yet answered: { n, at }
  let myHeld = [false, false, false, false, false], heldKey = '', picked = '', viewSeat = -1, viewTouched = false, shakeOn = false;
  const arr = (x) => (Array.isArray(x) ? x : []);
  const obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
  const esc = (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const seats = () => arr(status.seats);
  const colOf = (k) => '#' + (hexOk(arr(status.colors)[k]) ? status.colors[k] : 'ffffff');
  const tumbling = () => !!status.tumbleUntil && nowMs() < status.tumbleUntil;
  const myTurn = () => { const i = meIndex(); return !pend && i >= 0 && status.phase === 'playing' && status.turn === i && !status.between; };
  const vib = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };

  function roll() {
    if (!myTurn() || tumbling() || (status.roll || 0) >= 3) return;
    pend = { n: status.n, at: Date.now() };
    vib(40);
    send({ type: 'roll', game: status.game, n: status.n, hold: myHeld.slice() });
    render();
  }
  function hold(k) {
    if (!myTurn() || tumbling() || !(status.roll >= 1 && status.roll < 3)) return;
    myHeld[k] = !myHeld[k];
    vib(15);
    send({ type: 'hold', game: status.game, die: k, on: myHeld[k] });
    render();
  }
  function pick(cat) {
    if (!myTurn() || !(status.roll >= 1) || tumbling()) return;
    if (picked !== cat) { picked = cat; render(); return; }   // the first tap marks the box, the second writes it
    pend = { n: status.n, at: Date.now() };
    picked = '';
    vib(30);
    send({ type: 'pick', game: status.game, n: status.n, cat });
    render();
  }
  // a status from before the request (it crossed it on its way) does not unlock the buttons; a newer one, or a refusal, does
  const settle = (s) => { if (!pend) return; const refused = app && s.notices && s.notices[app.clientId];
    if (refused || s.n !== pend.n || s.phase !== 'playing' || Date.now() - pend.at > 4000) pend = null; };

  function dieHtml(v, k, cls, label) {
    const on = PIPS[v] || [];
    let cells = '';
    for (let c = 0; c < 9; c++) cells += '<i class="' + (on.includes(c) ? 'on' : '') + '"></i>';
    return '<button type="button" class="die ' + cls + '" data-k="' + k + '" aria-label="' + esc(label) + '">' + cells + '</button>';
  }
  function sheetHtml(s, k) {
    const st = seats()[k];
    if (!st) return '';
    const sheet = obj(st.sheet), cats = arr(s.cats), turnSeat = s.phase === 'playing' && s.turn === k && (s.roll || 0) > 0 && !s.between;
    const mine = k === meIndex() && myTurn() && !tumbling(), can = obj(s.can);
    let h = '<div class="t" style="color:' + colOf(k) + '">' + esc(st.name) + (k === meIndex() ? ' (you)' : '') + ' · ' + (st.total || 0) + '</div>';
    cats.forEach(([c, name], j) => {
      const v = sheet[c];
      if (j === 6) h += '<div class="row sum"><span>Ones to Sixes: ' + (st.upper || 0) + ' / ' + (s.bonusAt || 63) + '</span><span class="v">' + (st.bonus ? '+' + st.bonus : '+' + (s.bonus || 35) + '?') + '</span></div>';
      if (v !== null && v !== undefined) { h += '<button type="button" class="done" disabled><span>' + esc(name) + '</span><span class="v">' + v + '</span></button>'; return; }
      const p = turnSeat && typeof can[c] === 'number' ? can[c] : null;
      const cls = p === null ? '' : p > 0 ? 'can' : 'zero';
      const sel = mine && picked === c;
      h += '<button type="button" class="' + cls + (sel ? ' pick' : '') + '" data-c="' + esc(c) + '"' + (mine ? '' : ' disabled') + '><span>' + esc(name)
        + (sel ? ' · tap again to write ' + p : '') + '</span><span class="v">' + (p === null ? '–' : p) + '</span></button>';
    });
    if (st.extra) h += '<div class="row sum"><span>Another five alike</span><span class="v">+' + st.extra * (s.fiveExtra || 100) + '</span></div>';
    h += '<div class="row tot"><span>Total</span><span class="v">' + (st.total || 0) + '</span></div>';
    return h;
  }

  draw = () => {
    const s = status, i = meIndex(), ph = s.phase, list = seats();
    const busy = ph === 'lobby' || ph === 'playing';
    // the setup: how many play
    if (!choice.touched && s.seatsDefault) choice.seats = s.seatsDefault;
    if (!choice.seats) choice.seats = 4;
    seg(el('seatsSeg'), [1, 2, 3, 4, 5, 6].map((n) => [n, n === 1 ? 'Just me' : String(n)]), choice.seats, (v) => { choice.seats = v; choice.touched = true; });
    el('seatHint').textContent = choice.seats === 1 ? 'A game alone: beat the best of the night!' : s.cpuFill === false ? 'Friends join from their phones.' : 'Friends join from their phones; the computer plays the empty seats.';
    el('setup').classList.toggle('hidden', i >= 0 && busy);
    for (const id of ['seatsSeg', 'seatHint', 'go']) el(id).classList.toggle('hidden', busy);
    el('setup').querySelector('label').classList.toggle('hidden', busy);
    el('go').disabled = !app || ph === 'unconfigured';
    el('go').textContent = ph === 'finished' ? 'Play again' : 'New game';
    el('join').classList.toggle('hidden', !(ph === 'lobby' && i < 0));
    el('join').textContent = 'Join the game (' + list.length + ' of ' + (s.want || 0) + ')';
    // the lobby
    el('lobby').classList.toggle('hidden', !(ph === 'lobby' && i >= 0));
    el('lobbySeats').innerHTML = [...Array(Math.max(0, Math.min(6, s.want || 0)))].map((_, k) => '<span style="color:' + colOf(k) + '">' + (list[k] ? esc(list[k].name) : s.cpuFill === false ? '… free' : '🤖 or a friend') + '</span>').join('');
    el('start').classList.toggle('hidden', i !== 0);
    const empty = (s.want || 0) - list.length;
    el('start').textContent = empty > 0 && s.cpuFill !== false ? 'Start now (the computer takes ' + empty + ' seat' + (empty > 1 ? 's' : '') + ')' : 'Start now';
    // the game
    const playing = ph === 'playing' || ph === 'finished';
    el('play').classList.toggle('hidden', !playing);
    if (playing) {
      if (!viewTouched || !list[viewSeat]) viewSeat = i >= 0 ? i : s.turn >= 0 ? s.turn : 0;
      el('seats').innerHTML = list.map((p, k) => '<button type="button" data-v="' + k + '" class="' + (k === s.turn ? 'turn' : '') + (k === viewSeat ? ' view' : '') + '" style="color:' + colOf(k) + '">'
        + (p.cpu ? '🤖 ' : p.left ? '🚪 ' : p.away ? '💤 ' : '') + esc(p.name) + ' · ' + (p.total || 0) + '</button>').join('');
      const turnOn = ph === 'playing' && s.turn >= 0, mine = myTurn(), spin = tumbling();
      const key = s.game + ':' + s.turn + ':' + s.roll;
      if (key !== heldKey) { heldKey = key; myHeld = arr(s.held).slice(0, 5).map((x) => x === true); while (myHeld.length < 5) myHeld.push(false); picked = ''; }
      const held = mine ? myHeld : arr(s.held).map((x) => x === true);
      const dice = arr(s.dice);
      el('dice').innerHTML = [0, 1, 2, 3, 4].map((k) => {
        const v = spin && !held[k] ? 1 + Math.floor(Math.random() * 6) : dice[k] || 1;
        const canHold = mine && s.roll >= 1 && s.roll < 3 && !spin;
        const cls = [held[k] && s.roll > 0 && turnOn ? 'held' : '', spin && !held[k] ? 'spin' : '', !turnOn || s.roll === 0 ? 'off' : ''].join(' ');
        return dieHtml(v, k, cls, 'Die ' + (k + 1) + ': ' + (dice[k] || '') + (held[k] ? ', kept' : '') + (canHold ? '. Tap to ' + (held[k] ? 'roll it again' : 'keep it') : ''));
      }).join('');
      el('roll').classList.toggle('hidden', !(i >= 0 && ph === 'playing'));
      const left = 3 - (s.roll || 0);
      el('roll').disabled = !mine || spin || left <= 0;
      el('roll').textContent = !mine ? (pend ? '🎲 …' : '⏳ Wait') : spin ? '🎲 …' : left <= 0 ? 'Pick a box below' : s.roll ? '🎲 ' + ROLL + ' again (' + left + ' left)' : '🎲 ' + ROLL;
      el('shakeRow').classList.toggle('hidden', !(el('shakeRow').dataset.ok && i >= 0 && ph === 'playing'));
      const last = s.last && s.between ? list[s.last.seat] : null;
      el('news').textContent = last ? last.name + ': ' + s.last.pts + ' in ' + ((arr(s.cats).find((c) => c[0] === s.last.cat) || [])[1] || '') + (s.last.bonus ? ' (+' + s.last.bonus + ' bonus)' : '') : arr(s.log).slice(-1).join('');
      el('sheet').innerHTML = sheetHtml(s, viewSeat);
      el('back').classList.toggle('hidden', !(i >= 0 && list[i] && list[i].away && !list[i].left && ph === 'playing'));
    }
    el('quit').classList.toggle('hidden', !(i >= 0 && busy));
    // the best of the night
    const best = arr(s.best);
    el('bestBox').classList.toggle('hidden', !(best.length || s.record) || busy);
    el('best').innerHTML = best.map((b, k) => '<div><span>' + (k + 1) + '. ' + esc(b && b.name) + '</span><b>' + esc(b && b.score) + '</b></div>').join('')
      + (s.record && s.record.score ? '<div class="rec"><span>Record: ' + esc(s.record.name) + '</span><b>' + esc(s.record.score) + '</b></div>' : '');
    // the words
    let t = s.message || '';
    if (ph === 'playing' && i >= 0 && !s.between) {
      const cur = list[s.turn] || {};
      t = myTurn() ? (tumbling() ? 'Rolling…' : !s.roll ? (shakeOn ? 'Your turn! Shake the phone or tap 🎲 ' + ROLL + '.' : 'Your turn! Tap 🎲 ' + ROLL + '.') : s.roll < 3 ? 'Tap dice to keep them and roll again, or pick a box.' : 'Pick a box for your dice.')
        : s.turn === i && pend ? '…' : cur.cpu ? cur.name + ' (computer) is rolling…' : 'Waiting for ' + (cur.name || '…') + (s.roll ? ' (roll ' + s.roll + ' of 3)' : '') + '…';
      if (list[i] && list[i].away && !list[i].left) t = 'You were away: tap I\'m back to play your turns again.';
    }
    if (ph === 'lobby' && i >= 0) t = i === 0 ? 'Friends can join from their phones. Start when you are ready.' : 'Waiting for ' + ((list[0] || {}).name || 'the host') + ' to start…';
    if (ph === 'finished') t = arr(s.winners).includes(i) && i >= 0 ? '🎉 You win! Watch the lights!' : '🏁 ' + (s.message || '');
    say(t);
  };
  // while the dice tumble the page redraws them a few times a second
  setInterval(() => { if (status.phase === 'playing' && tumbling()) draw(); }, 90);
  let cheered = 0, lastTumble = 0;
  onStatus = (o, s) => {
    settle(s);
    const i = meIndex();
    if (s.phase === 'playing' && i >= 0 && s.turn === i && !s.between && (o.turn !== i || o.between)) { vib([60, 60, 60]); viewTouched = false; }   // my turn: my own sheet
    if (s.tumbleUntil && s.tumbleUntil !== lastTumble) { lastTumble = s.tumbleUntil; if (s.turn === i) vib(25); }
    if (s.phase === 'finished' && i >= 0 && arr(s.winners).includes(i) && cheered !== s.game) { cheered = s.game; vib([120, 80, 120, 80, 300]); }
    if (s.phase !== 'playing' && s.phase !== 'finished') { viewTouched = false; viewSeat = -1; }
  };
  tickGame = () => status.phase === 'playing' && myTurn() && status.turnEndsAt ? secsLeft(status.turnEndsAt) + ' s left, then the app writes your dice in the best box'
    : status.phase === 'lobby' && status.lobbyEndsAt ? 'The game starts in ' + secsLeft(status.lobbyEndsAt) + ' s' : '';

  el('dice').addEventListener('click', (e) => { const b = e.target.closest('.die'); if (b) hold(+b.dataset.k); });
  el('sheet').addEventListener('click', (e) => { const b = e.target.closest('button[data-c]'); if (b && !b.disabled) pick(b.dataset.c); });
  el('seats').addEventListener('click', (e) => { const b = e.target.closest('button[data-v]'); if (b) { viewSeat = +b.dataset.v; viewTouched = true; render(); } });
  el('roll').addEventListener('click', roll);
  el('go').addEventListener('click', () => { el('go').disabled = true; send({ type: 'new', seats: choice.seats, name: myName() }); say('Starting…'); setTimeout(render, 1500); });
  el('join').addEventListener('click', () => { vib(30); send({ type: 'join', name: myName() }); say('Joining…'); });
  el('start').addEventListener('click', () => { vib(30); send({ type: 'start' }); });
  el('back').addEventListener('click', () => send({ type: 'back' }));
  el('quit').addEventListener('click', () => { if (confirm('Leave the game?')) send({ type: 'quit' }); });
  document.addEventListener('keydown', (e) => {
    if (document.activeElement === el('name')) return;
    if (e.key === ' ' || e.key === 'Enter') { if (document.activeElement && document.activeElement.tagName === 'BUTTON') return; e.preventDefault(); roll(); }
    if (/^[1-5]$/.test(e.key)) hold(+e.key - 1);
  });

  // 📱 shake to roll: on your turn a clear shake of the phone rolls the dice, like the Roll button (both always work).
  // Offered only on phones with motion sensors over https; iPhones ask for the permission on the tap of the toggle.
  const hasMotion = () => typeof DeviceMotionEvent !== 'undefined' && location.protocol === 'https:';
  const needsAsk = () => typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function';
  let shakeRoll = '', peaks = [], grav = [0, 0, 0];
  function onMotion(ev) {
    let a = ev.acceleration && ev.acceleration.x != null ? [ev.acceleration.x, ev.acceleration.y, ev.acceleration.z] : null;
    if (!a) {   // no linear acceleration on this phone: take gravity out with a slow low-pass
      const ag = ev.accelerationIncludingGravity || {}, v = [ag.x || 0, ag.y || 0, ag.z || 0];
      grav = grav.map((x, k) => x * 0.9 + v[k] * 0.1); a = v.map((x, k) => x - grav[k]);
    }
    const t = Date.now();
    if (Math.hypot(a[0], a[1], a[2]) > 14 && (!peaks.length || t - peaks[peaks.length - 1] > 120)) peaks.push(t);
    while (peaks.length && t - peaks[0] > 800) peaks.shift();
    if (peaks.length < 2 || !myTurn() || tumbling() || (status.roll || 0) >= 3) return;   // a clear shake: two hard jolts within 0.8 s
    const key = status.game + ':' + status.n;
    if (key === shakeRoll) return;                  // once per roll
    shakeRoll = key; peaks = []; roll();
  }
  function setShake(on) {
    shakeOn = on; el('shake').checked = on;
    removeEventListener('devicemotion', onMotion);
    if (on) addEventListener('devicemotion', onMotion);
    try { localStorage.setItem('luckydice.shake', on ? '1' : ''); } catch (e) {}
  }
  if (hasMotion()) {
    el('shakeRow').dataset.ok = '1';
    let saved = false; try { saved = localStorage.getItem('luckydice.shake') === '1'; } catch (e) {}
    if (saved && !needsAsk()) setShake(true);
  }
  el('shake').addEventListener('change', async () => {
    if (!el('shake').checked) { setShake(false); return; }
    if (needsAsk()) {
      let ok = false; try { ok = (await DeviceMotionEvent.requestPermission()) === 'granted'; } catch (e) {}
      if (!ok) { setShake(false); say('Motion is not allowed on this phone: tap 🎲 ' + ROLL + ' instead.'); return; }
    }
    setShake(true);
  });
