  let font = 'classic', style = 'normal';   // the visitor's letters, kept on the phone
  try { font = localStorage.getItem('msgFont') || 'classic'; style = localStorage.getItem('msgStyle') || 'normal'; } catch (e) {}
  let tab = 'text', colour = 1, fx = '', gif = '', gifKey = '', pen = 2, grid = null, gw = 0, gh = 0, painting = false;
  let where = '';   // the place picked ('all' = Everywhere), remembered on the phone
  try { where = localStorage.getItem('msgPlace') || ''; } catch (e) {}
  el('namePanel').classList.add('hidden');
  const TABS = [['text', '💬 Message'], ['gif', '🎞️ Picture'], ['fx', '✨ Effect'], ['draw', '🖌️ Draw']];
  function swatches(box, cur, set, from = 1) {
    box.replaceChildren(...(status.colors || []).slice(from).map((c, k) => {
      const i = k + from, b = document.createElement('button'); b.type = 'button'; b.style.background = '#' + c; b.setAttribute('aria-label', 'Colour ' + i);
      b.setAttribute('aria-pressed', String(i === cur)); b.addEventListener('click', () => { set(i); render(); }); return b;
    }));
  }
  function paint(e) {
    const r = el('canvas').getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * gw), y = Math.floor((e.clientY - r.top) / r.height * gh);
    if (x < 0 || y < 0 || x >= gw || y >= gh) return;
    grid[y * gw + x] = pen; drawCanvas();
  }
  function drawCanvas() {
    const c = el('canvas'), g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, gw, gh);
    for (let i = 0; i < grid.length; i++) if (grid[i]) { g.fillStyle = '#' + status.colors[grid[i]]; g.fillRect(i % gw, Math.floor(i / gw), 1, 1); }
  }
  el('canvas').addEventListener('pointerdown', (e) => { painting = true; el('canvas').setPointerCapture(e.pointerId); paint(e); });
  el('canvas').addEventListener('pointermove', (e) => { if (painting) paint(e); });
  el('canvas').addEventListener('pointerup', () => { painting = false; });
  el('clear').addEventListener('click', () => { grid.fill(0); drawCanvas(); });
  // the places visitors can pick (the ones ready), and Everywhere when the show allows it
  const placesOf = (s) => (s.places || []).filter((p) => p.ready !== false);
  function chosen(s) {
    const ps = placesOf(s);
    if (where === 'all' && s.everywhere) return { id: 'all', name: 'Everywhere', emoji: '✨', allow: { text: true, gif: false, fx: false, draw: false }, all: true };
    return ps.find((p) => p.id === where) || (s.everywhere && ps.length > 1 && !where ? { id: 'all', name: 'Everywhere', emoji: '✨', allow: { text: true }, all: true } : ps[0]) || null;
  }
  draw = () => {
    const s = status, ps = placesOf(s), pl = chosen(s);
    // "Where": only when there is more than one place (one place looks like before)
    const opts = ps.map((p) => [p.id, p.emoji + ' ' + p.name + ((p.queue || []).length ? ' · ' + p.queue.length + ' waiting' : '')]);
    if (s.everywhere) opts.push(['all', '✨ Everywhere']);
    el('wherePanel').classList.toggle('hidden', opts.length < 2);
    seg(el('where'), opts, pl ? pl.id : '', (v) => { where = v; try { localStorage.setItem('msgPlace', v); } catch (e) {} });
    const a = (pl && pl.allow) || {};
    const tabs = TABS.filter(([k]) => a[k]);
    if (!tabs.some(([k]) => k === tab) && tabs.length) tab = tabs[0][0];
    seg(el('tabs'), tabs, tab, (v) => { tab = v; });
    el('tabs').classList.toggle('hidden', tabs.length < 2);
    el('pText').classList.toggle('hidden', tab !== 'text'); el('pGif').classList.toggle('hidden', tab !== 'gif'); el('pFx').classList.toggle('hidden', tab !== 'fx'); el('pDraw').classList.toggle('hidden', tab !== 'draw');
    el('text').classList.toggle('hidden', s.free === false); el('textLabel').textContent = s.free === false ? 'Pick a message' : 'Your message';
    el('presets').replaceChildren(...(s.presets || []).map((p) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = p; b.addEventListener('click', () => { el('text').value = p; }); return b; }));
    swatches(el('colours'), colour, (v) => { colour = v; });
    const chips = (box, list, cur, cls, pick) => box.replaceChildren(...list.map(([k, n]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; if (cls) b.className = cls + k; b.setAttribute('aria-pressed', String(k === cur)); b.addEventListener('click', () => { pick(k); render(); }); return b; }));
    const fl = s.fonts || [['classic', 'Classic']], sl = s.styles || [['normal', 'Normal']];
    if (!fl.some(([k]) => k === font)) font = fl[0][0];
    if (!sl.some(([k]) => k === style)) style = sl[0][0];
    chips(el('fonts'), fl, font, '', (k) => { font = k; try { localStorage.setItem('msgFont', k); } catch (e) {} });
    chips(el('styles'), sl, style, 'st-', (k) => { style = k; try { localStorage.setItem('msgStyle', k); } catch (e) {} });
    for (const [k, l] of [['fonts', fl], ['styles', sl]]) { el(k).classList.toggle('hidden', l.length < 2); el(k + 'Label').classList.toggle('hidden', l.length < 2); }   // one choice: nothing to pick
    el('fxs').replaceChildren(...(s.fx || []).map(([k, n]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.setAttribute('aria-pressed', String(k === fx)); b.addEventListener('click', () => { fx = k; render(); }); return b; }));
    swatches(el('pens'), pen, (v) => { pen = v; }, 0);
    const gl = s.gifs || [];
    if (!gl.some(([f]) => f === gif)) gif = '';
    const gk = JSON.stringify(gl) + gif;
    if (gk !== gifKey) {   // the pictures are drawn again only when the list or the choice changes, so they keep animating
      gifKey = gk;
      el('gifs').replaceChildren(...gl.map(([f, n]) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', String(f === gif));
        const im = document.createElement('img'); im.src = 'gifs/' + f; im.alt = ''; b.append(im, n); b.addEventListener('click', () => { gif = f; render(); }); return b; }));
    }
    const ds = pl && pl.drawSize;   // each matrix has its own shape
    if (ds && (ds[0] !== gw || ds[1] !== gh)) {
      [gw, gh] = ds; grid = new Uint8Array(gw * gh); el('canvas').width = gw; el('canvas').height = gh;
      el('canvas').style.aspectRatio = gw + ' / ' + gh; el('canvas').style.maxHeight = '55vh'; el('canvas').style.width = 'auto'; el('canvas').style.maxWidth = '100%';
    }
    if (grid) drawCanvas();
    el('send').disabled = !app || s.phase === 'unconfigured' || !pl || !tabs.length;
    // what is showing in the place picked, and where this phone's request is (in any place)
    const many = ps.length > 1, mineNow = ps.find((p) => p.now && app && p.now.id === app.clientId);
    let t = s.message || '';
    if (pl && !pl.all) t = pl.now ? 'On ' + (many ? pl.emoji + ' ' + pl.name : 'the lights') + ' now: ' + pl.now.label : (many ? pl.emoji + ' ' + pl.name + ': nothing showing. Send yours!' : t);
    let mine = null;
    for (const p of ps) { const i = (p.queue || []).findIndex((q) => app && q.id === app.clientId); if (i >= 0 && (!mine || i < mine.i)) mine = { i, p }; }
    if (mineNow) t = '✨ Yours is on ' + (many ? mineNow.emoji + ' ' + mineNow.name : 'the lights') + ' now!';
    else if (mine) t = (mine.i === 0 ? 'Yours is next' : 'Yours is number ' + (mine.i + 1) + ' in line') + (many ? ' on ' + mine.p.emoji + ' ' + mine.p.name : '') + '!';
    else if (app && (s.checking || []).includes(app.clientId)) t = '🔎 Checking your message…';
    if (!many && pl && pl.kind === 'house') t += (t ? ' · ' : '') + '🏠 Showing along the house';
    say(t);
  };
  el('send').addEventListener('click', () => {
    const pl = chosen(status), place = pl ? pl.id : undefined;
    if (tab === 'text') { const t = el('text').value.trim(); if (!t) { el('note').textContent = 'Write or pick a message first.'; return; } send({ type: 'text', text: t, color: colour, font, style, place }); }
    else if (tab === 'gif') { if (!gif) { el('note').textContent = 'Pick a picture first.'; return; } send({ type: 'gif', f: gif, place }); }
    else if (tab === 'fx') { if (!fx) { el('note').textContent = 'Pick an effect first.'; return; } send({ type: 'fx', fx, place }); }
    else { if (!grid.some((v) => v)) { el('note').textContent = 'Draw something first.'; return; } send({ type: 'draw', w: gw, h: gh, px: Array.from(grid).join(''), place }); }
    el('send').disabled = true; say('Sending…'); setTimeout(render, 1200);
  });
