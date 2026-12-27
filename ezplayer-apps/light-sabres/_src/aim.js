  // ---- 🎯 the aim tool: the host steers a real head and sets the four edges of its box (the private document "limits":
  // { head: { left, right, top, bottom } }, 16-bit pan and tilt values). While it aims, the page writes the private
  // document "aim" ({ n, head, pan, tilt, c, test }) at least once a second; the app lights that head (white, or the
  // colour picked) and lets it go 3 s after the page stops writing. A head without all four edges is not offered.
  const AIM = { heads: [], limits: {}, head: '', pan: 32768, tilt: 32768, c: 0, on: false, with: new Set(), n: 0, sent: 0, dirty: false, trace: null, test: null, st: null, stAt: 0, onAt: 0 };
  // the edges are set only while the app says it moves this head (the app not running: the instance off, or outside its schedule)
  // (the heads aimed together too: the edges go to them all)
  const group = () => [AIM.head, ...[...AIM.with].filter((n) => n !== AIM.head)];
  const following = () => { const a = AIM.on && AIM.st && AIM.st.aiming; return !!a && a.head === AIM.head && group().every((n) => (a.heads || [a.head]).includes(n)) && Date.now() - AIM.stAt < 3000; };
  async function aimInit() {
    const box = el('aimBlock');
    if (app.apiBase === null) { el('aimNote').textContent = 'The aim tool works only on the home network (it needs the player\'s list of moving heads).'; return; }
    try { const r = await fetch(`${app.apiBase}/api/ezp/moving-heads`); AIM.heads = r.ok ? await r.json() : []; } catch (e) { AIM.heads = []; }
    try { AIM.limits = (await app.get('private', 'limits')) || {}; } catch (e) { AIM.limits = {}; }
    if (!AIM.heads.length) { el('aimNote').textContent = 'The show has no moving heads.'; return; }
    box.classList.remove('off');
    app.onStatus((s) => { AIM.st = s; AIM.stAt = Date.now(); aimLive(); });
    setInterval(aimLive, 500);
    const sel = el('aimHead');
    sel.replaceChildren(...AIM.heads.map((h) => new Option(h.name, h.name)));
    AIM.head = AIM.heads[0].name;
    aimLabels();
    sel.addEventListener('change', () => { aimStop(); AIM.head = sel.value; AIM.with.delete(AIM.head); aimWith(); aimHome(); aimDraw(); });
    aimWith();
    el('aimCopy').addEventListener('click', async () => {
      const b = AIM.limits[AIM.head], to = group().slice(1);
      if (!to.length) { el('aimNote').textContent = 'Tick the heads to copy the box to.'; return; }
      if (!b || ['left', 'right', 'top', 'bottom'].some((e) => b[e] === undefined)) { el('aimNote').textContent = `${AIM.head} has no whole box to copy.`; return; }
      if (!confirm(`Copy the box of ${AIM.head} to ${to.join(', ')}? Trace it on each to check its beam stays clear.`)) return;
      for (const n of to) AIM.limits[n] = { ...b };
      await aimSave(`Copied the box of ${AIM.head} to ${to.join(', ')}.`);
    });
    const cols = () => { const w = aimDef()?.definition?.color; return w && w.colorWheelEntries ? w.colorWheelEntries : []; };
    const csel = el('aimColour');
    const fillCols = () => csel.replaceChildren(...cols().map((c, i) => new Option(`${i}: ${c.color}`, i)));
    fillCols(); sel.addEventListener('change', fillCols);
    csel.addEventListener('change', () => { AIM.c = +csel.value || 0; AIM.dirty = true; });
    aimHome();
    const pad = el('aimPad');
    const at = (e) => { const r = pad.getBoundingClientRect(); AIM.pan = Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * 65535); AIM.tilt = Math.round(Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) * 65535); AIM.trace = null; AIM.dirty = true; aimDraw(); };
    pad.addEventListener('pointerdown', (e) => { if (!AIM.on) return; pad.setPointerCapture(e.pointerId); at(e); });
    pad.addEventListener('pointermove', (e) => { if (AIM.on && e.buttons) at(e); });
    for (const [id, dp, dt] of [['aimL', -1, 0], ['aimR', 1, 0], ['aimU', 0, -1], ['aimD', 0, 1]]) el(id).addEventListener('click', () => {
      const st = +el('aimStep').value; AIM.pan = Math.max(0, Math.min(65535, AIM.pan + dp * st)); AIM.tilt = Math.max(0, Math.min(65535, AIM.tilt + dt * st)); AIM.trace = null; AIM.dirty = true; aimDraw();
    });
    el('aimGo').addEventListener('click', () => { if (AIM.on) aimStop(); else { AIM.on = true; AIM.onAt = Date.now(); AIM.dirty = true; el('aimGo').textContent = '⏹ Stop aiming'; aimDraw(); } });
    for (const e of ['left', 'right', 'top', 'bottom']) el('aimSet_' + e).addEventListener('click', () => aimSet(e));
    el('aimClear').addEventListener('click', async () => { const g = group(); if (!confirm(`Clear the box of ${g.join(', ')}? Visitors can no longer take ${g.length > 1 ? 'them' : 'it'}.`)) return; for (const n of g) delete AIM.limits[n]; await aimSave(); });
    el('aimTrace').addEventListener('click', () => {
      const b = AIM.limits[AIM.head];
      if (!b || !AIM.on) { el('aimNote').textContent = b ? 'Start aiming first.' : 'Set all four edges first.'; return; }
      AIM.trace = { t0: Date.now(), b };
    });
    el('aimTry').addEventListener('click', () => { const ch = +el('aimCh').value, v = +el('aimVal').value; AIM.test = ch >= 1 && ch <= 512 && v >= 0 && v <= 255 ? { ch, v } : null; AIM.dirty = true; el('aimNote').textContent = AIM.test ? `Channel ${ch} at ${v} while aiming.` : 'Give a channel (1…) and a value (0…255).'; });
    el('aimUntry').addEventListener('click', () => { AIM.test = null; AIM.dirty = true; el('aimNote').textContent = ''; });
    setInterval(aimTick, 100);
    window.addEventListener('pagehide', aimStop);
    aimDraw();
  }
  /** the other heads, to aim together with this one (one box for them all) or to copy its box to */
  function aimWith() {
    const others = AIM.heads.filter((h) => h.name !== AIM.head);
    el('aimWithRow').classList.toggle('off', !others.length);
    el('aimWith').replaceChildren(...others.map((h) => {
      const l = document.createElement('label'), c = document.createElement('input');
      c.type = 'checkbox'; c.checked = AIM.with.has(h.name);
      c.addEventListener('change', () => { if (c.checked) AIM.with.add(h.name); else AIM.with.delete(h.name); AIM.dirty = true; aimLive(); });
      l.append(c, ' ' + h.name); return l;
    }));
  }
  function aimLabels() {
    for (const o of el('aimHead').options) {
      const b = AIM.limits[o.value], whole = b && ['left', 'right', 'top', 'bottom'].every((e) => b[e] !== undefined);
      o.textContent = o.value + (whole ? '  ✓ box set' : b ? '  (box half set)' : '  (no box yet)');
    }
  }
  const aimDef = () => AIM.heads.find((h) => h.name === AIM.head);
  function aimHome() {   // the middle of the box, or of the whole range
    const b = AIM.limits[AIM.head] || {}, mid = (a, c) => (Number.isInteger(a) && Number.isInteger(c) ? Math.round((a + c) / 2) : 32768);   // each axis: its two edges, or the middle
    AIM.pan = mid(b.left, b.right); AIM.tilt = mid(b.top, b.bottom);
  }
  function aimTick() {
    if (!AIM.on) return;
    if (AIM.trace) {   // round the box in 12 s: left-top, right-top, right-bottom, left-bottom
      const { b, t0 } = AIM.trace, f = ((Date.now() - t0) / 12000);
      if (f >= 1) { AIM.trace = null; aimHome(); }
      else {
        const k = (f * 4) % 1, side = Math.floor(f * 4), L = (a, c) => Math.round(a + (c - a) * k);
        [AIM.pan, AIM.tilt] = side === 0 ? [L(b.left, b.right), b.top] : side === 1 ? [b.right, L(b.top, b.bottom)] : side === 2 ? [L(b.right, b.left), b.bottom] : [b.left, L(b.bottom, b.top)];
      }
      AIM.dirty = true; aimDraw();
    }
    const now = Date.now();
    if (!AIM.dirty && now - AIM.sent < 1000) return;
    AIM.dirty = false; AIM.sent = now;
    app.put('private', 'aim', { n: ++AIM.n, head: AIM.head, heads: group(), pan: AIM.pan, tilt: AIM.tilt, c: AIM.c, test: AIM.test }).catch((e) => { el('aimNote').textContent = 'Could not reach the app: ' + e.message; });
  }
  function aimStop() {
    if (!AIM.on) return;
    AIM.on = false; AIM.trace = null; el('aimGo').textContent = '🎯 Start aiming';
    app.put('private', 'aim', { n: ++AIM.n, head: AIM.head, stop: true }).catch(() => {});
    aimDraw();
  }
  async function aimSet(edge) {
    if (!following()) { el('aimNote').textContent = 'The light is not following the aim tool: nothing was set.'; return; }
    const v = edge === 'left' || edge === 'right' ? AIM.pan : AIM.tilt;
    for (const n of group()) AIM.limits[n] = { ...(AIM.limits[n] || {}), [edge]: v };   // every head aimed together
    await aimSave();
  }
  async function aimSave(done) {
    try {
      await app.put('private', 'limits', AIM.limits);
      const b = AIM.limits[AIM.head], miss = ['left', 'right', 'top', 'bottom'].filter((e) => !b || b[e] === undefined), who = group().join(', ');
      el('aimNote').textContent = done || (!b ? `${who}: no box: visitors cannot take ${group().length > 1 ? 'them' : 'it'}.` : miss.length ? `Saved for ${who}. Still to set: ${miss.join(', ')}.` : `Saved: ${who} can be taken by visitors (within a few seconds).`);
      aimLabels();
    } catch (e) { el('aimNote').textContent = 'Could not save: ' + e.message; }
    aimDraw();
  }
  /** whether the head follows: the app's status says it aims this head (and it is fresh) */
  function aimLive() {
    const t = el('aimLive'), ok = following(), stopped = !AIM.st || AIM.st.message === 'App stopped' || Date.now() - AIM.stAt > 6000;
    t.textContent = !AIM.on ? (stopped ? '⚠️ The app is not running: enable this instance (and check its schedule) before aiming.' : '')
      : ok ? `✅ ${group().join(', ')} ${group().length > 1 ? 'are' : 'is'} following: pan ${AIM.st.aiming.pan}, tilt ${AIM.st.aiming.tilt}.`
      : stopped || Date.now() - AIM.onAt > 4000 ? '⚠️ The light is not following: the app is not running (enable this instance, and check its schedule), or another app holds this head. The edges cannot be set.'
      : 'Waiting for the light…';
    t.style.color = ok ? '#7ee787' : AIM.on && !ok && Date.now() - AIM.onAt > 4000 ? '#ff8a7a' : '';
    for (const id of ['aimSet_left', 'aimSet_right', 'aimSet_top', 'aimSet_bottom', 'aimTrace']) el(id).disabled = !ok;
    el('aimCopy').disabled = !AIM.with.size;
  }
  function aimDraw() {
    const c = el('aimPad'), g = c.getContext('2d'), W = c.width, H = c.height, d = aimDef()?.definition;
    g.fillStyle = '#05040a'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#2a2140';
    for (let i = 1; i < 8; i++) { g.beginPath(); g.moveTo(i * W / 8, 0); g.lineTo(i * W / 8, H); g.moveTo(0, i * H / 8); g.lineTo(W, i * H / 8); g.stroke(); }
    const b = AIM.limits[AIM.head] || {};
    g.strokeStyle = '#ffc83c'; g.lineWidth = 2;
    const X = (v) => v / 65535 * W, Y = (v) => v / 65535 * H;
    if (b.left !== undefined) { g.beginPath(); g.moveTo(X(b.left), 0); g.lineTo(X(b.left), H); g.stroke(); }
    if (b.right !== undefined) { g.beginPath(); g.moveTo(X(b.right), 0); g.lineTo(X(b.right), H); g.stroke(); }
    if (b.top !== undefined) { g.beginPath(); g.moveTo(0, Y(b.top)); g.lineTo(W, Y(b.top)); g.stroke(); }
    if (b.bottom !== undefined) { g.beginPath(); g.moveTo(0, Y(b.bottom)); g.lineTo(W, Y(b.bottom)); g.stroke(); }
    g.lineWidth = 1;
    g.fillStyle = AIM.on ? '#fff' : '#777'; g.beginPath(); g.arc(X(AIM.pan), Y(AIM.tilt), 7, 0, 6.3); g.fill();
    const deg = (v, m) => (m ? Math.round(v / 65535 * (m.rangeOfMotion || 0)) + '°' : '');
    el('aimRead').textContent = `pan ${AIM.pan} (${deg(AIM.pan, d?.panMotor)} of ${d?.panMotor?.rangeOfMotion ?? '?'}°)  ·  tilt ${AIM.tilt} (${deg(AIM.tilt, d?.tiltMotor)} of ${d?.tiltMotor?.rangeOfMotion ?? '?'}°)`
      + `\nbox: left ${b.left ?? '—'}  right ${b.right ?? '—'}  top ${b.top ?? '—'}  bottom ${b.bottom ?? '—'}`;
    for (const id of ['aimL', 'aimR', 'aimU', 'aimD', 'aimTry']) el(id).disabled = !AIM.on;
    aimLive();
  }
