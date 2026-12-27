// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * The frames of Photo in pixels, drawn the same by the app (game.mjs) and by the phone's preview (page.js includes this
 * file when the page is built), so the phone shows the frame just as the lights will.
 * A frame 4 squares thick or more is a band with real shapes on it (snowflakes, hearts, stars, holly...); one of 2 or 3
 * squares is a band with little motifs of 2 x 2 or 3 x 3 squares (a cross, a little heart...) spaced along it; one of a
 * single square (a small matrix) is a twinkling line of single squares. Santa's and the rainbow's own look already read
 * well when thin, so they keep it below 4 squares.
 */

/** how thick the frame is on a matrix */
export const frameWidth = (w, h) => Math.max(1, Math.floor(Math.min(w, h) / 9));

/** the colours of the theme packs' frames (the same as fun's photo frame) */
export const FRAME_PALS = {
    confetti: [[255, 60, 60], [255, 200, 60], [60, 160, 255], [80, 220, 100], [255, 110, 200], [170, 90, 255]], gold: [[255, 200, 60], [255, 230, 140], [255, 255, 255], [200, 150, 30]],
    silver: [[200, 205, 220], [255, 255, 255], [150, 160, 190]], leaves: [[255, 120, 20], [200, 70, 10], [255, 190, 40], [150, 60, 20]], petals: [[255, 150, 200], [255, 255, 255], [255, 90, 160]],
    spooky: [[255, 120, 0], [140, 60, 255], [80, 220, 60], [255, 120, 0]], pastel: [[255, 170, 210], [170, 220, 255], [255, 240, 150], [180, 255, 190], [210, 180, 255]],
    babyblue: [[140, 200, 255], [255, 255, 255], [90, 160, 255]], babypink: [[255, 160, 200], [255, 255, 255], [255, 110, 170]], night: [[40, 60, 160], [255, 255, 255], [255, 200, 60]],
    usa: [[255, 40, 40], [255, 255, 255], [50, 90, 255]],
};

const frameHsv = (h) => {
    const i = Math.floor(h * 6), f = h * 6 - i, q = 1 - f;
    return [[1, f, 0], [q, 1, 0], [0, 1, f], [0, q, 1], [f, 0, 1], [1, 0, q]][((i % 6) + 6) % 6].map((v) => Math.round(v * 255));
};

/** a five-pointed star, points up */
const STAR5 = Array.from({ length: 10 }, (_, i) => { const a = Math.PI * i / 5, r = i % 2 ? 0.46 : 1; return [Math.sin(a) * r, -Math.cos(a) * r * 1.05 + 0.08]; });
function inPoly(p, u, v) {
    let c = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const [xi, yi] = p[i], [xj, yj] = p[j];
        if ((yi > v) !== (yj > v) && u < (xj - xi) * (v - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
}
/** the motifs: (u, v) from -1 to 1 (v down), r the motif's radius in squares -> 0 outside, 1 the motif's colour, 2 its second colour */
const SHAPES = {
    dot: (u, v) => (u * u + v * v <= 1 ? 1 : 0),
    heart: (u, v) => { const x = u * 1.15, y = -v * 1.2 + 0.3; return (x * x + y * y - 1) ** 3 - x * x * y ** 3 <= 0 ? 1 : 0; },
    star: (u, v) => (inPoly(STAR5, u, v) ? 1 : 0),
    sparkle: (u, v) => (Math.sqrt(Math.abs(u)) + Math.sqrt(Math.abs(v)) <= 1 ? 1 : 0),
    flake: (u, v, r) => {
        const d = Math.hypot(u, v);
        if (d > 1.02) return 0;
        if (d * r < 0.75) return 1;
        // six arms (one up and down, four at 30 degrees) and, on big flakes, a little V on each arm
        for (const a of [0, Math.PI / 3, 2 * Math.PI / 3]) {
            const along = -u * Math.sin(a) + v * Math.cos(a), across = u * Math.cos(a) + v * Math.sin(a);
            if (Math.abs(across) * r < 0.55) return 1;
            if (r >= 4 && Math.abs(Math.abs(along) - 0.6) * r < 0.6 && Math.abs(across) < 0.3) return 2;
        }
        return 0;
    },
    flower: (u, v) => { const d = Math.hypot(u, v); if (d < 0.32) return 2; return d <= 0.5 + 0.5 * Math.abs(Math.cos(2.5 * Math.atan2(v, u))) ? 1 : 0; },
    leaf: (u, v, r) => { const x = (u - v) / Math.SQRT2, y = (u + v) / Math.SQRT2; if (Math.abs(x) > 1) return 0; if (Math.abs(y) <= 0.48 * (1 - x * x)) return Math.abs(y) * r < 0.35 && r >= 4 ? 2 : 1; return 0; },
    confetti: (u, v) => { const x = u * 0.87 - v * 0.5, y = u * 0.5 + v * 0.87; return Math.abs(x) <= 0.75 && Math.abs(y) <= 0.38 ? 1 : 0; },
    pumpkin: (u, v, r) => { if (v < -0.62 && Math.abs(u) * r < 0.7) return 2; if (u * u + (v - 0.12) ** 2 * 1.7 > 0.85) return 0; return Math.abs(Math.abs(u) - 0.38) * r < 0.4 && r >= 4 ? 3 : 1; },
    holly: (u, v) => {
        for (const [x, y] of [[-0.2, -0.1], [0.22, -0.08], [0.02, 0.22]]) if ((u - x) ** 2 + (v - y) ** 2 <= 0.08) return 2;
        return Math.abs(v + 0.05) <= 0.5 * (1 - u * u) || Math.abs(u) <= 0.42 * (1 - (v + 0.05) ** 2) ? 1 : 0;
    },
};
/** the little motifs of a frame 3 squares thick (2 squares: a 2 x 2 dot) */
const GLYPH3 = { plus: ['010', '111', '010'], heart: ['101', '111', '010'], x: ['101', '010', '101'] };
const GLYPH_OF = { heart: 'heart', sparkle: 'x', confetti: 'x' };
/** each frame's look on a thick frame: the band, its inner edge, the motif and its colours */
const LOOKS = {
    snow: { bg: [8, 30, 95], edge: [190, 225, 255], shape: 'flake', cols: [[255, 255, 255], [170, 215, 255]], accent: [170, 215, 255] },
    hearts: { bg: [95, 0, 35], edge: [255, 150, 190], shape: 'heart', cols: [[255, 25, 70], [255, 105, 170], [255, 255, 255]] },
    stars: { bg: [5, 10, 60], edge: [255, 200, 60], shape: 'star', cols: [[255, 205, 30], [255, 250, 190]] },
    santa: { bg: [215, 0, 0], edge: [255, 255, 255], edgeW: 0.25, shape: 'holly', corners: true, cols: [[0, 150, 40]], accent: [255, 20, 20], still: true },
    confetti: { shape: 'confetti', cycle: true }, gold: { shape: 'sparkle', bg: [60, 40, 0] }, silver: { shape: 'sparkle', bg: [30, 32, 45] },
    leaves: { shape: 'leaf', bg: [45, 18, 4], accent: [255, 220, 120] }, petals: { shape: 'flower', bg: [70, 20, 45], accent: [255, 220, 60] },
    spooky: { shape: 'pumpkin', bg: [30, 0, 45], edge: [255, 120, 0], cols: [[255, 120, 0], [255, 150, 20]], accent: [80, 200, 50], accent2: [190, 70, 0] },
    pastel: { shape: 'dot', cycle: true }, babyblue: { shape: 'star' }, babypink: { shape: 'heart' },
    night: { shape: 'star', bg: [8, 12, 55], edge: [255, 200, 60], cols: [[255, 255, 255], [255, 210, 70]] },
    usa: { shape: 'star', bg: [25, 40, 140], edge: [255, 40, 40], cols: [[255, 255, 255]] },
};
function lookOf(style) {
    const l = LOOKS[style], pal = FRAME_PALS[style];
    if (!l) return null;
    const cols = l.cols ?? pal, mean = [0, 1, 2].map((k) => cols.reduce((s, c) => s + c[k], 0) / cols.length);
    return { edgeW: 0, accent: cols[0], accent2: cols[0], ...l, cols, bg: l.bg ?? mean.map((v) => Math.round(v * 0.2)), edge: l.edge ?? (pal ? pal[1] : cols[0]) };
}

/** a frame of a style on a w x h matrix, bw squares thick: draw(t, px) paints it with px(x, y, [r, g, b]) */
export class FrameArt {
    constructor(w, h, style, bw = frameWidth(w, h)) {
        this.w = w; this.h = h; this.style = style; this.bw = bw;
        this.ring = [];
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.min(x, y, w - 1 - x, h - 1 - y) < bw) this.ring.push([x, y]);
        this.look = bw >= 2 ? lookOf(style) : null;
        if (this.look && bw < 4 && this.look.corners) this.look = null;     // Santa, thin: its own pattern
        this.motifs = [];
        if (!this.look) return;
        // the motifs along the middle of the band (a thick one's inner edge kept clear), evenly on each side, one on each corner
        const big = bw >= 4, c = big ? (bw - 2) / 2 : (bw - 1) / 2, r = c + 0.5, L = this.look, at = [];
        const x0 = c, x1 = w - 1 - c, y0 = c, y1 = h - 1 - c, step = big ? bw * 1.3 : bw * 2.2;
        if (L.corners) { const k = bw * 0.85; at.push([k, k], [w - 1 - k, k], [k, h - 1 - k], [w - 1 - k, h - 1 - k]); }
        else {
            const nx = Math.max(1, Math.round((x1 - x0) / step)), ny = Math.max(1, Math.round((y1 - y0) / step));
            for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx; at.push([x, y0], [x, y1]); }
            for (let j = 1; j < ny; j++) { const y = y0 + (y1 - y0) * j / ny; at.push([x0, y], [x1, y]); }
        }
        if (!big) {        // little motifs: 3 x 3 (or 2 x 2) squares
            const g = bw === 3 ? GLYPH3[GLYPH_OF[L.shape] ?? 'plus'] : ['11', '11'];
            for (const [cx, cy] of at) {
                const ox = Math.round(cx - (bw - 1) / 2), oy = Math.round(cy - (bw - 1) / 2), sq = [];
                g.forEach((row, j) => [...row].forEach((v, i) => { if (v === '1') sq.push([ox + i, oy + j, 1]); }));
                this.motifs.push(sq);
            }
            return;
        }
        const R = L.corners ? bw * 1.05 : r, shape = SHAPES[L.shape];
        for (const [cx, cy] of at) {
            const sq = [];
            for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y++) for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
                if (x < 0 || y < 0 || x >= w || y >= h) continue;
                const part = shape((x - cx) / R, (y - cy) / R, R);
                if (part) sq.push([x, y, part]);
            }
            this.motifs.push(sq);
        }
    }
    draw(t, px) {
        const { w, h, bw, look: L } = this;
        if (!L) return this.drawSmall(t, px);
        const ew = bw >= 4 ? Math.max(1, Math.round(bw * L.edgeW)) : 0;
        for (const [x, y] of this.ring) px(x, y, Math.min(x, y, w - 1 - x, h - 1 - y) >= bw - ew ? L.edge : L.bg);
        this.motifs.forEach((m, i) => {
            const tw = L.still ? 1 : 0.78 + 0.22 * Math.sin(t * 2.6 + i * 1.9);
            const c = L.cols[(i + (L.cycle ? Math.floor(t / 1.5) : 0)) % L.cols.length];
            const cs = [null, c, L.accent, L.accent2].map((q) => q && q.map((v) => Math.round(v * tw)));
            for (const [x, y, part] of m) px(x, y, cs[part]);
        });
    }
    /** a thin frame: a pattern of single squares */
    drawSmall(t, px) {
        const { w, h, bw, style: st } = this;
        this.ring.forEach(([x, y], n) => {
            const d = Math.min(x, y, w - 1 - x, h - 1 - y), tw = 0.55 + 0.45 * Math.sin(t * 3 + n * 1.7);
            let c;
            if (st === 'snow') c = (n * 7) % 5 ? [150 * tw, 200 * tw, 255] : [255, 255, 255];
            else if (st === 'hearts') c = (x + y) % 3 ? [255, 40 + 60 * tw, 110 + 60 * tw] : [255, 255, 255];
            else if (st === 'stars') c = (n * 13) % 7 ? [255, 190 * tw, 0] : [255 * tw, 255 * tw, 200 * tw];
            else if (st === 'santa') {
                c = d === bw - 1 && bw > 1 ? [255, 255, 255] : [230, 0, 0];
                if ((x < bw * 2 || x >= w - bw * 2) && (y < bw * 2 || y >= h - bw * 2)) c = (x + y) % 2 ? [0, 170, 40] : [255, 0, 0];
            } else if (FRAME_PALS[st]) { const pal = FRAME_PALS[st], q = pal[(n * 7 + Math.floor(t * 2)) % pal.length]; c = q.map((v) => v * tw); }
            else c = frameHsv(((x + y) / (w + h) - t * 0.3) % 1 + 1);
            px(x, y, c.map((v) => Math.round(v)));
        });
    }
}
