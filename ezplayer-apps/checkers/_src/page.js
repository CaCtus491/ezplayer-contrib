  //@include theme.mjs
  const LOOK = { colors: THEME.colors || ['ff2a2a', 'f4f4f4', '0b5a1e', '4a0c0c'], cpuThe: THEME.cpuThe || 'The computer', cpuIcon: THEME.cpuIcon || '🤖',
    youWin: THEME.youWin || '🎉 You win! Watch the lights!' };
  document.documentElement.style.setProperty('--km', JSON.stringify(THEME.kingMark || '♛'));
  document.documentElement.style.setProperty('--kc', '#' + (THEME.kingColour || 'ffc81e'));
  const choice = { mode: 'cpu', level: 'normal', rules: '' };   // rules: '' until picked here (then the settings' rules)
  const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
  // the board: 8 x 8, or 10 x 10 for the international 10 x 10 game (the status's board has 64 or 100 squares)
  let N = 8, squares = [];
  const darkSq = (k) => (Math.floor(k / N) + (k % N)) % 2 === 1;
  function makeBoard(n) {
    N = n;
    squares = [...Array(n * n)].map((_, k) => {
      const d = document.createElement('div'); if (darkSq(k)) d.className = 'd';
      d.addEventListener('click', () => tap(k)); return d;
    });
    el('board').replaceChildren(...squares);
    el('board').classList.toggle('n10', n === 10);
  }
  makeBoard(8);
  const RULES = { intl: '8×8 International', simple: '8×8 Simple', intl10: '10×10 International' };
  let sel = -1, selFor = '';   // the piece picked on this phone, for the board it was picked on
  let pend = null;   // a move sent and not yet confirmed: { game, n, at }; the board stays locked until the app answers
  function myTurn() { const i = meIndex(); return !pend && i >= 0 && status.phase === 'playing' && status.turn === i; }
  const stepsNow = () => (status.steps ? String(status.steps).split(',').map((x) => x.split('-').map(Number)) : []);
  const boardKey = () => status.game + ':' + status.n;
  function tap(k) {
    if (!myTurn()) return;
    if (selFor !== boardKey()) sel = -1;
    const st = stepsNow();
    const from = status.part ? status.sel : sel;
    if (from >= 0 && st.some(([f, t]) => f === from && t === k)) {
      buzz(25);
      pend = { game: status.game, n: status.n, at: Date.now() };
      send({ type: 'move', from: from, to: k, game: status.game, n: status.n }).then(() => { if (pend && Date.now() - pend.at > 3000) pend = null; });
      sel = -1; render(); return;
    }
    if (status.part) return;   // in the middle of a capture: only the next jump
    const b = status.board || '', v = +b[k], mine = v && ((v & 1 ? 1 : 2) === meIndex() + 1);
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
  draw = () => {
    const s = status, m = me(), i = meIndex();
    const c = s.colors || LOOK.colors;
    const root = document.documentElement.style;
    root.setProperty('--c1', '#' + c[0]); root.setProperty('--c2', '#' + c[1]); root.setProperty('--sd', '#' + c[2]); root.setProperty('--sl', '#' + c[3]);
    const modes = [s.cpu !== false && ['cpu', LOOK.cpuIcon + ' ' + LOOK.cpuThe], s.friend !== false && ['friend', '🧑‍🤝‍🧑 A friend']].filter(Boolean);
    if (!modes.some(([v]) => v === choice.mode) && modes.length) choice.mode = modes[0][0];
    seg(el('modes'), modes, choice.mode, (v) => { choice.mode = v; });
    const levels = (s.levels || ['easy', 'normal', 'hard']).map((l) => [l, { easy: '😊 Easy', normal: '🙂 Normal', hard: '😈 Hard' }[l] || l]);
    if (!levels.some(([v]) => v === choice.level) && levels.length) choice.level = levels[Math.min(1, levels.length - 1)][0];
    seg(el('levels'), levels, choice.level, (v) => { choice.level = v; });
    el('levelBox').classList.toggle('hidden', choice.mode !== 'cpu');
    el('rulesBox').classList.toggle('hidden', !s.pickRules);
    if (s.pickRules) seg(el('rulesSeg'), Object.entries(RULES), choice.rules || (RULES[s.rules] ? s.rules : 'intl'), (v) => { choice.rules = v; });
    const busy = s.phase === 'waiting' || s.phase === 'playing';
    el('go').disabled = !app || busy || s.phase === 'unconfigured';
    el('go').textContent = s.phase === 'finished' ? 'Play again' : 'New game';
    el('join').classList.toggle('hidden', !(s.phase === 'waiting' && !m));
    el('go').classList.toggle('hidden', s.phase === 'waiting' && !m);
    el('setup').classList.toggle('hidden', !!m && busy);
    el('quit').classList.toggle('hidden', !(m && busy));
    el('play').classList.toggle('hidden', s.phase === 'idle' || s.phase === 'unconfigured');
    const ps = s.players || [];
    el('players').replaceChildren(...[0, 1].map((k) => {
      const p = ps[k], sp = document.createElement('span');
      sp.textContent = '● ' + (p ? p.name + (app && p.id === app.clientId ? ' (you)' : '') : k === 1 && s.phase === 'waiting' ? 'waiting…' : '—');
      sp.style.color = 'var(--c' + (k + 1) + ')'; if (s.phase === 'playing' && s.turn === k) sp.className = 'turn'; return sp;
    }));
    const b = s.board || '', mine = myTurn(), st = mine ? stepsNow() : [];
    const n = b.length === 100 ? 10 : 8; if (n !== N) { makeBoard(n); sel = -1; }
    if (selFor !== boardKey()) sel = -1;
    const from = s.part ? s.sel : mine ? sel : s.sel;
    const tg = new Set(st.filter(([f]) => f === from).map(([, t]) => t));
    const movable = new Set(!s.part && sel < 0 ? st.map(([f]) => f) : []);
    const last = new Set(Array.isArray(s.last) ? s.last : []), caps = new Set(Array.isArray(s.caps) ? s.caps : []);
    squares.forEach((d, k) => {
      const v = +b[k] || 0, dark = darkSq(k);
      d.className = (dark ? 'd' : '') + (last.has(k) ? ' last' : '') + (tg.has(k) ? ' tgt' : '') + (movable.has(k) ? ' can' : '');
      if (!v) { if (d.firstChild) d.replaceChildren(); return; }
      const p = d.firstChild || d.appendChild(document.createElement('i'));
      p.className = ((v & 1) ? 'p1' : 'p2') + (v > 2 ? ' k' : '') + (k === from ? ' sel' : '') + (caps.has(k) ? ' cap' : '');
    });
    el('board').classList.toggle('can', mine);
    el('rules').textContent = (s.rules === 'simple' ? 'Simple / English rules' : s.rules === 'intl10' ? 'International rules, 10 × 10' : 'International / Portuguese rules')
      + ' · capturing is a must' + (s.rules === 'intl10' ? ', take the most pieces' : '')
      + (s.phase === 'playing' && s.quiet ? ' · ' + s.quiet + ' of ' + s.drawMoves + (s.rules === 'intl10' ? ' king moves without a capture or a man moved' : ' moves without a capture') : '');
    let t = s.message || '';
    if (s.phase === 'playing' && m) t = mine ? (s.part ? 'Keep jumping! Tap where it lands next.' : sel >= 0 ? 'Now tap where it goes.' : 'Your turn! Tap one of your pieces.')
      : (ps[s.turn] || {}).id === 'cpu' ? LOOK.cpuThe + ' is thinking…' : 'Waiting for ' + ((ps[s.turn] || {}).name || 'the other player') + '…';
    if (s.phase === 'finished' && m) t = s.winner === 3 ? '🤝 ' + s.message : s.winner === i + 1 ? LOOK.youWin : '😅 ' + s.message;
    if (s.phase === 'waiting' && m) t = 'Waiting for a friend: ask them to open this page and tap Join.';
    say(t);
  };
  tickGame = () => status.phase === 'playing' && status.turnEndsAt && ((status.players || [])[status.turn] || {}).id !== 'cpu' ? secsLeft(status.turnEndsAt) + ' s left for this move'
    : status.phase === 'waiting' && status.waitEndsAt ? 'The game is open for ' + secsLeft(status.waitEndsAt) + ' s' : '';
  let cheered = 0, turnSeen = '';
  onStatus = (o, s) => {
    settle(s); const i = meIndex();
    if (s.phase === 'finished' && i >= 0 && s.winner === i + 1 && cheered !== s.game) { cheered = s.game; buzz([120, 80, 120, 80, 300]); }
    const k = s.game + ':' + s.turn; if (s.phase === 'playing' && i >= 0 && s.turn === i && turnSeen !== k) { turnSeen = k; buzz(60); }
  };
  el('go').addEventListener('click', () => { el('go').disabled = true; buzz(15); send({ type: 'new', mode: choice.mode, level: choice.level, rules: choice.rules || status.rules, name: myName() }); say('Starting…'); setTimeout(render, 1500); });
  el('join').addEventListener('click', () => { buzz(15); send({ type: 'join', name: myName() }); say('Joining…'); });
  el('quit').addEventListener('click', () => send({ type: 'quit' }));
