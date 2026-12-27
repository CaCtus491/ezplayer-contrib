  // The visitors' page of the card games (the same in sueca, briscola and hearts; the status says which game): open a table
  // or take a seat, your hand (sealed in the status with this phone's own key, cards.mjs), the trick and the score.
  //@include cards.mjs
  let KEY = '';
  try { KEY = localStorage.getItem('cardKey') || ''; } catch (e) {}
  if (!/^[A-Za-z0-9]{16,40}$/.test(KEY)) {
    const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', b = new Uint8Array(20);
    try { crypto.getRandomValues(b); } catch (e) { for (let i = 0; i < b.length; i++) b[i] = Math.floor(Math.random() * 256); }
    KEY = [...b].map((x) => A[x % A.length]).join('');
    try { localStorage.setItem('cardKey', KEY); } catch (e) {}
  }
  const choice = { players: 4 };
  let pend = null, picks = [], cheered = 0, buzzed = '';
  const RULES = {
    sueca: 'Four players in two pairs: your partner sits opposite you. 40 cards, 10 each. The trump is the dealer\'s last card, shown to everyone. You must follow suit if you can; otherwise play any card (a trump takes the trick). The highest trump wins the trick, or the highest card of the suit led: A, 7, K, J, Q, 6, 5, 4, 3, 2. Points: A 11, 7 10, K 4, J 3, Q 2 (120 in all). More than 60 wins the hand: one game; 91 or more two games; all 120 four. The first pair to the games set wins.',
    briscola: 'Two players, or four in two pairs (partners opposite). 40 cards; 3 in your hand (9 in 9-card Briscola), and after each trick everyone draws one from the stock, the winner first. The card turned up under the stock is the trump; it is drawn last. While the stock lasts you may play any card; once it is empty you must follow suit. The highest trump wins the trick, or the highest card of the suit led: A, 7, K, J, Q, 6 … 2. Points: A 11, 7 10, K 4, J 3, Q 2 (120 in all). More than 60 wins the hand: one game; 91 or more two; all 120 four.',
    hearts: 'Four players, each for themselves. 13 cards each. First pass 3 cards (left, right, across, then no passing). The 2 of clubs leads the first trick. Follow suit if you can. No hearts or queen of spades on the first trick, and no leading hearts until a heart has been played. Each heart you take is 1 point, the queen of spades 13. Take all 26 and you shoot the moon: 0 for you, 26 for everyone else. When someone reaches the limit, the lowest score wins.',
  };
  const four = () => status.four !== false;
  const colClass = (c) => { const s = suitOf(c); return s === 1 ? 'red' : s === 3 ? (four() ? 'blue' : 'red') : s === 2 ? (four() ? 'green' : '') : ''; };
  function cardEl(c, mini) {
    const d = document.createElement(mini === 'button' ? 'button' : 'div');
    if (mini === 'button') d.type = 'button';
    d.className = 'card ' + colClass(c) + (mini === true ? ' mini' : '');
    const r = document.createElement('div'); r.textContent = RANK_CH[rankOf(c)];
    const s = document.createElement('div'); s.className = 's'; s.textContent = SUIT_CH[suitOf(c)];
    d.append(r, s); d.setAttribute('aria-label', RANK_CH[rankOf(c)] + ' of ' + SUIT_NAME[suitOf(c)]);
    return d;
  }
  const emptyCard = (mini) => { const d = document.createElement('div'); d.className = 'card empty' + (mini ? ' mini' : ''); return d; };
  const slotOf = (seat) => { const n = status.n || 4; return n === 2 ? seat : status.kind === 'hearts' ? [0, 3, 2, 1][seat] : seat; };
  function myHand() {
    const i = meIndex2();
    if (i < 0 || !status.hands || !status.hands[i]) return [];
    return dec(unseal(status.hands[i], KEY, status.nonce));
  }
  const meIndex2 = () => (app ? (status.seats || []).findIndex((p) => p && !p.cpu && p.id === app.clientId) : -1);
  function canPlay(c) {
    const s = status, i = meIndex2();
    if (pend || i < 0 || s.phase !== 'playing' || s.turn !== i) return false;
    const H = { game: s.kind, n: s.n, hands: { [i]: myHand() }, trick: (s.trick || []).map(([a, b]) => ({ s: a, c: b })), tricks: s.tricks, broken: s.broken, stock: Array(s.stock || 0), turn: s.turn, done: false };
    return legal(H, i).includes(c);
  }
  function playCard(c) {
    if (!canPlay(c)) return;
    pend = { game: status.game, n: status.moves, at: Date.now() };
    send({ type: 'play', card: c, game: status.game, n: status.moves }).then(() => { if (pend && Date.now() - pend.at > 3000) pend = null; });
    render();
  }
  const settle = (s) => { if (!pend) return; const refused = app && s.notices && s.notices[app.clientId];
    if (refused || s.game !== pend.game || s.moves !== pend.n || s.phase !== 'playing' || Date.now() - pend.at > 4000) pend = null; };
  const sideName = (side) => {
    const s = status, seats = (s.seats || []).map((p, i) => [p, i]).filter(([p, i]) => p && (s.kind === 'hearts' ? i === side : s.n === 4 ? i % 2 === side : i === side));
    const people = seats.filter(([p]) => !p.cpu).map(([p]) => p.name);
    return people.length ? people.join(' & ') : seats.length > 1 ? 'The computers' : 'The computer';
  };
  draw = () => {
    const s = status, i = meIndex2(), seated = i >= 0, ph = s.phase, kind = s.kind || 'sueca';
    el('rules').textContent = RULES[kind] || '';
    const cols = s.cols || ['ff3b3b', '2bb7ff', 'ffd23f', '39d353'];
    const sideCol = (seat) => '#' + cols[(kind === 'hearts' ? seat : s.n === 4 ? seat % 2 : seat) % cols.length];
    // setup: open a table (briscola: 2 or 4 players), the seats, take one, start
    const counts = Array.isArray(s.players) && s.players.length && s.players.every((p) => typeof p === 'number') ? s.players : [4];   // before the first status: the page's own { players: [] }
    const opts = counts.map((p) => [p, p === 2 ? '👤👤 2 players' : kind === 'hearts' ? '4 players' : '👥👥 4 (pairs)']);
    if (!opts.some(([v]) => v === choice.players)) choice.players = opts[opts.length - 1][0];
    seg(el('playerSeg'), opts, choice.players, (v) => { choice.players = v; });
    el('playersBox').classList.toggle('hidden', opts.length < 2 || !['idle', 'finished', 'unconfigured'].includes(ph));
    const busy = ['waiting', 'passing', 'playing', 'scored'].includes(ph);
    el('open').classList.toggle('hidden', busy);
    el('open').disabled = !app || ph === 'unconfigured';
    el('open').textContent = ph === 'finished' ? '🃏 Open a new table' : '🃏 Open a table';
    const seats = s.seats || [];
    el('seats').classList.toggle('hidden', !busy);
    el('seats').replaceChildren(...seats.map((p, k) => {
      const d = document.createElement('div');
      d.textContent = p ? (p.cpu ? '🤖 ' : '🙂 ') + p.name + (k === i ? ' (you)' : '') : 'Free seat';
      d.className = (p ? '' : 'free') + (k === i ? ' me' : '') + (s.turn === k ? ' turn' : '');
      if (p) d.style.color = sideCol(k);
      return d;
    }));
    const freeSeat = seats.some((p) => !p), cpuSeat = seats.some((p) => p && p.cpu);
    el('sit').classList.toggle('hidden', seated || !(ph === 'waiting' ? freeSeat : busy && cpuSeat));
    el('sit').textContent = ph === 'waiting' ? '🪑 Take a seat' : '🪑 Take a computer\'s seat';
    el('start').classList.toggle('hidden', !(seated && ph === 'waiting'));
    el('setup').classList.toggle('hidden', seated && ph !== 'waiting');
    el('leave').classList.toggle('hidden', !(seated && busy));
    el('namePanel').classList.toggle('hidden', seated && busy);
    // the table: the trump, the score, the trick (your place at the bottom)
    const onTable = ['passing', 'playing', 'scored'].includes(ph);
    el('tableP').classList.toggle('hidden', !onTable);
    if (onTable) {
      const tb = el('trumpBox');
      tb.replaceChildren();
      if (s.trump >= 0) {
        const l = document.createElement('div'); l.className = 'small'; l.textContent = 'Trump' + (s.stock ? ' · ' + s.stock + ' in the stock' : '');
        const c = s.trumpCard >= 0 ? cardEl(s.trumpCard, true) : Object.assign(document.createElement('div'), { className: 'card mini ' + colClass(s.trump * 13), textContent: SUIT_CH[s.trump] });
        tb.append(l, c);
      } else if (kind === 'hearts') tb.textContent = s.broken ? '♥ Hearts are broken' : '♥ Hearts not broken yet';
      const sc = el('score'); sc.replaceChildren();
      const goal = kind === 'hearts' ? 'to ' + s.goal : 'to ' + s.goal + ' game' + (s.goal === 1 ? '' : 's');
      (s.score || []).forEach((v, k) => { const sp = document.createElement('span'); sp.textContent = (k ? ' · ' : '') + (kind === 'hearts' ? ((seats[k] || {}).name || '?') + ' ' : '') + v; sp.style.color = '#' + cols[k % cols.length]; sc.append(sp); });
      const g = document.createElement('div'); g.className = 'small'; g.textContent = goal + (kind !== 'hearts' && s.pts ? ' · this hand ' + s.pts.join(' – ') : ''); sc.append(g);
      const view = i >= 0 ? i : 0, n = s.n || 4, grid = [[3, 2], [2, 3], [1, 2], [2, 1]];
      const cells = [];
      const won = s.won;
      for (let k = 0; k < n; k++) {
        const seat = (view + k) % n, slot = n === 2 ? (k === 0 ? 0 : 2) : (kind === 'hearts' ? [0, 3, 2, 1][k] : k);
        const d = document.createElement('div'); d.className = 'slot' + (s.turn === seat ? ' turn' : '');
        d.style.gridRow = grid[slot][0]; d.style.gridColumn = grid[slot][1];
        const t = (s.trick || []).find(([a]) => a === seat);
        const c = t ? cardEl(t[1]) : emptyCard();
        if (t && won === seat) c.classList.add('won');
        const nm = document.createElement('span'); const p = seats[seat];
        nm.textContent = (p ? p.name : '?') + (seat === i ? ' (you)' : ''); nm.style.color = sideCol(seat);
        if (slot === 2) d.append(nm, c); else d.append(c, nm);
        cells.push(d);
      }
      el('trick').replaceChildren(...cells);
      const lt = s.last;
      el('lastTrick').textContent = lt && ph === 'playing' && !(s.trick || []).length ? 'Last trick: ' + lt.t.map(([a, b]) => cardName(b)).join(' ') + ' → ' + ((seats[lt.w] || {}).name || '?') : '';
    }
    // your hand
    const hand = myHand();
    el('handP').classList.toggle('hidden', !(seated && onTable && hand.length));
    const passing = ph === 'passing' && seated && !(s.passed || [])[i];
    if (!passing) picks = [];
    const mine = s.phase === 'playing' && s.turn === i && !pend;
    el('hand').classList.toggle('mine', mine);
    el('handTitle').textContent = passing ? 'Pick 3 cards to pass ' + ['', 'to the left', 'to the right', 'across'][s.pass] : mine ? 'Your turn: tap a card' : 'Your cards';
    el('hand').replaceChildren(...hand.map((c) => {
      const b = cardEl(c, 'button');
      const ok = passing || canPlay(c);
      if (!ok) b.classList.add('off');
      if (picks.includes(c)) b.classList.add('pick');
      b.addEventListener('click', () => {
        if (passing) { picks = picks.includes(c) ? picks.filter((x) => x !== c) : picks.length < 3 ? picks.concat([c]) : picks; render(); }
        else playCard(c);
      });
      return b;
    }));
    el('passBtn').classList.toggle('hidden', !passing);
    el('passBtn').disabled = picks.length !== 3;
    // the hand's result, and the winners
    el('resultP').classList.toggle('hidden', !(ph === 'scored' || ph === 'finished'));
    if (ph === 'scored' && s.result) {
      const r = s.result;
      el('result').textContent = kind === 'hearts'
        ? (r.moon >= 0 ? '🌙 ' + ((seats[r.moon] || {}).name || '?') + ' shot the moon!\n' : '') + seats.map((p, k) => (p ? p.name : '?') + ': +' + r.add[k]).join(' · ')
        : (r.win < 0 ? 'A draw: 60 – 60' : sideName(r.win) + ': ' + r.pts[r.win] + ' points, +' + r.games + ' game' + (r.games === 1 ? '' : 's') + (r.games === 4 ? ' (all 120!)' : r.games === 2 ? ' (91 or more!)' : '')) + '\n' + r.pts.join(' – ');
    } else if (ph === 'finished') el('result').textContent = s.winner >= 0 ? '🏆 ' + s.message + '\n' + (s.score || []).join(' – ') : s.message || '';
    let t = s.message || '';
    if (seated && ph === 'playing') t = pend ? 'Playing…' : mine ? '🃏 Your turn!' : t;
    if (seated && ph === 'waiting') t = 'Waiting for players: tap Start when you are ready.';
    if (seated && ph === 'passing') t = (s.passed || [])[i] ? 'Waiting for the others to pass…' : t;
    if (ph === 'finished' && seated && s.winner >= 0) {
      const side = kind === 'hearts' ? i : s.n === 4 ? i % 2 : i;
      t = side === s.winner ? '🎉 You win! Watch the lights!' : '😅 ' + s.message;
    }
    say(t);
  };
  tickGame = () => status.phase === 'playing' && status.turnEndsAt && status.turn >= 0 && !((status.seats || [])[status.turn] || {}).cpu ? secsLeft(status.turnEndsAt) + ' s left for this card'
    : status.phase === 'passing' && status.turnEndsAt ? secsLeft(status.turnEndsAt) + ' s left to pass'
    : status.phase === 'waiting' && status.waitEndsAt ? 'The table starts in ' + secsLeft(status.waitEndsAt) + ' s'
    : status.phase === 'scored' && status.nextAt ? 'Next hand in ' + secsLeft(status.nextAt) + ' s' : '';
  onStatus = (o, s) => {
    settle(s);
    const i = meIndex2();
    const key = s.game + '.' + s.moves;
    if (s.phase === 'playing' && i >= 0 && s.turn === i && buzzed !== key) { buzzed = key; try { navigator.vibrate && navigator.vibrate(80); } catch (e) {} }
    if (s.phase === 'finished' && i >= 0 && cheered !== s.game) {
      const side = s.kind === 'hearts' ? i : s.n === 4 ? i % 2 : i;
      if (side === s.winner) { cheered = s.game; try { navigator.vibrate && navigator.vibrate([120, 80, 120, 80, 300]); } catch (e) {} }
    }
  };
  el('open').addEventListener('click', () => { el('open').disabled = true; send({ type: 'open', name: myName(), key: KEY, players: choice.players }); say('Opening a table…'); setTimeout(render, 1500); });
  el('sit').addEventListener('click', () => { send({ type: 'sit', name: myName(), key: KEY }); say('Sitting down…'); });
  el('start').addEventListener('click', () => send({ type: 'start' }));
  el('leave').addEventListener('click', () => { if (confirm('Leave the table? The computer takes your seat.')) send({ type: 'leave' }); });
  el('passBtn').addEventListener('click', () => { if (picks.length === 3) { send({ type: 'pass', cards: picks, game: status.game }); picks = []; say('Passing…'); } });
