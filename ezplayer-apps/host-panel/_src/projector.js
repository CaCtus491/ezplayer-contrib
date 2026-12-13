  // This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
  // This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

  // ---- 📽️ the projector screen: this same page opened as config/#projector, on the computer that drives a projector or
  // a TV beside the lights (usually the EZPlayer computer over HDMI). No interaction: it follows the app being played
  // (or the one the host pins), shows its people, turns and scores (only what the app's status shows every phone; see
  // projview.mjs) and a big QR code to its visitors' page; when nothing is played, the apps on tonight with their codes.
  // Its settings are the private document "projector" (projview.mjs cleanProjector), set on the panel below.
  const PROJ = location.hash === '#projector';
  const PJ = { opts: PV.cleanProjector(null), snaps: {}, seen: {}, busyAt: {}, focus: null, focusAt: 0, lastOk: 0, optsAt: 0,
    page: 0, pageAt: 0, qrCache: new Map(), mxSrc: '', timer: 0, errors: [] };
  window.__projErr = PJ.errors;   // what went wrong while drawing (the tests read it; the screen just keeps going)
  const LOOPBACK = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|::1)$/i;
  const pageApps = (list) => list.filter((i) => manifest(i.appId).page && !/host-panel$/.test(i.appId));
  function projBase() {
    if (PJ.opts.base) return PJ.opts.base;
    return LOOPBACK.test(location.hostname) || !/^https?:$/.test(location.protocol) ? '' : location.origin;
  }
  const linkOf = (name) => { const b = projBase(); return b ? `${b}/apps/${encodeURIComponent(name)}/` : ''; };
  const shortOf = (url) => url.replace(/^https?:\/\//, '').replace(/\/$/, '');

  // ---- the theme: the one the host picked, else the theme of the night (the theme most of the switched-on apps are from)
  function projTheme(list) {
    let key = PJ.opts.theme;
    if (!DATA.themes.some((t) => t.key === key)) {
      const n = {};
      for (const i of list) { const t = i.enabled ? themeOf(i.appId) : null; if (t) n[t] = (n[t] || 0) + 1; }
      key = Object.keys(n).sort((a, b) => n[b] - n[a] || (b === DATA.theme) - (a === DATA.theme))[0] || DATA.theme;
    }
    return DATA.themes.find((t) => t.key === key) || DATA.themes[0];
  }
  const BACKS = { snow: ['❄', '❅', '•'], confetti: ['■', '▲', '●'], petals: ['🌸', '❀', '•'], bubbles: ['○', '◯', '•'], bats: ['🦇', '•', '✦'],
    leaves: ['🍂', '🍁', '•'], stars: ['★', '✦', '•'] };
  let bgKey = '';
  function projLook(th) {
    if (!th || bgKey === th.key) return;
    bgKey = th.key;
    const hex = (c, d) => (/^[0-9a-f]{6}$/i.test(c || '') ? '#' + c : d);
    document.body.style.setProperty('--pc', hex(th.colour, '#ffc83c'));
    document.body.style.setProperty('--pc2', hex((th.cols || [])[1], hex(th.colour, '#ffc83c')));
    const bg = el('pvBg'), chars = BACKS[th.back] || BACKS.snow, cols = (th.cols || []).map((c) => hex(c, '#fff'));
    bg.className = th.back === 'bubbles' ? 'up' : '';
    bg.replaceChildren(...Array.from({ length: 28 }, (_, k) => {
      const i = mk('i', { textContent: chars[k % chars.length] });
      const r = (n) => ((k * 7919 + n * 104729) % 1000) / 1000;   // the same places every time
      Object.assign(i.style, { left: `${r(1) * 100}vw`, fontSize: `${1.2 + r(2) * 2.6}vw`, animationDuration: `${14 + r(3) * 18}s`, animationDelay: `${-r(4) * 30}s`,
        color: th.back === 'snow' ? '#fff' : cols[k % Math.max(1, cols.length)] || '#fff' });
      return i;
    }));
    el('pvGreet').textContent = `${th.emoji || ''} ${th.greeting || th.name || ''}`;
  }

  // ---- a QR code drawn sharp on a canvas of about `px` pixels (whole pixels per module, the standard white border)
  function qrCanvas(url, px) {
    const key = url + '|' + px;
    if (PJ.qrCache.has(key)) return PJ.qrCache.get(key);
    const q = QR.qrCode(url);
    const c = mk('canvas');
    if (!q) return c;
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1)), mods = q.size + 8, k = Math.max(1, Math.ceil((px * dpr) / mods));
    c.width = c.height = mods * k;
    c.style.width = c.style.height = `${px}px`;   // drawn at whole pixels per module, shown at exactly px (every code the same size)
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#000';
    for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.dark(x, y)) g.fillRect((x + 4) * k, (y + 4) * k, k, k);
    c.dataset.url = url;
    c.setAttribute('aria-label', `QR code: ${url}`);
    if (PJ.qrCache.size > 60) PJ.qrCache.clear();
    PJ.qrCache.set(key, c);
    return c;
  }
  const noAddress = () => mk('div', { className: 'pvNoQr', textContent: "📱 To show a QR code here, set the address phones open in the host panel (📽️ Projector screen settings), e.g. http://192.168.1.10:3000" });

  // ---- which app the screen follows
  function projPick(list, now) {
    const run = pageApps(list).filter(isRunning);
    if (PJ.opts.follow !== 'auto') {
      const pin = pageApps(list).find((i) => i.name === PJ.opts.follow);
      if (pin) return pin;
    }
    let best = null, bestScore = 0;
    for (const i of run) {
      const v = PJ.seen[i.name]?.view, a = PV.activity(v) + (now - (PJ.seen[i.name]?.changedAt || 0) < 45000 && PV.activity(v) >= 1 ? 1 : 0);
      if (a >= 2) PJ.busyAt[i.name] = now;
      if (a > bestScore) { best = i; bestScore = a; }
    }
    const cur = run.find((i) => i.name === PJ.focus);
    const curScore = cur ? PV.activity(PJ.seen[cur.name]?.view) : 0;
    // the app on the screen stays while it is played (or for 40 s after, for its results), unless another is clearly busier
    if (cur && (curScore >= 2 || now - (PJ.busyAt[cur.name] || 0) < 40000) && !(best && bestScore >= curScore + 3)) return cur;
    return bestScore >= 2 ? best : null;
  }

  async function projRefresh() {
    clearTimeout(PJ.timer);
    const now = Date.now();
    try {
      apps = await api('/api/ezp/apps');
      if (now - PJ.optsAt > 10000) {
        PJ.optsAt = now;
        PJ.opts = PV.cleanProjector(await app.get('private', 'projector').catch(() => null));
      }
      const list = apps.instances || [];
      await Promise.all(pageApps(list).filter(isRunning).map(async (i) => {
        try { PJ.snaps[i.name] = await api(`/api/ezp/apps/${encodeURIComponent(i.name)}/status`); } catch (e) { /* the last one stays */ }
      }));
      for (const i of pageApps(list)) {
        const snap = PJ.snaps[i.name], st = isRunning(i) && snap && snap.state && typeof snap.state === 'object' ? snap.state : null;
        const view = st ? PV.viewOf(i.appId, st, now) : null;
        const sig = view ? JSON.stringify([view.phase, view.people.map((p) => [p.name, p.stats, p.turn]), view.message]) : '';
        const old = PJ.seen[i.name];
        PJ.seen[i.name] = { view, sig, changedAt: old && old.sig === sig ? old.changedAt : now };
      }
      PJ.lastOk = now;
    } catch (e) { /* the player is not answering: the screen keeps what it shows and tries again */ }
    projDraw();
    PJ.timer = setTimeout(projRefresh, 3000);
  }

  // ---- drawing (all text through textContent: a name never becomes HTML)
  function projDraw() {
    try { projDrawNow(); } catch (e) { PJ.errors.push(String(e && e.stack || e)); }
  }
  function projShape() {
    const sq = PJ.opts.shape === 'square' || (PJ.opts.shape === 'auto' && window.innerWidth / Math.max(1, window.innerHeight) < 1.55);
    document.body.classList.toggle('square', sq);
    return sq;
  }
  function projDrawNow() {
    const now = Date.now(), list = apps?.instances || [];
    const square = projShape();
    projLook(projTheme(list));
    el('pvClock').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    el('pvConn').hidden = !(PJ.lastOk === 0 ? now - PJ.startedAt > 10000 : now - PJ.lastOk > 10000);
    const f = projPick(list, now);
    if ((f?.name || null) !== PJ.focus) { PJ.focus = f?.name || null; PJ.focusAt = now; }
    const body = el('pvBody');
    if (!f) return projAttract(list, now, square);
    body.classList.remove('attract');
    // the matrix picture beside it (EZPlayer's Virtual Matrix), kept loaded while the screen changes around it
    const src = PJ.opts.model ? `${app.apiBase || ''}/matrix?model=${encodeURIComponent(PJ.opts.model)}` : '';
    body.classList.toggle('mx', !!src);
    if (src !== PJ.mxSrc) { PJ.mxSrc = src; el('pvMx').replaceChildren(...(src ? [mk('iframe', { src, title: 'The lights', tabIndex: -1 })] : [])); }
    const m = manifest(f.appId), v = PJ.seen[f.name]?.view;
    const main = [];
    main.push(mk('div', { className: 'pvHead' }, mk('div', { className: 'pvIcon', textContent: m.icon || '🎮' }),
      mk('div', { style: 'min-width:0' }, mk('div', { className: 'pvName', textContent: nameOf(f) }),
        mk('span', { className: 'pvPill', textContent: !isRunning(f) ? 'Not on right now' : v?.phaseText || 'On the lights' }))));
    if (v) {
      if (v.winner && ['finished', 'over', 'results', 'scored'].includes(v.phase)) main.push(mk('div', { className: 'pvWin', textContent: `🏆 ${v.winner}` }));
      if (v.message) main.push(mk('div', { className: 'pvMsg', textContent: v.message }));
      if (v.startsIn > 0) main.push(mk('div', { className: 'pvSoon', textContent: `⏱️ Starts in ${v.startsIn} s: scan the code and join!` }));
      if (v.progress) {
        const bar = mk('div', { className: 'pvBar' }, mk('i'), mk('span', { textContent: `${Math.round(v.progress.pct)}%${v.progress.text ? ' · ' + v.progress.text : ''}` }));
        bar.firstChild.style.width = `${v.progress.pct}%`;
        main.push(bar);
      }
      if (v.teams.length) main.push(mk('div', { className: 'pvTeams' }, ...v.teams.map((t) => {
        const d = mk('div', { className: 'pvTeam', textContent: `${t.name}: ${t.score}` });
        if (t.colour) d.style.setProperty('--tc', '#' + t.colour);
        return d;
      })));
      if (v.people.length) {
        const max = square ? 8 : 12, shown = v.people.slice(0, max);
        const seats = mk('div', { className: 'pvSeats' + (v.people.length > 6 ? ' many' : '') }, ...shown.map((p) => mk('div', { className: 'pvSeat' + (p.turn ? ' turn' : '') + (p.win ? ' win' : '') + (p.away ? ' away' : '') },
          mk('b', { textContent: `${p.win ? '🏆 ' : p.turn ? '▶ ' : ''}${p.name}${p.cpu ? ' 🤖' : ''}` }),
          mk('div', { className: 'st', textContent: [...p.stats, p.turn ? 'their turn' : '', p.away ? 'away' : ''].filter(Boolean).join(' · ') || ' ' }))));
        if (v.count > shown.length) seats.append(mk('div', { className: 'pvSeat', textContent: `+ ${v.count - shown.length} more` }));
        main.push(seats);
      }
      if (v.cards.length) main.push(mk('div', { className: 'pvRow' }, mk('span', { className: 'pvLbl', textContent: v.cardsLabel || 'Cards' }),
        ...v.cards.map((c) => mk('span', { className: 'pvCard' + (/[♥♦]/.test(c) ? ' red' : ''), textContent: c }))));
      if (v.dice.length) main.push(mk('div', { className: 'pvRow' }, ...v.dice.map((d) => mk('span', { className: 'pvDie', textContent: d }))));
      const chips = [...v.info];
      if (v.waitNames.length) chips.push(`⏳ Next: ${v.waitNames.join(', ')}${v.waiting > v.waitNames.length ? ` +${v.waiting - v.waitNames.length}` : ''}`);
      else if (v.waiting > 0) chips.push(`⏳ ${v.waiting} waiting`);
      if (!v.people.length && v.humans > 0) chips.push(`👥 ${v.humans} playing`);
      if (chips.length) main.push(mk('div', { className: 'pvRow' }, ...chips.slice(0, 8).map((t) => mk('span', { className: 'pvChip', textContent: t }))));
    } else if (!isRunning(f)) main.push(mk('div', { className: 'pvMsg', textContent: 'This app is not on the lights right now.' }));
    el('pvMain').replaceChildren(...main);
    // the way in: a big QR code and the short address
    const url = linkOf(f.name), side = el('pvSide');
    const px = Math.min(window.innerHeight * (square ? 0.42 : 0.5), window.innerWidth * (square ? 0.34 : 0.28));
    if (side.dataset.url !== url + px) {
      side.dataset.url = url + px;
      side.replaceChildren(url ? mk('div', { className: 'pvQr' }, mk('div', { className: 'say', textContent: '📱 Scan to play' }), qrCanvas(url, px), mk('div', { className: 'link', textContent: shortOf(url) })) : noAddress());
    }
  }

  // ---- nothing played: the apps on tonight, each with its QR code, a page at a time
  function projAttract(list, now, square) {
    const body = el('pvBody');
    body.classList.add('attract');
    body.classList.remove('mx');
    let tiles = pageApps(list).filter(isRunning);
    const later = !tiles.length;
    if (later) tiles = pageApps(list).filter((i) => i.enabled && i.state !== 'missing' && i.state !== 'failed');
    tiles.sort((a, b) => nameOf(a).localeCompare(nameOf(b), undefined, { sensitivity: 'base' }));
    const th = projTheme(list), per = square ? 4 : 6, pages = Math.max(1, Math.ceil(tiles.length / per));
    if (now - PJ.pageAt > 12000) { PJ.page = (PJ.page + 1) % pages; PJ.pageAt = now; }
    if (PJ.page >= pages) PJ.page = 0;
    const shown = tiles.slice(PJ.page * per, PJ.page * per + per);
    const main = [mk('div', { className: 'pvTitle', textContent: `${th?.emoji || '✨'} Play with the lights tonight!` })];
    if (!shown.length) {
      main.push(mk('div', { className: 'pvCenter' }, mk('div', { className: 'pvTitle', textContent: th?.greeting || 'Welcome!' }),
        mk('div', { className: 'pvSub', textContent: 'The games and the lights start soon.' })));
      el('pvMain').replaceChildren(...main);
      return;
    }
    main.push(mk('div', { className: 'pvSub', textContent: later ? 'Starting later tonight: come back soon!' : 'Point your phone camera at a code to join in' }));
    const n = shown.length, cols = square ? (n <= 1 ? 1 : 2) : n <= 1 ? 1 : n <= 2 ? 2 : n === 4 ? 2 : 3, rows = Math.ceil(n / cols);
    const grid = mk('div', { className: 'pvTiles' });
    grid.style.setProperty('--cols', String(cols));
    const boxes = [];
    for (const i of shown) {
      const url = linkOf(i.name), m = manifest(i.appId), v = PJ.seen[i.name]?.view;
      const t = mk('div', { className: 'pvTile' }, mk('div', { className: 'nm', textContent: `${m.icon || '🎮'} ${nameOf(i)}` }));
      const box = mk('div', { className: 'qrw' }, url ? null : noAddress());
      t.append(box);
      if (url) { t.append(mk('div', { className: 'link', textContent: shortOf(url) })); boxes.push([box, url]); }
      if (v && v.humans > 0) t.append(mk('div', { className: 'now', textContent: `👥 ${v.humans} playing now` }));
      grid.append(t);
    }
    main.push(grid);
    if (pages > 1) main.push(mk('div', { className: 'pvDots' }, ...Array.from({ length: pages }, (_, k) => mk('i', { className: k === PJ.page ? 'on' : '' }))));
    el('pvMain').replaceChildren(...main);
    // each code as big as the room left in its tile (measured once the tiles are laid out), in steps so they are cached
    // one size for every code on the page: the room of the smallest tile
    const px = boxes.length ? Math.floor(Math.min(...boxes.map(([b]) => { const r = b.getBoundingClientRect(); return Math.min(r.width, r.height); })) / 8) * 8 : 0;
    if (px >= 48) for (const [box, url] of boxes) box.append(qrCanvas(url, px));
  }

  function projBoot() {
    document.body.classList.add('proj');
    document.title = '📽️ ' + document.title;
    el('proj').hidden = false;
    PJ.startedAt = Date.now();
    const hint = mk('div', { className: 'pvHint', textContent: 'Press F11 for full screen (or click the screen)' });
    document.body.append(hint);
    setTimeout(() => hint.remove(), 12000);
    document.addEventListener('click', () => { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); });
    window.addEventListener('resize', () => { el('pvSide').dataset.url = ''; projDraw(); });
    projLook(projTheme([]));
    setInterval(projDraw, 1000);   // the clock and the countdowns; the data every 3 s
  }
  async function projStart() {
    try { app = EZApp.connect(); await app.ready; } catch (e) { return projRetry(`Could not reach the player (${e.message}).`); }
    if (app.apiBase === null || app.apiBase === undefined)
      return projMessage('Open the projector screen on the home network (on the EZPlayer computer: http://127.0.0.1:3000/apps/…/config/#projector).');
    projRefresh();
  }
  function projMessage(text) { el('pvBody').classList.add('attract'); el('pvMain').replaceChildren(mk('div', { className: 'pvCenter' }, mk('div', { className: 'pvSub', textContent: text }))); }
  function projRetry(text) { projMessage(`${text} Trying again in 20 seconds…`); setTimeout(() => location.reload(), 20000); }

  // ---- its settings, on the panel (home network only, like the rest of the panel)
  let projModels = null;
  async function projSettingsLoad() {
    let o = null;
    try { o = await app.get('private', 'projector'); } catch (e) { /* none saved yet */ }
    PJ.opts = PV.cleanProjector(o);
    if (projModels === null) {
      projModels = [];
      try { const r = await fetch(`${app.apiBase}/api/ezp/overlays/targets`, { cache: 'no-store' }); if (r.ok) projModels = ((await r.json()).targets || []).map((t) => String(t.model)).filter(Boolean); } catch (e) { /* no models listed */ }
    }
    projSettingsFill();
  }
  function projSettingsFill() {
    const o = PJ.opts, list = pageApps(apps?.instances || []).sort((a, b) => nameOf(a).localeCompare(nameOf(b), undefined, { sensitivity: 'base' }));
    el('pBase').value = o.base;
    el('pBase').placeholder = LOOPBACK.test(location.hostname) ? 'http://192.168.1.10:3000' : location.origin;
    el('pFollow').replaceChildren(new Option('🪄 Automatic: the app being played now (the apps on tonight when none)', 'auto'),
      ...list.map((i) => new Option(`📌 Always ${manifest(i.appId).icon || ''} ${nameOf(i)} (${i.name})`, i.name)));
    if (o.follow !== 'auto' && !list.some((i) => i.name === o.follow)) el('pFollow').append(new Option(`📌 ${o.follow} (not installed now)`, o.follow));
    el('pFollow').value = o.follow;
    el('pTheme').replaceChildren(new Option('🎨 The theme of the night (from the apps switched on)', ''), ...DATA.themes.map((t) => new Option(`${t.emoji} ${t.name}`, t.key)));
    el('pTheme').value = DATA.themes.some((t) => t.key === o.theme) ? o.theme : '';
    const models = [...new Set([...(projModels || []), ...(o.model ? [o.model] : [])])];
    el('pModel').replaceChildren(new Option('None: only the scores and the QR code', ''), ...models.map((m) => new Option(`🖼️ ${m}`, m)));
    el('pModel').value = o.model;
    el('pShape').value = o.shape;
    el('pHere').disabled = LOOPBACK.test(location.hostname) || !/^https?:$/.test(location.protocol);
    el('projLink').textContent = `${location.origin}${location.pathname}#projector`;
  }
  function projSettingsInit() {
    el('pHere').addEventListener('click', () => { el('pBase').value = location.origin; });
    el('pSave').addEventListener('click', async () => {
      const raw = { base: el('pBase').value, follow: el('pFollow').value, theme: el('pTheme').value, model: el('pModel').value, shape: el('pShape').value };
      const o = PV.cleanProjector(raw);
      if (raw.base.trim() && !o.base) { say('That address does not look right: write it like http://192.168.1.10:3000'); return; }
      try { await app.put('private', 'projector', o); PJ.opts = o; say('Projector screen settings saved (an open projector screen takes them within 10 seconds).'); }
      catch (e) { say(`Could not save: ${e.message}`); }
    });
  }
