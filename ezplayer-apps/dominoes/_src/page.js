  // The visitors' page of Dominoes: open a table (2, 3 or 4 players, two pairs, draw or block) or take a seat; this
  // phone's tiles (read back from the status with its own key: domino.mjs); tap a tile, then the end when it fits both;
  // Draw and Pass as the game allows; between hands the tiles left, the score and the next deal (a button, or a shake).
//@include domino.mjs
  const PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 3, 6, 2, 5, 8]];
  const choice = { seats: 4, pairs: true, mode: 'draw', touched: false };
  function newKey() {
    const abc = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let s = '';
    try { const r = new Uint8Array(20); crypto.getRandomValues(r); r.forEach((v) => { s += abc[v % abc.length]; }); } catch (e) { for (let i = 0; i < 20; i++) s += abc[Math.floor(Math.random() * abc.length)]; }
    return s;
  }
  let secret = ''; try { secret = sessionStorage.getItem('domSecret') || ''; } catch (e) {}
  if (!/^[A-Za-z0-9]{8,40}$/.test(secret)) { secret = newKey(); try { sessionStorage.setItem('domSecret', secret); } catch (e) {} }
  let hand = [], picked = '', pend = null, rejoined = '', shakeOn = false, shookFor = '';
  const isTile2 = (t) => typeof t === 'string' && /^[0-6][0-6]$/.test(t);   // a tile as it lies in the line (either way round)
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hx = (c) => '#' + (/^[0-9a-f]{6}$/i.test(String(c || '')) ? c : '888888');
  const seatCol = (k) => { const p = (status.seats || [])[k] || {}, cols = status.cols || ['ff3b3b', '39d353', 'ffd23f', '2bb7ff']; return hx(cols[(p.side ?? k) % cols.length]); };
  const mySeat = () => (app ? (status.seats || []).findIndex((p) => p.id && p.id === app.clientId) : -1);
  const myTurn = () => !pend && status.phase === 'playing' && mySeat() >= 0 && status.turn === mySeat();
  /** the tiles of this hand that fit now: tile -> ['L'] / ['R'] / ['L', 'R'] */
  function fitting() {
    const out = new Map(), ends = status.ends;
    if (!myTurn()) return out;
    if (!ends) { const only = status.mustOpen && hand.includes(status.mustOpen) ? [status.mustOpen] : hand; only.forEach((t) => out.set(t, ['R'])); return out; }
    hand.forEach((t) => { const p = placesFor(t, ends); if (p.length) out.set(t, p); });
    return out;
  }
  function half(v) {
    const col = status.numCols ? hx(status.numCols[v]) : '#141414', on = new Set(PIPS[v] || []);
    let s = '<span class="half">';
    for (let k = 0; k < 9; k++) s += '<i' + (on.has(k) ? ' style="background:' + col + '"' : '') + '></i>';
    return s + '</span>';
  }
  const tileHtml = (t, cls) => '<button type="button" class="tile ' + (cls || '') + '" data-t="' + esc(t) + '" aria-label="' + esc(t[0] + ' and ' + t[1]) + '">' + half(+t[0]) + half(+t[1]) + '</button>';
  const miniHtml = (t, cls) => '<span class="tile mini ' + (cls || '') + '" role="img" aria-label="' + esc(t[0] + ' and ' + t[1]) + '">' + half(+t[0]) + half(+t[1]) + '</span>';

  function act(o) {
    pend = { n: status.n, at: Date.now() };
    send(Object.assign({ game: status.game, n: status.n }, o));
    picked = '';
    render();
  }
  el('hand').addEventListener('click', (e) => {
    const b = e.target.closest('.tile'); if (!b) return;
    const t = b.dataset.t, f = fitting().get(t);
    if (!f) { if (myTurn()) say('That tile does not fit.'); return; }
    const ends = status.ends;
    if (f.length === 2 && ends && ends[0] !== ends[1]) { picked = t; render(); return; }
    act({ type: 'play', tile: t, side: f[f.length - 1] });
  });
  el('left').addEventListener('click', () => { if (picked && myTurn()) act({ type: 'play', tile: picked, side: 'L' }); });
  el('right').addEventListener('click', () => { if (picked && myTurn()) act({ type: 'play', tile: picked, side: 'R' }); });
  el('cancel').addEventListener('click', () => { picked = ''; render(); });
  el('draw').addEventListener('click', () => { if (myTurn()) act({ type: 'draw' }); });
  el('pass').addEventListener('click', () => { if (myTurn()) act({ type: 'pass' }); });
  el('go').addEventListener('click', () => { el('go').disabled = true; send({ type: 'new', seats: choice.seats, pairs: choice.pairs, mode: choice.mode, name: myName(), secret }); say('Opening…'); setTimeout(render, 1500); });
  el('join').addEventListener('click', () => { send({ type: 'join', name: myName(), secret }); say('Taking a seat…'); });
  el('sit').addEventListener('click', () => { send({ type: 'join', name: myName(), secret }); say('Taking a seat…'); });
  el('start').addEventListener('click', () => send({ type: 'start' }));
  el('deal').addEventListener('click', () => deal());
  el('quit').addEventListener('click', () => { if (confirm('Leave the table? ' + (status.leaveEnds ? 'The match ends.' : 'The computer plays your tiles.'))) send({ type: 'quit' }); });
  function deal() { if (status.phase === 'scored' && mySeat() >= 0) { shookFor = status.game + ':' + status.handNo; send({ type: 'deal' }); say('Shuffling…'); try { navigator.vibrate && navigator.vibrate(60); } catch (e) {} } }

  // 📱 shake to shuffle: between hands, a clear shake of the phone shuffles and deals the next hand, like the button.
  // Offered only when the settings allow it, on phones with motion sensors over https; iPhones ask on the tap of the toggle.
  const hasMotion = () => typeof DeviceMotionEvent !== 'undefined' && location.protocol === 'https:';
  const needsAsk = () => typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function';
  let peaks = [], grav = [0, 0, 0];
  function onMotion(ev) {
    let a = ev.acceleration && ev.acceleration.x != null ? [ev.acceleration.x, ev.acceleration.y, ev.acceleration.z] : null;
    if (!a) {   // no linear acceleration on this phone: take gravity out with a slow low-pass
      const ag = ev.accelerationIncludingGravity || {}, v = [ag.x || 0, ag.y || 0, ag.z || 0];
      grav = grav.map((x, k) => x * 0.9 + v[k] * 0.1); a = v.map((x, k) => x - grav[k]);
    }
    const t = Date.now();
    if (Math.hypot(a[0], a[1], a[2]) > 14 && (!peaks.length || t - peaks[peaks.length - 1] > 120)) peaks.push(t);
    while (peaks.length && t - peaks[0] > 900) peaks.shift();
    if (peaks.length < 3 || status.phase !== 'scored' || !status.shake) return;   // a clear shake: three jolts within 0.9 s
    if (shookFor === status.game + ':' + status.handNo) return;                      // once a hand
    peaks = []; deal();
  }
  function setShake(on) {
    shakeOn = on; el('shake').checked = on;
    removeEventListener('devicemotion', onMotion);
    if (on) addEventListener('devicemotion', onMotion);
    try { localStorage.setItem('dominoes.shake', on ? '1' : ''); } catch (e) {}
  }
  if (hasMotion()) {
    el('shakeRow').dataset.ok = '1';
    let saved = false; try { saved = localStorage.getItem('dominoes.shake') === '1'; } catch (e) {}
    if (saved && !needsAsk()) setShake(true);
  }
  el('shake').addEventListener('change', async () => {
    if (!el('shake').checked) { setShake(false); return; }
    if (needsAsk()) {
      let ok = false; try { ok = (await DeviceMotionEvent.requestPermission()) === 'granted'; } catch (e) {}
      if (!ok) { setShake(false); say('Motion is not allowed on this phone: tap the button instead.'); return; }
    }
    setShake(true);
  });

  const settle = (s) => { if (!pend) return; const refused = app && s.notices && s.notices[app.clientId]; if (refused || s.n !== pend.n || s.phase !== 'playing' || Date.now() - pend.at > 4000) pend = null; };
  let cheered = 0;
  onStatus = (o, s) => {
    // only what the page can draw: a status with odd parts never breaks the page
    s.seats = (Array.isArray(s.seats) ? s.seats : []).map((p) => (p && typeof p === 'object' ? p : { name: '', tiles: 0 }));
    s.line = (Array.isArray(s.line) ? s.line : []).filter(isTile2);
    if (!Array.isArray(s.ends) || s.ends.length !== 2 || !s.ends.every((v) => Number.isInteger(v))) s.ends = null;
    if (!Array.isArray(s.score)) s.score = [];
    if (s.result && typeof s.result === 'object') s.result.hands = (Array.isArray(s.result.hands) ? s.result.hands : []).map((h) => (Array.isArray(h) ? h.filter(isTile2) : []));
    else s.result = null;
    if (typeof s.mustOpen !== 'string' || !isTile2(s.mustOpen)) s.mustOpen = '';
    settle(s);
    const i = mySeat();
    hand = i >= 0 && s.hands && s.hands[i] ? sortTiles(openTiles(s.hands[i], secret, s.salt)) : [];
    if (picked && !hand.includes(picked)) picked = '';
    // a phone that reloaded keeps its seat but has a new key: it tells the app (once a hand)
    const key = s.game + ':' + s.handNo;
    if (i >= 0 && ['playing', 'scored'].includes(s.phase) && (s.seats[i] || {}).tiles && !hand.length && rejoined !== key) { rejoined = key; send({ type: 'join', name: myName(), secret }); }
    if (s.phase === 'finished' && i >= 0 && s.winner >= 0 && (s.seats[i] || {}).side === s.winner && cheered !== s.game) { cheered = s.game; try { navigator.vibrate && navigator.vibrate([120, 80, 120, 80, 300]); } catch (e) {} }
    if (o.turn !== s.turn && myTurn()) { try { navigator.vibrate && navigator.vibrate(80); } catch (e) {} }
    if (s.leftCol) document.documentElement.style.setProperty('--endL', hx(s.leftCol));
    if (s.rightCol) document.documentElement.style.setProperty('--endR', hx(s.rightCol));
  };

  function seatsHtml(s, i, withTurn) {
    return (s.seats || []).map((p, k) => '<span class="' + (withTurn && k === s.turn ? 'turn' : '') + (k === i ? ' me' : '') + '" style="color:' + seatCol(k) + '">'
      + (p.cpu ? '🤖 ' : p.away ? '💤 ' : '') + esc(p.name) + (withTurn ? ' · ' + p.tiles : '') + '</span>').join('');
  }
  function scoreHtml(s) {
    const cols = s.cols || [];
    const names = (side) => (s.seats || []).filter((p) => p.side === side).map((p) => p.name).join(' & ');
    return (s.score || []).map((v, k) => '<span style="color:' + hx(cols[k % cols.length]) + '" title="' + esc(names(k)) + '">' + v + '</span>').join('<small>:</small>')
      + '<small>to ' + (s.goal || 100) + '</small>';
  }

  draw = () => {
    const s = status, i = mySeat(), ph = s.phase;
    const busy = ph === 'lobby' || ph === 'playing' || ph === 'scored';
    const boneyard = s.mode === 'draw' && (s.seats || []).length < 4;   // with four, every tile is dealt
    // ---- opening a table
    const ch = s.choose || { mode: false, pairs: true };
    if (!choice.touched && s.seatsDefault) choice.seats = s.seatsDefault;
    seg(el('seatsSeg'), [[2, '2'], [3, '3'], [4, '4']], choice.seats, (v) => { choice.seats = v; choice.touched = true; });
    const showPairs = !busy && choice.seats === 4 && ch.pairs;
    el('pairsLabel').classList.toggle('hidden', !showPairs); el('pairsSeg').classList.toggle('hidden', !showPairs);
    seg(el('pairsSeg'), [[true, '🤝 Two pairs'], [false, '🙋 Each alone']], choice.pairs, (v) => { choice.pairs = v; });
    el('modeLabel').classList.toggle('hidden', busy || !ch.mode); el('modeSeg').classList.toggle('hidden', busy || !ch.mode);
    seg(el('modeSeg'), [['draw', '🦴 Draw'], ['block', '✋ Block']], choice.mode, (v) => { choice.mode = v; });
    const mode = busy ? s.mode : ch.mode ? choice.mode : s.mode || 'draw';
    el('how').textContent = 'Lay a tile whose number matches an end of the line. ' + (mode === 'block' ? 'Block: no tile fits? Pass.' : 'Draw: no tile fits? Take from the boneyard until one does (with four players every tile is dealt: pass).')
      + ' Play all your tiles first: you score the pips left in the others\' hands. First to ' + (s.goal || 100) + ' wins.';
    el('setup').classList.toggle('hidden', i >= 0 && busy);
    el('seatsSeg').previousElementSibling.classList.toggle('hidden', busy);
    el('seatsSeg').classList.toggle('hidden', busy);
    el('go').classList.toggle('hidden', busy);
    el('go').disabled = !app || ph === 'unconfigured';
    el('go').textContent = ph === 'finished' ? '🎴 Play again' : '🎴 Open a table';
    el('join').classList.toggle('hidden', !(ph === 'lobby' && i < 0));
    el('join').textContent = '🪑 Take a seat (' + (s.seats || []).length + ' of ' + s.want + ')';
    el('sit').classList.toggle('hidden', !((ph === 'playing' || ph === 'scored') && i < 0 && (s.seats || []).some((p) => p.cpu)));
    // ---- the lobby
    el('lobby').classList.toggle('hidden', !(ph === 'lobby' && i >= 0));
    if (ph === 'lobby') {
      const seats = s.seats || [], cols = s.cols || [];
      el('lobbySeats').innerHTML = [...Array(s.want || 0)].map((_, k) => '<span style="color:' + hx(cols[(s.pairs ? k % 2 : k) % cols.length]) + '">' + (seats[k] ? esc(seats[k].name) : '🤖 computer') + '</span>').join('')
        + (s.pairs ? '<span>🤝 pairs: 1 & 3 against 2 & 4</span>' : '') + '<span>' + (s.mode === 'block' ? '✋ Block' : '🦴 Draw') + '</span>';
      el('start').textContent = seats.length < s.want ? '▶️ Start now (the computer takes ' + (s.want - seats.length) + ' seat' + (s.want - seats.length > 1 ? 's' : '') + ')' : '▶️ Start';
    }
    // ---- the table
    const table = ph === 'playing' || ph === 'scored' || ph === 'finished';
    el('tableBox').classList.toggle('hidden', !table);
    if (table) {
      el('seats').innerHTML = seatsHtml(s, i, ph === 'playing');
      el('score').innerHTML = scoreHtml(s);
      const e = s.ends;
      el('ends').innerHTML = e ? '<span class="e" style="background:var(--endL)">◀ ' + e[0] + '</span><span class="mid">' + (boneyard ? '🦴 ' + (s.bone || 0) + ' in the boneyard' : s.mode === 'block' ? '✋ Block' : '') + '</span><span class="e" style="background:var(--endR)">' + e[1] + ' ▶</span>'
        : '<span class="mid">' + (s.mustOpen ? 'The ' + s.mustOpen[0] + '|' + s.mustOpen[1] + ' opens the game' : 'Any tile opens the hand') + '</span><span class="mid">' + (s.mode === 'draw' ? '🦴 ' + (s.bone || 0) : '') + '</span>';
      const line = s.line || [];
      el('line').innerHTML = line.map((t, k) => miniHtml(t, (k === 0 ? 'endL ' : '') + (k === line.length - 1 ? 'endR' : ''))).join('');
      el('log').textContent = (s.log || []).slice(-2).join(' · ');
    }
    // ---- between hands
    el('scoredBox').classList.toggle('hidden', ph !== 'scored');
    if (ph === 'scored' && s.result) {
      el('resultText').textContent = s.message || '';
      el('reveal').innerHTML = (s.result.hands || []).map((h, k) => '<div><b style="color:' + seatCol(k) + '">' + esc(((s.seats || [])[k] || {}).name || '') + '</b>'
        + (h.length ? h.map((t) => miniHtml(t)).join('') + ' <span>= ' + h.reduce((a, t) => a + +t[0] + +t[1], 0) + '</span>' : '<span>out!</span>') + '</div>').join('');
      el('deal').classList.toggle('hidden', i < 0);
      el('shakeRow').classList.toggle('hidden', !(s.shake && i >= 0 && el('shakeRow').dataset.ok));
    }
    // ---- my tiles
    const mine = (ph === 'playing' || ph === 'scored') && i >= 0;
    el('mine').classList.toggle('hidden', !mine || ph !== 'playing');
    const turn = myTurn(), fit = fitting();
    if (mine) {
      el('hand').innerHTML = hand.map((t) => tileHtml(t, t === picked ? 'sel' : turn ? (fit.has(t) ? 'can' : 'off') : '')).join('');
      el('pick').classList.toggle('hidden', !picked);
      if (picked && s.ends) { el('left').textContent = '◀ Left end (' + s.ends[0] + ')'; el('right').textContent = 'Right end (' + s.ends[1] + ') ▶'; }
      el('draw').classList.toggle('hidden', !boneyard);
      el('draw').disabled = !turn || fit.size > 0 || !s.bone;
      el('draw').textContent = '🦴 Draw a tile' + (s.mode === 'draw' ? ' (' + (s.bone || 0) + ')' : '');
      el('pass').disabled = !turn || fit.size > 0 || (s.mode === 'draw' && s.bone > 0);
    }
    el('quit').classList.toggle('hidden', !(i >= 0 && busy));
    // ---- the words
    let t = s.message || '';
    if (ph === 'playing' && i >= 0) {
      const cur = (s.seats || [])[s.turn] || {};
      t = picked ? 'Which end?' : turn ? (fit.size ? (s.ends ? 'Your turn! Tap a tile that fits.' : s.mustOpen ? 'Your turn: open with the ' + s.mustOpen[0] + '|' + s.mustOpen[1] + '!' : 'Your turn: open with any tile.')
        : s.mode === 'draw' && s.bone ? 'Nothing fits: draw a tile.' : 'Nothing fits: pass.')
        : cur.cpu ? cur.name + ' (computer) is thinking…' : 'Waiting for ' + (cur.name || '…') + '…';
    }
    if (ph === 'lobby' && i >= 0) t = 'Friends can take a seat from their phones. Start when you are ready.';
    if (ph === 'finished') t = i >= 0 && s.winner >= 0 && ((s.seats || [])[i] || {}).side === s.winner ? '🎉 You win! Watch the lights!' : '🏁 ' + (s.message || '');
    say(t);
  };
  tickGame = () => status.phase === 'playing' && myTurn() && status.turnEndsAt ? secsLeft(status.turnEndsAt) + ' s left for your turn'
    : status.phase === 'lobby' && status.lobbyEndsAt ? 'The game starts in ' + secsLeft(status.lobbyEndsAt) + ' s'
    : status.phase === 'scored' && status.nextAt ? 'The next hand in ' + secsLeft(status.nextAt) + ' s' : '';
