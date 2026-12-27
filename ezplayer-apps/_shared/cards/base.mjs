// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * The card base of the ShowPlay card games (blackjack, crazy-eights, memory and the card games after them): decks,
 * shuffling and dealing, cards drawn on a matrix (legible from about 10 x 14 pixels a card), the hand on the phone,
 * seats with computer players and turns with a timeout when a player leaves. Every card app carries its own copy, the
 * same way every app carries its own player.mjs; the API stays backward-compatible.
 *
 * Nothing here talks to the player and nothing is imported, so the phone page can include this file too
 * (the build step: a line "//@include cards.mjs" in _src/page.js).
 *
 * A card is a 2-character string: its rank then its suit.
 *   French suits S H D C (spades, hearts, diamonds, clubs), ranks A 2-9 T J Q K ("TH" is the ten of hearts);
 *   Spanish suits O P E B (oros/coins, copas/cups, espadas/swords, bastos/clubs), ranks A 2-9 J Q K (J Q K are the
 *   sota 10, caballo 11 and rey 12, as printed on Spanish cards);
 *   the coloured "Splash" deck: suits m o c l (magenta, orange, cyan, lime) and w (the wild cards), ranks 0-9,
 *   J (jump: the next player misses a turn), S (swap: the direction changes), D (+2), W (splash: a wild card, pick the
 *   colour) and F (+4 splash);
 *   jokers "XR" (red) and "XB" (black).
 */

export const CARDS_BASE_VERSION = 1;

// ------------------------------------------------------------------------------------------------ decks ----
export const FRENCH_SUITS = 'SHDC', SPANISH_SUITS = 'OPEB', SPLASH_COLOURS = 'mocl';
export const RANKS = 'A23456789TJQK';
const DECK_RANKS = {
    french52: 'A23456789TJQK', french32: '789TJQKA', french36: '6789TJQKA', pt40: 'A234567JQK', spanish21: 'A23456789JQK',
    es40: 'A234567JQK', es48: 'A23456789JQK',
};
export const DECK_KINDS = ['french52', 'french32', 'french36', 'pt40', 'spanish21', 'es40', 'es48', 'splash'];

/** a new deck, in order: kind one of DECK_KINDS; decks: how many shuffled together; jokers: how many jokers on top */
// ---- a projector or a screen (screen.mjs sets globalThis.ezpScreen; a phone page has none) ----
// There the 3 x 5 letters are drawn from the 8 x 16 font (the shared one of lights.mjs) as smooth shapes, the four French
// suits as smooth geometric shapes, and any other small picture with rounded corners: no square blocks.
const SM_FONT = '000000000000000000000000000000000000000008080808080808000808000000002222222200000000000000000000000000001212127e24247e484848000000000000083e4948380e09493e08000000000000314a4a340808162929460000000000001c2222221c3945424639000000000808080800000000000000000000000000040808101010101010080804000000002010100808080808081010200000000000000008492a1c2a49080000000000000000000808087f080808000000000000000000000000000000180808100000000000000000007e000000000000000000000000000000000000181800000000000002020408081010204040000000000000182442424242424224180000000000000818280808080808083e0000000000003c4242020c102040407e0000000000003c4242021c020242423c000000000000040c142444447e0404040000000000007e4040407c020202423c0000000000001c2040407c424242423c0000000000007e0202040404080808080000000000003c4242423c424242423c0000000000003c4242423e02020204380000000000000000181800000018180000000000000000001818000000180808100000000000000204081020100804020000000000000000007e0000007e0000000000000000004020100804081020400000000000003c4242020408080008080000000000001c224a565252524e201e00000000000018242442427e424242420000000000007c4242427c424242427c0000000000003c42424040404042423c000000000000784442424242424244780000000000007e4040407c404040407e0000000000007e4040407c40404040400000000000003c424240404e4242463a000000000000424242427e42424242420000000000003e08080808080808083e0000000000001f040404040404444438000000000000424448506060504844420000000000004040404040404040407e000000000000424266665a5a4242424200000000000042626252524a4a4646420000000000003c42424242424242423c0000000000007c4242427c40404040400000000000003c4242424242425a663c0300000000007c4242427c48444442420000000000003c424240300c0242423c0000000000007f0808080808080808080000000000004242424242424242423c00000000000041414122222214140808000000000000424242425a5a6666424200000000000042422424181824244242000000000000414122221408080808080000000000007e02020408102040407e00000000000e080808080808080808080e0000000000404020101008080402020000000000701010101010101010101070000000182442000000000000000000000000000000000000000000000000007f00002010080000000000000000000000000000000000003c42023e4242463a00000000004040405c6242424242625c00000000000000003c4240404040423c00000000000202023a4642424242463a00000000000000003c42427e4040423c00000000000c1010107c10101010101000000000000000023a44444438203c42423c0000004040405c624242424242420000000000080800180808080808083e00000000000404000c04040404040404483000000000404044485060504844420000000000001808080808080808083e0000000000000000764949494949494900000000000000005c6242424242424200000000000000003c4242424242423c00000000000000005c6242424242625c40400000000000003a4642424242463a02020000000000005c6242404040404000000000000000003c4240300c02423c00000000000010107c1010101010100c0000000000000000424242424242463a00000000000000004242422424241818000000000000000041494949494949360000000000000000424224181824424200000000000000004242424242261a02023c0000000000007e0204081020407e00000000000c101008081010080810100c00000008080808080808080808080808080000003008081010080810100808300000000031494600000000000000000000';
const SMOOTH = new Map();
const smoothOn = (sc) => sc >= 2 && !!globalThis.ezpScreen;
const smFont = (() => { let b = null; return () => b ??= Uint8Array.from(SM_FONT.match(/../g), (h) => parseInt(h, 16)); })();
function smKeep(ck, make) {
    let m = SMOOTH.get(ck);
    if (!m) { if (SMOOTH.size > 2000) SMOOTH.clear(); SMOOTH.set(ck, m = make()); }
    return m;
}
/** the cells inside a shape in a w x h box: inside(u, v) with u, v from 0 to 1, 2 x 2 samples a cell (half of them in) */
function smCells(w, h, inside) {
    const m = [];
    for (let oy = 0; oy < h; oy++) for (let ox = 0; ox < w; ox++) {
        let s = 0;
        for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) s += inside((ox + 0.25 + i * 0.5) / w, (oy + 0.25 + j * 0.5) / h) ? 1 : 0;
        if (s >= 2) m.push(ox, oy);
    }
    return m;
}
/** a bitmap as a smooth surface between its pixel centres, cut a little under half way (u, v in pixels) */
function smBits(gw, gh, bit) {
    const at = (x, y) => (x < 0 || y < 0 || x >= gw || y >= gh ? 0 : bit(x, y) ? 1 : 0);
    return (u, v) => {
        const x = u - 0.5, y = v - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
        return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy >= 0.42;
    };
}
/** one letter of the 3 x 5 font, drawn as the 8 x 16 font's capital in the same 3 x 5 cell (sc times) */
function smoothChar(set, ch, x, y, col, sc, k) {
    const code = String(ch).toUpperCase().charCodeAt(0);
    if (!(code > 32 && code < 127)) return;
    const m = smKeep('c' + code + '|' + sc, () => {
        const F = smFont(), g = (code - 32) * 16, on = (c, r) => c >= 0 && F[g + r] & (0x80 >> c), f = smBits(8, 16, (c, r) => on(c, r) || on(c - 1, r));   // bold: one column thicker
        return smCells(3 * sc, 5 * sc, (u, v) => f(1 + u * 8, 4 + v * 10));   // the capitals' box (bold): columns 1 to 8, rows 4 to 13
    });
    for (let i = 0; i < m.length; i += 2) set(x + m[i], y + m[i + 1], col, k);
}
const SUIT_SHAPES = {   // the 5 x 5 pips of the three card engines -> a smooth suit
    '..#...###.#####..#...###.': 'S', '..#...###.######.#.#..#..': 'S', '.#.#.##########.###...#..': 'H', '..#...###.#####.###...#..': 'D',
    '.###..###.#####.#.#...#..': 'C', '.###.#######.##..#...###.': 'C', '.###.##.#######..#...###.': 'C',
};
function suitInside(s, u, v) {
    const x = u * 2 - 1, y = v * 2 - 1;   // -1..1, y down
    const heart = (x, y) => { const a = x * 1.15, b = -(y * 1.2 - 0.25); return (a * a + b * b - 1) ** 3 - a * a * b * b * b <= 0; };
    if (s === 'D') return Math.abs(x) / 0.78 + Math.abs(y) <= 1;
    if (s === 'H') return heart(x, y);
    if (s === 'S') return heart(x * 1.12, (-y + 0.12) * 1.12) || (Math.abs(x) < 0.07 + (y - 0.3) * 0.5 && y > 0.3 && y <= 1);   // point up, a stem
    // C: three balls and a stem
    const ball = (cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
    return ball(0, -0.5, 0.42) || ball(-0.5, 0.15, 0.42) || ball(0.5, 0.15, 0.42) || (Math.abs(x) < 0.1 + (y - 0.1) * 0.45 && y > 0.1 && y <= 1);
}
/** a small picture (gw x gh bits, sc times): a French suit's smooth shape when it is one, else the picture smoothed */
function smoothDraw(set, gw, gh, sc, bit, x, y, col, k) {
    let key = '';
    for (let r = 0; r < gh; r++) for (let c = 0; c < gw; c++) key += bit(c, r) ? '#' : '.';
    const shape = gw === 5 && gh === 5 ? SUIT_SHAPES[key] : null;
    const m = smKeep(key + '|' + gw + '|' + sc, () => shape ? smCells(gw * sc, gh * sc, (u, v) => suitInside(shape, u, v))
        : smCells(gw * sc, gh * sc, ((f) => (u, v) => f(u * gw, v * gh))(smBits(gw, gh, bit))));
    for (let i = 0; i < m.length; i += 2) set(x + m[i], y + m[i + 1], col, k);
}

export function makeDeck(kind = 'french52', { decks = 1, jokers = 0 } = {}) {
    const one = [];
    if (kind === 'splash') {
        for (const c of SPLASH_COLOURS) {
            one.push('0' + c);
            for (const r of '123456789JSD') one.push(r + c, r + c);
        }
        for (let i = 0; i < 4; i++) one.push('Ww', 'Fw');
    } else {
        const ranks = DECK_RANKS[kind];
        if (!ranks) throw new Error(`unknown deck ${kind}`);
        const suits = kind.startsWith('es') ? SPANISH_SUITS : FRENCH_SUITS;
        for (const s of suits) for (const r of ranks) one.push(r + s);
    }
    const out = [];
    for (let d = 0; d < Math.max(1, decks); d++) out.push(...one);
    for (let j = 0; j < jokers; j++) out.push(j % 2 ? 'XB' : 'XR');
    return out;
}

/** a random number generator from a seed (mulberry32), for tests and for games that must be replayed */
export function makeRng(seed) {
    let a = (typeof seed === 'number' ? seed : hash32(String(seed))) >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** shuffles in place (Fisher-Yates) and returns the same array */
export function shuffle(a, rnd = Math.random) {
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

/** deals count cards to each of n hands, one at a time round the table, from the end of the deck (it gets shorter) */
export function deal(deck, n, count) {
    const hands = [...Array(n)].map(() => []);
    for (let k = 0; k < count; k++) for (let i = 0; i < n; i++) if (deck.length) hands[i].push(deck.pop());
    return hands;
}

/** what a card is: { code, rank, suit, kind: 'french'|'spanish'|'splash'|'joker', red, label, sym, colour } */
const INFO = new Map();
export function cardInfo(code) {
    code = String(code ?? '');
    let i = INFO.get(code);
    if (i) return i;
    const rank = code[0] ?? '', suit = code[1] ?? '';
    if (rank === 'X') i = { code, rank, suit, kind: 'joker', red: suit === 'R', label: '*', sym: '★', colour: suit === 'R' ? 'red' : 'black' };
    else if (SPLASH_COLOURS.includes(suit) || suit === 'w') {
        const label = { J: '⊘', S: '⇄', D: '+2', W: '✱', F: '+4' }[rank] ?? rank;
        i = { code, rank, suit, kind: 'splash', red: false, label, sym: label, colour: { m: 'magenta', o: 'orange', c: 'cyan', l: 'lime', w: 'wild' }[suit] };
    } else if (SPANISH_SUITS.includes(suit)) {
        const label = { A: '1', J: '10', Q: '11', K: '12' }[rank] ?? rank;
        i = { code, rank, suit, kind: 'spanish', red: suit === 'P', label, sym: { O: '🪙', P: '🏆', E: '🗡️', B: '🪵' }[suit], colour: { O: 'gold', P: 'red', E: 'blue', B: 'green' }[suit] };
    } else {
        i = { code, rank, suit, kind: 'french', red: suit === 'H' || suit === 'D', label: rank === 'T' ? '10' : rank, sym: { S: '♠', H: '♥', D: '♦', C: '♣' }[suit] ?? '?', colour: suit === 'H' || suit === 'D' ? 'red' : 'black' };
    }
    INFO.set(code, i);
    return i;
}

/** a card's name in words, for messages and the voice: "Queen of hearts", "Splash +4", "Sota de oros" (English words) */
export function cardName(code) {
    const i = cardInfo(code);
    if (i.kind === 'joker') return 'Joker';
    if (i.kind === 'splash') {
        const col = i.colour[0].toUpperCase() + i.colour.slice(1);
        return { J: col + ' jump', S: col + ' swap', D: col + ' +2', W: 'Splash', F: 'Splash +4' }[i.rank] ?? col + ' ' + i.rank;
    }
    const suit = i.kind === 'spanish' ? { O: 'coins', P: 'cups', E: 'swords', B: 'clubs' }[i.suit] : { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' }[i.suit];
    const rank = i.kind === 'spanish' ? ({ A: 'Ace', J: 'Jack (sota)', Q: 'Knight (caballo)', K: 'King (rey)' }[i.rank] ?? i.rank)
        : ({ A: 'Ace', T: '10', J: 'Jack', Q: 'Queen', K: 'King' }[i.rank] ?? i.rank);
    return `${rank} of ${suit}`;
}

/** sorts a hand in place by suit (in suitOrder) then rank (in rankOrder); returns it */
export function sortHand(hand, { rankOrder = RANKS, suitOrder = 'SHCDOPEBmoclw' } = {}) {
    const k = (c) => {
        const i = cardInfo(c);
        const r = i.kind === 'splash' ? '0123456789JSDWF'.indexOf(c[0]) : rankOrder.indexOf(c[0]);
        return (suitOrder.indexOf(c[1]) + 1) * 100 + r;
    };
    return hand.sort((a, b) => k(a) - k(b));
}

// -------------------------------------------------------------------------- hands only their phone reads ----
// The app's status is public (every phone gets it), so a hand is sealed with a secret only that phone and the app know
// (the phone makes it and sends it when it joins; ShowPlay uses the phone's own secret id). Not strong cryptography: it
// only keeps a curious guest from reading the others' cards in the page's data.
export function hash32(s) {             // FNV-1a, 32 bits
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i) & 0xff; h = Math.imul(h, 0x01000193) >>> 0; }
    return h >>> 0;
}
function keyStream(secret, salt, n) {
    let x = hash32(String(secret) + '|' + String(salt)) || 0x9e3779b9;
    const out = new Array(n);
    for (let i = 0; i < n; i++) { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; out[i] = x & 0xff; }
    return out;
}
/** cards -> a hex string only someone with the secret reads; salt: anything that changes with the game (its id) */
export function sealHand(cards, secret, salt = '') {
    const s = cards.join('');
    const k = keyStream(secret, salt, s.length);
    let o = '';
    for (let i = 0; i < s.length; i++) o += ((s.charCodeAt(i) & 0x7f) ^ k[i]).toString(16).padStart(2, '0');
    return o;
}
/** the cards back from sealHand's string ([] when it does not fit) */
export function openHand(hex, secret, salt = '') {
    if (typeof hex !== 'string' || hex.length % 4) return [];
    const k = keyStream(secret, salt, hex.length / 2);
    let s = '';
    for (let i = 0; i < hex.length / 2; i++) s += String.fromCharCode((parseInt(hex.substr(i * 2, 2), 16) ^ k[i]) & 0x7f);
    const out = s.match(/../g) ?? [];
    return out.every((c) => /^[A-Z0-9][A-Za-z]$/.test(c)) ? out : [];
}
/** a new secret for a phone (the page keeps it in its tab) */
export function newSecret() {
    let s = '';
    for (let i = 0; i < 16; i++) s += 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)];
    return s;
}

// ------------------------------------------------------------------------------------ drawing on a matrix ----
// set(x, y, [r, g, b], k = 1) is a pixel setter (player.mjs: painter(out, w, h)); everything is clipped by it.
export const CARD_RGB = {
    face: [235, 235, 225], red: [225, 0, 0], black: [0, 0, 0], edge: [120, 120, 120],
    gold: [235, 170, 0], blue: [20, 70, 235], green: [0, 150, 40], cupred: [215, 20, 20],
    m: [255, 30, 170], o: [255, 120, 0], c: [0, 190, 230], l: [110, 225, 0], w: [30, 30, 30],
    back: [170, 0, 20], back2: [255, 255, 255],
};
// 3 x 5 font: each glyph is 5 rows of 3 bits (4 left, 2 middle, 1 right)
const F3 = {
    0: '75557', 1: '26227', 2: '71747', 3: '71317', 4: '55711', 5: '74717', 6: '74757', 7: '71122', 8: '75757', 9: '75717',
    A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227', J: '11152',
    K: '55655', L: '44447', M: '57755', N: '65555', O: '25552', P: '65644', Q: '25563', R: '65655', S: '34216', T: '72222',
    U: '55557', V: '55552', W: '55775', X: '55255', Y: '55222', Z: '71247', ' ': '00000', '!': '22202', '+': '02720',
    '-': '00700', '?': '61202', '.': '00002', ':': '02020', '/': '11244', '<': '12421', '>': '42124', '*': '05250',
    '=': '07070', "'": '22000', ',': '00024', '(': '24442', ')': '42224', '#': '57575', '%': '41241', '&': '25253', '$': '36736',
};
// 5 x 5 pips: 5 rows of 5 bits (16 left … 1 right)
const PIP = {
    S: [4, 14, 31, 21, 4], H: [10, 31, 31, 14, 4], D: [4, 14, 31, 14, 4], C: [14, 27, 31, 4, 14],
    O: [14, 17, 21, 17, 14], P: [31, 31, 14, 4, 14], E: [4, 4, 4, 14, 4], B: [6, 14, 12, 24, 16],
    J: [14, 19, 21, 25, 14], Sw: [2, 31, 0, 31, 8], X: [4, 21, 14, 21, 4],
};
/** the 3 x 5 font and the 5 x 5 pips, for a port of the drawing (ShowPlay's bridge) */
export const FONT3x5 = F3, PIPS5x5 = PIP;
const fitText = (s) => String(s).toUpperCase();

/** the width in pixels of text in the 3 x 5 font at a scale */
export function textWidth(text, scale = 1) {
    const s = fitText(text);
    return s.length ? (s.length * 4 - 1) * scale : 0;
}
/** writes text in the 3 x 5 font, top-left at x, y */
export function drawText(set, text, x, y, col, scale = 1, k = 1) {
    const s = fitText(text);
    for (let n = 0; n < s.length; n++) {
        const g = F3[s[n]] ?? F3['?'];
        if (smoothOn(scale)) { smoothChar(set, F3[s[n]] ? s[n] : '?', x + n * 4 * scale, y, col, scale, k); continue; }
        for (let r = 0; r < 5; r++) {
            const bits = +g[r];
            for (let c = 0; c < 3; c++) if (bits & (4 >> c))
                for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) set(x + (n * 4 + c) * scale + dx, y + r * scale + dy, col, k);
        }
    }
}
/** writes text centred on cx (and its top at y); returns its width */
export function drawTextCentred(set, text, cx, y, col, scale = 1, k = 1) {
    const w = textWidth(text, scale);
    drawText(set, text, Math.round(cx - w / 2), y, col, scale, k);
    return w;
}
/** the biggest scale at which text fits w x h (0 when not even scale 1 fits) */
export function textScale(text, w, h) {
    const tw = textWidth(text, 1);
    return tw ? Math.max(0, Math.min(Math.floor(w / tw), Math.floor(h / 5))) : 0;
}

function pip(set, rows, x, y, col, s = 1) {
    if (smoothOn(s)) return smoothDraw(set, 5, 5, s, (c, r) => rows[r] & (16 >> c), x, y, col, 1);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) if (rows[r] & (16 >> c))
        for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) set(x + c * s + dx, y + r * s + dy, col);
}
/** draws a suit's pip (S H D C, O P E B) 5 x 5 pixels at a scale, top-left at x, y */
export function drawPip(set, suit, x, y, scale = 1, col = [0, 0, 0]) { if (PIP[suit]) pip(set, PIP[suit], x, y, col, scale); }
function label(set, text, x, y, col, s = 1) {
    // a "1" before another digit is one pixel wide, so 10, 11 and 12 fit a card 10 pixels wide
    let cx = x;
    for (let n = 0; n < text.length; n++) {
        const ch = text[n];
        if (ch === '1' && n === 0 && text.length > 1) {
            for (let r = 0; r < 5 * s; r++) for (let dx = 0; dx < s; dx++) set(cx + dx, y + r, col);
            cx += 2 * s;
        } else { drawText(set, ch, cx, y, col, s); cx += 4 * s; }
    }
    return cx - x - s;
}
const labelWidth = (text, s) => (text.length > 1 && text[0] === '1' ? 2 * s + (text.length - 1) * 4 * s - s : text.length * 4 * s - s);

function inkOf(i) {
    if (i.kind === 'spanish') return { O: CARD_RGB.gold, P: CARD_RGB.cupred, E: CARD_RGB.blue, B: CARD_RGB.green }[i.suit];
    return i.red ? CARD_RGB.red : CARD_RGB.black;
}
function box(set, x, y, w, h, col, round, k = 1) {
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
        if (round && (xx === 0 || xx === w - 1) && (yy === 0 || yy === h - 1)) continue;
        set(x + xx, y + yy, col, k);
    }
}
function outline(set, x, y, w, h, col, k = 1) {
    for (let xx = 1; xx < w - 1; xx++) { set(x + xx, y - 1, col, k); set(x + xx, y + h, col, k); }
    for (let yy = 1; yy < h - 1; yy++) { set(x - 1, y + yy, col, k); set(x + w, y + yy, col, k); }
    set(x, y - 1 + 0, col, k); set(x + w - 1, y - 1 + 0, col, k);
}

/**
 * draws one card face up in the box x, y, w x h. opts: { glow: [r,g,b] an outline round it (the card to look at),
 * k: brightness 0..1, corner: false leaves out the rank in the bottom-right corner (a card under another), backCols: [[r,g,b],[r,g,b]] for a face-down card }. A code that is '' or '??', or opts.back,
 * draws the back.
 */
export function drawCard(set, x, y, w, h, code, opts = {}) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    if (w < 1 || h < 1) return;
    const k = opts.k ?? 1;
    if (opts.glow) outline(set, x, y, w, h, opts.glow, k);
    if (opts.back || !code || code === '??') return drawBack(set, x, y, w, h, opts.backCols, k);
    const i = cardInfo(code);
    const round = w >= 6 && h >= 6;
    if (i.kind === 'splash') return drawSplash(set, x, y, w, h, i, round, k);
    box(set, x, y, w, h, CARD_RGB.face, round, k);
    const ink = i.kind === 'joker' ? (i.red ? CARD_RGB.red : CARD_RGB.black) : inkOf(i);
    if (w < 6 || h < 8) {          // too small for a rank: a mark in the suit's colour (red / black)
        box(set, x + Math.floor((w - 2) / 2), y + Math.floor((h - 3) / 2), Math.min(2, w), Math.min(3, h), ink, false, k);
        return;
    }
    const s = Math.max(1, Math.floor(Math.min(w / 10, h / 14)));
    const sym = i.kind === 'joker' ? PIP.X : PIP[i.suit];
    const kset = k === 1 ? set : (xx, yy, c) => set(xx, yy, c, k);
    if (w >= 16 && h >= 22) {      // a big card: the rank in the corner, a big pip in the middle, the rank again upside down
        const ls = Math.max(1, Math.floor(h / 22));
        label(kset, i.label, x + ls + 1, y + ls + 1, ink, ls);
        const ps = Math.max(1, Math.floor(Math.min((w - 4) / 7, (h - 12 * ls) / 7)));
        pip(kset, sym, x + Math.floor((w - 5 * ps) / 2), y + Math.floor((h - 5 * ps) / 2) + Math.floor(ls), ink, ps);
        const lw = labelWidth(i.label, ls);
        if (opts.corner !== false) label(kset, i.label, x + w - lw - ls - 1, y + h - 5 * ls - ls - 1, ink, ls);
        if (i.kind === 'french' && 'JQK'.includes(i.rank) && w >= 20) {   // a court card: a gold frame round the pip
            const c = [210, 160, 0];
            const fx = x + Math.floor((w - 5 * ps) / 2) - 2, fy = y + Math.floor((h - 5 * ps) / 2) + Math.floor(ls) - 2;
            for (let t = 0; t < 5 * ps + 4; t++) { kset(fx + t, fy, c); kset(fx + t, fy + 5 * ps + 3, c); kset(fx, fy + t, c); kset(fx + 5 * ps + 3, fy + t, c); }
        }
        return;
    }
    // the size of the rules: 10 x 14 (and up to 15 x 21) - the rank top left, the pip under it
    label(kset, i.label, x + 1, y + 1, ink, s);
    const ps = s;
    const py = y + h - 5 * ps - Math.max(1, Math.floor((h - 5 * s - 5 * ps - 2) / 2));
    pip(kset, sym, x + Math.floor((w - 5 * ps) / 2) + (w >= 12 ? 1 : 0), Math.max(y + 5 * s + 2, py), ink, ps);
}

function drawSplash(set, x, y, w, h, i, round, k) {
    const kset = k === 1 ? set : (xx, yy, c) => set(xx, yy, c, k);
    if (i.suit === 'w') {          // a wild card: the four colours in bands across it, the symbol on top
        const cols = [CARD_RGB.m, CARD_RGB.o, CARD_RGB.c, CARD_RGB.l];
        for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
            if (round && (xx === 0 || xx === w - 1) && (yy === 0 || yy === h - 1)) continue;
            kset(x + xx, y + yy, cols[Math.floor(((xx + yy) / (w + h)) * 4) % 4]);
        }
    } else box(set, x, y, w, h, CARD_RGB[i.suit], round, k);
    if (w < 6 || h < 8) return;
    const white = [255, 255, 255];
    // a white drop in the top-left corner: the Splash deck's mark
    kset(x + 1, y + 1, white); kset(x + 2, y + 1, white); kset(x + 1, y + 2, white);
    const text = { J: null, S: null, W: null, D: '+2', F: '+4' }[i.rank] ?? i.rank;
    const s = Math.max(1, Math.floor(Math.min((w - 2) / (text ? textWidth(text, 1) + 1 : 6), (h - 4) / 6)));
    if (text) {
        const tw = textWidth(text, s);
        // a dark shadow keeps a white symbol readable on orange and lime
        drawText(kset, text, x + Math.floor((w - tw) / 2) + 1, y + Math.floor((h - 5 * s) / 2) + 1, [0, 0, 0], s);
        drawText(kset, text, x + Math.floor((w - tw) / 2), y + Math.floor((h - 5 * s) / 2), white, s);
    } else {
        const rows = i.rank === 'J' ? PIP.J : i.rank === 'S' ? PIP.Sw : PIP.X;
        const ps = Math.max(1, Math.floor(Math.min((w - 2) / 6, (h - 4) / 6)));
        pip(kset, rows, x + Math.floor((w - 5 * ps) / 2) + 1, y + Math.floor((h - 5 * ps) / 2) + 1, [0, 0, 0], ps);
        pip(kset, rows, x + Math.floor((w - 5 * ps) / 2), y + Math.floor((h - 5 * ps) / 2), white, ps);
    }
}

/** draws a card face down; cols: [main, pattern] (the theme's colours) */
export function drawBack(set, x, y, w, h, cols, k = 1) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    const a = cols?.[0] ?? CARD_RGB.back, b = cols?.[1] ?? CARD_RGB.back2;
    const round = w >= 6 && h >= 6;
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
        if (round && (xx === 0 || xx === w - 1) && (yy === 0 || yy === h - 1)) continue;
        const border = w >= 6 && h >= 8 && (xx === 0 || yy === 0 || xx === w - 1 || yy === h - 1);
        const lattice = w >= 6 && h >= 8 && ((xx + yy) % 4 === 0 || (xx - yy + 400) % 4 === 0);
        set(x + xx, y + yy, border ? b : lattice ? b : a, (border ? 0.9 : lattice ? 0.45 : 1) * k);
    }
}

/**
 * the size of n cards side by side in a box areaW x areaH: { w, h, step } - cards keep the shape of a card
 * (h = w * 1.4) and overlap (step < w) when they do not fit side by side, each still showing at least minShow of its
 * width (its corner: the rank and the suit); maxW caps how big a card may get.
 */
export function fitCards(areaW, areaH, n, { gap = 1, ratio = 1.4, maxW = Infinity, minShow = 0.45, minStep = 2 } = {}) {
    n = Math.max(1, n);
    let w = Math.max(1, Math.min(Math.round(areaH / ratio), Math.floor(maxW)));
    const sideBySide = Math.floor((areaW - gap * (n - 1)) / n);
    if (sideBySide >= w) return { w, h: Math.max(1, Math.min(Math.floor(areaH), Math.round(w * ratio))), step: w + gap };
    // they overlap: as big as lets each show minShow of itself (and at least minStep pixels)
    w = Math.max(1, Math.min(w, Math.floor(areaW / (1 + (n - 1) * minShow))));
    let step = n > 1 ? Math.floor((areaW - w) / (n - 1)) : w;
    if (step < minStep) { step = minStep; w = Math.max(1, Math.floor(areaW - minStep * (n - 1))); }
    step = Math.max(1, Math.min(step, w + gap));
    return { w, h: Math.max(1, Math.min(Math.floor(areaH), Math.round(w * ratio))), step };
}

/**
 * draws cards in a row, centred in the box x, y, w x h (overlapping when they do not fit); returns the boxes
 * [{ x, y, w, h }]. opts: as drawCard, plus { gap, maxW, minShow, faceDown: n cards face down at the start (a dealer's
 * hole card), glowLast, align: 'centre' | 'left' }.
 */
export function drawRow(set, x, y, w, h, cards, opts = {}) {
    const n = cards.length;
    if (!n) return [];
    const f = fitCards(w, h, n, opts);
    const total = f.step * (n - 1) + f.w;
    const x0 = opts.align === 'left' ? x : x + Math.floor((w - total) / 2);
    const y0 = y + Math.floor((h - f.h) / 2);
    const over = f.step < f.w;
    const out = [];
    for (let i = 0; i < n; i++) {
        const bx = x0 + i * f.step;
        // an overlapping card gets a dark edge on its left, so the cards under it stay apart
        if (over && i) for (let yy = 1; yy < f.h - 1; yy++) set(bx - 1, y0 + yy, [0, 0, 0]);
        drawCard(set, bx, y0, f.w, f.h, i < (opts.faceDown ?? 0) ? '' : cards[i],
            { ...opts, corner: !over || i === n - 1, glow: opts.glowLast && i === n - 1 ? opts.glowLast : opts.glow });
        out.push({ x: bx, y: y0, w: f.w, h: f.h });
    }
    return out;
}

/** a small pile of face-down cards (a draw pile) with how many are left written under it when there is room */
export function drawPile(set, x, y, w, h, count, cols, k = 1) {
    const layers = Math.min(3, Math.max(1, Math.ceil(count / 15)));
    const cw = w - (layers - 1), ch = h - (layers - 1);
    for (let i = layers - 1; i >= 0; i--) drawBack(set, x + i, y + (layers - 1 - i), cw, ch, cols, k * (i ? 0.6 : 1));
}

// --------------------------------------------------------------------------------------- the phone's hand ----
/** the CSS for cards on a phone page (the page adds it once: cardsCss()) */
export const CARDS_CSS = `
.pcs { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; }
.pcs.fan { flex-wrap: nowrap; gap: 0; }
.pcs.fan .pc + .pc { margin-left: var(--ov, -22px); }
.pc { position: relative; flex: none; width: var(--cw, 54px); height: calc(var(--cw, 54px) * 1.4); border-radius: 8px; background: #f4f1e8; color: #111;
  border: 2px solid #cfc7b5; font: 800 calc(var(--cw, 54px) * .36)/1 system-ui, sans-serif; cursor: pointer; padding: 0; box-shadow: 0 2px 6px rgba(0,0,0,.4); transition: transform .12s; }
.pc .r { position: absolute; left: 4px; top: 4px; } .pc .s { position: absolute; left: 0; right: 0; bottom: 14%; text-align: center; font-size: 1.5em; }
.pc .r2 { position: absolute; right: 4px; bottom: 3px; font-size: .55em; opacity: .7; }
.pc.red { color: #d40000; } .pc.gold { color: #c08a00; } .pc.cup { color: #c41414; } .pc.blue { color: #1446d8; } .pc.green { color: #078a2a; }
.pc.sp { color: #fff; border-color: rgba(255,255,255,.6); text-shadow: 0 1px 2px rgba(0,0,0,.6); }
.pc.sp .s { font-size: 1.7em; bottom: 22%; } .pc.sp::after { content: ''; position: absolute; left: 5px; top: 5px; width: 9px; height: 9px; border-radius: 50% 0 50% 50%; background: #fff; transform: rotate(-45deg); }
.pc.sp .r { left: auto; right: 5px; font-size: .55em; }
.pc.cm { background: #ff1eaa; } .pc.co { background: #ff7800; } .pc.cc { background: #00bee6; } .pc.cl { background: #6ee100; }
.pc.cw { background: linear-gradient(135deg, #ff1eaa 0 25%, #ff7800 25% 50%, #00bee6 50% 75%, #6ee100 75%); }
.pc.back { background: repeating-linear-gradient(45deg, var(--back1, #aa0014) 0 6px, var(--back2, #fff) 6px 8px); border-color: #fff; cursor: default; }
.pc.sel { transform: translateY(-12px); box-shadow: 0 0 0 3px var(--accent, #ffc83c), 0 6px 12px rgba(0,0,0,.5); }
.pc.can { box-shadow: 0 0 0 3px var(--ok, #39d353); }
.pc.off { opacity: .45; cursor: default; }
.pc.small { --cw: 36px; }
.pc:disabled { cursor: default; }
`;
/** adds CARDS_CSS to the page (once) */
export function cardsCss() {
    if (typeof document === 'undefined' || document.getElementById('cardsCss')) return;
    const st = document.createElement('style');
    st.id = 'cardsCss';
    st.textContent = CARDS_CSS;
    document.head.appendChild(st);
}
const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** one card as HTML (a button): opts { cls: extra classes, i: data-i, title } ; '' or '??' is a card face down */
export function cardHtml(code, opts = {}) {
    const extra = (opts.cls ? ' ' + opts.cls : '') + (opts.i !== undefined ? '" data-i="' + escHtml(opts.i) : '');
    if (!code || code === '??') return '<button type="button" class="pc back' + extra + '" aria-label="A card face down"></button>';
    const i = cardInfo(code);
    const name = escHtml(opts.title ?? cardName(code));
    if (i.kind === 'splash') {
        const big = { J: '⊘', S: '⇄', W: '✱', F: '+4', D: '+2' }[i.rank] ?? i.rank;
        return '<button type="button" class="pc sp c' + i.suit + extra + '" aria-label="' + name + '" title="' + name + '"><span class="s">' + escHtml(big) + '</span>'
            + (i.rank === 'W' || i.rank === 'F' ? '' : '<span class="r">' + escHtml(big) + '</span>') + '</button>';
    }
    const cls = i.kind === 'spanish' ? { O: 'gold', P: 'cup', E: 'blue', B: 'green' }[i.suit] : i.red ? 'red' : '';
    return '<button type="button" class="pc ' + cls + extra + '" aria-label="' + name + '" title="' + name + '"><span class="r">' + escHtml(i.label) + '</span><span class="s">'
        + escHtml(i.sym) + '</span><span class="r2">' + escHtml(i.label) + '</span></button>';
}
/** a hand as HTML: opts { can: Set or array of indexes that may be played, sel: selected indexes, fan: overlap, cls } */
export function handHtml(cards, opts = {}) {
    const can = opts.can ? new Set(opts.can) : null, sel = new Set(opts.sel ?? []);
    return '<div class="pcs' + (opts.fan ? ' fan' : '') + '">' + cards.map((c, i) => cardHtml(c, {
        i, cls: [(can && !can.has(i)) ? 'off' : can ? 'can' : '', sel.has(i) ? 'sel' : '', opts.cls ?? ''].filter(Boolean).join(' '),
    })).join('') + '</div>';
}

// ------------------------------------------------------------------------------ seats, the computer, turns ----
export const CPU_NAMES = ['Robo', 'Bolt', 'Chip', 'Pixel', 'Sparky', 'Gizmo', 'Byte', 'Nova', 'Echo', 'Tink'];

/**
 * The seats round a table and whose turn it is. A seat: { id, name, cpu, away, misses, secret, ...the game's own }.
 * A person who leaves (or misses awayAfter turns in a row) is played by the computer ("away") until they act again;
 * with takeOver false a missed turn is just skipped (the game decides what a missed turn does).
 *
 *   const t = new Table({ max: 6, turnSecs: 30, awayAfter: 2, cpuMs: [800, 1600] });
 *   t.add(client, 'Ana'); t.fillCpu(4); t.begin(0, now);
 *   in step(now): const due = t.due(now);  'cpu' -> the computer plays the seat, 'timeout' -> the person ran out of time
 *   after a move: t.acted(i); t.next(now)  (or t.goTo(i, now))
 */
export class Table {
    constructor({ max = 6, turnSecs = 30, awayAfter = 2, cpuMs = [800, 1600], awayMs = 2500 } = {}) {
        this.max = max; this.turnSecs = turnSecs; this.awayAfter = awayAfter; this.cpuMs = cpuMs; this.awayMs = awayMs;
        this.seats = []; this.turn = -1; this.dir = 1; this.turnEndsAt = null; this.cpuAt = 0; this.moves = 0;
    }
    get size() { return this.seats.length; }
    get humans() { return this.seats.filter((s) => !s.cpu); }
    seatOf(id) { return id ? this.seats.findIndex((s) => s.id === id) : -1; }
    current() { return this.seats[this.turn] ?? null; }
    /** a person sits down (null when the table is full); extra: the game's own fields */
    add(id, name, extra = {}) {
        if (this.seats.length >= this.max) return null;
        const s = { id, name, cpu: false, away: false, misses: 0, ...extra };
        this.seats.push(s);
        return s;
    }
    /** a computer player sits down */
    addCpu(extra = {}) {
        if (this.seats.length >= this.max) return null;
        const used = new Set(this.seats.map((s) => s.name));
        const name = CPU_NAMES.find((n) => !used.has(n)) ?? 'CPU ' + (this.seats.length + 1);
        const s = { id: 'cpu' + this.seats.length, name, cpu: true, away: false, misses: 0, ...extra };
        this.seats.push(s);
        return s;
    }
    /** computer players in the empty seats, up to n seats */
    fillCpu(n, extra = () => ({})) { while (this.seats.length < Math.min(n, this.max)) this.addCpu(extra(this.seats.length)); }
    /** a person leaves: the computer plays their seat from now on (their name stays, with "away") */
    leave(id) {
        const i = this.seatOf(id);
        if (i < 0) return -1;
        this.seats[i].away = true; this.seats[i].left = true;
        if (i === this.turn) this.arm(Date.now());
        return i;
    }
    /** whether the computer plays this seat (a computer player, or a person away) */
    auto(i) { const s = this.seats[i]; return !!s && (s.cpu || s.away); }
    /** the turn goes to seat i */
    goTo(i, now) { this.turn = i; this.moves += 1; this.arm(now); }
    arm(now) {
        if (this.auto(this.turn)) {
            const s = this.seats[this.turn];
            this.cpuAt = now + (s.cpu ? this.cpuMs[0] + Math.random() * (this.cpuMs[1] - this.cpuMs[0]) : this.awayMs);
            this.turnEndsAt = null;
        } else { this.cpuAt = 0; this.turnEndsAt = now + this.turnSecs * 1000; }
    }
    begin(i, now) { this.moves = 0; this.goTo(i, now); }
    /** the seat skip + 1 places on in the direction of play */
    after(i = this.turn, skip = 0) { const n = this.seats.length; return ((i + this.dir * (1 + skip)) % n + n * 2) % n; }
    next(now, skip = 0) { this.goTo(this.after(this.turn, skip), now); }
    /** in step(): 'cpu' when the computer is to play now, 'timeout' when a person's time ran out, else '' */
    due(now) {
        if (this.turn < 0) return '';
        if (this.cpuAt && now >= this.cpuAt) { this.cpuAt = 0; return 'cpu'; }
        if (this.turnEndsAt && now > this.turnEndsAt) { this.turnEndsAt = null; return 'timeout'; }
        return '';
    }
    /** a person ran out of time: counts it (away after awayAfter in a row); returns true when they are now away */
    missed(i = this.turn) {
        const s = this.seats[i];
        if (!s || s.cpu) return false;
        s.misses += 1;
        if (s.misses >= this.awayAfter) s.away = true;
        return s.away;
    }
    /** a person did something: back from away, misses cleared */
    acted(i) { const s = this.seats[i]; if (s && !s.cpu && !s.left) { s.misses = 0; s.away = false; } }
    /** the seats for the status (no hands, no secrets) */
    public(extra = () => ({})) {
        return this.seats.map((s, i) => ({ id: s.cpu ? '' : s.id, name: s.name, cpu: s.cpu, away: !!s.away, ...extra(s, i) }));
    }
}

/** seconds left until at (a time in ms), never below 0 */
export const secsTo = (at, now) => (at ? Math.max(0, Math.ceil((at - now) / 1000)) : 0);
