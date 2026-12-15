  // This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
  // This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

  // ---- the season (theme.mjs; empty for Christmas) and the pictures (the same drawings as on the lights) ----
  //@include theme.mjs
  //@include pictures.mjs
  const EMO = THEME.emoji || '🧩';

  // ---- how a visitor plays: 👆 tap / swipe (always), 📱 tilting the phone, 🧍 the body sensor ----
  const CTL_NAMES = { tap: '👆 Tap', motion: '📱 Tilt', body: '🧍 Body' };
  let ctl = 'tap', showNums = false;
  try { ctl = localStorage.getItem('spzCtl') || 'tap'; showNums = localStorage.getItem('spzNums') === '1'; } catch (e) { /* private mode */ }
  const motionOk = () => typeof window.DeviceOrientationEvent !== 'undefined' && window.isSecureContext !== false;
  const ctlList = (s) => {
    const w = (s && s.ways) || {};
    return ['tap', w.motion !== false && motionOk() && 'motion', w.body && s.sensor && s.sensor.ok && 'body'].filter(Boolean);
  };
  // tilting: the phone tipped TILT_DEG from the way it was held at the start slides the tile next to the gap that way;
  // it must come back within REARM_DEG before the next slide
  const TILT_DEG = 20, REARM_DEG = 9;
  const tilt = { on: false, b: null, g: null, cb: null, cg: null, armed: true };
  async function motionAsk() {
    try {
      const E = window.DeviceOrientationEvent;
      if (E && typeof E.requestPermission === 'function') {
        const r = await E.requestPermission();
        if (r === 'denied') { el('note').textContent = 'Tilting was not allowed: play with a tap.'; lastNoteAt = Date.now(); ctl = 'tap'; render(); return false; }
      }
    } catch (e) { /* asked outside a tap, or not needed */ }
    if (!tilt.on) { addEventListener('deviceorientation', onTilt); tilt.on = true; }
    return true;
  }
  function onTilt(e) {
    if (e.beta == null || e.gamma == null) return;
    const a = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    let fb = e.beta, lr = e.gamma;
    if (a === 90) { fb = -e.gamma; lr = e.beta; } else if (a === -90 || a === 270) { fb = e.gamma; lr = -e.beta; }
    tilt.b = fb; tilt.g = lr;
    if (tilt.cb === null) { tilt.cb = fb; tilt.cg = lr; }
    const db = fb - tilt.cb, dg = lr - tilt.cg;
    if (Math.abs(db) < REARM_DEG && Math.abs(dg) < REARM_DEG) { tilt.armed = true; return; }
    if (!tilt.armed || myCtl() !== 'motion' || !playing()) return;
    if (Math.max(Math.abs(db), Math.abs(dg)) < TILT_DEG) return;
    tilt.armed = false;
    slide(Math.abs(dg) >= Math.abs(db) ? (dg < 0 ? 'left' : 'right') : (db < 0 ? 'up' : 'down'));
  }
  function tiltCentre() { tilt.cb = tilt.b; tilt.cg = tilt.g; tilt.armed = true; }

  // ---- the pictures as images (drawn once for a size) ----
  const imgs = new Map();
  function picImage(key, w, h, ss) {
    const k = key + '|' + w + 'x' + h;
    let c = imgs.get(k);
    if (c) return c;
    if (imgs.size > 40) imgs.clear();
    c = document.createElement('canvas'); c.width = w; c.height = h;
    const rgb = paintPicture(key, w, h, ss), cx = c.getContext('2d'), id = cx.createImageData(w, h);
    for (let i = 0, j = 0; i < rgb.length; i += 3, j += 4) { id.data[j] = rgb[i]; id.data[j + 1] = rgb[i + 1]; id.data[j + 2] = rgb[i + 2]; id.data[j + 3] = 255; }
    cx.putImageData(id, 0, 0);
    imgs.set(k, c);
    return c;
  }
  const aspectOf = (s) => Math.max(0.5, Math.min(2, Number(s.aspect) > 0 ? Number(s.aspect) : 2));

  // ---- choosing a game: the way to play, the size, the picture ----
  const choice = { mode: 'solo', size: 3, pic: '' };
  try { const c = JSON.parse(localStorage.getItem('spzChoice') || '{}'); if (c && typeof c === 'object') { if (['solo', 'race', 'team'].includes(c.mode)) choice.mode = c.mode; if ([3, 4, 5].includes(c.size)) choice.size = c.size; } } catch (e) { /* */ }
  const keepChoice = () => { try { localStorage.setItem('spzChoice', JSON.stringify({ mode: choice.mode, size: choice.size })); } catch (e) { /* */ } };
  let galKey = '';
  function gallery(s) {
    const list = Array.isArray(s.gallery) ? s.gallery.filter((g) => g && typeof g.key === 'string' && Object.hasOwn(LIBRARY, g.key)) : [];
    if (choice.pic && !list.some((g) => g.key === choice.pic)) choice.pic = '';
    const a = aspectOf(s), key = list.map((g) => g.key).join() + '|' + a + '|' + choice.pic;
    if (key === galKey) return list.length;
    galKey = key;
    const pw = 96, ph = Math.max(24, Math.round(pw / a));
    const sur = document.createElement('button'); sur.type = 'button'; sur.className = 'surprise'; sur.textContent = '🎲'; sur.title = 'A surprise';
    sur.setAttribute('aria-label', 'A surprise picture'); sur.setAttribute('aria-pressed', String(choice.pic === ''));
    sur.addEventListener('click', () => { choice.pic = ''; render(); });
    el('gallery').replaceChildren(sur, ...list.map((g) => {
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', String(choice.pic === g.key)); b.setAttribute('aria-label', g.name);
      const cv = document.createElement('canvas'); cv.width = pw; cv.height = ph;
      try { cv.getContext('2d').drawImage(picImage(g.key, pw, ph, 2), 0, 0); } catch (e) { /* no canvas: the name is enough */ }
      const t = document.createElement('span'); t.textContent = (g.emoji ? g.emoji + ' ' : '') + g.name;
      b.append(cv, t); b.addEventListener('click', () => { choice.pic = g.key; render(); }); return b;
    }));
    return list.length;
  }
  function ctlDraw(s) {
    const l = ctlList(s);
    if (!l.includes(ctl)) ctl = 'tap';
    if (ctl === 'motion' && !tilt.on) motionAsk();
    el('ctl').classList.toggle('hidden', l.length < 2);
    el('ctlLabel').classList.toggle('hidden', l.length < 2);
    seg(el('ctl'), l.map((k) => [k, CTL_NAMES[k]]), ctl, (v) => { ctl = v; try { localStorage.setItem('spzCtl', v); } catch (e) { /* */ } if (v === 'motion') motionAsk(); });
    const info = ctl === 'motion' ? 'Tip the phone left, right, forward or back: the tile next to the gap slides that way. Come back level before the next one. Tapping works too.'
      : ctl === 'body' ? 'Stand in front of the lights. A step left, right, towards the lights or back slides the tile next to the gap that way.' : '';
    el('ctlInfo').textContent = info;
    el('ctlInfo').classList.toggle('hidden', !info || l.length < 2);
  }

  // ---- the board on the phone: as the app sent it, with this phone's own moves shown at once ----
  const myCtl = () => (me() || {}).ctl || ctl;
  const playing = () => !!me() && !me().out && !me().done && status.phase === 'playing' && (status.mode !== 'turns' || status.turn === meIndex());
  const boardIndex = () => { const m = me(); if (status.mode === 'race' && m) return m.board || 0; return 0; };
  const local = { game: -1, board: -1, tiles: null, moves: 0, until: 0, anims: [], coolUntil: 0 };
  function serverBoard() { const b = (status.boards || [])[boardIndex()]; return b && Array.isArray(b.tiles) ? b : null; }
  function adopt() {
    const b = serverBoard();
    if (!b) { local.tiles = null; return; }
    const same = local.game === status.game && local.board === boardIndex();
    if (!same || !local.tiles || local.tiles.length !== b.tiles.length || (b.moves || 0) >= local.moves || Date.now() > local.until) {
      local.tiles = b.tiles.slice(); local.moves = b.moves || 0; local.game = status.game; local.board = boardIndex();
    }
  }
  const N = () => Math.max(3, Math.min(5, Math.round(Math.sqrt((local.tiles || []).length)) || 3));
  /** this phone's move, shown at once: the tile (and the row up to it) slides into the gap */
  function tryMove(tile) {
    const t = local.tiles, n = N(), g = n * n - 1;
    if (!t || !playing()) return false;
    if (Date.now() < local.coolUntil) return false;
    const at = t.indexOf(tile);
    let gap = t.indexOf(g);
    if (at < 0 || tile === g) return false;
    const row = Math.floor(at / n) === Math.floor(gap / n), col = at % n === gap % n;
    if (!row && !col) { el('note').textContent = 'Slide a tile in line with the gap.'; lastNoteAt = Date.now(); return false; }
    const step = row ? (at > gap ? 1 : -1) : (at > gap ? n : -n), now = Date.now();
    local.anims = [];
    while (gap !== at) { const p = gap + step, v = t[p]; t[gap] = v; t[p] = g; local.anims.push({ tile: v, from: p, to: gap, at: now }); gap = p; local.moves++; }
    local.until = now + 1500;
    if (status.mode === 'team') local.coolUntil = now + (status.cooldownMs || 0);
    try { navigator.vibrate && navigator.vibrate(8); } catch (e) {}
    send({ type: 'move', tile });
    animate();
    return true;
  }
  function slide(dir) {
    const t = local.tiles, n = N(), g = n * n - 1;
    if (!t || !playing()) return;
    const gap = t.indexOf(g), r = Math.floor(gap / n), c = gap % n;
    const p = dir === 'left' && c < n - 1 ? gap + 1 : dir === 'right' && c > 0 ? gap - 1 : dir === 'up' && r < n - 1 ? gap + n : dir === 'down' && r > 0 ? gap - n : -1;
    if (p >= 0) tryMove(t[p]);
  }
  let rafOn = false;
  function animate() { if (rafOn) return; rafOn = true; requestAnimationFrame(frame); }
  function frame() {
    rafOn = false;
    paint();
    const b = serverBoard(), now = Date.now(), t = nowMs();
    if (local.anims.some((a) => now - a.at < 160) || (b && b.hint && t < b.hint.until) || (b && b.peekUntil && t < b.peekUntil)) animate();
  }
  function paint() {
    const cv = el('board'), s = status, b = serverBoard();
    if (!b || !local.tiles) return;
    const a = aspectOf(s), W = 320, H = Math.round(W / a);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const cx = cv.getContext('2d'), n = N(), g = n * n - 1, img = picImage(s.pic, W, H, 2), now = Date.now(), t = nowMs();
    const xs = [...Array(n + 1)].map((_, i) => Math.floor(i * W / n)), ys = [...Array(n + 1)].map((_, i) => Math.floor(i * H / n));
    const cell = (p) => [xs[p % n], ys[Math.floor(p / n)], xs[p % n + 1] - xs[p % n], ys[Math.floor(p / n) + 1] - ys[Math.floor(p / n)]];
    cx.fillStyle = '#07070c'; cx.fillRect(0, 0, W, H);
    if (b.solved || (b.peekUntil && t < b.peekUntil)) {
      cx.drawImage(img, 0, 0);
      if (!b.solved) { cx.strokeStyle = '#ffffff'; cx.lineWidth = 4; cx.strokeRect(2, 2, W - 4, H - 4); }
      return;
    }
    const moving = new Map(local.anims.filter((x) => now - x.at < 150).map((x) => [x.tile, x]));
    const gap = local.tiles.indexOf(g), r0 = Math.floor(gap / n), c0 = gap % n;
    local.tiles.forEach((v, p) => {
      if (v === g) return;
      const [sx, sy, sw, sh] = cell(v);
      let [dx, dy] = cell(p);
      const m = moving.get(v);
      if (m) { const f = Math.min(1, (now - m.at) / 150), [fx, fy] = cell(m.from), [tx, ty] = cell(m.to); dx = fx + (tx - fx) * f; dy = fy + (ty - fy) * f; }
      cx.drawImage(img, sx, sy, sw, sh, dx, dy, sw, sh);
      cx.strokeStyle = 'rgba(0,0,0,.75)'; cx.lineWidth = 2; cx.strokeRect(dx + 1, dy + 1, sw - 2, sh - 2);
      const inLine = Math.floor(p / n) === r0 || p % n === c0;
      if (playing() && inLine && !m) { cx.strokeStyle = 'rgba(255,255,255,.35)'; cx.lineWidth = 2; cx.strokeRect(dx + 3, dy + 3, sw - 6, sh - 6); }
      if (showNums) {
        const fs = Math.max(11, Math.min(26, Math.floor(Math.min(sw, sh) / 2.6)));
        cx.font = '800 ' + fs + 'px system-ui, sans-serif'; const tw = cx.measureText(String(v + 1)).width;
        cx.fillStyle = 'rgba(0,0,0,.7)'; cx.fillRect(dx + 3, dy + 3, tw + 8, fs + 6);
        cx.fillStyle = '#fff'; cx.textBaseline = 'top'; cx.fillText(String(v + 1), dx + 7, dy + 6);
      }
      if (b.hint && b.hint.tile === v && t < b.hint.until) {
        cx.strokeStyle = Math.floor(now / 250) % 2 ? '#ffd23f' : '#ffffff'; cx.lineWidth = 5; cx.strokeRect(dx + 3, dy + 3, sw - 6, sh - 6);
      }
    });
  }
  function boardTile(ev) {
    const cv = el('board'), r = cv.getBoundingClientRect(), n = N();
    if (!local.tiles || !r.width) return -1;
    const x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
    if (x < 0 || y < 0 || x >= 1 || y >= 1) return -1;
    return local.tiles[Math.floor(y * n) * n + Math.floor(x * n)];
  }
  let down = null;
  el('board').addEventListener('pointerdown', (e) => { e.preventDefault(); down = { x: e.clientX, y: e.clientY, tile: boardTile(e) }; });
  el('board').addEventListener('pointerup', (e) => {
    if (!down) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y, d = down; down = null;
    if (Math.hypot(dx, dy) > 24) slide(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down'));
    else if (d.tile >= 0) tryMove(d.tile);
  });
  el('board').addEventListener('pointercancel', () => { down = null; });
  el('board').addEventListener('contextmenu', (e) => e.preventDefault());
  for (const b of el('pad').querySelectorAll('button')) b.addEventListener('click', () => slide(b.dataset.d));
  document.addEventListener('keydown', (e) => {
    if (e.target && /input|textarea/i.test(e.target.tagName)) return;
    const d = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down' }[e.key];
    if (!d || !playing()) return;
    e.preventDefault(); if (!e.repeat) slide(d);
  });
  el('hint').addEventListener('click', () => { if (playing()) send({ type: 'hint' }); });
  el('peek').addEventListener('click', () => { if (playing()) send({ type: 'peek' }); });
  el('nums').addEventListener('click', () => { showNums = !showNums; try { localStorage.setItem('spzNums', showNums ? '1' : '0'); } catch (e) { /* */ } render(); });

  // ---- the waiting line: a phone in line says it is still there every 5 s (else it loses its turn) ----
  const myPlace = () => (app ? (status.line || []).findIndex((x) => x.id === app.clientId) : -1);
  setInterval(() => { if (myPlace() >= 0 && document.visibilityState !== 'hidden') send({ type: 'still' }); }, 5000);

  const MODE_NAMES = { solo: EMO + ' Alone', race: '🏁 Race', team: '🤝 Team' };
  draw = () => {
    const s = status, m = me(), i = meIndex(), place = myPlace();
    const busy = ['lobby', 'ready', 'playing', 'solved'].includes(s.phase);
    const queued = (s.line || []).length > 0;
    const modes = ['solo', (s.modes || {}).race && 'race', (s.modes || {}).team && 'team'].filter(Boolean);
    if (!modes.includes(choice.mode)) choice.mode = 'solo';
    seg(el('modes'), modes.map((k) => [k, MODE_NAMES[k]]), choice.mode, (v) => { choice.mode = v; keepChoice(); });
    const setupOpen = !(m && busy) && place < 0;
    el('modeBox').classList.toggle('hidden', modes.length < 2 || !setupOpen || s.phase === 'lobby');
    const sizes = Array.isArray(s.sizes) ? s.sizes.filter((n) => [3, 4, 5].includes(n)) : [3];
    if (!sizes.includes(choice.size)) choice.size = sizes[0] || 3;
    seg(el('sizes'), sizes.map((n) => [n, n + ' x ' + n]), choice.size, (v) => { choice.size = v; keepChoice(); });
    el('sizeBox').classList.toggle('hidden', !s.pickSize || sizes.length < 2 || !setupOpen || s.phase === 'lobby');
    const nPics = s.pickPic ? gallery(s) : 0;
    el('galBox').classList.toggle('hidden', !s.pickPic || !nPics || !setupOpen || s.phase === 'lobby');
    const lineNext = s.useLine !== false && (busy || queued);
    el('go').disabled = !app || s.phase === 'unconfigured' || (!!m && busy) || place >= 0 || (busy && s.useLine === false);
    el('go').textContent = lineNext ? 'Get in line' : s.phase === 'over' && m ? 'Play again' : 'New game';
    el('go').classList.toggle('hidden', place >= 0 || (!!m && busy));
    el('join').classList.toggle('hidden', !(s.phase === 'lobby' && !m && (s.players || []).length < 4));
    el('startNow').classList.toggle('hidden', !(s.phase === 'lobby' && i === 0));
    el('lineBox').classList.toggle('hidden', place < 0);
    el('lineText').textContent = place === 0 ? 'You are next in line!' : 'You are number ' + (place + 1) + ' in line (' + place + ' before you).';
    el('setup').classList.toggle('hidden', !!m && busy && s.phase !== 'lobby');
    ctlDraw(s);
    // the game
    const showPlay = ['ready', 'playing', 'solved', 'over'].includes(s.phase) && (s.boards || []).length > 0;
    el('play').classList.toggle('hidden', !showPlay);
    adopt();
    const b = serverBoard(), mine = playing();
    el('hint').textContent = '💡 Hint' + (b ? ' (' + (b.hints || 0) + ')' : '');
    el('peek').textContent = '👀 Peek' + (b ? ' (' + (b.peeks || 0) + ')' : '');
    el('hint').disabled = !mine || !b || !(b.hints > 0);
    el('peek').disabled = !mine || !b || !(b.peeks > 0);
    el('hint').classList.toggle('hidden', !s.hintsMax);
    el('peek').classList.toggle('hidden', !s.peeksMax);
    el('nums').setAttribute('aria-pressed', String(showNums));
    el('pad').classList.toggle('hidden', !mine);
    el('quit').classList.toggle('hidden', !(m && busy));
    el('quit').textContent = s.phase === 'lobby' ? 'Cancel' : 'Stop';
    const ps = s.players || [], n = Math.max(3, Math.min(5, s.n || 3)), total = n * n - 1;
    el('racers').replaceChildren(...ps.map((p, k) => [p, k]).filter(([p]) => !(s.mode === 'solo' && app && p.id === app.clientId)).map(([p, k]) => {
      const sp = document.createElement('span'), nm = document.createElement('small'), bb = document.createElement('b'), l = document.createElement('small'), dot = document.createElement('i');
      dot.style.background = '#' + (/^[0-9a-f]{6}$/i.test(p.colour || '') ? p.colour : 'ffffff');
      nm.append(dot, (p.name || 'Player') + (app && p.id === app.clientId ? ' (you)' : ''));
      bb.textContent = p.done ? '✅ ' + fmt(p.secs) : (p.score || 0) + '/' + total;
      l.textContent = (p.taps || 0) + ' moves' + (s.mode === 'turns' && s.turn === k && s.phase !== 'over' ? ' · playing' : '');
      if (p.out && !p.done) sp.className = 'out';
      sp.append(nm, bb, l); return sp;
    }), ...[['Best tonight', s.best, s.bestName], ['Record', s.record, s.recordName]].filter(([, v]) => v > 0).map(([k, v, nm]) => {
      const sp = document.createElement('span'), a = document.createElement('small'), bb = document.createElement('b'), l = document.createElement('small');
      a.textContent = k + ' (' + n + ' x ' + n + ')'; bb.textContent = fmt(v); l.textContent = nm || ''; sp.append(a, bb, l); return sp;
    }));
    el('stats').textContent = '';
    if (b && s.phase !== 'lobby') {
      const st = [['⏱', clockNow()], ['👆', (mine ? local.moves : b.moves) + ' moves']];
      if (local.tiles) { let k = 0; local.tiles.forEach((v, p) => { if (v === p && v !== local.tiles.length - 1) k++; }); st.push(['✅', k + '/' + total]); }
      el('stats').replaceChildren(...st.map(([a, t]) => Object.assign(document.createElement('span'), { textContent: a + ' ' + t })));
    }
    const hint = !mine ? '' : myCtl() === 'body' ? 'Step left, right, towards the lights or back to slide a tile.' + (s.sensor ? ' (' + (s.sensor.ok ? s.sensor.n + ' ' + (s.sensor.n === 1 ? 'person' : 'people') + ' seen' : 'the sensor is not answering') + ')' : '')
      : myCtl() === 'motion' ? 'Tip the phone to slide; come back level between slides. Tapping works too.'
      : 'Tap a tile in line with the gap, or swipe. Keys: arrows.' + (s.mode === 'team' ? ' Everybody moves: wait a moment after your move.' : '');
    el('playHint').textContent = hint;
    el('playHint').classList.toggle('hidden', !hint);
    paint();
    let t = s.message || '';
    if (s.phase === 'lobby') t = m ? (i === 0 ? 'Waiting for friends: ask them to open this page and tap Join. Or Start now.' : 'You are in! Waiting for the start…') : ((ps[0] || {}).name || 'Someone') + ' wants to ' + (s.mode === 'team' ? 'play as a team' : 'race') + ': tap Join the game!';
    if (m && s.phase === 'ready') t = s.mode === 'turns' && s.turn !== i ? 'Not your turn yet: watch, then do it faster!' : EMO + ' ' + (s.title || 'The picture') + ': watch it get mixed up…';
    if (m && s.phase === 'playing') t = mine ? EMO + ' ' + (s.title || 'Make the picture whole!') : m.done ? 'You did it! Watch the others.' : m.out ? 'You are out of this game. Watch!' : 'Not your turn yet: watch, then do it faster!';
    if (m && s.phase === 'over' && s.winner) t = (m.done && (s.winners || []).includes(i)) || s.mode === 'team' || s.mode === 'solo' ? '🎉 ' + t : '😅 ' + t;
    say(t);
  };
  const fmt = (secs) => { const v = Math.max(0, Math.floor(Number(secs) || 0)); return Math.floor(v / 60) + ':' + String(v % 60).padStart(2, '0'); };
  const clockNow = () => {
    const m = me(), s = status;
    if (m && m.done) return fmt(m.secs);
    return s.playAt ? fmt((nowMs() - s.playAt) / 1000) : '0:00';
  };
  tickGame = () => {
    const s = status;
    if (s.phase === 'lobby' && s.lobbyEndsAt) return 'Starting in ' + secsLeft(s.lobbyEndsAt) + ' s';
    if (s.phase === 'ready' && s.startsAt) return 'Go in ' + secsLeft(s.startsAt) + ' s';
    if (s.phase === 'playing') {
      const st = el('stats').firstChild;
      if (st) st.textContent = '⏱ ' + clockNow();
      if (s.endsAt && secsLeft(s.endsAt) <= 60) return secsLeft(s.endsAt) + ' s left';
    }
    return '';
  };
  let cheered = 0, turnFor = '';
  onStatus = (o, s) => {
    const k = meIndex();
    if (k < 0) return;
    const key = s.game + ':' + s.turn;
    if (key !== turnFor && s.phase === 'ready' && (s.mode !== 'turns' || s.turn === k)) {   // a new game (or turn) of mine
      turnFor = key; tiltCentre(); local.moves = 0; local.until = 0;
      try { navigator.vibrate && navigator.vibrate([150, 80, 150]); } catch (e) {}
    }
    if (s.phase === 'over' && cheered !== s.game && ((s.winners || []).includes(k) || (s.mode === 'team' && s.winner) || s.newBest)) {
      cheered = s.game; try { navigator.vibrate && navigator.vibrate([120, 80, 120, 80, 300]); } catch (e) {}
    }
    const hb = serverBoard();
    if (hb && (hb.hint || hb.peekUntil)) animate();
  };
  el('go').addEventListener('click', () => {
    el('go').disabled = true;
    if (ctl === 'motion') motionAsk();
    send({ type: 'new', name: myName(), control: ctl, body: 'step', mode: choice.mode, size: choice.size, pic: choice.pic });
    say('Starting…'); setTimeout(render, 1500);
  });
  el('join').addEventListener('click', () => { if (ctl === 'motion') motionAsk(); send({ type: 'join', name: myName(), control: ctl, body: 'step' }); say('Joining…'); });
  el('startNow').addEventListener('click', () => send({ type: 'start' }));
  el('leave').addEventListener('click', () => send({ type: 'leave' }));
  el('quit').addEventListener('click', () => send({ type: 'quit' }));
