  //@include theme.mjs
  // the phone's words (a theme pack: its own)
  const TW = Object.assign({ hit: '✔ +', wrong: '✖ Wrong prop!', bad: '✖ That was a bad one!', late: '✖ Too late!', early: '✖ Too soon: wait for a light!', dodge: '👍 Dodged! +',
    tap: 'Tap the prop that lights up!', run: 'Run and stand in front of the prop that lights up!', hands: 'Red strobe: hands off!' }, THEME.words || {});
  const ICON = THEME.icon || '🎯';
  let mode = 'solo', propsSig = '', fbSeen = -1, fbGame = -1;
  // how to play: 👆 the buttons (always) or 🧍 run to the prop (only alone, and only when the app has a body sensor that answers)
  let ctl = 'tap';
  try { ctl = localStorage.getItem('htl.ctl') === 'body' ? 'body' : 'tap'; } catch (e) { /* private mode */ }
  const bodyOk = (s) => !!(s && s.sensor && s.sensor.ok) && mode === 'solo';
  const FB = { hit: TW.hit, wrong: TW.wrong, bad: TW.bad, late: TW.late, early: TW.early, dodge: TW.dodge };
  const busyNow = () => ['waiting', 'ready', 'playing'].includes(status.phase);
  function tap(i) {
    if (!me() || status.phase !== 'playing' || status.ctl === 'body') return;
    try { navigator.vibrate && navigator.vibrate(12); } catch (e) {}
    send({ type: 'tap', i, game: status.game });
  }
  const lightCol = (hex) => { const n = parseInt(String(hex || '').slice(0, 6), 16) || 0; return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 > 120; };
  function buildProps(list) {
    const sig = JSON.stringify(list);
    if (sig === propsSig) return;
    propsSig = sig;
    el('props').classList.toggle('many', list.length > 6);
    el('props').replaceChildren(...list.map((p, i) => {
      const b = document.createElement('button'); b.type = 'button';
      b.style.background = '#' + (/^[0-9a-f]{6}$/i.test(p.c) ? p.c : 'ffffff');
      b.className = lightCol(p.c) ? 'darkText' : 'lightText';
      const e = document.createElement('span'); e.className = 'e'; e.textContent = p.e || ICON;
      const n = document.createElement('span'); n.textContent = p.n || 'Prop';
      b.append(e, n);
      b.setAttribute('aria-label', (p.n || 'Prop') + ' (key ' + ((i + 1) % 10) + ')');
      b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); tap(i); });
      return b;
    }));
  }
  document.addEventListener('keydown', (e) => {   // a keyboard: 1 to 9, 0, - and = for the props in order
    const i = '1234567890-='.indexOf(e.key);
    if (i >= 0 && i < (status.props || []).length) { e.preventDefault(); tap(i); }
  });
  onStatus = (old, s) => {
    const m = me();
    if (!m || !m.fb) return;
    if (s.game !== fbGame) { fbGame = s.game; fbSeen = 0; }
    if (m.fb.n === fbSeen) return;
    fbSeen = m.fb.n;
    const good = m.fb.k === 'hit' || m.fb.k === 'dodge';
    el('fb').textContent = (FB[m.fb.k] || '') + (m.fb.pts ? m.fb.pts : '');
    el('fb').className = 'fb ' + (good ? 'hit' : 'miss');
    document.body.classList.remove('flashHit', 'flashMiss');
    void document.body.offsetWidth;
    document.body.classList.add(good ? 'flashHit' : 'flashMiss');
    setTimeout(() => document.body.classList.remove('flashHit', 'flashMiss'), 300);
    try { navigator.vibrate && navigator.vibrate(good ? 40 : [120, 60, 120]); } catch (e) {}
  };
  const hearts = (p) => { const max = status.maxMisses || 3, used = Math.min(max, p.misses || 0); return '❤️'.repeat(max - used) + '🖤'.repeat(used); };
  draw = () => {
    const s = status, m = me(), busy = busyNow(), ps = s.players || [];
    if (!s.duelOn && mode === 'duel') mode = 'solo';
    el('modeBox').classList.toggle('hidden', !s.duelOn);
    seg(el('modes'), [['solo', ICON + ' Alone'], ['duel', '⚔️ Duel (2 phones)']], mode, (v) => { mode = v; });
    const canBody = bodyOk(s), ctlNow = canBody ? ctl : 'tap';
    el('ctlBox').classList.toggle('hidden', !canBody);
    seg(el('ctl'), [['tap', '👆 Buttons'], ['body', '🧍 Run to the prop']], ctlNow, (v) => { ctl = v; try { localStorage.setItem('htl.ctl', v); } catch (e) { /* */ } });
    el('go').disabled = !app || busy || s.phase === 'unconfigured' || s.ready === false;
    el('go').textContent = s.phase === 'over' ? 'Play again' : mode === 'duel' ? 'Start a duel' : 'New game';
    el('join').classList.toggle('hidden', !(s.phase === 'waiting' && !m));
    el('setup').classList.toggle('hidden', !!m && busy);
    el('play').classList.toggle('hidden', s.phase === 'idle' || s.phase === 'unconfigured');
    buildProps(s.props || []);
    el('props').classList.toggle('hidden', !m || s.phase === 'waiting');
    const bodyGame = s.ctl === 'body';
    el('props').classList.toggle('off', s.phase !== 'playing' || bodyGame);
    el('props').classList.toggle('body', bodyGame);
    [...el('props').children].forEach((b, k) => b.classList.toggle('here', bodyGame && s.at === k));   // where the runner stands
    el('quit').classList.toggle('hidden', !(m && busy));
    el('quit').textContent = s.mode === 'duel' ? 'Leave the duel' : 'Stop';
    el('players').replaceChildren(...ps.map((p) => {
      const sp = document.createElement('span');
      sp.textContent = p.name + ': ' + (p.score || 0) + ' ';
      const h = document.createElement('span'); h.className = 'hearts'; h.textContent = hearts(p);
      sp.append(h);
      if (s.phase === 'over' && s.winner >= 0 && ps[s.winner] === p) sp.className = 'turn';
      return sp;
    }));
    if (s.mode !== 'duel' && s.best) { const b = document.createElement('span'); b.textContent = 'Best ' + s.best; el('players').append(b); }
    if (s.phase !== 'playing' && s.phase !== 'over') { el('fb').textContent = ''; }
    let t = s.message || '';
    if (m && s.phase === 'waiting') t = 'Waiting for a friend: ask them to open this page and tap Join the duel.';
    if (m && s.phase === 'ready') t = bodyGame ? 'Get ready! Stand in the middle and learn the colours: the props, left to right, are the zones.' : 'Get ready! Learn the colours: each prop lights up in turn.';
    if (m && s.phase === 'playing') t = bodyGame ? (s.badOn ? '🧍 ' + TW.run.replace(/!$/, '.') + ' Red strobe: get out of its zone!' : '🧍 ' + TW.run)
      + (s.at >= 0 && s.props && s.props[s.at] ? ' You are at ' + (s.props[s.at].e || '') + ' ' + s.props[s.at].n + '.' : ' The sensor does not see you.')
      : s.badOn ? ICON + ' ' + TW.tap.replace(/!$/, '.') + ' ' + TW.hands : ICON + ' ' + TW.tap;
    if (!m && busy && s.phase !== 'waiting') t = s.message || 'A game is on.';
    if (m && s.phase === 'over') { const p = ps.find((q) => q.id === m.id); if (p && p.bestMs) t = s.message + ' Fastest hit: ' + (p.bestMs / 1000).toFixed(2) + ' s.'; }
    say(t);
  };
  tickGame = () => status.phase === 'ready' && status.startsAt ? 'Starts in ' + secsLeft(status.startsAt) + ' s'
    : status.phase === 'waiting' && status.waitEndsAt ? 'Waiting ' + secsLeft(status.waitEndsAt) + ' s more'
    : status.phase === 'playing' && status.endsAt && secsLeft(status.endsAt) <= 30 ? secsLeft(status.endsAt) + ' s left' : '';
  el('go').addEventListener('click', () => { el('go').disabled = true; send({ type: 'new', mode, name: myName(), control: bodyOk(status) ? ctl : 'tap' }); say('Starting…'); setTimeout(render, 1500); });
  el('join').addEventListener('click', () => { send({ type: 'join', name: myName() }); say('Joining…'); });
  el('quit').addEventListener('click', () => send({ type: 'quit' }));
