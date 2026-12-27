// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Cards on a matrix, the same look in every card game of this pack: a white card with its rank in the suit's colour in a
 * 3 x 5 font and the suit's pip under it (the same look as the other card games of ShowPlay). Full look from 10 x 14 pixels
 * (rank in the corner, a big pip; from 16 x 22 the rank again bottom right, a gold frame on a face card's pip), a small card from
 * 5 x 7 (only the rank, in the suit's colour, so the four colours tell the suits apart), down to 3 x 5 only the rank edge to
 * edge (T for a 10), and below that a dot of the suit's colour. The suits have the classic two colours by default (♠ ♣ black, ♥ ♦ red), or four (♠ black,
 * ♥ red, ♦ orange, ♣ green, as on a four-colour deck: easier to tell apart on small cards, where only the rank shows).
 * Also a 3 x 5 font for short words and numbers (scores, chips) and layoutCards(), the biggest cards that fit.
 */
import { suitOf, rankOf } from './cards.mjs';

export const SUIT_COLOURS = {
    four: [[25, 25, 25], [235, 0, 0], [255, 120, 0], [0, 150, 30]],
    two: [[25, 25, 25], [235, 0, 0], [235, 0, 0], [25, 25, 25]],
};
const FACE = [235, 232, 220];

// ---- the 3 x 5 font
const F = {
    '0': ['###', '#.#', '#.#', '#.#', '###'], '1': ['.#.', '##.', '.#.', '.#.', '###'], '2': ['###', '..#', '###', '#..', '###'],
    '3': ['###', '..#', '.##', '..#', '###'], '4': ['#.#', '#.#', '###', '..#', '..#'], '5': ['###', '#..', '###', '..#', '###'],
    '6': ['###', '#..', '###', '#.#', '###'], '7': ['###', '..#', '.#.', '.#.', '.#.'], '8': ['###', '#.#', '###', '#.#', '###'],
    '9': ['###', '#.#', '###', '..#', '###'], 'A': ['.#.', '#.#', '###', '#.#', '#.#'], 'B': ['##.', '#.#', '##.', '#.#', '##.'],
    'C': ['###', '#..', '#..', '#..', '###'], 'D': ['##.', '#.#', '#.#', '#.#', '##.'], 'E': ['###', '#..', '##.', '#..', '###'],
    'F': ['###', '#..', '##.', '#..', '#..'], 'G': ['###', '#..', '#.#', '#.#', '###'], 'H': ['#.#', '#.#', '###', '#.#', '#.#'],
    'I': ['###', '.#.', '.#.', '.#.', '###'], 'J': ['..#', '..#', '..#', '#.#', '###'], 'K': ['#.#', '#.#', '##.', '#.#', '#.#'],
    'L': ['#..', '#..', '#..', '#..', '###'], 'M': ['#.#', '###', '###', '#.#', '#.#'], 'N': ['##.', '#.#', '#.#', '#.#', '#.#'],
    'O': ['###', '#.#', '#.#', '#.#', '###'], 'P': ['###', '#.#', '###', '#..', '#..'], 'Q': ['.#.', '#.#', '#.#', '##.', '.##'],
    'R': ['##.', '#.#', '##.', '#.#', '#.#'], 'S': ['###', '#..', '###', '..#', '###'], 'T': ['###', '.#.', '.#.', '.#.', '.#.'],
    'U': ['#.#', '#.#', '#.#', '#.#', '###'], 'V': ['#.#', '#.#', '#.#', '#.#', '.#.'], 'W': ['#.#', '#.#', '###', '###', '#.#'],
    'X': ['#.#', '#.#', '.#.', '#.#', '#.#'], 'Y': ['#.#', '#.#', '.#.', '.#.', '.#.'], 'Z': ['###', '..#', '.#.', '#..', '###'],
    ' ': ['...', '...', '...', '...', '...'], '!': ['.#.', '.#.', '.#.', '...', '.#.'], ':': ['...', '.#.', '...', '.#.', '...'],
    '-': ['...', '...', '###', '...', '...'], '+': ['...', '.#.', '###', '.#.', '...'], '/': ['..#', '..#', '.#.', '#..', '#..'],
    '.': ['...', '...', '...', '...', '.#.'], '?': ['###', '..#', '.##', '...', '.#.'], "'": ['.#.', '.#.', '...', '...', '...'],
};
const TEN = ['#.###', '#.#.#', '#.#.#', '#.#.#', '#.###'];   // "10", 5 wide
const glyphOf = (ch) => F[ch] ?? F[String(ch).toUpperCase()] ?? F['?'];

/** how wide a word is in the 3 x 5 font at scale sc (letters 3 wide, 1 between) */
export const tinyWidth = (s, sc = 1) => (String(s).length ? String(s).length * 4 - 1 : 0) * sc;

/** a word in the 3 x 5 font, its top-left corner at (x, y) */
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

export function tinyText(set, s, x, y, col, sc = 1, k = 1) {
    [...String(s)].forEach((ch, i) => (smoothOn(sc) ? smoothChar(set, ch, x + i * 4 * sc, y, col, sc, k) : blit(set, glyphOf(ch), x + i * 4 * sc, y, col, sc, k)));
}
/** a word in the 3 x 5 font, centred on (cx, cy) */
export function tinyCentre(set, s, cx, cy, col, sc = 1, k = 1) {
    tinyText(set, s, Math.round(cx - tinyWidth(s, sc) / 2), Math.round(cy - 2.5 * sc), col, sc, k);
}
function blit(set, rows, x, y, col, sc = 1, k = 1) {
    if (smoothOn(sc)) return smoothDraw(set, Math.max(...rows.map((r) => r.length)), rows.length, sc, (c, r) => rows[r][c] === '#', x, y, col, k);
    for (let r = 0; r < rows.length; r++) for (let c = 0; c < rows[r].length; c++) if (rows[r][c] === '#')
        for (let dy = 0; dy < sc; dy++) for (let dx = 0; dx < sc; dx++) set(x + c * sc + dx, y + r * sc + dy, col, k);
}

// ---- the pips, 5 x 5
export const PIPS = [
    ['..#..', '.###.', '#####', '..#..', '.###.'],   // ♠
    ['.#.#.', '#####', '#####', '.###.', '..#..'],   // ♥
    ['..#..', '.###.', '#####', '.###.', '..#..'],   // ♦
    ['.###.', '#####', '##.##', '..#..', '.###.'],   // ♣
];
/** a suit's pip, 5 x 5 at scale sc, its top-left corner at (x, y) */
export function pip(set, suit, x, y, sc = 1, colours = SUIT_COLOURS.two, k = 1) { blit(set, PIPS[suit], x, y, colours[suit], sc, k); }

/** shorter and shorter ways to write a number on the lights: 1250, 1.3K, 1K */
export function numForms(n) {
    n = Math.round(n);
    const out = [String(n)];
    if (n >= 1000) { out.push((Math.round(n / 100) / 10) + 'K', Math.round(n / 1000) + 'K'); }
    if (n >= 1e6) out.push(Math.round(n / 1e6) + 'M');
    return [...new Set(out)];
}

/** a short number for the lights: 950, 1250, 12K, 1.2M */
export function shortNum(n) {
    n = Math.round(n);
    if (n < 10000) return String(n);
    if (n < 1e6) return Math.round(n / 1000) + 'K';
    return (Math.round(n / 1e5) / 10) + 'M';
}

/**
 * One card at (x, y), cw x ch pixels. opts: { down: face down, back: [r, g, b] its back, ring: [r, g, b] a frame
 * around it (picked, captured, the winning hand), k: brightness 0..1, colours: SUIT_COLOURS.four or .two }
 */
export function drawCard(set, x, y, cw, ch, c, opts = {}) {
    const k = opts.k ?? 1, colours = opts.colours ?? SUIT_COLOURS.four;
    x = Math.round(x); y = Math.round(y);
    const round = cw >= 6 && ch >= 8;
    const inside = (dx, dy) => !(round && (dx === 0 || dx === cw - 1) && (dy === 0 || dy === ch - 1));
    if (opts.down) {
        const b = opts.back ?? [150, 20, 30], hi = b.map((v) => Math.min(255, v * 0.5 + 110));
        for (let dy = 0; dy < ch; dy++) for (let dx = 0; dx < cw; dx++) if (inside(dx, dy)) {
            const edge = dx === 0 || dy === 0 || dx === cw - 1 || dy === ch - 1;
            set(x + dx, y + dy, edge ? hi : ((dx + dy) % 3 === 0 ? hi : b), k * (edge ? 0.9 : 0.8));
        }
        if (opts.ring) frame(set, x, y, cw, ch, opts.ring, k);
        return;
    }
    for (let dy = 0; dy < ch; dy++) for (let dx = 0; dx < cw; dx++) if (inside(dx, dy)) set(x + dx, y + dy, FACE, k);
    const s = suitOf(c), r = rankOf(c), col = colours[s];
    if (cw >= 10 && ch >= 14) {
        // full: the rank in the corner, a big pip under it
        const rs = Math.max(1, Math.floor(Math.min(cw / 16, ch / 22)));   // the rank grows on big cards (32 x 44 and up)
        if (r === 10) blit(set, TEN, x + rs, y + rs, col, rs, k); else blit(set, glyphOf(rankWord(r)), x + rs, y + rs, col, rs, k);
        const corner = cw >= 16 && ch >= 22;   // big: the rank again in the bottom right corner, as on the other card games
        const top = y + rs + 5 * rs + rs, room = ch - (top - y) - rs - (corner ? 5 * rs : 0);
        const ps = Math.max(1, Math.floor(Math.min((cw - 2) / 5, room / 5)));
        const px0 = x + Math.floor((cw - 5 * ps) / 2), py0 = top + Math.floor((room - 5 * ps) / 2);
        pip(set, s, px0, py0, ps, colours, k);
        if (r >= 11 && cw >= 20) {   // a face card: a gold frame round the pip
            for (let d = -2; d <= 5 * ps + 1; d++) { set(px0 + d, py0 - 2, [210, 160, 30], k); set(px0 + d, py0 + 5 * ps + 1, [210, 160, 30], k); set(px0 - 2, py0 + d, [210, 160, 30], k); set(px0 + 5 * ps + 1, py0 + d, [210, 160, 30], k); }
        }
        if (corner) {
            const gw = (r === 10 ? 5 : 3) * rs;
            if (r === 10) blit(set, TEN, x + cw - rs - gw, y + ch - rs - 5 * rs, col, rs, k); else blit(set, glyphOf(rankWord(r)), x + cw - rs - gw, y + ch - rs - 5 * rs, col, rs, k);
        }
    } else if (cw >= 5 && ch >= 7) {
        // small: the rank in the suit's colour, and the pip under it when there is room
        const left = r === 10 ? x + Math.floor((cw - 5) / 2) : x + Math.floor((cw - 3) / 2);
        const pipRoom = ch >= 13;
        const ty = pipRoom ? y + 1 : y + Math.floor((ch - 5) / 2);
        if (r === 10) blit(set, TEN, left, ty, col, 1, k); else blit(set, glyphOf(rankWord(r)), left, ty, col, 1, k);
        if (pipRoom) pip(set, s, x + Math.floor((cw - 5) / 2), y + ch - 6, 1, colours, k);
    } else if (cw >= 3 && ch >= 5) {
        // tiny: only the rank in the suit's colour, edge to edge (T for a 10)
        blit(set, glyphOf(r === 10 ? 'T' : rankWord(r)), x + Math.floor((cw - 3) / 2), y + Math.floor((ch - 5) / 2), col, 1, k);
    } else {
        // tinier: a dot of the suit's colour
        const mx = x + Math.floor(cw / 2), my = y + Math.floor(ch / 2);
        set(mx, my, col, k); if (ch >= 4) set(mx, my - 1, col, k); if (cw >= 3) set(mx - 1, my, col, k);
    }
    if (opts.ring) frame(set, x, y, cw, ch, opts.ring, k);
}
const rankWord = (r) => ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][r];
function frame(set, x, y, cw, ch, col, k) {
    for (let dx = -1; dx <= cw; dx++) { set(x + dx, y - 1, col, k); set(x + dx, y + ch, col, k); }
    for (let dy = 0; dy < ch; dy++) { set(x - 1, y + dy, col, k); set(x + cw, y + dy, col, k); }
}

/**
 * The biggest cards (5 : 7, wide as cw, high as ch) for n cards in a w x h box, in up to maxRows rows, with gap pixels
 * between them: { cw, ch, pos: [{ x, y }] } centred in the box (x0, y0 its corner). Cards smaller than 3 x 4 overlap.
 */
export function layoutCards(n, w, h, { gap = 1, maxRows = 2, x0 = 0, y0 = 0, minCh = 4 } = {}) {
    if (n <= 0) return { cw: 0, ch: 0, pos: [] };
    let best = null;
    for (let rows = 1; rows <= Math.min(maxRows, n); rows++) {
        const cols = Math.ceil(n / rows);
        const byW = Math.floor(((w - (cols - 1) * gap) / cols) * 7 / 5), byH = Math.floor((h - (rows - 1) * gap) / rows);
        const ch = Math.min(byW, byH);
        if (ch >= minCh && (!best || ch > best.ch)) best = { ch, rows, cols };
    }
    if (!best) {   // too many to sit side by side: one overlapping row, each card showing at least its rank
        const ch = Math.max(minCh, Math.min(h, 14, Math.floor(w * 7 / 5 / 2))), cw = Math.max(3, Math.round(ch * 5 / 7));
        const step = n > 1 ? Math.max(1, Math.min(cw + gap, (w - cw) / (n - 1))) : 0;
        const tot = step * (n - 1) + cw;
        return { cw, ch, pos: Array.from({ length: n }, (_, i) => ({ x: x0 + Math.floor((w - tot) / 2 + i * step), y: y0 + Math.floor((h - ch) / 2) })) };
    }
    const ch = best.ch, cw = Math.max(3, Math.round(ch * 5 / 7));
    const pos = [];
    for (let i = 0; i < n; i++) {
        const row = Math.floor(i / best.cols), inRow = row === best.rows - 1 ? n - row * best.cols : best.cols, col = i - row * best.cols;
        const rw = inRow * cw + (inRow - 1) * gap, th = best.rows * ch + (best.rows - 1) * gap;
        pos.push({ x: x0 + Math.floor((w - rw) / 2) + col * (cw + gap), y: y0 + Math.floor((h - th) / 2) + row * (ch + gap) });
    }
    return { cw, ch, pos };
}
