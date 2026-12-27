// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * The projector screen's reading of an app's status (no DOM, no player API: the page draws what this returns, and the
 * tests call it directly). make_panel.mjs puts this file into the settings page with its "export " words removed.
 *
 * An app's status goes to every phone, so it is public; still, only a few fields are read, each checked for its type,
 * and never: ids of phones, "notices" (one phone's own notes), "hands" (cards scrambled for one phone), "queue" entries
 * that are phone ids, photos, drawings, anything nested that is not listed here. Names are cut to 24 characters.
 *
 *   viewOf(appId, state, now) -> { phase, phaseText, message, title, people: [{ name, cpu, turn, win, away, team, stats }], count,
 *                                  teams, info: [text], cards: [text], cardsLabel, dice, progress, waiting, waitNames,
 *                                  winner, startsIn, humans }
 *   activity(view) -> a number: 0 nothing going on, 1 on but quiet, 2 or more being played (more people: higher)
 */

const str = (v, n = 160) => (typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v)) ? String(v) : '')
    .replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const int = (v) => (Number.isInteger(v) ? v : null);
const arr = (v) => (Array.isArray(v) ? v : []);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
const big = (n) => (Math.abs(n) >= 1e6 ? Math.round(n / 1e5) / 10 + 'M' : String(Math.round(n * 100) / 100));

// ---- cards that every phone sees on the table (two ways the card games write a card)
const R16 = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], S16 = ['♠', '♥', '♦', '♣'];
const card16 = (c) => (Number.isInteger(c) && c >= 0 && c < 64 && (c & 15) >= 1 && (c & 15) <= 13 ? R16[c & 15] + S16[c >> 4] : '');   // poker, scopa, donkey
const R13 = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'], S13 = ['♠', '♥', '♣', '♦'];
const card13 = (c) => (Number.isInteger(c) && c >= 0 && c < 52 ? R13[c % 13] + S13[Math.floor(c / 13)] : '');   // sueca, briscola, hearts
const SUIT_L = { S: '♠', H: '♥', D: '♦', C: '♣' };
const cardStr = (c) => {   // "9D", "10H", "KC" (crazy eights, blackjack's dealer); "??" is a card face down
    if (c === '??') return '🂠';
    const m = /^(10|[2-9AJQKT])([SHDC])$/.exec(typeof c === 'string' ? c : '');
    return m ? (m[1] === 'T' ? '10' : m[1]) + SUIT_L[m[2]] : '';
};
const DICE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

const PHASES = {
    idle: 'Free: start a game!', unconfigured: 'Getting ready', waiting: 'Join now!', lobby: 'Join now!', ready: 'Join now!',
    count: 'Get ready…', countdown: 'Get ready…', betting: 'Place your bets!', passing: 'Passing cards', dealer: "The dealer's turn",
    playing: 'Playing', running: 'Playing', input: 'Playing', show: 'Playing', scored: 'Hand over', results: 'Results',
    finished: 'Game over', over: 'Game over', showing: 'On the lights',
};
const QUIET = new Set(['idle', 'unconfigured', 'showing', '']);
const OVER = new Set(['finished', 'over', 'results', 'scored']);

// what each person's row shows, from their own fields
const OWN = [['score', '⭐'], ['total', '⭐'], ['chips', '🪙'], ['lives', '❤️'], ['cards', '🂠'], ['bells', '🔔'], ['taps', '👆']];

/** a person as the screen shows it: never the phone's id */
function person(p, k) {
    const o = obj(p);
    if (!o) return null;
    const name = str(o.name, 24) || `Player ${k + 1}`;
    const id = typeof o.id === 'string' ? o.id : '';
    const stats = [];
    for (const [f, icon] of OWN) { const v = num(o[f]); if (v !== null && !(f === 'total' && stats.length)) stats.push(`${icon} ${big(v)}`); }
    return { name, cpu: o.cpu === true || /^cpu/.test(id) || (id === '' && o.cpu !== false && /^(computer|robo)/i.test(name)),
        turn: false, win: false, away: o.left === true || o.away === true || o.out === true, team: int(o.team), stats };
}

export function viewOf(appId, state, now = Date.now()) {
    const s = obj(state) ?? {};
    const phase = str(s.phase, 24).toLowerCase();
    const v = { phase, phaseText: PHASES[phase] ?? '', message: str(s.message, 160), title: str(s.title, 60), people: [], teams: [],
        info: [], cards: [], cardsLabel: '', dice: [], progress: null, waiting: 0, waitNames: [], winner: '', startsIn: 0, humans: 0 };
    const app = String(appId ?? '').replace(/^[a-z]+-(?=(poker|scopa|donkey|sueca|briscola|hearts|blackjack|crazy-eights|lucky-dice|memory|tug-of-war|charity-meter|ladders-and-slides|race-to-the-star|raffle|guestbook|photo-wall|star-map|dominoes|reindeer-runner)$)/, '');

    // ---- the people: the seats of a card table, else the players (a list of names, not a count or a range)
    const named = (l) => arr(l).some((p) => obj(p) && typeof p.name === 'string');
    const list = named(s.seats) ? arr(s.seats) : named(s.players) ? arr(s.players) : [];
    v.people = list.slice(0, 64).map(person).filter(Boolean);
    v.count = Math.min(9999, v.people.length + Math.max(0, list.length - 64));   // everyone, though only the first 64 are read
    const P = v.people, n = P.length;
    const each = (a, f) => { const l = arr(a); if (l.length === n && n) l.forEach((x, i) => f(P[i], x, i)); };
    const stat = (p, text) => { if (p && text && p.stats.length < 4) p.stats.push(text); };
    // scores kept beside the seats, in the order of the seats
    if (Array.isArray(s.score) && s.score.length === n && s.score.every((x) => num(x) !== null)) each(s.score, (p, x) => { if (!p.stats.length) stat(p, `⭐ ${big(x)}`); });
    for (const x of arr(s.scores)) { const o = obj(x); const i = int(o?.seat); if (o && i !== null && P[i] && num(o.score) !== null && !P[i].stats.some((t) => t.startsWith('⭐'))) stat(P[i], `⭐ ${big(o.score)}`); }
    // winners by seat, whose turn
    const winners = arr(s.winners).filter((i) => Number.isInteger(i) && i >= 0 && i < n);
    winners.forEach((i) => { P[i].win = true; });
    const turn = int(s.turn);
    if (turn !== null && turn >= 0 && turn < n && !QUIET.has(phase) && !OVER.has(phase)) P[turn].turn = true;
    if (typeof s.winner === 'string') v.winner = str(s.winner, 60);
    else if (winners.length) v.winner = winners.map((i) => P[i].name).join(' and ');

    // ---- the games with a table of their own
    switch (app) {
        case 'poker':
            each(s.stacks, (p, x) => { if (num(x) !== null) stat(p, `🪙 ${big(x)}`); });
            each(s.bets, (p, x) => { if (num(x) > 0) stat(p, `bet ${big(x)}`); });
            each(s.folded, (p, x) => { if (x === true) stat(p, 'folded'); });
            each(s.allIn, (p, x) => { if (x === true) stat(p, 'all in'); });
            if (num(s.pot) > 0) v.info.push(`💰 Pot ${big(s.pot)}`);
            v.cards = arr(s.board).slice(0, 5).map(card16).filter(Boolean); v.cardsLabel = 'On the table';
            if (int(s.handNo) > 0) v.info.push(`Hand ${s.handNo}${int(s.maxHands) > 0 ? ' of ' + s.maxHands : ''}`);
            break;
        case 'scopa':
            each(s.totals, (p, x) => { if (num(x) !== null) stat(p, `⭐ ${big(x)}`); });
            each(s.hc, (p, x) => { if (int(x) !== null) stat(p, `🂠 ${x}`); });
            v.cards = arr(s.table).slice(0, 16).map(card16).filter(Boolean); v.cardsLabel = 'On the table';
            if (int(s.round) > 0) v.info.push(`Round ${s.round}`);
            if (int(s.deck) !== null) v.info.push(`${s.deck} cards left in the deck`);
            break;
        case 'donkey':
            each(s.hc, (p, x) => { if (int(x) !== null) stat(p, `🂠 ${x}`); });
            arr(s.out).forEach((i) => { if (Number.isInteger(i) && P[i]) stat(P[i], '✔ out'); });
            if (int(s.donkey) !== null && P[s.donkey]) stat(P[s.donkey], '🫏 donkey');
            v.cards = arr(s.trick).slice(0, 8).map((t) => card16(Array.isArray(t) ? t[1] : t)).filter(Boolean); v.cardsLabel = 'On the table';
            if (int(s.stock) !== null) v.info.push(`${s.stock} cards in the stock`);
            break;
        case 'sueca': case 'briscola': case 'hearts': {
            each(s.counts, (p, x) => { if (int(x) !== null) stat(p, `🂠 ${x}`); });
            v.cards = arr(s.trick).slice(0, 8).map((t) => card13(Array.isArray(t) ? t[1] : t)).filter(Boolean); v.cardsLabel = 'On the table';
            const tc = card13(s.trumpCard);
            if (tc && app !== 'hearts') v.info.push(`Trumps: ${tc}`);
            const sc = arr(s.score);
            if (sc.length === 2 && n === 4 && sc.every((x) => num(x) !== null)) v.teams = [[`${P[0].name} & ${P[2].name}`, sc[0]], [`${P[1].name} & ${P[3].name}`, sc[1]]].map(([name, score]) => ({ name, score: big(score), colour: '' }));
            if (int(s.goal) > 0) v.info.push(`Playing to ${s.goal}`);
            if (int(s.handNo) > 0) v.info.push(`Hand ${s.handNo}`);
            break;
        }
        case 'crazy-eights': {
            const top = cardStr(s.top);
            if (top) { v.cards = [top]; v.cardsLabel = 'On the pile'; }
            if (SUIT_L[s.suit] && top && !top.endsWith(SUIT_L[s.suit])) v.info.push(`Suit to follow: ${SUIT_L[s.suit]}`);
            if (int(s.deck) !== null) v.info.push(`${s.deck} cards to draw`);
            break;
        }
        case 'blackjack': {
            each(s.players, (p, x) => { const b = num(obj(x)?.bet); if (b > 0) stat(p, `bet ${big(b)}`); });
            v.cards = arr(s.dealer).slice(0, 10).map(cardStr).filter(Boolean); v.cardsLabel = 'The dealer';
            if (num(s.dealerTotal) > 0 && v.cards.length) v.cardsLabel += ` (${s.dealerTotal})`;
            if (int(s.round) > 0) v.info.push(`Round ${s.round}${int(s.rounds) > 0 ? ' of ' + s.rounds : ''}`);
            break;
        }
        case 'lucky-dice':
            v.dice = arr(s.dice).slice(0, 6).filter((d) => Number.isInteger(d) && d >= 1 && d <= 6).map((d) => DICE[d]);
            if (int(s.roll) > 0) v.info.push(`Roll ${s.roll} of 3`);
            break;
        case 'memory':
            if (int(s.teams) > 0) {
                const names = arr(s.teamNames), cols = arr(s.colours);
                for (let t = 0; t < Math.min(8, s.teams); t++) {
                    const score = arr(s.seats).reduce((a, x) => a + (obj(x)?.team === t && num(obj(x).score) !== null ? obj(x).score : 0), 0);
                    v.teams.push({ name: str(names[t], 24) || `Team ${t + 1}`, score: big(score), colour: /^[0-9a-f]{6}$/i.test(cols[t]) ? cols[t] : '' });
                }
            }
            break;
        case 'tug-of-war':
            arr(s.teams).slice(0, 2).forEach((t, k) => {
                const a = arr(t);
                v.teams.push({ name: str(a[0], 24) || `Team ${k + 1}`, colour: /^[0-9a-f]{6}$/i.test(a[1]) ? a[1] : '', score: String(P.filter((p) => p.team === k + 1 && !p.away).length) + ' pulling' });
            });
            break;
        case 'ladders-and-slides':
            each(s.players, (p, x) => { const q = int(obj(x)?.pos); if (q !== null) stat(p, `square ${q}`); });
            break;
        case 'race-to-the-star':
            each(s.players, (p, x) => { const q = num(obj(x)?.pos); if (q !== null) stat(p, `${Math.round(Math.max(0, Math.min(1, q)) * 100)}%`); });
            break;
        case 'charity-meter': {
            const pct = num(s.pct);
            if (pct !== null) v.progress = { pct: Math.max(0, Math.min(100, pct)), text: [str(s.totalText, 24), str(s.goalText, 24)].filter(Boolean).join(' of ') };
            break;
        }
        case 'raffle': if (int(s.count) !== null) v.info.push(`🎟️ ${s.count} in the draw`); break;
        case 'guestbook': if (int(s.count) !== null) v.info.push(`📖 ${s.count} messages`); break;
        case 'photo-wall': if (int(s.count) !== null) v.info.push(`🖼️ ${s.count} photos on the wall`); break;
        case 'star-map': if (int(s.total) !== null) v.info.push(`⭐ ${s.total} stars in the sky`); break;
        case 'dominoes':
            if (int(s.goal) > 0) v.info.push(`Playing to ${s.goal}`);
            if (arr(s.line).length) v.info.push(`${arr(s.line).length} tiles on the table`);
            break;
        default: break;
    }

    // ---- what many games share
    if (!v.info.some((t) => /^Round|^Hand/.test(t)) && int(s.round) > 0) v.info.push(`Round ${s.round}${int(s.rounds) > 0 ? ' of ' + s.rounds : ''}`);
    if (typeof s.level === 'string' && /^(easy|normal|hard)$/.test(s.level) && n && P.some((p) => p.cpu)) v.info.push(`Computer: ${s.level}`);
    else if (int(s.level) > 0 && int(s.level) < 1000) v.info.push(`Level ${s.level}`);
    if (int(s.wave) > 0) v.info.push(`Wave ${s.wave}`);
    if (num(s.score) !== null && n === 1 && !P[0].stats.length) P[0].stats.push(`⭐ ${big(s.score)}`);
    if (num(s.lives) !== null && n === 1 && !P[0].stats.some((t) => t.startsWith('❤️'))) P[0].stats.push(`❤️ ${big(s.lives)}`);
    const best = num(s.best);
    if (best > 0) v.info.push(`🏅 Best tonight: ${big(best)}${str(s.bestName, 24) ? ' · ' + str(s.bestName, 24) : ''}`);
    // the waiting line: a line of names (reindeer runner), else a queue counted only (its entries are phones)
    const line = arr(s.line).filter((p) => obj(p) && typeof p.name === 'string');
    if (line.length) { v.waiting = line.length; v.waitNames = line.slice(0, 8).map((p) => str(p.name, 24) || '?'); }
    else if (Array.isArray(s.queue)) v.waiting = Math.min(9999, s.queue.length);
    // a game about to start
    const at = num(s.waitEndsAt) ?? num(s.lobbyEndsAt) ?? (phase === 'count' || phase === 'countdown' ? num(s.startsAt) : null);
    if (at !== null && at > now && at - now < 3_600_000) v.startsIn = Math.ceil((at - now) / 1000);
    if (OVER.has(phase) && !v.winner && P.some((p) => p.win)) v.winner = P.filter((p) => p.win).map((p) => p.name).join(' and ');
    v.humans = P.filter((p) => !p.cpu && !p.away).length;
    if (!n && num(s.players) > 0) v.humans = Math.min(9999, Math.floor(s.players));   // an app that only counts its players
    return v;
}

/**
 * the projector's settings (the panel's private document "projector"), as read: anything wrong gives the default.
 *   base   the address phones open, e.g. http://192.168.1.10:3000 ('' : this page's own address, when it is not 127.0.0.1)
 *   follow 'auto' (the app being played now) or an instance's name (always that one)
 *   theme  '' (the theme of the night, from the apps switched on) or a theme's key
 *   model  '' or the matrix model whose picture (EZPlayer's Virtual Matrix, /matrix?model=) is shown beside it
 *   shape  'auto', 'wide' (16:9) or 'square' (4:3)
 */
export function cleanProjector(raw) {
    const o = obj(raw) ?? {};
    const base = typeof o.base === 'string' ? o.base.trim().replace(/\/+$/, '') : '';
    const follow = typeof o.follow === 'string' && /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,63}$/.test(o.follow) ? o.follow : 'auto';
    return {
        base: base.length <= 200 && /^https?:\/\/[A-Za-z0-9.:[\]-]+(\/[A-Za-z0-9._~%/-]*)?$/.test(base) ? base : '',
        follow,
        theme: typeof o.theme === 'string' && /^[a-z0-9]{1,24}$/.test(o.theme) ? o.theme : '',
        model: typeof o.model === 'string' && o.model.length <= 100 && !/[\u0000-\u001f]/.test(o.model) ? o.model : '',
        shape: ['auto', 'wide', 'square'].includes(o.shape) ? o.shape : 'auto',
    };
}

/** how much is going on: 0 nothing, 1 on but quiet (waiting for someone), 2+ being played (each person adds) */
export function activity(v) {
    if (!v) return 0;
    const busy = v.humans > 0 || v.waiting > 0;
    if (!busy) return QUIET.has(v.phase) || !v.phase ? 0 : 1;
    return 2 + v.humans + Math.min(v.waiting, 5) + (QUIET.has(v.phase) ? 0 : 2);
}
