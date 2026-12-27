  // The visitors' page of Draw & Guess: start or join a game, pick a word (sealed for this phone: seal.mjs), draw with a
  // finger (ink.mjs, the same drawing code as the app: shown at once here, sent in small batches), or watch and guess.
//@include seal.mjs
//@include ink.mjs
  function newKey() {
    const abc = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let s = '';
    try { const r = new Uint8Array(24); crypto.getRandomValues(r); r.forEach((v) => { s += abc[v % abc.length]; }); } catch (e) { for (let i = 0; i < 24; i++) s += abc[Math.floor(Math.random() * abc.length)]; }
    return s;
  }
  let secret = ''; try { secret = localStorage.getItem('dagSecret') || ''; } catch (e) {}
  if (!/^[A-Za-z0-9]{16,40}$/.test(secret)) { secret = newKey(); try { localStorage.setItem('dagSecret', secret); } catch (e) {} }
  const BUSY = ['lobby', 'choose', 'draw', 'reveal'], LEVEL = { easy: '🟢 easy', medium: '🟡 medium', hard: '🔴 hard' };
  const hx = (c) => '#' + (/^[0-9a-f]{6}$/i.test(String(c || '')) ? c : 'ffffff');
  const show = (id, on) => { el(id).hidden = !on; };
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  let mine = { c: [] }, noteSeen = -1, noteAt = 0, buzzed = '';
  const myDraw = () => !!mine.w && status.phase === 'draw' && status.drawer >= 0 && status.drawer === meIndex();
  const act = (o) => send(Object.assign({ k: secret, t: status.turn }, o));

  // ---- the drawing: this phone's copy. The drawer's own strokes show at once; the app's copy is taken when nothing is on its way
  const cv = el('board'), cx = cv.getContext('2d');
  let bd = null, bdKey = '', picSeen = '', cell = 10, tool = { c: 1, b: 1 }, queue = [], sending = false, seq = 0, sentAt = 0;
  let stroke = null, pts = [], flushT = 0;
  function paint() {
    if (!bd) return;
    const W = bd.w * cell, H = bd.h * cell, cols = status.cols || [];
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    cx.fillStyle = '#000'; cx.fillRect(0, 0, W, H);
    const gap = cell >= 6 ? 1 : 0;
    for (let y = 0; y < bd.h; y++) for (let x = 0; x < bd.w; x++) {
      const c = bd.cells[y * bd.w + x];
      if (c || gap) { cx.fillStyle = c ? hx(cols[c - 1]) : '#15121f'; cx.fillRect(x * cell, y * cell, cell - gap, cell - gap); }
    }
  }
  /** something drawn: queued, sent one after the other, sent again when it got lost on the way */
  function push(o) { o.q = ++seq; o.k = secret; o.t = status.turn; queue.push(o); void pump(); }
  async function pump() {
    if (sending || !app) return;
    sending = true;
    let tries = 0;
    while (queue.length) {
      const o = queue[0];
      if (o.t !== status.turn || status.phase !== 'draw') { queue.shift(); continue; }
      try { await app.send(o); queue.shift(); tries = 0; } catch (e) { if (++tries > 8) { queue.shift(); tries = 0; } else await new Promise((r) => setTimeout(r, 350)); }
      sentAt = Date.now();
    }
    sending = false;
  }
  function flush() {
    clearTimeout(flushT); flushT = 0;
    while (stroke && pts.length) push({ type: 'ink', id: stroke.id, c: stroke.c, b: stroke.b, p: pts.splice(0, MAX_POINTS * 2) });
  }
  function cellAt(e) {
    const r = cv.getBoundingClientRect(), b = 2;   // (the canvas' own border)
    const at = (v, n) => Math.max(0, Math.min(n - 1, Math.floor(v * n)));
    return [at((e.clientX - r.left - b) / (r.width - 2 * b), bd.w), at((e.clientY - r.top - b) / (r.height - 2 * b), bd.h)];
  }
  function addPoint(e) {
    const [x, y] = cellAt(e), l = stroke.last;
    if (l && l[0] === x && l[1] === y) return;
    stroke.last = [x, y]; pts.push(x, y);
    bd.ink(stroke.id, stroke.c, stroke.b, [x, y]);
    if (!flushT) flushT = setTimeout(flush, 220);
  }
  cv.addEventListener('pointerdown', (e) => {
    if (!myDraw() || !bd || stroke) return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (x) {}
    stroke = { id: seq + 1, c: tool.c, b: tool.b, pid: e.pointerId, last: null };
    addPoint(e); paint();
  });
  cv.addEventListener('pointermove', (e) => {
    if (!stroke || e.pointerId !== stroke.pid) return;
    e.preventDefault();
    const l = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const x of l.length ? l : [e]) addPoint(x);
    paint();
  });
  const penUp = (e) => { if (stroke && (!e || e.pointerId === stroke.pid)) { flush(); stroke = null; } };
  cv.addEventListener('pointerup', penUp); cv.addEventListener('pointercancel', penUp);
  function undoIt() { if (!myDraw() || !bd) return; penUp(); bd.undo(); push({ type: 'undo' }); paint(); }
  function clearIt() { if (!myDraw() || !bd || bd.empty()) return false; penUp(); bd.clear(); push({ type: 'clear' }); paint(); return true; }
  function takeBoard(s) {
    if (!s.grid) { bd = null; bdKey = ''; picSeen = ''; penUp(); queue = []; return; }
    const w = s.grid.w, h = s.grid.h, key = s.gid + ':' + s.turn + ':' + w + 'x' + h;
    if (bdKey !== key) { bdKey = key; bd = new Board(w, h); picSeen = ''; stroke = null; pts = []; queue = []; seq = s.ack || 0; cell = Math.max(3, Math.min(24, Math.floor(720 / Math.max(w, h * 0.8)))); }
    if (myDraw()) {
      const quiet = !stroke && !queue.length && !sending;
      if (!quiet || ((s.ack || 0) < seq && Date.now() - sentAt < 3000)) return;   // my last strokes are not in this status yet
      seq = Math.max(seq, s.ack || 0);
      const c = unpackInk(s.pic, w * h);
      if (c.some((v, i) => v !== bd.cells[i])) { bd.cells = c; bd.stroke = bd.last = null; paint(); }
      return;
    }
    if (s.pic !== picSeen) { picSeen = s.pic; bd.cells = unpackInk(s.pic, w * h); paint(); }
  }

  // ---- the tools of the drawer
  let toolsKey = '';
  function tools() {
    const cols = status.cols || [], key = cols.join() + '|' + tool.c + '|' + tool.b;
    if (key === toolsKey) return;
    toolsKey = key;
    const b = (label, on, fn, inner) => { const e = mk('button'); e.type = 'button'; e.setAttribute('aria-label', label); e.title = label; if (on !== null) e.setAttribute('aria-pressed', String(on)); if (typeof inner === 'string') e.textContent = inner; else if (inner) e.append(inner); e.addEventListener('click', () => { fn(); tools(); }); return e; };
    el('colours').replaceChildren(...cols.map((c, i) => { const e = b('Colour ' + (i + 1), tool.c === i + 1, () => { tool.c = i + 1; }); e.style.background = hx(c); return e; }));
    el('brushes').replaceChildren(...[8, 14, 22].map((d, i) => { const o = mk('i'); o.style.width = o.style.height = d + 'px'; return b(['Thin', 'Medium', 'Thick'][i] + ' brush', tool.b === i, () => { tool.b = i; }, o); }),
      b('Eraser', tool.c === 0, () => { tool.c = 0; }, '🧽'), b('Undo', null, undoIt, '↩️'), b('Clear the drawing', null, clearIt, '🗑️'));
  }

  // 📱 shake to clear: three jolts within 0.9 s clear the drawing, like 🗑️ (and ↩️ brings it back). Off until the drawer
  // ticks it, on phones with motion sensors over https; iPhones ask on that tap.
  const hasMotion = () => typeof DeviceMotionEvent !== 'undefined' && location.protocol === 'https:';
  let peaks = [], grav = [0, 0, 0], shookAt = 0;
  function onMotion(ev) {
    let a = ev.acceleration && ev.acceleration.x != null ? [ev.acceleration.x, ev.acceleration.y, ev.acceleration.z] : null;
    if (!a) {
      const ag = ev.accelerationIncludingGravity || {}, v = [ag.x || 0, ag.y || 0, ag.z || 0];
      grav = grav.map((x, i) => x * 0.9 + v[i] * 0.1); a = v.map((x, i) => x - grav[i]);
    }
    const t = Date.now();
    if (Math.hypot(a[0], a[1], a[2]) > 14 && (!peaks.length || t - peaks[peaks.length - 1] > 120)) peaks.push(t);
    while (peaks.length && t - peaks[0] > 900) peaks.shift();
    if (peaks.length < 3 || t - shookAt < 2000 || !status.shake) return;
    peaks = [];
    if (clearIt()) { shookAt = t; try { navigator.vibrate && navigator.vibrate(60); } catch (e) {} }
  }
  function setShake(on) {
    el('shake').checked = on; peaks = [];
    removeEventListener('devicemotion', onMotion);
    if (on) addEventListener('devicemotion', onMotion);
  }
  el('shake').addEventListener('change', async () => {
    if (!el('shake').checked) return setShake(false);
    if (typeof DeviceMotionEvent.requestPermission === 'function') {
      let ok = false; try { ok = (await DeviceMotionEvent.requestPermission()) === 'granted'; } catch (e) {}
      if (!ok) { setShake(false); note('Motion is not allowed on this phone: use 🗑️.'); return; }
    }
    setShake(true);
  });

  // ---- the buttons
  const note = (t) => { el('mineNote').textContent = t; noteAt = Date.now(); };
  el('go').addEventListener('click', () => { send({ type: 'new', name: myName(), secret }); say('Starting…'); });
  el('join').addEventListener('click', () => { send({ type: 'join', name: myName(), secret }); say('Joining…'); });
  el('start').addEventListener('click', () => act({ type: 'start' }));
  el('quit').addEventListener('click', () => { if (confirm('Leave the game?')) act({ type: 'quit' }); });
  el('report').addEventListener('click', () => { if (confirm('Is this drawing not nice for families? With enough reports it is taken off the lights.')) act({ type: 'report' }); });
  el('guessRow').addEventListener('submit', (e) => {
    e.preventDefault();
    const g = el('guess').value.trim();
    if (!g) return;
    act({ type: 'guess', g }); el('guess').value = ''; el('guess').focus();
  });

  /** only what the page can draw: a status with odd parts (or none yet) never breaks the page */
  function tidy(s) {
    s.players = (Array.isArray(s.players) ? s.players : []).filter((p) => p && typeof p === 'object');
    for (const k of ['cols', 'hint', 'log', 'best', 'winners', 'gains', 'box']) if (!Array.isArray(s[k])) s[k] = [];
    if (!s.grid || !Number.isInteger(s.grid.w) || !Number.isInteger(s.grid.h) || s.grid.w < 1 || s.grid.h < 1 || s.grid.w * s.grid.h > MAX_CELLS || typeof s.pic !== 'string') s.grid = null;
  }
  tidy(status);
  onStatus = (o, s) => {
    tidy(s);
    const i = meIndex(), on = i >= 0 && BUSY.includes(s.phase);
    mine = (on && typeof s.box[i] === 'string' && openBox(s.box[i], secret, s.salt)) || {};
    if (!Array.isArray(mine.c)) mine.c = [];
    if (o.turn !== s.turn || o.gid !== s.gid) { el('mineNote').textContent = ''; noteSeen = -1; if (o.phase === 'draw' || s.phase === 'choose') el('guess').value = ''; }
    if (Number.isInteger(mine.i) && mine.i !== noteSeen) { noteSeen = mine.i; if (mine.m) { note(String(mine.m)); try { navigator.vibrate && navigator.vibrate(mine.w ? [80, 60, 160] : 40); } catch (e) {} } }
    if (s.phase === 'choose' && mine.c.length && buzzed !== s.gid + s.turn) { buzzed = s.gid + s.turn; try { navigator.vibrate && navigator.vibrate([120, 80, 120]); } catch (e) {} }
    takeBoard(s);
  };

  function chip(p, k, s) {
    const e = mk('span', (k === s.drawer ? 'turn ' : '') + (app && p.id === app.clientId ? 'me ' : '') + (p.away ? 'away' : ''), (k === s.drawer ? '✏️ ' : p.got ? '✅ ' : p.away ? '💤 ' : '') + p.name + (s.phase === 'lobby' ? '' : ' · ' + (p.score || 0)) + (s.gains[k] ? ' (+' + s.gains[k] + ')' : ''));
    e.style.color = hx(p.col);
    return e;
  }
  const rankRow = (a, b) => { const li = mk('li'); li.append(mk('span', '', a), mk('span', '', b)); return li; };
  let choicesKey = '';
  draw = () => {
    const s = status, ph = s.phase, i = meIndex(), busy = BUSY.includes(ph), on = i >= 0 && busy, play = ph === 'choose' || ph === 'draw' || ph === 'reveal';
    const max = s.max || 8, full = s.players.length >= max, isDrawer = on && s.drawer === i;
    if (s.title) document.querySelector('h1').textContent = '✏️ ' + s.title + (s.emoji ? ' ' + s.emoji : '');
    // ---- before a game, or a phone that may still join
    show('namePanel', !on && !(busy && full));
    show('setup', !on && !!app && ph !== 'unconfigured' && !(busy && full));
    show('go', !busy); el('go').disabled = !app || ph === 'unconfigured';
    el('go').textContent = ph === 'finished' ? '✏️ Play again' : '✏️ New game';
    show('join', busy);
    el('join').textContent = '🙋 Join the game (' + s.players.length + ' of ' + max + ')';
    el('howto').textContent = 'For 2 to ' + max + ' phones: one draws a secret word on the lights, the others guess it. ' + (s.rounds > 1 ? 'Everyone draws ' + s.rounds + ' times.' : 'Everyone draws once.');
    // ---- the lobby
    show('lobby', ph === 'lobby' && on);
    if (ph === 'lobby') el('lobbyList').replaceChildren(...s.players.map((p, k) => chip(p, k, s)));
    show('start', ph === 'lobby' && s.players.length >= 2);
    // ---- the drawer picks a word
    show('choose', ph === 'choose' && isDrawer && !!mine.c.length);
    const ck = s.gid + s.turn + mine.c.length;
    if (mine.c.length && choicesKey !== ck) {
      choicesKey = ck;
      el('choices').replaceChildren(...mine.c.map(([w, l, n], k) => {
        const b = mk('button', 'btn', ''); b.type = 'button'; b.append(mk('span', '', w), mk('small', '', (LEVEL[l] || '') + ' · ' + n + ' points'));
        b.addEventListener('click', () => { act({ type: 'pick', i: k }); });
        return b;
      }));
    }
    // ---- the drawing and the guesses
    show('table', play);
    if (play) {
      el('round').textContent = 'Round ' + (s.round || 1) + ' of ' + (s.rounds || 1);
      el('lvl').textContent = LEVEL[s.level] || '';
      show('boardBox', !!bd);
      const my = myDraw();
      cv.classList.toggle('mine', my);
      const word = ph === 'reveal' ? s.word : on ? mine.w : '';
      if (word) el('word').textContent = (ph === 'reveal' ? 'It was: ' : my ? 'Draw: ' : '✅ ') + word;
      else el('word').replaceChildren(...s.hint.map((c) => (c === ' ' ? mk('i', 'gap', ' ') : mk('i', '', c === '_' ? ' ' : String(c)))));
      show('tools', my);
      if (my) { tools(); show('shakeRow', !!s.shake && hasMotion()); } else if (el('shake').checked) setShake(false);
      show('guessRow', ph === 'draw' && on && !isDrawer && !mine.w);
      show('mineNote', on);
      el('log').replaceChildren(...s.log.map((l) => mk('div', l && l.ok ? 'ok' : '', l && l.ok ? '🎉 ' + l.n + ' got it!' : String((l || {}).n) + ': ' + String((l || {}).t))));
      el('chips').replaceChildren(...s.players.map((p, k) => chip(p, k, s)));
      show('report', ph === 'draw' && on && !isDrawer && !!s.reports && !!s.inked);
      el('report').disabled = !!mine.r;
      el('report').textContent = mine.r ? '🚩 Reported (' + (s.reports || {}).n + ' of ' + (s.reports || {}).need + ')' : '🚩 Report this drawing';
    }
    // ---- the end
    show('result', ph === 'finished' && s.players.length > 0);
    if (ph === 'finished') el('ranking').replaceChildren(...s.players.slice().sort((a, b) => b.score - a.score).map((p, k) => rankRow((s.winners.includes(p.id) ? '🏆 ' : (k + 1) + '. ') + p.name, String(p.score || 0))));
    show('bestBox', !busy && s.best.length > 0);
    el('best').replaceChildren(...s.best.filter((b) => b && b.name).map((b, k) => rankRow((k + 1) + '. ' + b.name, String(b.score || 0))));
    show('quit', on);
    // ---- the words
    let t = s.message || '';
    if (ph === 'lobby' && on) t = s.players.length < 2 ? 'Waiting for friends: they open this page and tap Join.' : 'Start when everyone is in.';
    if (ph === 'choose' && isDrawer) t = 'Your turn to draw!';
    if (ph === 'draw' && isDrawer) t = 'Draw it with your finger: no letters or numbers!';
    if (ph === 'draw' && on && !isDrawer && mine.w) t = 'You got it! Wait for the others.';
    if (ph === 'finished' && i >= 0 && s.winners.includes(app.clientId)) t = '🎉 You win! Watch the lights!';
    say(t);
  };
  tickGame = () => {
    const s = status, at = s.phase === 'draw' ? s.turnEndsAt : s.phase === 'choose' ? s.chooseEndsAt : s.phase === 'reveal' ? s.nextAt : null;
    const n = at ? secsLeft(at) : null;
    el('secs').textContent = n === null ? '' : n; el('secs').className = s.phase === 'draw' && n <= 10 ? 'low' : '';
    if (el('mineNote').textContent && Date.now() - noteAt > 6000) el('mineNote').textContent = '';
    return s.phase === 'lobby' && s.lobbyEndsAt ? 'The game starts in ' + secsLeft(s.lobbyEndsAt) + ' s' : s.phase === 'reveal' && n !== null ? 'Next in ' + n + ' s' : '';
  };
