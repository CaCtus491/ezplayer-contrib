  // ---- Wish Tree: write or pick a wish, pick its colour, send it; then find your light on the tree ----
  // Nothing about the visitor is sent but the wish and the colour (no name). The status never holds a client id: each
  // wish carries a hash of its phone (owner.mjs, included here), so this phone finds its own wishes in status.owners.
  // 📱 Shake to send (when the settings allow it): a shake sends the wish written, or, once it is on the tree, makes the
  // light sparkle again. The motion sensor needs the page opened in https; on an iPhone the visitor allows Motion once.
  // (what the status holds is checked before use: a broken status must not break the page)
//@include owner.mjs
  el('namePanel').classList.add('hidden');
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const arr = (v) => (Array.isArray(v) ? v : []);
  const txt = (v) => (typeof v === 'string' ? v : '');
  const hexc = (v, d) => (typeof v === 'string' && /^[0-9a-f]{6}$/i.test(v) ? '#' + v : d);
  const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* */ } };
  let colour = 0, myHash = '', sentAt = 0, findUntil = 0, picked = '';
  const mine = () => { if (app && !myHash) myHash = ownerOf(app.clientId); return myHash ? obj(obj(status.owners)[myHash]) : {}; };
  const ready = () => !!app && status.phase !== 'unconfigured' && Array.isArray(status.colors);
  const waitLeft = () => {
    const m = mine(), at = Math.max(Number.isFinite(m.at) ? m.at : 0, sentAt);
    return at ? Math.max(0, Math.ceil((at + (Number.isFinite(status.waitSecs) ? status.waitSecs : 180) * 1000 - nowMs()) / 1000)) : 0;
  };
  const clock = (s) => (s >= 60 ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : s + ' s');

  function sendWish() {
    if (!ready() || waitLeft() > 0) return;
    const t = el('text').value.trim();
    if (!t) { el('note').textContent = status.free === false ? 'Pick a wish first.' : 'Write or pick a wish first.'; lastNoteAt = Date.now(); return; }
    send({ type: 'wish', text: t, color: colour });
    sentAt = nowMs(); findUntil = Date.now() + (Number.isFinite(status.sparkleSecs) ? status.sparkleSecs : 8) * 1000;
    el('text').value = ''; picked = ''; buzz([30, 40, 30]);
    render();
  }
  function findLight() {
    if (!ready() || !(mine().k > 0)) return;
    send({ type: 'find' });
    findUntil = Date.now() + (Number.isFinite(status.sparkleSecs) ? status.sparkleSecs : 8) * 1000; buzz(40);
    render();
  }
  el('send').addEventListener('click', sendWish);
  el('find').addEventListener('click', findLight);
  el('text').addEventListener('input', () => { picked = ''; render(); });
  el('text').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); sendWish(); } });

  // 📱 shake to send (asked for on a tap: iPhones allow the sensor only then)
  const motionOk = () => typeof window.DeviceMotionEvent !== 'undefined' && window.isSecureContext !== false;
  let shakeOn = false, listening = false, lastShake = 0, gAvg = null;
  async function motionAsk() {
    try {
      if (window.DeviceMotionEvent && typeof DeviceMotionEvent.requestPermission === 'function') {
        const r = await DeviceMotionEvent.requestPermission();
        if (r === 'denied') { el('note').textContent = 'The motion sensor was not allowed: tap the button instead.'; lastNoteAt = Date.now(); return false; }
      }
    } catch (e) { /* asked outside a tap, or not needed */ }
    if (!listening) { addEventListener('devicemotion', onShake); listening = true; }
    return true;
  }
  function onShake(e) {
    if (!shakeOn || !status.shake) return;
    let m = 0;
    const a = e.acceleration;
    if (a && a.x != null) m = Math.hypot(a.x, a.y || 0, a.z || 0);
    else {
      const g = e.accelerationIncludingGravity; if (!g || g.x == null) return;
      const v = [g.x, g.y || 0, g.z || 0];
      if (!gAvg) gAvg = v.slice();
      gAvg = gAvg.map((x, i) => x * 0.9 + v[i] * 0.1);
      m = Math.hypot(v[0] - gAvg[0], v[1] - gAvg[1], v[2] - gAvg[2]);
    }
    if (m > 15 && Date.now() - lastShake > 1500) {
      lastShake = Date.now();
      if (el('text').value.trim() && waitLeft() === 0) sendWish(); else findLight();
    }
  }
  el('shakeBtn').addEventListener('click', async () => {
    if (!shakeOn && !(await motionAsk())) return;
    shakeOn = !shakeOn; render();
  });

  draw = () => {
    const s = status, W = obj(s.words), on = ready();
    el('countPanel').classList.toggle('hidden', !on);
    el('wishPanel').classList.toggle('hidden', !on);
    el('send').classList.toggle('hidden', !on);
    const tonight = Number.isFinite(s.tonight) ? s.tonight : 0, count = Number.isFinite(s.count) ? s.count : 0;
    el('count').textContent = (txt(W.emoji) || '🌟') + ' ' + tonight + ' wish' + (tonight === 1 ? '' : 'es') + ' tonight';
    el('countSub').textContent = !count ? 'The tree is waiting for its first wish. Be the first!'
      : count + ' light' + (count === 1 ? '' : 's') + ' on the tree' + (s.full ? ' (full: a new wish takes the place of the oldest)' : '') + (s.moment ? ' ✨ A wish moment!' : '');
    // the wish
    const free = s.free !== false;
    el('text').classList.toggle('hidden', !free);
    el('textLabel').textContent = free ? 'Your wish' : 'Pick a wish';
    if (txt(W.placeholder)) el('text').placeholder = txt(W.placeholder);
    const sug = arr(s.suggestions).filter((x) => typeof x === 'string');
    const box = el('suggestions');
    if (box.dataset.k !== sug.join('\n') + '|' + picked) {
      box.dataset.k = sug.join('\n') + '|' + picked;
      box.replaceChildren(...sug.map((p) => {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = p; b.setAttribute('aria-pressed', String(p === picked));
        b.addEventListener('click', () => { el('text').value = p; picked = p; render(); }); return b;
      }));
    }
    const cols = arr(s.colors).filter((c) => typeof c === 'string');
    if (colour >= cols.length) colour = 0;
    const sw = el('colours');
    if (sw.dataset.k !== cols.join() + '|' + colour) {
      sw.dataset.k = cols.join() + '|' + colour;
      sw.replaceChildren(...cols.map((c, i) => {
        const b = document.createElement('button'); b.type = 'button'; b.style.background = hexc(c, '#fff'); b.style.color = hexc(c, '#fff');
        b.setAttribute('aria-label', 'Colour ' + (i + 1)); b.setAttribute('aria-pressed', String(i === colour));
        b.addEventListener('click', () => { colour = i; render(); }); return b;
      }));
    }
    // sending, and the wait
    const left = waitLeft(), b = el('send');
    b.disabled = !on || left > 0 || !el('text').value.trim();
    b.textContent = left > 0 ? '🌟 Another wish in ' + clock(left) : (txt(W.button) || '🌟 Hang my wish');
    // my light
    const m = mine(), has = on && m.k > 0;
    el('find').classList.toggle('hidden', !has);
    el('find').classList.toggle('on', Date.now() < findUntil);
    el('find').textContent = Date.now() < findUntil ? '✨ Look for the sparkling light!' : '✨ Find my light';
    el('mine').classList.toggle('hidden', !has);
    el('mine').textContent = has ? (m.k === 1 ? 'Your wish is on the tree.' : 'Your ' + m.k + ' wishes are on the tree.') + ' Tap to make ' + (m.k === 1 ? 'it' : 'them') + ' sparkle.' : '';
    el('shakeBtn').classList.toggle('hidden', !on || !s.shake || !motionOk());
    el('shakeBtn').textContent = '📱 Shake to send: ' + (shakeOn ? 'on' : 'off'); el('shakeBtn').setAttribute('aria-pressed', String(shakeOn));
    // the newest wishes (only when the host lets visitors see them)
    const list = s.showOthers && Array.isArray(s.latest) ? s.latest.filter((x) => x && typeof x.t === 'string') : [];
    el('latestPanel').classList.toggle('hidden', !on || !list.length);
    const lb = el('latest'), lk = JSON.stringify(list);
    if (lb.dataset.k !== lk) {
      lb.dataset.k = lk;
      lb.replaceChildren(...list.map((x) => { const d = document.createElement('div'), i = document.createElement('i'); i.style.background = hexc(x.c, '#fff'); i.style.color = hexc(x.c, '#fff'); d.append(i, x.t); return d; }));
    }
    say(on ? (Date.now() < findUntil ? '✨ Your light is sparkling on the tree!' : '') : txt(s.message) || 'Connecting...');
  };
  tickGame = () => {
    const b = el('send');
    if (b && ready()) {
      const left = waitLeft(), want = left > 0 ? '🌟 Another wish in ' + clock(left) : (txt(obj(status.words).button) || '🌟 Hang my wish');
      if (b.textContent !== want) render();
      if (el('find').classList.contains('on') !== (Date.now() < findUntil)) render();
    }
    return '';
  };
