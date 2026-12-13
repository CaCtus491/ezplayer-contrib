  // ---- Charity Meter: the cause, the goal, the progress, where to give, and a cheer ----
  // No money goes through this page: no amounts typed, no payment links. "💖 I gave!" (or a shake of the phone, when the
  // settings allow it) only sends { type: 'cheer' }: a short sparkle on the lights. Nothing about the visitor is sent
  // (no name), and the app keeps nothing about them. The motion sensor needs the page opened in https; on an iPhone the
  // visitor allows Motion once.
  // (what the status holds is checked before use: a broken status must not break the page)
  el('namePanel').classList.add('hidden');
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const txt = (v) => (typeof v === 'string' ? v : '');
  const hexc = (v, d) => (typeof v === 'string' && /^[0-9a-f]{6}$/i.test(v) ? '#' + v : d);
  const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* */ } };
  let cheeredAt = 0, thanksUntil = 0;
  const waitLeft = () => Math.max(0, Math.ceil((cheeredAt + (Number.isFinite(status.cheerWait) ? status.cheerWait : 30) * 1000 - Date.now()) / 1000));

  function cheer(how) {
    if (!app || status.phase === 'unconfigured' || !status.cheers || waitLeft() > 0) return;
    cheeredAt = Date.now(); thanksUntil = Date.now() + 4000;
    send({ type: 'cheer', how }); buzz([30, 40, 30]);
    render();
  }
  el('cheer').addEventListener('click', () => cheer('tap'));

  // 📱 shake to cheer (asked for on a tap: iPhones allow the sensor only then)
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
    if (!shakeOn || !obj(status.ways).shake) return;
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
    if (m > 15 && Date.now() - lastShake > 1500) { lastShake = Date.now(); cheer('shake'); }
  }
  el('shakeBtn').addEventListener('click', async () => {
    if (!shakeOn && !(await motionAsk())) return;
    shakeOn = !shakeOn; render();
  });

  draw = () => {
    const s = status, W = obj(s.words), C = obj(s.cols);
    const meter = el('meter');
    meter.style.setProperty('--fill', hexc(C.fill, '#ff2a4a'));
    meter.style.setProperty('--tx', hexc(C.text, '#ffd23f'));
    el('emoji').textContent = txt(W.emoji) || '💝';
    el('cause').textContent = txt(s.cause) || txt(W.cause);
    const pct = Number.isFinite(s.pct) ? Math.max(0, s.pct) : 0, shown = Math.floor(pct);
    el('barFill').style.width = Math.min(100, pct) + '%';
    el('bar').setAttribute('aria-valuenow', String(Math.min(100, shown)));
    const nums = el('nums');
    const amount = s.show !== 'percent' && txt(s.totalText) && txt(s.goalText);
    nums.replaceChildren();
    if (amount) nums.append(txt(s.totalText) + ' of ' + txt(s.goalText));
    if (s.show !== 'amount' || !amount) {
      const p = document.createElement(amount ? 'small' : 'span'); p.textContent = shown + '% ' + (txt(W.ofGoal) || 'of the goal'); nums.append(p);
    }
    const cel = obj(s.cel), party = el('party');
    if (cel.kind) { party.textContent = (cel.kind === 'goal' ? '🎉 ' : '✨ ') + txt(cel.text); party.classList.remove('hidden'); }
    else if (s.reached) { party.textContent = '🎉 ' + (txt(W.goalReached) || 'Goal reached!') + ' ' + txt(s.thanks); party.classList.remove('hidden'); }
    else party.classList.add('hidden');
    el('wherePanel').classList.toggle('hidden', !txt(s.where));
    el('where').textContent = txt(s.where);
    // the cheer
    const b = el('cheer'), left = waitLeft(), off = !s.cheers || s.phase === 'unconfigured';
    b.classList.toggle('hidden', !s.cheers);
    b.disabled = !app || off || left > 0;
    b.classList.toggle('done', left > 0);
    b.textContent = left > 0 ? (Date.now() < thanksUntil ? '💖 Thank you! ✨' : '💖 Again in ' + left + ' s') : (txt(W.cheer) || '💖 I gave!');
    const ways = obj(s.ways);
    el('shakeBtn').classList.toggle('hidden', !s.cheers || !ways.shake || !motionOk());
    el('shakeBtn').textContent = '📱 Shake to cheer: ' + (shakeOn ? 'on' : 'off'); el('shakeBtn').setAttribute('aria-pressed', String(shakeOn));
    const tips = [];
    if (s.cheers) tips.push('Gave? Tap the button: the lights sparkle for you.' + (Number.isFinite(s.cheerCount) && s.cheerCount > 0 ? ' 💖 ' + s.cheerCount + ' cheer' + (s.cheerCount === 1 ? '' : 's') + ' tonight.' : ''));
    if (ways.body && obj(s.sensor).ok) tips.push('🧍 Or take a step towards the lights.');
    el('cheerHint').textContent = tips.join(' ');
    say(txt(s.message));
  };
  tickGame = () => {
    const b = el('cheer');
    if (b && waitLeft() >= 0 && status.cheers) {
      const left = waitLeft(), want = left > 0 ? (Date.now() < thanksUntil ? '💖 Thank you! ✨' : '💖 Again in ' + left + ' s') : (txt(obj(status.words).cheer) || '💖 I gave!');
      if (b.textContent !== want) { b.textContent = want; b.disabled = !app || left > 0 || status.phase === 'unconfigured'; b.classList.toggle('done', left > 0); }
    }
    return '';
  };
