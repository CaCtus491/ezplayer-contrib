  // the show's machines and what they are doing (the owner's settings page has the log and the Test buttons)
  const STATE = { ready: '🟢 Ready', on: '💨 On now', resting: '⏳ Resting', closed: '🌙 Closed now', 'done tonight': '🛑 Done for tonight', 'not ready': '⚠️ Not set up' };
  draw = () => {
    const list = (status.machines || []).filter((m) => m.on);
    el('machines').replaceChildren(...list.map((m) => {
      const d = document.createElement('div'), a = document.createElement('span'), b = document.createElement('span');
      a.textContent = m.name; b.textContent = (STATE[m.state] || m.state) + (m.state === 'resting' && m.rest ? ' (' + m.rest + ' s)' : '');
      d.append(a, b); return d;
    }));
    if (!list.length) el('machines').textContent = 'No machine is in use.';
    say(status.machines ? '' : 'Connecting...');
  };
