// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * The drawing: a small grid of colour numbers (0: nothing, 1 to 15: the palette's colours), drawn the same way by the
 * app and by the phones (the build step: "//@include ink.mjs" in _src/page.js), so nothing here is imported.
 */

export const MAX_CELLS = 3200;       // the biggest drawing (a 64 x 32 matrix is drawn pixel by pixel)
export const MAX_POINTS = 100;       // points in one batch of a stroke
export const UNDO_STEPS = 30;

/** where the drawing goes on a w x h matrix: { gw, gh (its grid), k (pixels of a cell), ox, oy, bar (rows of the time bar) } */
export function layInk(w, h) {
    const bar = h >= 48 ? 2 : h >= 12 ? 1 : 0, H = h - bar;
    let k = 1;
    while (Math.floor(w / k) * Math.floor(H / k) > MAX_CELLS) k++;
    const gw = Math.max(1, Math.floor(w / k)), gh = Math.max(1, Math.floor(H / k));
    return { gw, gh, k, ox: (w - gw * k) >> 1, oy: (H - gh * k) >> 1, bar };
}
/** the three brushes, in cells */
export const brushSizes = (w, h) => (Math.min(w, h) >= 24 ? [1, 2, 4] : [1, 2, 3]);

export class Board {
    constructor(w, h) { this.w = w; this.h = h; this.cells = new Uint8Array(w * h); this.snaps = []; this.stroke = null; this.last = null; }
    dot(x, y, c, size) {
        const o = (size - 1) >> 1, round = size >= 4;
        for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
            if (round && (i === 0 || i === size - 1) && (j === 0 || j === size - 1)) continue;
            const px = x - o + i, py = y - o + j;
            if (px >= 0 && py >= 0 && px < this.w && py < this.h) this.cells[py * this.w + px] = c;
        }
    }
    /** every cell between two points (Bresenham), so a quick stroke has no gaps */
    line(x0, y0, x1, y1, c, size) {
        const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
        let e = dx + dy;
        for (;;) {
            this.dot(x0, y0, c, size);
            if (x0 === x1 && y0 === y1) return;
            const e2 = 2 * e;
            if (e2 >= dy) { e += dy; x0 += sx; }
            if (e2 <= dx) { e += dx; y0 += sy; }
        }
    }
    keep() { this.snaps.push(this.cells.slice()); if (this.snaps.length > UNDO_STEPS) this.snaps.shift(); }
    /** a batch of a stroke: the same id carries on from its last point. p: [x, y, x, y, ...] checked before (goodPoints) */
    ink(id, c, brush, p) {
        const size = brushSizes(this.w, this.h)[brush];
        if (this.stroke !== id) { this.keep(); this.stroke = id; this.last = null; }
        for (let i = 0; i < p.length; i += 2) {
            const [x0, y0] = this.last ?? [p[i], p[i + 1]];
            this.line(x0, y0, p[i], p[i + 1], c, size);
            this.last = [p[i], p[i + 1]];
        }
    }
    clear() { if (this.empty()) return; this.keep(); this.cells.fill(0); this.stroke = this.last = null; }
    undo() { const s = this.snaps.pop(); if (s) this.cells = s; this.stroke = this.last = null; return !!s; }
    empty() { return this.cells.every((c) => !c); }
}
/** is this a list of points inside a w x h drawing? */
export function goodPoints(p, w, h) {
    return Array.isArray(p) && p.length >= 2 && p.length <= MAX_POINTS * 2 && p.length % 2 === 0
        && p.every((v, i) => Number.isInteger(v) && v >= 0 && v < (i % 2 ? h : w));
}

/** the cells as a short text: "r" + runs of one colour (1 to 16 cells a byte), or "p" + two cells a byte, the shorter */
export function packInk(cells) {
    let runs = '', two = '';
    for (let i = 0; i < cells.length;) {
        let n = 1;
        while (n < 16 && i + n < cells.length && cells[i + n] === cells[i]) n++;
        runs += String.fromCharCode(((n - 1) << 4) | cells[i]); i += n;
    }
    for (let i = 0; i < cells.length; i += 2) two += String.fromCharCode((cells[i] << 4) | (cells[i + 1] ?? 0));
    return runs.length <= two.length ? 'r' + btoa(runs) : 'p' + btoa(two);
}
/** the n cells back (an empty drawing when the text is not one) */
export function unpackInk(text, n) {
    const out = new Uint8Array(n);
    try {
        const s = atob(String(text).slice(1));
        let o = 0;
        for (let i = 0; i < s.length && o < n; i++) {
            const b = s.charCodeAt(i);
            if (text[0] === 'r') { out.fill(b & 15, o, Math.min(n, o + (b >> 4) + 1)); o += (b >> 4) + 1; }
            else { out[o++] = b >> 4; if (o < n) out[o++] = b & 15; }
        }
    } catch (e) { out.fill(0); }
    return out;
}
