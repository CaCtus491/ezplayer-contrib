// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Cards on the lights, the same in every card app (and in ShowPlay's bridge): a 3 x 5 font, the four suits, and two
 * card faces: a mini card of 5 x 7 (the rank in its suit's colour) for small matrices, and a card of 10 x 14 (the rank
 * and the suit) scaled by whole pixels on bigger ones, legible from 10 x 14. The suits have four colours by default
 * (♠ black, ♥ red, ♣ green, ♦ blue), which tells them apart on a few pixels; two colours (red and black) when set.
 */

const F = {
    '0': '###' + '#.#' + '#.#' + '#.#' + '###', '1': '.#.' + '##.' + '.#.' + '.#.' + '###', '2': '##.' + '..#' + '.#.' + '#..' + '###',
    '3': '##.' + '..#' + '.#.' + '..#' + '##.', '4': '#.#' + '#.#' + '###' + '..#' + '..#', '5': '###' + '#..' + '##.' + '..#' + '##.',
    '6': '.##' + '#..' + '###' + '#.#' + '###', '7': '###' + '..#' + '.#.' + '.#.' + '.#.', '8': '###' + '#.#' + '###' + '#.#' + '###',
    '9': '###' + '#.#' + '###' + '..#' + '##.', A: '.#.' + '#.#' + '###' + '#.#' + '#.#', B: '##.' + '#.#' + '##.' + '#.#' + '##.',
    C: '.##' + '#..' + '#..' + '#..' + '.##', D: '##.' + '#.#' + '#.#' + '#.#' + '##.', E: '###' + '#..' + '##.' + '#..' + '###',
    F: '###' + '#..' + '##.' + '#..' + '#..', G: '.##' + '#..' + '#.#' + '#.#' + '.##', H: '#.#' + '#.#' + '###' + '#.#' + '#.#',
    I: '###' + '.#.' + '.#.' + '.#.' + '###', J: '..#' + '..#' + '..#' + '#.#' + '.#.', K: '#.#' + '#.#' + '##.' + '#.#' + '#.#',
    L: '#..' + '#..' + '#..' + '#..' + '###', M: '#.#' + '###' + '###' + '#.#' + '#.#', N: '##.' + '#.#' + '#.#' + '#.#' + '#.#',
    O: '.#.' + '#.#' + '#.#' + '#.#' + '.#.', P: '##.' + '#.#' + '##.' + '#..' + '#..', Q: '.#.' + '#.#' + '#.#' + '##.' + '.##',
    R: '##.' + '#.#' + '##.' + '#.#' + '#.#', S: '.##' + '#..' + '.#.' + '..#' + '##.', T: '###' + '.#.' + '.#.' + '.#.' + '.#.',
    U: '#.#' + '#.#' + '#.#' + '#.#' + '###', V: '#.#' + '#.#' + '#.#' + '#.#' + '.#.', W: '#.#' + '#.#' + '###' + '###' + '#.#',
    X: '#.#' + '#.#' + '.#.' + '#.#' + '#.#', Y: '#.#' + '#.#' + '.#.' + '.#.' + '.#.', Z: '###' + '..#' + '.#.' + '#..' + '###',
    ':': '...' + '.#.' + '...' + '.#.' + '...', '-': '...' + '...' + '###' + '...' + '...', '+': '...' + '.#.' + '###' + '.#.' + '...',
    '/': '..#' + '..#' + '.#.' + '#..' + '#..', '!': '.#.' + '.#.' + '.#.' + '...' + '.#.', '?': '##.' + '..#' + '.#.' + '...' + '.#.',
    '.': '...' + '...' + '...' + '...' + '.#.', "'": '.#.' + '.#.' + '...' + '...' + '...', ' ': '...............',
};
/** the width in pixels of a text in the 3 x 5 font (sc: its scale) */
export const textWidth = (s, sc = 1) => (s.length ? s.length * 4 - 1 : 0) * sc;
/** writes a text in the 3 x 5 font with its top left at (x, y); letters it does not have are skipped */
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

export function text35(set, s, x, y, col, sc = 1, k = 1) {
    let cx = x;
    for (const ch0 of String(s).toUpperCase()) {
        const g = F[ch0] ?? F[' '];
        if (smoothOn(sc)) { if (F[ch0]) smoothChar(set, ch0, cx, y, col, sc, k); }
        else for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if (g[r * 3 + c] === '#') rect(set, cx + c * sc, y + r * sc, sc, sc, col, k);
        cx += 4 * sc;
    }
}
export function rect(set, x, y, w, h, col, k = 1) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j, col, k); }
/** a name cut to fit a width in the 3 x 5 font */
export function fitText(s, width, sc = 1) {
    const max = Math.max(0, Math.floor((width / sc + 1) / 4));
    return String(s).toUpperCase().replace(/[^0-9A-Z:\-+/!?.' ]/g, '').trim().slice(0, max);
}

const SUIT5 = [
    '..#..' + '.###.' + '#####' + '..#..' + '.###.',   // ♠
    '.#.#.' + '#####' + '#####' + '.###.' + '..#..',   // ♥
    '.###.' + '.###.' + '#####' + '#.#.#' + '..#..',   // ♣
    '..#..' + '.###.' + '#####' + '.###.' + '..#..',   // ♦
];
// the ranks on a card: 3 x 5, the ten 5 x 5
const RANK = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const TEN = '#.###' + '#.#.#' + '#.#.#' + '#.#.#' + '#.###';

export const SUIT_RGB4 = [[0, 0, 0], [225, 0, 0], [0, 150, 0], [0, 70, 235]];
export const SUIT_RGB2 = [[0, 0, 0], [225, 0, 0], [0, 0, 0], [225, 0, 0]];
export const FACE = [235, 235, 225];

export function suitGlyph(set, s, x, y, col, sc = 1, k = 1) {
    const g = SUIT5[s];
    if (smoothOn(sc)) return smoothDraw(set, 5, 5, sc, (c, r) => g[r * 5 + c] === '#', x, y, col, k);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) if (g[r * 5 + c] === '#') rect(set, x + c * sc, y + r * sc, sc, sc, col, k);
}
function rankGlyph(set, rank, x, y, col, sc, k) {
    if (rank === 8 && smoothOn(sc)) { smoothChar(set, '1', x - sc, y, col, sc, k); smoothChar(set, '0', x + 2 * sc, y, col, sc, k); return 5; }
    if (rank === 8) { for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) if (TEN[r * 5 + c] === '#') rect(set, x + c * sc, y + r * sc, sc, sc, col, k); return 5; }
    text35(set, RANK[rank], x, y, col, sc, k);
    return 3;
}

/** the size of a card: kind 'mini' 5 x 7, 'card' 10 x 14 times sc */
export const cardSize = (kind, sc = 1) => (kind === 'mini' ? [5, 7] : [10 * sc, 14 * sc]);

/**
 * a card face up at (x, y). look: { four (four colours), face (the card's white) }; k dims it (0..1); glow outlines it.
 */
export function drawCard(set, c, x, y, kind, sc, look, k = 1, glow = null) {
    const [w, h] = cardSize(kind, sc);
    const s = Math.floor(c / 13), r = c % 13, col = (look.four === false ? SUIT_RGB2 : SUIT_RGB4)[s], face = look.face ?? FACE;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const corner = (i === 0 || i === w - 1) && (j === 0 || j === h - 1);
        if (!corner) set(x + i, y + j, face, k);
    }
    if (glow) outline(set, x, y, w, h, glow);
    if (kind === 'mini') {
        if (r === 8) { for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) if (TEN[j * 5 + i] === '#') set(x + i, y + 1 + j, col, k); }
        else text35(set, RANK[r], x + 1, y + 1, col, 1, k);
        return;
    }
    rankGlyph(set, r, x + sc, y + sc, col, sc, k);
    suitGlyph(set, s, x + 3 * sc, y + 8 * sc, col, sc, k);
}
/** a card face down (the back in the theme's colour) */
export function drawBack(set, x, y, kind, sc, back, k = 1) {
    const [w, h] = cardSize(kind, sc);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const corner = (i === 0 || i === w - 1) && (j === 0 || j === h - 1);
        if (corner) continue;
        const edge = i === 0 || j === 0 || i === w - 1 || j === h - 1;
        const pat = (Math.floor(i / Math.max(1, sc)) + Math.floor(j / Math.max(1, sc))) % 2 === 0;
        set(x + i, y + j, edge ? [200, 200, 200] : back, k * (edge ? 0.8 : pat ? 0.9 : 0.55));
    }
}
export function outline(set, x, y, w, h, col, k = 1) {
    for (let i = -1; i <= w; i++) { set(x + i, y - 1, col, k); set(x + i, y + h, col, k); }
    for (let j = 0; j < h; j++) { set(x - 1, y + j, col, k); set(x + w, y + j, col, k); }
}

/**
 * Where everything goes on a w x h matrix: the table (a cross of card places: bottom, right, top, left), the card size,
 * and the corners or side panels for the trump, the stock and the score.
 *  { kind, sc, cw, ch, table: {x, y, w, h}, slots: [[x, y] bottom, right, top, left], side (side panels' width), names }
 */
export function layout(w, h, places = 4) {
    let tx = 0, tw = w;
    const side = w >= h * 1.6 ? Math.floor((w - h * 1.25) / 2) : 0;
    if (side) { tx = side; tw = w - 2 * side; }
    const fits = (cw, ch) => (places === 2 ? tw >= cw + 2 && h >= 2 * ch + 2 : tw >= 3 * cw + 2 && h >= 2 * ch + 2);
    let kind = 'mini', sc = 1;
    for (let s = 8; s >= 1; s--) if (fits(10 * s, 14 * s)) { kind = 'card'; sc = s; break; }
    const [cw, ch] = cardSize(kind, sc);
    // room for the players' names beside the cards when the matrix is big enough
    const nameSc = h >= 120 ? 2 : 1, nameH = 6 * nameSc;
    const names = kind === 'card' && h >= 2 * ch + 2 * nameH + 4 && tw >= 3 * cw + 4;
    const padY = names ? nameH + 1 : 0;
    const cx = tx + Math.floor(tw / 2), cy = Math.floor(h / 2);
    const top = padY + Math.max(0, Math.floor((h - 2 * padY - 2 * ch - Math.max(2, Math.floor(ch / 3))) / 2));
    const bottom = h - padY - ch - Math.max(0, top - padY);
    const gapX = Math.max(1, Math.floor(cw / 3));
    const lx = Math.max(tx, cx - Math.floor(cw / 2) - gapX - cw), rx = Math.min(tx + tw - cw, cx + Math.ceil(cw / 2) + gapX);
    const midY = Math.round(cy - ch / 2);
    const slots = places === 2
        ? [[cx - Math.floor(cw / 2), bottom], [cx - Math.floor(cw / 2), top]]
        : [[cx - Math.floor(cw / 2), bottom], [rx, midY], [cx - Math.floor(cw / 2), top], [lx, midY]];
    return { kind, sc, cw, ch, table: { x: tx, y: 0, w: tw, h }, slots, side, names, nameSc };
}
