  //@include theme.mjs
  //@include fleet.mjs
  const choice = { mode: 'cpu', level: 'normal' };
  const cssVar = (k, v) => document.documentElement.style.setProperty(k, v);
  // a theme pack's words and colours (empty for Christmas: the page's own)
  if (THEME.frame) cssVar('--frame', '#' + THEME.frame);
  if (THEME.ship) cssVar('--ship', '#' + THEME.ship);
  if (THEME.fleetLabel) el('fleetLabel').textContent = THEME.fleetLabel;
  const FLAG = THEME.flag ?? '⚓';
  // a sea of n x n squares in a box, rebuilt when the size changes; tap(i) on a square
  function makeSea(box, tap) {
    let cells = [];
    return (n) => {
      if (cells.length !== n * n) {
        box.style.setProperty('--n', n);
        cells = [...Array(n * n)].map((_, i) => { const d = document.createElement('div'); d.addEventListener('click', () => tap(i)); return d; });
        box.replaceChildren(...cells);
      }
      return cells;
    };
  }
  const buzz = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
  const owners = (n, lens, fleet) => { const o = Array(n * n).fill(-1); (fleet || []).forEach(([r, c, v], k) => (shipCells(n, lens[k], r, c, v) || []).forEach((i) => { o[i] = k; })); return o; };

  // ---- placing the fleet on this phone (it never leaves the phone except with "new" or "join", and the app keeps it secret)
  let placed = null, sel = -1;   // { n, key, touch, fleet }
  const rulesNow = () => ({ n: status.size || 10, lens: status.fleet || [5, 4, 3, 3, 2], touch: !!status.touch });
  function ensureFleet() {
    const R = rulesNow(), key = R.lens.join(',');
    if (!placed || placed.n !== R.n || placed.key !== key || !checkFleet(R.n, R.lens, placed.fleet, R.touch)) {
      placed = { n: R.n, key, fleet: randomFleet(R.n, R.lens, R.touch) }; sel = -1;
    }
    return R;
  }
  function tryFleet(f) { const R = rulesNow(); if (checkFleet(R.n, R.lens, f, R.touch)) { placed.fleet = f; return true; } return false; }
  function tapPlace(i) {
    const R = ensureFleet(), r = Math.floor(i / R.n), c = i % R.n, k = owners(R.n, R.lens, placed.fleet)[i];
    let bad = '';
    if (k >= 0 && k === sel) {   // turn the picked ship around its first square, or around the square tapped
      const [r0, c0, v] = placed.fleet[k], f = placed.fleet.map((x) => x.slice());
      f[k] = [r0, c0, 1 - v];
      if (!tryFleet(f)) { f[k] = [r, c, 1 - v]; if (!tryFleet(f)) bad = 'No room to turn it here.'; }
    } else if (k >= 0) sel = k;
    else if (sel >= 0) {
      const f = placed.fleet.map((x) => x.slice()), v = f[sel][2];
      f[sel] = [r, c, v];
      if (!tryFleet(f)) { f[sel] = [r, c, 1 - v]; if (!tryFleet(f)) bad = R.touch ? 'It does not fit there.' : 'It does not fit there (ships need water between them).'; }
    } else bad = 'Tap a ship first.';
    if (bad) { el('note').textContent = bad; lastNoteAt = Date.now(); buzz(60); } else buzz(15);
    render();
  }
  el('shuffle').addEventListener('click', () => { const R = rulesNow(); placed = { n: R.n, key: R.lens.join(','), fleet: randomFleet(R.n, R.lens, R.touch) }; sel = -1; buzz(20); render(); });

  // the fleet of the game this phone is in: kept on the phone (so a reload still shows it), tied to the game's number
  let sent = null, mine = null;
  try { mine = JSON.parse(localStorage.getItem('sbFleet') || 'null'); } catch (e) { mine = null; }
  function myFleet() {
    const s = status;
    if (meIndex() < 0) return null;
    if (sent && Date.now() - sent.at < 20000 && (!mine || mine.game !== s.game || mine.client !== app.clientId)) {
      mine = { game: s.game, client: app.clientId, n: sent.n, fleet: sent.fleet };
      try { localStorage.setItem('sbFleet', JSON.stringify(mine)); } catch (e) {}
    }
    return mine && mine.game === s.game && mine.client === app.clientId && mine.n === s.size ? mine.fleet : null;
  }

  const fleetSea = makeSea(el('fleetSea'), tapPlace), targetSea = makeSea(el('targetSea'), (i) => shoot(i)), ownSea = makeSea(el('ownSea'), () => {});
  let pend = null;   // a shot sent and not yet answered: { game, n, at }; the sea stays locked until the app answers
  function myTurn() { const i = meIndex(); return !pend && i >= 0 && status.phase === 'playing' && status.turn === i; }
  function shoot(i) {
    const m = meIndex();
    if (!myTurn() || ((status.shots || [])[1 - m] || '')[i] !== '0') return;
    pend = { game: status.game, n: status.n, at: Date.now() };
    buzz(25);
    send({ type: 'shoot', i, game: status.game, n: status.n }).then(() => { if (pend && Date.now() - pend.at > 3000) pend = null; });
    render();
  }
  const settle = (s) => { if (!pend) return; const refused = app && s.notices && s.notices[app.clientId];
    if (refused || s.game !== pend.game || s.n !== pend.n || s.phase !== 'playing' || Date.now() - pend.at > 4000) pend = null; };
  const CLS = { 1: 'miss', 2: 'hit', 3: 'sunk', 4: 'clear' };
  function paintShots(cells, shots, last, seaNo, ships) {
    cells.forEach((d, i) => {
      const v = shots[i] || '0';
      d.className = (CLS[v] || (ships && ships[i] >= 0 ? 'ship' : '')) + (last && last.sea === seaNo && last.i === i ? ' last' : '');
    });
  }
  function afloat(lens, sunk) { const left = lens.slice(); (sunk || []).forEach((l) => { const k = left.indexOf(l); if (k >= 0) left.splice(k, 1); }); return left; }
  const dots = (lens) => lens.map((l) => '▮'.repeat(l)).join(' ');

  draw = () => {
    const s = status, m = me(), i = meIndex();
    const c = s.colors || (THEME.colors ? ['color1', 'color2', 'colorSea', 'colorMiss', 'colorHit', 'colorSunk'].map((k) => THEME.colors[k]) : ['ff2a2a', '2bd36b', '0050c8', 'ffffff', 'ff3000', 'ffaa00']);
    ['--c1', '--c2', '--sea', '--miss', '--hit', '--sunk'].forEach((k, j) => cssVar(k, '#' + (c[j] || '888888')));
    const modes = [s.cpu !== false && ['cpu', '🤖 The computer'], s.friend !== false && ['friend', '🧑‍🤝‍🧑 A friend']].filter(Boolean);
    if (!modes.some(([v]) => v === choice.mode) && modes.length) choice.mode = modes[0][0];
    seg(el('modes'), modes, choice.mode, (v) => { choice.mode = v; });
    const levels = (s.levels || ['easy', 'normal', 'hard']).map((l) => [l, { easy: '😊 Easy', normal: '🙂 Normal', hard: '😈 Hard' }[l] || l]);
    if (!levels.some(([v]) => v === choice.level) && levels.length) choice.level = levels[Math.min(1, levels.length - 1)][0];
    seg(el('levels'), levels, choice.level, (v) => { choice.level = v; });
    el('levelBox').classList.toggle('hidden', choice.mode !== 'cpu');
    const busy = s.phase === 'waiting' || s.phase === 'playing';
    el('go').disabled = !app || busy || s.phase === 'unconfigured';
    el('go').textContent = s.phase === 'finished' ? 'Play again' : 'New game';
    el('join').classList.toggle('hidden', !(s.phase === 'waiting' && !m));
    el('go').classList.toggle('hidden', s.phase === 'waiting' && !m);
    el('setup').classList.toggle('hidden', !!m && busy);
    el('quit').classList.toggle('hidden', !(m && busy));
    el('play').classList.toggle('hidden', s.phase === 'idle' || s.phase === 'unconfigured');
    // the fleet being placed
    const R = ensureFleet(), fo = owners(R.n, R.lens, placed.fleet);
    fleetSea(R.n).forEach((d, k) => { d.className = fo[k] === sel && sel >= 0 ? 'sel' : fo[k] >= 0 ? 'ship' : ''; });
    el('fleetInfo').textContent = 'Ships of ' + R.lens.join(', ') + ' squares on a ' + R.n + ' x ' + R.n + ' sea' + (R.touch ? ' (they may touch)' : '') + (s.extra ? ' · another shot after a hit' : '');
    // the game
    const ps = s.players || [];
    el('players').replaceChildren(...[0, 1].map((k) => {
      const p = ps[k], sp = document.createElement('span');
      sp.textContent = FLAG + ' ' + (p ? p.name + (app && p.id === app.clientId ? ' (you)' : '') : k === 1 && s.phase === 'waiting' ? 'waiting…' : '—');
      sp.style.color = 'var(--c' + (k + 1) + ')'; if (s.phase === 'playing' && s.turn === k) sp.className = 'turn'; return sp;
    }));
    const n = s.size || 10, shots = s.shots || [], lens = s.fleet || [];
    const empty = '0'.repeat(n * n), mineT = myTurn();
    if (i >= 0) {   // a player: the enemy sea to shoot at, and their own sea with its ships and the shots on it
      const f = myFleet();
      paintShots(targetSea(n), shots[1 - i] || empty, s.last, 1 - i, null);
      paintShots(ownSea(n), shots[i] || empty, s.last, i, f ? owners(n, lens, f) : null);
      el('targetLabel').textContent = mineT ? '🎯 Enemy sea: tap a square to fire!' : 'Enemy sea';
      el('ownLabel').textContent = f ? 'Your sea' : 'Your sea (your ships are kept on the phone that started the game)';
      el('afloat').textContent = lens.length ? 'Enemy ships afloat: ' + (dots(afloat(lens, (s.sunk || [])[1 - i])) || 'none') : '';
    } else {        // watching: what each player has found on the other's sea, no ships
      paintShots(targetSea(n), shots[1] || empty, s.last, 1, null);
      paintShots(ownSea(n), shots[0] || empty, s.last, 0, null);
      el('targetLabel').textContent = ((ps[0] || {}).name || 'Player 1') + "'s shots";
      el('ownLabel').textContent = ((ps[1] || {}).name || 'Player 2') + "'s shots";
      el('afloat').textContent = '';
    }
    el('targetSea').classList.toggle('can', mineT);
    let t = s.message || '';
    if (s.phase === 'playing' && m) t = mineT ? 'Your turn! Tap a square of the enemy sea.' : (ps[s.turn] || {}).id === 'cpu' ? 'The computer is aiming…' : pend ? 'Firing…' : 'Waiting for ' + ((ps[s.turn] || {}).name || 'the other player') + '…';
    if (s.phase === 'finished' && m) t = !s.winner ? s.message : s.winner === i + 1 ? '🎉 You sank the whole fleet!' + (THEME.greeting ? ' ' + THEME.greeting : '') + ' Watch the lights!' : '😅 ' + s.message;
    if (s.phase === 'waiting' && m) t = 'Waiting for a friend: ask them to open this page, place their fleet and tap Join.';
    say(t);
  };
  tickGame = () => status.phase === 'playing' && status.turnEndsAt ? secsLeft(status.turnEndsAt) + ' s left for this shot'
    : status.phase === 'waiting' && status.waitEndsAt ? 'The game is open for ' + secsLeft(status.waitEndsAt) + ' s' : '';
  let cheered = 0, lastSeen = '';
  onStatus = (o, s) => {
    settle(s);
    const i = meIndex(), k = s.last ? s.game + ':' + s.n : '';
    if (k && k !== lastSeen && i >= 0 && s.last.r !== 'miss') buzz(s.last.sea === i ? [200, 60, 200] : [40, 40, 90]);   // hit (or being hit)
    lastSeen = k;
    if (s.phase === 'finished' && i >= 0 && s.winner === i + 1 && cheered !== s.game) { cheered = s.game; buzz([120, 80, 120, 80, 300]); }
  };
  el('go').addEventListener('click', () => {
    const R = ensureFleet(); el('go').disabled = true; sent = { fleet: placed.fleet, n: R.n, at: Date.now() };
    send({ type: 'new', mode: choice.mode, level: choice.level, name: myName(), fleet: placed.fleet }); say(THEME.sail ?? 'Setting sail…'); setTimeout(render, 1500);
  });
  el('join').addEventListener('click', () => {
    const R = ensureFleet(); sent = { fleet: placed.fleet, n: R.n, at: Date.now() };
    send({ type: 'join', name: myName(), fleet: placed.fleet }); say('Joining…');
  });
  el('quit').addEventListener('click', () => send({ type: 'quit' }));
