// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * The parts of a card table on the lights that every card game of this pack draws the same way: the felt, the strip of
 * seats (each in its colour, the one whose turn it is blinking, a short label: points, cards, chips), the waiting
 * table, a big word over the cards (SCOPA!, ALL IN) and the party at the end.
 */
import { hexRgb, plain } from './lights.mjs';
import { drawCard, tinyText, tinyWidth, tinyCentre } from './cardsdraw.mjs';

export const SEAT_COLS = ['ff2a2a', '2bb7ff', '39d353', 'ffd23f', 'ff4fd8', 'ff8a1a', '9b5cff', 'ffffff'];
export const upper = (s) => plain(String(s)).toUpperCase().replace(/[^A-Z0-9 !:+\-/.?']/g, '');

/** the felt: the table's colour, a little lighter in the middle */
export function felt(set, w, h, col) {
    const c = hexRgb(col);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const d = Math.hypot((x - w / 2) / w, (y - h / 2) / h);
        set(x, y, c, Math.max(0.25, 0.75 - d * 0.8));
    }
}

/** the biggest scale of the 3 x 5 font for a word in a w x h box (0: it does not fit) */
export function fitTiny(s, w, h) { const n = String(s).length; return n ? Math.max(0, Math.min(Math.floor((w + 1) / (n * 4)), Math.floor(h / 5))) : 0; }

/** the strip's height for a matrix h pixels high */
export const stripH = (h) => (h >= 64 ? 5 * Math.max(1, Math.floor(h / 40)) + 3 : h >= 24 ? 7 : h >= 16 ? 2 : 1);

/**
 * The seats along the top (y to y + sh): a box per seat in its colour with a label (a name's first letters and a
 * number); the seat whose turn it is blinks. With no room for labels, a line of colours.
 */
export function seatStrip(set, w, y, sh, seats, { turn = -1, labels = [], cols = SEAT_COLS, now = 0, out = [] } = {}) {
    const n = seats.length;
    if (!n) return;
    const bw = Math.floor(w / n), blink = 0.55 + 0.45 * Math.sin(now / 130);
    for (let i = 0; i < n; i++) {
        const c = hexRgb(cols[i % cols.length]), x0 = i * bw + Math.floor((w - bw * n) / 2);
        const on = i === turn, k = out[i] ? 0.12 : on ? blink : 0.35;
        for (let yy = y; yy < y + sh; yy++) for (let x = x0; x < x0 + bw - (n > 1 ? 1 : 0); x++) set(x, yy, c, k * (yy === y + sh - 1 ? 1.4 : 0.6));
        // a label, or a list of labels from the longest to the shortest: the first that fits
        const cands = (Array.isArray(labels[i]) ? labels[i] : [labels[i] ?? '']).map(upper).filter(Boolean);
        if (sh >= 5 && cands.length) {
            const room = bw - 3, maxSc = Math.max(1, Math.floor((sh - 1) / 5));
            let t = '', sc = 1;
            for (const c of cands) { for (let k = maxSc; k >= 1 && !t; k--) if (tinyWidth(c, k) <= room) { t = c; sc = k; } if (t) break; }
            if (!t) t = cands.find((c) => tinyWidth(c, 1) <= bw - 1) ?? '';   // squeezed into the gap between the boxes
            if (!t) { t = cands[cands.length - 1]; while (t.length > 1 && tinyWidth(t, 1) > bw - 1) t = t.slice(0, -1); }
            if (tinyWidth(t, sc) <= bw - 1) tinyCentre(set, t, x0 + (bw - 1) / 2, y + (sh - 1) / 2, out[i] ? [90, 90, 90] : [255, 255, 255], sc);
        }
    }
}

/** a big word over everything, in a dark band, blinking between two colours */
export function banner(set, w, h, word, col, now) {
    const fits = fitTiny(word, w - 2, Math.floor(h * 0.45)), sc = Math.max(1, fits || Math.floor(h * 0.45 / 5));
    const bh = 5 * sc + 4, y0 = Math.floor((h - bh) / 2);
    for (let y = y0; y < y0 + bh; y++) for (let x = 0; x < w; x++) set(x, y, [0, 0, 0], 1);
    const c = Math.floor(now / 200) % 2 ? hexRgb(col) : [255, 255, 255];
    if (fits) tinyCentre(set, word, w / 2, y0 + bh / 2, c, sc);
    else { const tw = tinyWidth(word, sc); tinyText(set, word, Math.round(w - ((now / 30) % (tw + w))), y0 + 2, c, sc); }   // too long: it scrolls
}

/** the waiting table: cards dealt face down going round, and "JOIN 2/4" */
export function lobby(set, w, h, now, { joined = 1, want = 2, back = [150, 20, 30], feltCol = '0b5d2a', word = 'JOIN' } = {}) {
    felt(set, w, h, feltCol);
    const ch = Math.max(5, Math.min(Math.floor(h * 0.5), Math.floor(w * 0.35 * 7 / 5))), cw = Math.max(3, Math.round(ch * 5 / 7));
    const t = now / 1000;
    for (let i = 0; i < want; i++) {
        const a = (i / want) * Math.PI * 2 + t * 0.6;
        const x = w / 2 + Math.cos(a) * (w / 2 - cw / 2 - 1) - cw / 2, y = h * 0.42 + Math.sin(a) * (h * 0.42 - ch / 2) - ch / 2;
        drawCard(set, x, y, cw, ch, 0, { down: true, back, k: i < joined ? 1 : 0.35, ring: i < joined ? hexRgb(SEAT_COLS[i % 8]) : null });
    }
    const label = `${word} ${joined}/${want}`, sc = fitTiny(label, w - 2, Math.floor(h * 0.3));
    if (sc) tinyCentre(set, label, w / 2, h - 3 * sc - 1, [255, 255, 255], sc);
    else { const s2 = fitTiny(`${joined}/${want}`, w, h); if (s2) tinyCentre(set, `${joined}/${want}`, w / 2, h / 2, [255, 255, 255], s2); }
}

/** the party at the end: sparkles in the winners' colours and their name(s) with a word (WINS!) */
export function party(set, w, h, now, { names = '', word = 'WINS!', cols = ['ffd23f', 'ffffff'], dark = false } = {}) {
    const c = cols.map(hexRgb), t = now / 1000;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) set(x, y, c[0], dark ? 0.04 : 0.08 + 0.06 * Math.sin((x + y) * 0.3 - t * 4));
    for (let i = 0; i < (w * h) / 20; i++) {
        const x = Math.floor((Math.sin(i * 91.7) * 0.5 + 0.5) * w), y = Math.floor(((Math.sin(i * 37.3) * 0.5 + 0.5) * h + t * (3 + (i % 5))) % h);
        set(x, y, c[i % c.length], 0.5 + 0.5 * Math.sin(t * 6 + i));
    }
    const nm = upper(names), sw = fitTiny(word, w - 2, Math.floor(h * 0.45));
    let sn = fitTiny(nm, w - 2, Math.floor(h * 0.45));
    if (sn && sw) {
        const gap = Math.max(1, Math.floor(h * 0.06));
        const th = 5 * sn + gap + 5 * sw, y0 = Math.floor((h - th) / 2);
        tinyText(set, nm, Math.round(w / 2 - tinyWidth(nm, sn) / 2), y0, [255, 255, 255], sn);
        tinyText(set, word, Math.round(w / 2 - tinyWidth(word, sw) / 2), y0 + 5 * sn + gap, Math.floor(now / 250) % 2 ? c[0] : [255, 255, 255], sw);
    } else if (nm && h >= 5) {   // a long name: it scrolls under the word
        const sc = Math.max(1, Math.min(fitTiny(word, w, Math.floor(h / 2)) || 1, Math.floor(h / 12) || 1));
        if (h >= 12) tinyCentre(set, word, w / 2, 3 * sc, Math.floor(now / 250) % 2 ? c[0] : [255, 255, 255], sc);
        sn = Math.max(1, Math.floor((h >= 12 ? h / 2 : h) / 5));
        const tw = tinyWidth(nm, sn), x = w - ((now / 25) % (tw + w));
        tinyText(set, nm, Math.round(x), h >= 12 ? h - 5 * sn - 1 : Math.floor((h - 5 * sn) / 2), [255, 255, 255], sn);
    } else if (sw) tinyCentre(set, word, w / 2, h / 2, c[0], sw);
}
