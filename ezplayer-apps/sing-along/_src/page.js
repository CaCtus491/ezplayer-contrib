  // ---- Sing-Along Lyrics: the song playing and its lyrics, in time ----
  // The lyrics come once per song (the public "lyrics" document; if this phone cannot read it, it asks and they come in
  // the status for a few seconds); then the status only says where the song is (pos at the app's time t), about once a
  // second, and the words move on here between them. Nothing is typed and no name is asked: the page only sends
  // { type: 'with', play } once per song (counted, to say how many sing along) and { type: 'need' } when it has no lyrics.
  el('namePanel').classList.add('hidden');
//@include timeline.mjs
  const SIZES = [['S', 0.82], ['M', 1], ['L', 1.25], ['XL', 1.55]];
  let sizeI = 1;
  try { const v = localStorage.getItem('saSize'); if (v !== null && Number(v) >= 0 && Number(v) < SIZES.length) sizeI = Number(v); } catch (e) { /* no storage */ }
  function applySize() {
    el('size').textContent = '🔠 Text size: ' + SIZES[sizeI][0];
    el('box').style.setProperty('--fs', SIZES[sizeI][1]); el('all').style.setProperty('--fs', SIZES[sizeI][1]);
  }
  el('size').addEventListener('click', () => { sizeI = (sizeI + 1) % SIZES.length; try { localStorage.setItem('saSize', String(sizeI)); } catch (e) { /* */ } applySize(); });
  applySize();

  // the app's clock: each status carries its time t; the smallest delay seen lately is the truest (a status read late by
  // a poll only looks older), so the offset is the largest (t - arrival) of the last 30 seconds
  const samples = [];
  let offset = 0;
  let lyr = null, lyrKey = '', fetchKey = '', fetchAt = 0, fails = 0, needAt = 0, sentWith = -1;
  const okLyr = (d, key) => d && typeof d === 'object' && d.key === key && Array.isArray(d.lines) && (d.kind === 'timed' || d.kind === 'plain');
  function sample(t) {
    const now = Date.now();
    samples.push([now, t - now]);
    while (samples.length > 60 || (samples.length && now - samples[0][0] > 30000)) samples.shift();
    offset = Math.max(...samples.map((x) => x[1]));
  }
  // at the start of each song a few more looks at the status, a moment apart: a phone that reads the status by polling
  // (no live socket) finds a fresh one among them sooner, so its clock is right from the first lines
  let burstPlay = -1;
  function burst(n) {
    if (n <= 0 || !app) return;
    setTimeout(() => {
      app.status().then((snap) => { if (snap && snap.state && typeof snap.state.t === 'number') sample(snap.state.t); }).catch(() => {}).then(() => burst(n - 1));
    }, 300 + Math.random() * 300);
  }
  onStatus = (old, s) => {
    if (typeof s.t === 'number') sample(s.t);
    if (s.phase === 'song' && s.run && s.play !== burstPlay) { burstPlay = s.play; burst(8); }
    if (s.key && s.key !== lyrKey && okLyr(s.lyr, s.key)) { lyr = s.lyr; lyrKey = s.key; drawn = ''; }
    getLyrics();
  };
  function getLyrics() {
    const key = status.key;
    if (!app || !key || key === lyrKey || fetchKey || Date.now() - fetchAt < 1000) return;
    fetchKey = key; fetchAt = Date.now();
    app.get('public', 'lyrics').then((d) => {
      if (okLyr(d, key)) { lyr = d; lyrKey = key; fails = 0; drawn = ''; render(); } else fails++;   // not saved yet: again in a second
    }).catch(() => { fails++; }).then(() => {
      fetchKey = '';
      if (fails >= 3 && key !== lyrKey && Date.now() - needAt > 8000) { needAt = Date.now(); send({ type: 'need' }); }
    });
  }
  const songPos = () => {
    const s = status;
    if (typeof s.pos !== 'number' || typeof s.t !== 'number') return 0;
    return s.pos + (s.run ? Date.now() + offset - s.t : 0);
  };
  const mine = () => (lyr && lyrKey === status.key ? lyr : null);

  function words(L) {
    const w = Array.isArray(L.w) && L.w.length ? L.w : String(L.t || '').split(' ').map((t) => ({ t }));
    return w.map((x, i) => { const sp = document.createElement('span'); sp.textContent = x.t; sp.dataset.i = i; return sp; });
  }
  const lineText = (L) => (L ? (Array.isArray(L.w) && L.w.length ? L.w.map((x) => x.t).join(' ') : String(L.t || '')) : '');

  // the lines: rebuilt when the line changes, only the classes of the words when a word changes, the wipe every frame
  let drawn = '';
  function frame() {
    requestAnimationFrame(frame);
    const L = mine();
    if (!L || L.kind !== 'timed' || status.phase !== 'song') return;
    const v = view(L, songPos());
    const key = lyrKey + '|' + v.li + '|' + v.state;
    const cur = el('cur');
    if (key !== drawn) {
      drawn = key;
      const line = v.li >= 0 ? L.lines[v.li] : null;
      el('prev').textContent = v.li > 0 ? lineText(L.lines[v.li - 1]) : '';
      cur.className = 'saCur' + (v.state === 'soon' ? ' soon' : '') + (!line ? ' music' : '');
      if (line) cur.replaceChildren(...words(line)); else cur.textContent = v.state === 'end' ? '♪' : '♪ ♪ ♪';
      el('next').textContent = v.next >= 0 ? lineText(L.lines[v.next]) : '';
      el('next2').textContent = v.next >= 0 && v.next + 1 < L.lines.length ? lineText(L.lines[v.next + 1]) : '';
    }
    if (v.li < 0) return;
    for (const sp of cur.children) {
      const i = Number(sp.dataset.i);
      const now = v.state === 'sing' && i === v.wi, sung = v.state === 'done' || (v.state === 'sing' && i < v.sung && !now);
      sp.className = now ? 'now' : sung ? 'sung' : '';
      if (now) sp.style.setProperty('--p', Math.round(v.wp * 100) + '%');
    }
  }
  requestAnimationFrame(frame);

  let allKey = '';
  draw = () => {
    const s = status, song = s.phase === 'song', L = mine();
    el('waitPanel').hidden = song;
    el('songPanel').hidden = !song;
    el('waitText').textContent = s.phase === 'unconfigured' ? 'No lyrics yet' : 'Waiting for the next song…';
    el('song').textContent = s.song || '…';
    el('paused').hidden = !s.paused;
    const timed = song && L && L.kind === 'timed', plain = song && L && L.kind === 'plain';
    el('box').hidden = !timed;
    el('all').hidden = !plain;
    el('none').hidden = !(song && !s.key && !s.looking);
    if (plain && allKey !== lyrKey) {
      allKey = lyrKey;
      el('all').replaceChildren(...L.lines.map((x) => { const p = document.createElement('p'); if (x.t) p.textContent = x.t; else p.className = 'gap'; return p; }));
      el('all').scrollTop = 0;
    }
    if (song && s.key && !L) say('Getting the lyrics…');
    else say(s.message || '');
    el('count').textContent = song && s.key && s.n > 1 ? '🎤 ' + s.n + ' phones singing along' : '';
    // counted once per song, while the page is seen with the lyrics on it
    if (app && song && L && s.play !== sentWith && document.visibilityState !== 'hidden') { sentWith = s.play; send({ type: 'with', play: s.play }); }
  };
  setInterval(() => { if (status.key && status.key !== lyrKey) { getLyrics(); render(); } }, 1000);
