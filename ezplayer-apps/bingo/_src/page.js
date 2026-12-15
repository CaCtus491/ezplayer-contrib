  // The visitors' page of the bingo: join with a name, the card (made here from the game's seed and this phone's id,
  // the same as the app's: card.mjs), marked by itself as the numbers come out, the last numbers, the winners.
  //@include card.mjs
  let joinedFor = 0, joining = false;
  const KEY = 'bingoJoined';
  let joinedName = '';   // the name this phone joined with: the winners list has names only
  try { joinedFor = +localStorage.getItem(KEY) || 0; joinedName = localStorage.getItem(KEY + 'Name') || ''; } catch (e) {}
  const sameName = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  const isMe = (w) => (w.id ? !!app && w.id === app.clientId : sameName(w.name, joinedName || myName()));   // by the phone's id when the app sends it
  const amIn = () => status.game && joinedFor === status.game;
  const colOf = (n) => { const c = status.cols || ['ff2a2a', '39d353', 'ffc83c', '2bb7ff', 'ff4fd8']; return '#' + c[columnOf(status.fmt || bingoFormat('b90'), n) % c.length]; };
  const ballEl = (n, small) => { const d = document.createElement('div'); d.className = 'ball' + (small ? ' small' : ''); d.textContent = n || '?'; d.style.background = n ? colOf(n) : '#555'; return d; };
  let cardKey = '', card = null;
  draw = () => {
    const s = status, f = s.fmt || bingoFormat('b90'), drawn = s.drawn || [], set = new Set(drawn);
    el('title') && (el('title').textContent = s.title || 'Bingo');
    // the last number and the ones before it
    const last = el('last'); last.textContent = s.last || '?'; last.style.background = s.last ? colOf(s.last) : '#555';
    el('prev').replaceChildren(...drawn.slice(-5, -1).reverse().map((n) => ballEl(n, true)));
    const playing = ['playing', 'paused', 'won'].includes(s.phase);
    el('stage').textContent = s.phase === 'lobby' ? '🎟️ Join now: the game starts soon!' : s.phase === 'paused' ? '⏸️ Paused' : playing ? (s.stage === 'line' ? 'Playing for a LINE' : 'Playing for BINGO!') : s.phase === 'unconfigured' ? '' : 'No game right now';
    const next = s.nextAt ? Math.max(0, Math.ceil((s.nextAt - (Date.now() + skew)) / 1000)) : 0;
    el('meta').textContent = (s.game ? drawn.length + ' of ' + f.balls + ' numbers out · ' + (s.players || 0) + ' player' + (s.players === 1 ? '' : 's') : '') + (next ? ' · next number in ' + next + ' s' : '');
    // joining: in once the app says so (its answer to this phone)
    const nt = app && s.notices && s.notices[app.clientId];
    if (nt && nt.startsWith('🎟️ You are in') && s.game && joinedFor !== s.game) { joinedFor = s.game; try { localStorage.setItem(KEY, String(joinedFor)); } catch (e) {} }
    const inGame = amIn();
    el('join').classList.toggle('hidden', inGame || !s.canJoin);
    el('join').disabled = !app || joining || !s.canJoin;
    el('namePanel').classList.toggle('hidden', inGame || !s.canJoin);
    // the card, marked by itself
    el('cardP').classList.toggle('hidden', !inGame);
    if (inGame && app) {
      const key = s.seed + '|' + app.clientId + '|' + JSON.stringify(f);
      if (key !== cardKey) { cardKey = key; card = bingoCard(s.seed, app.clientId, f); }
      const box = el('card'); box.style.gridTemplateColumns = 'repeat(' + f.cols + ', 1fr)';
      const cells = [];
      if (f.kind === 'b75') for (const ch of 'BINGO') { const d = document.createElement('div'); d.className = 'head'; d.textContent = ch; cells.push(d); }
      for (const row of card) for (const n of row) {
        const d = document.createElement('div');
        if (n === -1) { d.className = 'free'; d.textContent = 'FREE'; }
        else if (!n) d.className = 'empty';
        else { d.textContent = n; if (set.has(n)) { d.className = 'hit'; d.style.background = colOf(n); } }
        cells.push(d);
      }
      box.replaceChildren(...cells);
      const sc = cardScore(card, set, f), have = s.stage === 'line' ? sc.lines >= 1 : sc.full;
      el('claim').classList.toggle('hidden', !(s.claim === 'press' && (s.phase === 'playing' || s.phase === 'paused') && have));
      el('claim').textContent = s.stage === 'line' ? '🎉 LINE!' : '🎉 BINGO!';
    }
    // the winners
    const W = s.winners || [];
    el('wonP').classList.toggle('hidden', !W.length);
    if (W.length) {
      // also a prize shared by a late claim on the same number: the app gives that phone no notice, only the winners list
      const mine = inGame && W.some((w) => isMe(w));
      el('wonTitle').textContent = mine ? '🎉 You won!' : s.phase === 'won' ? (W.at(-1).stage === 'line' ? '🎉 LINE!' : '🎉 BINGO!') : 'The winners';
      el('winners').replaceChildren(...W.map((w) => { const d = document.createElement('div'); d.textContent = (w.stage === 'line' ? 'LINE: ' : 'BINGO: ') + w.name; return d; }));
    }
    // every number drawn
    el('boardP').classList.toggle('hidden', !drawn.length);
    if (drawn.length) {
      const b = el('board'); b.style.gridTemplateColumns = 'repeat(10, 1fr)';
      b.replaceChildren(...Array.from({ length: f.balls }, (_, i) => { const sp = document.createElement('span'); sp.textContent = i + 1; if (set.has(i + 1)) sp.className = 'on'; return sp; }));
    }
    let t = s.message || '';
    const myWins = inGame && W.length ? W.filter((w) => w.stage === W[W.length - 1].stage && isMe(w)) : [];   // the prize being celebrated
    if (myWins.length && (s.phase === 'won' || s.phase === 'over')) t = '🎉 You won ' + (myWins[0].stage === 'line' ? 'a LINE' : 'BINGO') + '! Watch the lights!';
    else if (s.phase === 'lobby' && !inGame) t = 'Write your name and join!';
    else if (inGame && s.phase === 'lobby') t = '🎟️ You are in! Wait for the first number.';
    say(t);
  };
  el('join').addEventListener('click', () => {
    if (!app) return;
    joining = true; render();
    joinedName = myName(); try { localStorage.setItem(KEY + 'Name', joinedName); } catch (e) {}
    send({ type: 'join', name: myName() });
    setTimeout(() => { joining = false; render(); }, 1500);
  });
  el('claim').addEventListener('click', () => { send({ type: 'claim' }); el('claim').classList.add('hidden'); });
  setInterval(() => { if (status.nextAt) render(); }, 1000);
