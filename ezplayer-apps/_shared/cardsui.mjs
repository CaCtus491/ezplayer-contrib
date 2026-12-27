// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * The phone's part of a card table, the same in every card game of this pack (the visitors' page includes this file,
 * after cards.mjs): this phone's secret key, its seat and its hand (read back from the status with the key), cards as
 * page elements, and the table's panel: how many players, play the computer now or wait for friends, join, start now,
 * leave, and the seats with whose turn it is. It uses the shared page's el, status, app, send, say, seg and myName.
 */
const CARDS_KEY = (() => {
    const make = () => { const a = new Uint8Array(12); crypto.getRandomValues(a); return [...a].map((v) => 'abcdefghijklmnopqrstuvwxyz0123456789'[v % 36]).join(''); };
    try { let k = localStorage.getItem('cardsKey'); if (!k || !/^[a-z0-9]{8,32}$/.test(k)) { k = make(); localStorage.setItem('cardsKey', k); } return k; } catch (e) { return make(); }
})();
const SEAT_COLOURS = ['#ff2a2a', '#2bb7ff', '#39d353', '#ffd23f', '#ff4fd8', '#ff8a1a', '#9b5cff', '#ffffff'];
const seatColour = (i) => (status.cols && status.cols[i % status.cols.length] ? '#' + status.cols[i % status.cols.length] : SEAT_COLOURS[i % 8]);
const mySeat = () => (app ? (status.seats || []).findIndex((p) => p.id === app.clientId) : -1);
function myHand() {
    const i = mySeat(), h = status.hands && status.hands[i];
    if (i < 0 || !h) return [];
    const cards = unscramble(h, CARDS_KEY, status.game + ':' + i + ':' + status.n);
    return cards.every(isCard) ? cards : null;   // null: the app has another key for this seat (a phone that changed)
}

/** a card as a page element: rank and suit in the suit's colour (four colours, or the classic two) */
function cardEl(c, { pick, on, small, dim } = {}) {
    const b = document.createElement(on ? 'button' : 'div');
    if (on) { b.type = 'button'; b.onclick = on; }
    const s = suitOf(c);
    b.className = 'pc s' + s + (status.suits === 'two' ? ' two' : '') + (pick ? ' pick' : '') + (small ? ' small' : '') + (dim ? ' dim' : '');
    b.setAttribute('aria-label', cardName(c));
    const r = document.createElement('b'); r.textContent = RANKS[rankOf(c)];
    const p = document.createElement('i'); p.textContent = SUITS[s];
    b.append(r, p);
    return b;
}
function backEl(small) { const d = document.createElement('div'); d.className = 'pc back' + (small ? ' small' : ''); return d; }

let tableSeats = 0, tableMode = 'cpu', keySentFor = '';
/**
 * The table's panel (#setup, #seats, #quit): returns this phone's seat (-1 watching). label(i, p) gives each seat's
 * line (cards in hand, points, chips).
 */
function drawTable(label) {
    const s = status, me = mySeat(), [lo, hi] = s.range || [2, 4], busy = s.phase === 'waiting' || s.phase === 'playing';
    const max = Math.min(hi, s.maxSeats || hi);
    if (!tableSeats) tableSeats = Math.max(lo, Math.min(max, s.defSeats || lo));
    tableSeats = Math.max(lo, Math.min(max, tableSeats));
    const counts = []; for (let n = lo; n <= max; n++) counts.push([n, String(n)]);
    seg(el('seatsN'), counts, tableSeats, (v) => { tableSeats = v; });
    seg(el('modes'), [['cpu', '🤖 Play the computer now'], ['friends', '🧑‍🤝‍🧑 Wait for friends']], tableMode, (v) => { tableMode = v; });
    el('setup').classList.toggle('hidden', busy);
    if (el('namePanel')) el('namePanel').classList.toggle('hidden', busy && me >= 0);
    el('go').disabled = !app || s.phase === 'unconfigured';
    el('go').textContent = s.phase === 'finished' ? '🃏 Play again' : '🃏 New game';
    el('join').classList.toggle('hidden', !(s.phase === 'waiting' && me < 0 && (s.seats || []).length < s.want));
    el('start').classList.toggle('hidden', !(s.phase === 'waiting' && me >= 0));
    el('quit').classList.toggle('hidden', !(busy && me >= 0));
    el('quit').textContent = s.phase === 'waiting' ? 'Leave the table' : 'Leave the game (the computer plays for you)';
    const seats = s.seats || [];
    el('seats').classList.toggle('hidden', !seats.length || s.phase === 'idle');
    el('seats').replaceChildren(...seats.map((p, i) => {
        const d = document.createElement('div');
        d.className = 'seat' + (i === s.turn ? ' turn' : '') + (i === me ? ' me' : '') + ((s.winners || []).includes(i) && s.phase === 'finished' ? ' won' : '');
        d.style.borderLeftColor = seatColour(i);
        const n = document.createElement('span'); n.textContent = (p.cpu ? '🤖 ' : '') + p.name + (i === me ? ' (you)' : '');
        const l = document.createElement('small'); l.textContent = label ? label(i, p) : '';
        d.append(n, l);
        return d;
    }), ...(s.phase === 'waiting' ? Array.from({ length: Math.max(0, s.want - seats.length) }, () => { const d = document.createElement('div'); d.className = 'seat empty'; d.textContent = 'a free seat (the computer sits here if nobody comes)'; return d; }) : []));
    // a phone that reloaded during a game sends its key again, so its hand can be read
    if (me >= 0 && busy && myHand() === null && keySentFor !== s.game + ':' + s.n) { keySentFor = s.game + ':' + s.n; send({ type: 'key', key: CARDS_KEY }); }
    return me;
}
el('go').addEventListener('click', () => { el('go').disabled = true; send({ type: 'new', mode: tableMode, seats: tableSeats, name: myName(), key: CARDS_KEY }); say('Dealing…'); setTimeout(render, 1500); });
el('join').addEventListener('click', () => { send({ type: 'join', name: myName(), key: CARDS_KEY }); say('Sitting down…'); });
el('start').addEventListener('click', () => send({ type: 'start' }));
el('quit').addEventListener('click', () => { if (status.phase !== 'playing' || confirm('Leave the game? The computer plays your cards.')) send({ type: 'quit' }); });

// a move sent and not answered yet: the hand stays locked until the app answers (or a few seconds pass)
let pend = null;
function sendMove(o) {
    if (pend) return;
    pend = { game: status.game, n: status.n, at: Date.now() };
    send(Object.assign({ type: 'move', game: status.game, n: status.n }, o)).then(() => { if (pend && Date.now() - pend.at > 3000) pend = null; });
    render();
}
const settle = (s) => { if (!pend) return; const refused = app && s.notices && s.notices[app.clientId];
    if (refused || s.game !== pend.game || s.n !== pend.n || s.phase !== 'playing' || Date.now() - pend.at > 4000) pend = null; };
const myTurn = () => !pend && status.phase === 'playing' && mySeat() >= 0 && status.turn === mySeat() && !(status.holdUntil && status.holdUntil > Date.now() + skew);
tickGame = () => status.phase === 'playing' && status.turnEndsAt && status.turn >= 0 ? secsLeft(status.turnEndsAt) + ' s for ' + (status.turn === mySeat() ? 'your move' : 'this move')
    : status.phase === 'waiting' && status.waitEndsAt ? 'The game starts in ' + secsLeft(status.waitEndsAt) + ' s (the computer fills the free seats)' : '';
let cheered = 0;
onStatus = (o, s) => { settle(s); const i = mySeat(); if (s.phase === 'finished' && i >= 0 && (s.winners || []).includes(i) && cheered !== s.game) { cheered = s.game; try { navigator.vibrate && navigator.vibrate([120, 80, 120, 80, 300]); } catch (e) {} }
    if (s.phase === 'playing' && i >= 0 && s.turn === i && (o.turn !== i || o.n !== s.n) && o.phase === 'playing') { try { navigator.vibrate && navigator.vibrate(60); } catch (e) {} } };
setInterval(() => { if (status.holdUntil && Math.abs(status.holdUntil - (Date.now() + skew)) < 400) render(); }, 200);
