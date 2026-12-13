  //@include theme.mjs
  const LOOK = { cpuThe: THEME.cpuThe || 'The computer', cpuIcon: THEME.cpuIcon || '🤖', youWin: THEME.youWin || '🎉 You win! Watch the lights!',
    sides: [THEME.white || 'White', THEME.black || 'Black'], squares: THEME.phoneSquares || ['eadbb8', '3f7a4a'] };
  document.documentElement.style.setProperty('--sl', '#' + LOOK.squares[0]);
  document.documentElement.style.setProperty('--sd', '#' + LOOK.squares[1]);
  const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }, VS = '︎';   // the text form, never the emoji
  const NAMES = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }, WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const choice = { mode: 'cpu', level: 'normal', side: 'w' };
  const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
  const sqName = (sq) => 'abcdefgh'[sq & 7] + (8 - (sq >> 3));
  let flip = false;   // this phone sees the board from black's side
  const sqOf = (i) => (flip ? 63 - i : i);
  const cells = [...Array(64)].map((_, i) => {
    const d = document.createElement('div'); d.setAttribute('role', 'gridcell');
    d.addEventListener('click', () => tap(sqOf(i))); el('board').append(d); return d;
  });
  let sel = -1, selFor = '';   // the piece picked on this phone, for the board it was picked on
  let pend = null;   // a move sent and not yet confirmed: { game, n, at }; the board stays locked until the app answers
  let promoFor = null;   // a pawn reaching the far row: { from, to, key } while the phone asks what it becomes
  let resignArm = 0;
  function myTurn() { const i = meIndex(); return !pend && i >= 0 && status.phase === 'playing' && status.turn === i; }
  const stepsNow = () => (status.steps ? String(status.steps).split(',').map((x) => { const p = /p$/.test(x), [f, t] = x.replace(/p$/, '').split('-').map(Number); return [f, t, p]; }) : []);
  const boardKey = () => status.game + ':' + status.n;
  const pieceAt = (k) => { const c = String(status.board || '')[k] || '.'; return c === '.' ? null : { w: c === c.toUpperCase(), t: c.toLowerCase() }; };
  function sendMove(from, to, promo) {
    buzz(25);
    pend = { game: status.game, n: status.n, at: Date.now() };
    send({ type: 'move', from: from, to: to, promo: promo || '', game: status.game, n: status.n }).then(() => { if (pend && Date.now() - pend.at > 3000) pend = null; });
    sel = -1; promoFor = null; render();
  }
  function tap(k) {
    if (!myTurn()) return;
    if (selFor !== boardKey()) { sel = -1; promoFor = null; }
    const st = stepsNow();
    const go = sel >= 0 && st.find(([f, t]) => f === sel && t === k);
    if (go) {
      if (go[2]) { promoFor = { from: sel, to: k, key: boardKey() }; buzz(12); render(); return; }
      sendMove(sel, k, ''); return;
    }
    promoFor = null;
    const p = pieceAt(k), mine = p && p.w === (meIndex() === 0);
    if (mine) {
      buzz(12);
      sel = st.some(([f]) => f === k) ? k : -1; selFor = boardKey();
      send({ type: 'pick', sq: k, game: status.game, n: status.n });
    } else if (sel >= 0) { sel = -1; send({ type: 'pick', sq: -1, game: status.game, n: status.n }); }
    render();
  }
  // a status from before the move (it crossed the move on its way) does not unlock the board; a newer one, or a refusal, does
  const settle = (s) => { if (!pend) return; const refused = app && s.notices && s.notices[app.clientId];
    if (refused || s.game !== pend.game || s.n !== pend.n || s.phase !== 'playing' || Date.now() - pend.at > 4000) pend = null; };
  const glyph = (t, w) => { const i = document.createElement('i'); i.className = w ? 'pw' : 'pb'; i.textContent = GLYPH[t] + VS; return i; };
  const clockText = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function clocks() {
    const s = status, on = s.clock > 0 && (s.phase === 'playing' || s.phase === 'finished') && Array.isArray(s.clocks);
    const bottom = flip ? 1 : 0;
    [['botClk', bottom], ['topClk', 1 - bottom]].forEach(([id, i]) => {
      const c = el(id); c.classList.toggle('hidden', !on); if (!on) return;
      const run = s.phase === 'playing' && s.turn === i && s.clockEndsAt;
      const ms = run ? s.clockEndsAt - nowMs() : +s.clocks[i] || 0;
      c.textContent = clockText(ms); c.className = 'clk' + (run ? ' run' : '') + (ms < 20000 ? ' low' : '');
    });
  }
  function caps(box, i) {
    const s = status, t = String((s.taken || [])[i] || ''), other = String((s.taken || [])[1 - i] || '');
    const worth = (x) => [...x].reduce((a, c) => a + (WORTH[c] || 0), 0), up = worth(t) - worth(other);
    const order = 'qrbnp';
    box.replaceChildren(...[...t].sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((c) => { const g = glyph(c, i === 1); g.style.fontSize = '20px'; return g; }));
    if (up > 0) { const b = document.createElement('b'); b.textContent = '+' + up; box.append(b); }
  }
  draw = () => {
    const s = status, m = me(), i = meIndex();
    const modes = [s.cpu !== false && ['cpu', LOOK.cpuIcon + ' ' + LOOK.cpuThe], s.friend !== false && ['friend', '🧑‍🤝‍🧑 A friend']].filter(Boolean);
    if (!modes.some(([v]) => v === choice.mode) && modes.length) choice.mode = modes[0][0];
    seg(el('modes'), modes, choice.mode, (v) => { choice.mode = v; });
    const levels = (s.levels || ['easy', 'normal', 'hard']).map((l) => [l, { easy: '😊 Easy', normal: '🙂 Normal', hard: '😈 Hard' }[l] || l]);
    if (!levels.some(([v]) => v === choice.level) && levels.length) choice.level = levels[Math.min(1, levels.length - 1)][0];
    seg(el('levels'), levels, choice.level, (v) => { choice.level = v; });
    seg(el('sides'), [['w', '♔' + VS + ' ' + LOOK.sides[0]], ['b', '♚' + VS + ' ' + LOOK.sides[1]], ['any', '🎲 Either']], choice.side, (v) => { choice.side = v; });
    el('levelBox').classList.toggle('hidden', choice.mode !== 'cpu');
    const busy = s.phase === 'waiting' || s.phase === 'playing';
    el('go').disabled = !app || busy || s.phase === 'unconfigured';
    el('go').textContent = s.phase === 'finished' ? 'Play again' : 'New game';
    el('join').classList.toggle('hidden', !(s.phase === 'waiting' && !m));
    el('go').classList.toggle('hidden', s.phase === 'waiting' && !m);
    el('setup').classList.toggle('hidden', !!m && busy);
    el('quit').classList.toggle('hidden', !(m && s.phase === 'waiting'));
    el('play').classList.toggle('hidden', s.phase === 'idle' || s.phase === 'unconfigured');
    const on = s.phase === 'playing' || s.phase === 'finished';
    flip = on && i === 1;
    const ps = s.players || [], bottom = flip ? 1 : 0;
    const who = (k) => { const p = on ? ps[k] : ps[0] && k === 0 ? ps[0] : null; return (k ? '♚' : '♔') + VS + ' ' + (p ? (p.id === 'cpu' ? LOOK.cpuThe : p.name) + (app && p.id === app.clientId ? ' (you)' : '') : s.phase === 'waiting' ? 'waiting…' : LOOK.sides[k]); };
    [['botWho', bottom], ['topWho', 1 - bottom]].forEach(([id, k]) => { el(id).textContent = who(k); el(id).classList.toggle('turn', s.phase === 'playing' && s.turn === k); });
    caps(el('botCaps'), bottom); caps(el('topCaps'), 1 - bottom);
    clocks();
    // the board
    const mine = myTurn(), st = mine ? stepsNow() : [];
    if (selFor !== boardKey()) { sel = -1; promoFor = null; }
    const from = mine ? sel : s.sel;
    const tg = new Set((mine ? st.filter(([f]) => f === from).map(([, t]) => t) : []));
    const movable = new Set(mine && sel < 0 ? st.map(([f]) => f) : []);
    const last = new Set(Array.isArray(s.last) ? s.last : []);
    cells.forEach((d, n) => {
      const k = sqOf(n), r = k >> 3, c = k & 7, p = pieceAt(k);
      d.className = ((r + c) % 2 ? 'd' : '') + (last.has(k) ? ' last' : '') + (k === s.check && p && p.t === 'k' ? ' chk' : '') + (tg.has(k) ? ' tgt' + (p ? ' occ' : '') : '')
        + (movable.has(k) ? ' can' : '') + (k === from && p ? ' sel' : '');
      const kids = [];
      if (n >= 56) { const f = document.createElement('span'); f.className = 'co f'; f.textContent = 'abcdefgh'[c]; kids.push(f); }
      if (n % 8 === 0) { const f = document.createElement('span'); f.className = 'co r'; f.textContent = String(8 - r); kids.push(f); }
      if (p) kids.push(glyph(p.t, p.w));
      const key = (p ? (p.w ? 'w' : 'b') + p.t : '') + '|' + n;
      if (d.dataset.k !== key) { d.dataset.k = key; d.replaceChildren(...kids); }
      d.setAttribute('aria-label', sqName(k) + (p ? ', ' + (p.w ? 'white ' : 'black ') + NAMES[p.t] : ''));
    });
    el('board').classList.toggle('can', mine);
    // promotion, a draw offer, the buttons
    const promoOn = mine && promoFor && promoFor.key === boardKey();
    el('promoBox').classList.toggle('hidden', !promoOn);
    if (promoOn) el('promo').replaceChildren(...['q', 'r', 'b', 'n'].map((t) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = GLYPH[t] + VS; b.setAttribute('aria-label', NAMES[t]);
      b.addEventListener('click', () => sendMove(promoFor.from, promoFor.to, t)); return b;
    }).concat((() => { const b = document.createElement('button'); b.type = 'button'; b.className = 'no'; b.textContent = '✖'; b.setAttribute('aria-label', 'Cancel');
      b.addEventListener('click', () => { promoFor = null; render(); }); return b; })()));
    const playing = s.phase === 'playing' && i >= 0;
    const asked = playing && s.drawOffer === 1 - i;
    el('drawBox').classList.toggle('hidden', !asked);
    if (asked) el('drawText').textContent = ((ps[1 - i] || {}).name || 'The other player') + ' offers a draw.';
    el('acts').classList.toggle('hidden', !playing);
    el('offer').disabled = s.drawOffer === i;
    el('offer').textContent = s.drawOffer === i ? '🤝 Draw offered' : '🤝 Offer a draw';
    if (resignArm && Date.now() - resignArm > 3000) resignArm = 0;
    el('resign').textContent = resignArm ? 'Tap again to resign' : '🏳️ Resign';
    // the moves written down
    const mv = Array.isArray(s.moves) ? s.moves : [], box = el('moves'), was = box.dataset.n;
    if (was !== String(mv.length) + ':' + s.game) {
      box.dataset.n = String(mv.length) + ':' + s.game;
      const out = [];
      for (let k = 0; k < mv.length; k += 2) {
        const no = document.createElement('span'); no.className = 'no'; no.textContent = (k / 2 + 1) + '.';
        const a = document.createElement('span'); a.textContent = String(mv[k]);
        const b = document.createElement('span'); b.textContent = mv[k + 1] !== undefined ? String(mv[k + 1]) : '';
        out.push(no, a, b);
      }
      box.replaceChildren(...out); box.scrollTop = box.scrollHeight;
    }
    el('rules').textContent = s.phase === 'playing' || s.phase === 'finished' ? (s.clock > 0 ? s.clock + ' minutes each' : 'A time limit for each move') + (s.mode === 'cpu' && s.level ? ' · ' + LOOK.cpuThe + ': ' + s.level : '') : '';
    let t = s.message || '';
    if (s.phase === 'playing' && m) {
      const chk = s.check >= 0 ? 'Check! ' : '';
      t = mine ? chk + (promoOn ? 'Pick what your pawn becomes.' : sel >= 0 ? 'Now tap where it goes.' : 'Your turn! Tap one of your pieces.')
        : (ps[s.turn] || {}).id === 'cpu' ? LOOK.cpuThe + ' is thinking…' : 'Waiting for ' + ((ps[s.turn] || {}).name || 'the other player') + '…';
    }
    if (s.phase === 'finished' && m) t = s.winner === 3 ? '🤝 ' + s.message : s.winner === i + 1 ? LOOK.youWin + ' ' + (s.reason || '') : '😅 ' + s.message;
    if (s.phase === 'waiting' && m) t = 'Waiting for a friend: ask them to open this page and tap Join.';
    say(t);
  };
  tickGame = () => {
    clocks();
    return status.phase === 'playing' && !(status.clock > 0) && status.turnEndsAt && ((status.players || [])[status.turn] || {}).id !== 'cpu' ? secsLeft(status.turnEndsAt) + ' s left for this move'
      : status.phase === 'waiting' && status.waitEndsAt ? 'The game is open for ' + secsLeft(status.waitEndsAt) + ' s' : '';
  };
  let cheered = 0, turnSeen = '';
  onStatus = (o, s) => {
    settle(s); const i = meIndex();
    if (s.phase === 'finished' && i >= 0 && s.winner === i + 1 && cheered !== s.game) { cheered = s.game; buzz([120, 80, 120, 80, 300]); }
    const k = s.game + ':' + s.n; if (s.phase === 'playing' && i >= 0 && s.turn === i && turnSeen !== k) { turnSeen = k; buzz(s.check >= 0 ? [60, 60, 60] : 60); }
  };
  el('go').addEventListener('click', () => { el('go').disabled = true; buzz(15); send({ type: 'new', mode: choice.mode, level: choice.level, side: choice.side, name: myName() }); say('Starting…'); setTimeout(render, 1500); });
  el('join').addEventListener('click', () => { buzz(15); send({ type: 'join', name: myName() }); say('Joining…'); });
  el('quit').addEventListener('click', () => send({ type: 'quit' }));
  el('offer').addEventListener('click', () => { buzz(15); send({ type: 'draw', act: 'offer', game: status.game }); });
  el('drawYes').addEventListener('click', () => { buzz(15); send({ type: 'draw', act: 'accept', game: status.game }); });
  el('drawNo').addEventListener('click', () => { send({ type: 'draw', act: 'decline', game: status.game }); });
  el('resign').addEventListener('click', () => {
    if (!resignArm) { resignArm = Date.now(); buzz(15); render(); setTimeout(render, 3100); return; }
    resignArm = 0; buzz(40); send({ type: 'resign', game: status.game }); render();
  });
