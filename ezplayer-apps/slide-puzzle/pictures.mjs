// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * The pictures of the puzzle, all drawn here in code (original drawings: shapes, not pixels), so each one scales to any
 * size: a 16 x 16 corner of a small matrix, a 64 x 32 matrix or a projector. The same file is put into the phones' page
 * (the gallery's small pictures and the phone's own board), so the phone shows exactly what the lights show.
 *
 * A picture is drawn on a stage: its subject in a square whose side is the stage's height (or width, on a tall stage),
 * standing at the bottom middle, and its background (sky, ground, snow, stars) over the whole stage, so a wide board
 * gets a wider scene, not a stretched one. Coordinates are in the subject's square: x from 0 (left) to 1, y from 0
 * (top) to 1; c.L, c.R, c.T are the stage's left, right and top edges in the same units (c.L can be below 0).
 *
 * Shapes are filled sample by sample (ss x ss samples a pixel, averaged): soft edges that keep a small picture readable
 * on LEDs, smooth ones on a projector. c.px is how many pixels one unit is: a picture adds small details only when
 * there is room for them.
 *
 *   LIBRARY[key] = { name, emoji, draw(c) }     every picture of the app; a season (theme.mjs THEME.pictures) picks its
 *                                               own set from them by key
 *   CHRISTMAS                                   the Christmas set (the default)
 *   picSet(theme)                               the keys of the season's set
 *   picName(key, theme)                         a picture's name (THEME.picNames may rename one)
 *   paintPicture(key, w, h, ss)                 the picture as w*h*3 RGB bytes, top row first
 */
import { THEME } from './theme.mjs';

const PIC_CACHE = new Map();
function pcol(c) {
    if (Array.isArray(c)) return c;
    let v = PIC_CACHE.get(c);
    if (!v) {
        const s = String(c).replace('#', '');
        v = [parseInt(s.slice(0, 2), 16) || 0, parseInt(s.slice(2, 4), 16) || 0, parseInt(s.slice(4, 6), 16) || 0];
        PIC_CACHE.set(c, v);
    }
    return v;
}
const pmix = (a, b, t) => { const A = pcol(a), B = pcol(b); return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]; };
const pdark = (a, k) => pcol(a).map((v) => v * k);
const plight = (a, k) => pcol(a).map((v) => v + (255 - v) * k);
const phash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const pclamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** the drawing surface of one picture: w x h pixels, ss x ss samples each */
function picCanvas(w, h, ss) {
    const SW = Math.max(1, Math.round(w * ss)), SH = Math.max(1, Math.round(h * ss));
    const buf = new Float32Array(SW * SH * 3);
    const u = Math.min(SW, SH), ox = (SW - u) / 2, oy = SH - u;
    const c = { W: SW, H: SH, u, ss, px: u / ss, L: -ox / u, R: (SW - ox) / u, T: -oy / u, B: 1, buf, w, h };
    // fills every sample inside the box (subject units) for which test(x, y) gives a cover (true or 0..1)
    c.fill = (x0, y0, x1, y1, test, col, a = 1) => {
        const X0 = Math.max(0, Math.floor(ox + x0 * u)), X1 = Math.min(SW, Math.ceil(ox + x1 * u));
        const Y0 = Math.max(0, Math.floor(oy + y0 * u)), Y1 = Math.min(SH, Math.ceil(oy + y1 * u));
        const cf = typeof col === 'function' ? col : null, cc = cf ? null : pcol(col);
        for (let py = Y0; py < Y1; py++) {
            const sy = (py + 0.5 - oy) / u;
            for (let px = X0; px < X1; px++) {
                const sx = (px + 0.5 - ox) / u;
                let k = test(sx, sy);
                if (!k) continue;
                k = (k === true ? 1 : k) * a;
                if (k <= 0) continue;
                if (k > 1) k = 1;
                const C = cf ? cf(sx, sy) : cc, i = (py * SW + px) * 3;
                buf[i] += (C[0] - buf[i]) * k; buf[i + 1] += (C[1] - buf[i + 1]) * k; buf[i + 2] += (C[2] - buf[i + 2]) * k;
            }
        }
    };
    const all = () => true;
    c.rect = (x0, y0, x1, y1, col, a = 1) => c.fill(Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1), all, col, a);
    c.ell = (cx, cy, rx, ry, col, a = 1) => c.fill(cx - rx, cy - ry, cx + rx, cy + ry, (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, col, a);
    c.circ = (cx, cy, r, col, a = 1) => c.ell(cx, cy, r, r, col, a);
    // a dot never smaller than half a pixel (stars, snow)
    c.dot = (cx, cy, r, col, a = 1) => { const m = 0.55 * ss / u; c.circ(cx, cy, Math.max(r, m), col, a); };
    // an ellipse turned by rot (radians, clockwise on the picture)
    c.rell = (cx, cy, rx, ry, rot, col, a = 1) => {
        const co = Math.cos(rot), si = Math.sin(rot), R = Math.max(rx, ry);
        c.fill(cx - R, cy - R, cx + R, cy + R, (x, y) => { const dx = x - cx, dy = y - cy, X = dx * co + dy * si, Y = -dx * si + dy * co; return (X / rx) ** 2 + (Y / ry) ** 2 <= 1; }, col, a);
    };
    c.ring = (cx, cy, ro, ri, col, a = 1) => c.fill(cx - ro, cy - ro, cx + ro, cy + ro, (x, y) => { const d = (x - cx) ** 2 + (y - cy) ** 2; return d <= ro * ro && d >= ri * ri; }, col, a);
    // a part of a ring from angle a0 to a1 (radians, 0 = right, clockwise on the picture)
    c.arc = (cx, cy, ro, ri, a0, a1, col, a = 1) => c.fill(cx - ro, cy - ro, cx + ro, cy + ro, (x, y) => {
        const d = (x - cx) ** 2 + (y - cy) ** 2;
        if (d > ro * ro || d < ri * ri) return false;
        let t = Math.atan2(y - cy, x - cx);
        while (t < a0) t += Math.PI * 2;
        return t <= a1;
    }, col, a);
    c.poly = (pts, col, a = 1) => {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (let i = 0; i < pts.length; i += 2) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]); }
        const n = pts.length / 2;
        c.fill(x0, y0, x1, y1, (x, y) => {
            let inside = false;
            for (let i = 0, j = n - 1; i < n; j = i++) {
                const xi = pts[2 * i], yi = pts[2 * i + 1], xj = pts[2 * j], yj = pts[2 * j + 1];
                if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
            }
            return inside;
        }, col, a);
    };
    // a stroke of width wd with round ends
    c.line = (xa, ya, xb, yb, wd, col, a = 1) => {
        const r = Math.max(wd / 2, 0.5 * ss / u), dx = xb - xa, dy = yb - ya, L2 = dx * dx + dy * dy || 1e-9;
        c.fill(Math.min(xa, xb) - r, Math.min(ya, yb) - r, Math.max(xa, xb) + r, Math.max(ya, yb) + r, (x, y) => {
            const t = pclamp(((x - xa) * dx + (y - ya) * dy) / L2, 0, 1), ex = xa + t * dx - x, ey = ya + t * dy - y;
            return ex * ex + ey * ey <= r * r;
        }, col, a);
    };
    c.lines = (pts, wd, col, a = 1) => { for (let i = 0; i + 3 < pts.length; i += 2) c.line(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], wd, col, a); };
    c.star = (cx, cy, ro, ri, k, col, rot = -Math.PI / 2, a = 1) => {
        const pts = [];
        for (let i = 0; i < 2 * k; i++) { const r = i % 2 ? ri : ro, t = rot + i * Math.PI / k; pts.push(cx + Math.cos(t) * r, cy + Math.sin(t) * r); }
        c.poly(pts, col, a);
    };
    c.rrect = (x0, y0, x1, y1, r, col, a = 1) => c.fill(x0, y0, x1, y1, (x, y) => {
        const dx = Math.max(x0 + r - x, 0, x - (x1 - r)), dy = Math.max(y0 + r - y, 0, y - (y1 - r));
        return dx * dx + dy * dy <= r * r;
    }, col, a);
    c.glow = (cx, cy, r, col, a = 1) => c.fill(cx - r, cy - r, cx + r, cy + r, (x, y) => { const d = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2) / r; return d >= 1 ? 0 : (1 - d) * (1 - d); }, col, a);
    c.heart = (cx, cy, s, col, a = 1) => c.fill(cx - 1.2 * s, cy - 1.1 * s, cx + 1.2 * s, cy + 1.3 * s, (x, y) => {
        const X = (x - cx) / s, Y = -(y - cy) / s + 0.25, q = X * X + Y * Y - 1;
        return q * q * q - X * X * Y * Y * Y <= 0;
    }, col, a);
    // a shiny ball: light from the top left
    c.ball = (cx, cy, r, col, a = 1) => {
        const hi = plight(col, 0.45), lo = pdark(col, 0.55);
        c.fill(cx - r, cy - r, cx + r, cy + r, (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r,
            (x, y) => { const t = pclamp(Math.sqrt((x - cx + 0.35 * r) ** 2 + (y - cy + 0.35 * r) ** 2) / (1.5 * r), 0, 1); return t < 0.4 ? pmix(hi, col, t / 0.4) : pmix(col, lo, (t - 0.4) / 0.6); }, a);
        if (c.px * r > 3) c.ell(cx - 0.38 * r, cy - 0.42 * r, 0.18 * r, 0.12 * r, 'ffffff', 0.7);
    };
    // the whole stage from y0 to y1, top colour to bottom colour
    c.vgrad = (y0, y1, top, bot, a = 1) => { const T = pcol(top), Bc = pcol(bot); c.fill(c.L, y0, c.R, y1, all, (x, y) => pmix(T, Bc, pclamp((y - y0) / (y1 - y0 || 1), 0, 1)), a); };
    return c;
}

// ---- pieces many pictures share ----
// how many dots (stars, snow) a part of the stage gets: per unit, but never more than one for every 45 pixels, so a
// small picture is not all speckles
const dotsFor = (c, want, area) => Math.round(Math.min(want, c.px * c.px * area / 45));
const skyPic = (c, top, bot) => c.vgrad(c.T, 1, top, bot);
function starsPic(c, seed, per, y1, col = 'fff6d8') {
    const n = dotsFor(c, per * (c.R - c.L) * Math.max(0.1, y1 - c.T), (c.R - c.L) * Math.max(0.1, y1 - c.T));
    for (let i = 0; i < n; i++) {
        const x = c.L + phash(seed + i * 3.17) * (c.R - c.L), y = c.T + phash(seed + i * 7.31) * (y1 - c.T), k = phash(seed + i * 1.93);
        c.dot(x, y, 0.004 + 0.006 * k, col, 0.45 + 0.55 * k);
        if (k > 0.93 && c.px > 60) { c.line(x - 0.018, y, x + 0.018, y, 0.003, col, 0.7); c.line(x, y - 0.018, x, y + 0.018, 0.003, col, 0.7); }
    }
}
function snowPic(c, seed, per, y1 = 1, a = 0.85) {
    const n = dotsFor(c, per * (c.R - c.L) * (y1 - c.T), (c.R - c.L) * (y1 - c.T));
    for (let i = 0; i < n; i++) c.dot(c.L + phash(seed + i * 5.1) * (c.R - c.L), c.T + phash(seed + i * 9.7) * (y1 - c.T), 0.006 + 0.008 * phash(seed + i * 2.3), 'ffffff', a);
}
function groundPic(c, y, col = 'eaf2ff', shade = 'c4d4ee') {
    c.rect(c.L - 0.01, y, c.R + 0.01, 1.01, col);
    const n = Math.ceil((c.R - c.L) / 0.45) + 1;
    for (let i = 0; i < n; i++) { const x = c.L + i * 0.45 + phash(i * 3.3 + y) * 0.2; c.ell(x, y + 0.02, 0.22, 0.03, shade, 0.55); }
}
function pinePic(c, x, base, hgt, col = '123d2a', snow = true) {
    const w = hgt * 0.42;
    for (let k = 0; k < 3; k++) {
        const top = base - hgt + k * hgt * 0.27, bot = base - hgt * 0.62 + k * hgt * 0.27 + hgt * 0.1, ww = w * (0.55 + 0.25 * k);
        c.poly([x, top, x - ww, bot, x + ww, bot], col);
        if (snow) c.poly([x, top, x - ww * 0.45, top + (bot - top) * 0.45, x + ww * 0.45, top + (bot - top) * 0.45], 'eef4ff', 0.85);
    }
    c.rect(x - hgt * 0.04, base - hgt * 0.12, x + hgt * 0.04, base, '3a2414');
}
function bowPic(c, x, y, s, col) {
    c.rell(x - 0.55 * s, y - 0.1 * s, 0.55 * s, 0.32 * s, -0.35, col);
    c.rell(x + 0.55 * s, y - 0.1 * s, 0.55 * s, 0.32 * s, 0.35, col);
    c.rell(x - 0.55 * s, y - 0.1 * s, 0.28 * s, 0.14 * s, -0.35, pdark(col, 0.6));
    c.rell(x + 0.55 * s, y - 0.1 * s, 0.28 * s, 0.14 * s, 0.35, pdark(col, 0.6));
    c.circ(x, y, 0.2 * s, pdark(col, 0.85));
}
function boxPic(c, x0, y0, x1, y1, col, rib, bow = true) {
    c.rect(x0, y0, x1, y1, col);
    c.rect(x0, y0, x1, y0 + (y1 - y0) * 0.16, pdark(col, 0.78));                  // the lid
    c.rect(x1 - (x1 - x0) * 0.14, y0, x1, y1, pdark(col, 0.82));                  // the shaded side
    const m = (x0 + x1) / 2, rw = Math.max((x1 - x0) * 0.07, 0.012);
    c.rect(m - rw, y0, m + rw, y1, rib);
    c.rect(x0, (y0 + y1) / 2 - rw, x1, (y0 + y1) / 2 + rw, rib);
    if (bow) bowPic(c, m, y0, Math.min(0.1, (x1 - x0) * 0.32), rib);
}
function bellPic(c, cx, cy, s, rot, col) {
    const co = Math.cos(rot), si = Math.sin(rot), P = (x, y) => [cx + (x * co - y * si) * s, cy + (x * si + y * co) * s];
    const hi = plight(col, 0.5), lo = pdark(col, 0.55);
    const shade = (x, y) => { const lx = ((x - cx) * co + (y - cy) * si) / s; return lx < -0.05 ? pmix(hi, col, pclamp((lx + 0.2) / 0.15, 0, 1)) : pmix(col, lo, pclamp((lx - 0.02) / 0.2, 0, 1)); };
    const body = [[-0.1, -0.16], [0.1, -0.16], [0.13, 0], [0.16, 0.1], [0.22, 0.17], [-0.22, 0.17], [-0.16, 0.1], [-0.13, 0]].flatMap(([x, y]) => P(x, y));
    const [hx, hy] = P(0, -0.15);
    c.circ(hx, hy, 0.105 * s, shade);
    c.poly(body, shade);
    const [lx, ly] = P(0, 0.17);
    c.rell(lx, ly, 0.23 * s, 0.035 * s, rot, lo);
    const [kx, ky] = P(0, 0.22);
    c.circ(kx, ky, 0.045 * s, pdark(col, 0.7));
    const [tx, ty] = P(0, -0.27);
    c.ring(tx, ty, 0.04 * s, 0.02 * s, lo);
}
function hollyPic(c, x, y, s) {
    c.rell(x - 0.5 * s, y, 0.5 * s, 0.2 * s, -0.4, '1f7a32');
    c.rell(x + 0.5 * s, y, 0.5 * s, 0.2 * s, 0.4, '1f7a32');
    c.line(x - 0.85 * s, y + 0.3 * s, x - 0.15 * s, y - 0.05 * s, 0.03 * s, '0f4a1c');
    c.line(x + 0.85 * s, y + 0.3 * s, x + 0.15 * s, y - 0.05 * s, 0.03 * s, '0f4a1c');
    c.ball(x - 0.12 * s, y + 0.1 * s, 0.13 * s, 'e01a2a'); c.ball(x + 0.12 * s, y + 0.1 * s, 0.13 * s, 'e01a2a'); c.ball(x, y - 0.08 * s, 0.13 * s, 'e01a2a');
}
function flamePic(c, x, y, s) {
    c.glow(x, y, 0.22 * s, 'ffb048', 0.55);
    c.ell(x, y, 0.035 * s, 0.075 * s, 'ff8a1a');
    c.ell(x, y + 0.012 * s, 0.02 * s, 0.045 * s, 'fff2a0');
}
function confettiPic(c, seed, per) {
    const C = ['ff4f6a', 'ffd23f', '3fd0ff', '7aff6a', 'ff7ae0', 'ffffff'];
    const n = Math.round(per * (c.R - c.L) * (1 - c.T));
    for (let i = 0; i < n; i++) c.rell(c.L + phash(seed + i * 4.1) * (c.R - c.L), c.T + phash(seed + i * 6.7) * (1 - c.T), 0.014, 0.007, phash(i + seed) * 3, C[i % C.length], 0.9);
}
function housePic(c, x, base, w, hgt, wall, roofSnow, seed) {
    c.rect(x - w / 2, base - hgt, x + w / 2, base, wall);
    c.poly([x - w / 2 - 0.015, base - hgt, x, base - hgt - w * 0.45, x + w / 2 + 0.015, base - hgt], '2a1a2a');
    c.poly([x - w / 2 - 0.015, base - hgt, x, base - hgt - w * 0.45, x + w / 2 + 0.015, base - hgt, x + w / 2 - 0.01, base - hgt + 0.012, x, base - hgt - w * 0.45 + 0.03, x - w / 2 + 0.01, base - hgt + 0.012], roofSnow);
    const rows = hgt > 0.2 ? 2 : 1;
    for (let r = 0; r < rows; r++) for (let k = 0; k < 2; k++) {
        const lit = phash(seed * 13 + r * 3 + k) > 0.25, wx = x - w / 2 + w * (0.22 + 0.56 * k), wy = base - hgt + hgt * (0.25 + 0.4 * r);
        if (lit) c.glow(wx, wy, 0.06, 'ffc860', 0.5);
        c.rect(wx - w * 0.1, wy - 0.025, wx + w * 0.1, wy + 0.025, lit ? 'ffd36b' : '1a1a30');
    }
}

// ---- the pictures ----
export const LIBRARY = {
    // ======== Christmas ========
    tree: { name: 'The decorated tree', emoji: '🎄', draw(c) {
        skyPic(c, '0a1238', '27347a'); starsPic(c, 11, 70, 0.75);
        groundPic(c, 0.86);
        c.glow(0.5, 0.5, 0.55, '3a5ab0', 0.35);
        const G = '1f8f3e', D = '136a2b';
        for (const [top, bot, ww] of [[0.12, 0.42, 0.24], [0.26, 0.63, 0.34], [0.42, 0.85, 0.42]]) {
            c.poly([0.5, top, 0.5 - ww, bot, 0.5 + ww, bot], G);
            c.poly([0.5, top, 0.5, bot, 0.5 + ww, bot], D, 0.55);
            c.poly([0.5 - ww, bot, 0.5 + ww, bot, 0.5 + ww * 0.9, bot - 0.02, 0.5 - ww * 0.9, bot - 0.02], '0d5020', 0.6);
        }
        c.rect(0.44, 0.84, 0.56, 0.93, '6b3d1e');
        c.line(0.36, 0.37, 0.64, 0.31, 0.018, 'ffd84a'); c.line(0.25, 0.58, 0.76, 0.49, 0.018, 'ffd84a'); c.line(0.15, 0.80, 0.87, 0.69, 0.018, 'ffd84a');
        for (const [x, y, col] of [[0.43, 0.28, 'e8343a'], [0.58, 0.39, '3a7bff'], [0.31, 0.52, 'ffcc33'], [0.52, 0.53, 'ff4fb0'], [0.71, 0.58, 'e8343a'],
            [0.22, 0.77, '3a7bff'], [0.42, 0.72, 'ffcc33'], [0.62, 0.78, '9b5cff'], [0.81, 0.79, 'ffcc33'], [0.5, 0.18, 'e8343a']]) c.ball(x, y, 0.042, col);
        c.glow(0.5, 0.11, 0.2, 'ffe680', 0.55);
        c.star(0.5, 0.11, 0.09, 0.037, 5, 'ffd23f');
        boxPic(c, 0.12, 0.84, 0.28, 0.96, 'd62a3a', 'ffd23f');
        boxPic(c, 0.7, 0.86, 0.88, 0.96, '2a8ad6', 'f4f4f4');
        snowPic(c, 3, 30, 0.86);
    } },
    snowman: { name: 'The snowman', emoji: '⛄', draw(c) {
        skyPic(c, '12305e', '79aee0'); snowPic(c, 7, 45, 1);
        groundPic(c, 0.8);
        for (const [x, y] of [[0.12, 0.79], [0.88, 0.8]]) pinePic(c, x, y, 0.34, '1a4a34');
        c.ball(0.5, 0.71, 0.2, 'f4f8ff'); c.ball(0.5, 0.45, 0.15, 'f4f8ff'); c.ball(0.5, 0.25, 0.11, 'f4f8ff');
        c.line(0.38, 0.45, 0.17, 0.32, 0.02, '6b3d1e'); c.line(0.24, 0.36, 0.2, 0.27, 0.014, '6b3d1e');
        c.line(0.62, 0.45, 0.84, 0.33, 0.02, '6b3d1e'); c.line(0.77, 0.37, 0.82, 0.28, 0.014, '6b3d1e');
        c.rect(0.36, 0.14, 0.64, 0.17, '15151c'); c.rect(0.41, 0.0, 0.59, 0.15, '1e1e28'); c.rect(0.41, 0.1, 0.59, 0.13, 'd62a3a');
        c.circ(0.455, 0.23, 0.015, '111111'); c.circ(0.545, 0.23, 0.015, '111111');
        c.poly([0.5, 0.255, 0.64, 0.275, 0.5, 0.29], 'ff8a1a');
        for (const k of [-2, -1, 0, 1, 2]) c.dot(0.5 + k * 0.025, 0.31 + Math.abs(k) * -0.006, 0.007, '222222');
        c.rect(0.39, 0.33, 0.61, 0.37, 'd62a3a'); c.poly([0.55, 0.35, 0.62, 0.35, 0.64, 0.5, 0.57, 0.5], 'c01e2e');
        c.rect(0.57, 0.44, 0.64, 0.46, 'f4f4f4', 0.8);
        c.circ(0.5, 0.42, 0.017, '222222'); c.circ(0.5, 0.49, 0.017, '222222'); c.circ(0.5, 0.65, 0.019, '222222'); c.circ(0.5, 0.73, 0.019, '222222');
    } },
    sleigh: { name: 'The sleigh of presents', emoji: '🛷', draw(c) {
        skyPic(c, '081030', '2a3470'); starsPic(c, 21, 70, 0.7);
        c.glow(0.8, 0.18, 0.3, 'fff2c0', 0.4); c.circ(0.8, 0.18, 0.09, 'fff4cc');
        groundPic(c, 0.8);
        boxPic(c, 0.3, 0.36, 0.45, 0.53, '1f9a4a', 'ffd23f', false);
        boxPic(c, 0.45, 0.29, 0.59, 0.53, '2a7ad6', 'f4f4f4');
        boxPic(c, 0.58, 0.41, 0.7, 0.53, 'ffc020', 'd62a3a', false);
        boxPic(c, 0.35, 0.24, 0.45, 0.36, '9b4fd8', 'ffd23f');
        const R = 'c8202f';
        c.circ(0.17, 0.4, 0.05, R);
        c.poly([0.12, 0.4, 0.22, 0.4, 0.26, 0.52, 0.72, 0.52, 0.8, 0.45, 0.88, 0.46, 0.8, 0.67, 0.2, 0.67, 0.12, 0.55], R);
        c.poly([0.2, 0.62, 0.8, 0.62, 0.8, 0.67, 0.2, 0.67], pdark(R, 0.7));
        c.lines([0.13, 0.4, 0.22, 0.4, 0.26, 0.52, 0.72, 0.52, 0.8, 0.45, 0.88, 0.46], 0.016, 'ffcf40');
        c.lines([0.28, 0.67, 0.28, 0.75], 0.02, 'e8b830'); c.lines([0.5, 0.67, 0.5, 0.75], 0.02, 'e8b830'); c.lines([0.72, 0.67, 0.72, 0.75], 0.02, 'e8b830');
        c.lines([0.1, 0.71, 0.14, 0.75, 0.84, 0.75, 0.92, 0.71, 0.94, 0.64], 0.024, 'e8b830');
        c.star(0.5, 0.59, 0.035, 0.015, 5, 'ffcf40');
        snowPic(c, 5, 20, 0.8);
    } },
    gingerbread: { name: 'The gingerbread house', emoji: '🏠', draw(c) {
        skyPic(c, '24102c', '4c2050'); starsPic(c, 31, 40, 0.5); snowPic(c, 9, 25);
        groundPic(c, 0.86);
        c.rect(0.64, 0.16, 0.73, 0.34, 'a8642a'); c.rect(0.63, 0.14, 0.74, 0.18, 'fbfbf4');
        c.rect(0.2, 0.45, 0.8, 0.86, 'a8642a');
        c.rect(0.74, 0.45, 0.8, 0.86, '8a4e20');
        c.poly([0.5, 0.1, 0.07, 0.5, 0.93, 0.5], 'fbfbf4');
        c.poly([0.5, 0.18, 0.17, 0.47, 0.83, 0.47], 'b8702e');
        for (let i = 0; i < 9; i++) { const t = (i + 0.5) / 9; c.circ(0.07 + 0.86 * t, 0.505, 0.024, 'fbfbf4'); }
        for (const [x, y, col] of [[0.5, 0.27, 'e8343a'], [0.38, 0.38, '39c45a'], [0.62, 0.38, 'ffcc33'], [0.29, 0.44, 'ff4fb0'], [0.5, 0.41, '3a9bff'], [0.71, 0.44, 'e8343a']]) c.ball(x, y, 0.03, col);
        c.lines([0.2, 0.56, 0.25, 0.53, 0.3, 0.56, 0.35, 0.53, 0.4, 0.56], 0.012, 'fbfbf4'); c.lines([0.6, 0.56, 0.65, 0.53, 0.7, 0.56, 0.75, 0.53, 0.8, 0.56], 0.012, 'fbfbf4');
        for (const x of [0.32, 0.68]) {
            c.glow(x, 0.66, 0.12, 'ffc860', 0.5);
            c.rect(x - 0.065, 0.6, x + 0.065, 0.72, 'ffd86b');
            c.line(x, 0.6, x, 0.72, 0.012, 'fbfbf4'); c.line(x - 0.065, 0.66, x + 0.065, 0.66, 0.012, 'fbfbf4');
            c.rect(x - 0.075, 0.72, x + 0.075, 0.745, 'fbfbf4');
        }
        c.rrect(0.43, 0.63, 0.57, 0.86, 0.06, 'e03050'); c.rrect(0.45, 0.65, 0.55, 0.86, 0.045, 'c02040');
        c.circ(0.535, 0.76, 0.012, 'ffd23f');
        for (const [x, dir] of [[0.12, 1], [0.88, -1]]) {
            c.line(x, 0.94, x, 0.66, 0.03, 'fbfbf4'); c.arc(x + dir * 0.04, 0.66, 0.055, 0.025, Math.PI, Math.PI * 2, 'fbfbf4');
            for (let k = 0; k < 4; k++) c.line(x - 0.015, 0.92 - k * 0.07, x + 0.015, 0.89 - k * 0.07, 0.016, 'e01a2a');
            c.arc(x + dir * 0.04, 0.66, 0.055, 0.025, dir > 0 ? Math.PI * 1.25 : Math.PI * 1.5, dir > 0 ? Math.PI * 1.5 : Math.PI * 1.75, 'e01a2a');
        }
        for (const [x, col] of [[0.25, 'ff4f6a'], [0.37, '39c45a'], [0.63, 'ffcc33'], [0.75, '7a6aff']]) c.ell(x, 0.86, 0.035, 0.03, col);
    } },
    wreath: { name: 'The candle wreath', emoji: '🕯️', draw(c) {
        skyPic(c, '1a0a12', '3e1222');
        c.glow(0.5, 0.45, 0.6, 'ff9a40', 0.25);
        c.rect(c.L, 0.83, c.R, 1.01, '4a2a18'); c.rect(c.L, 0.83, c.R, 0.845, '6a3e22');
        const cand = [[0.3, 0.67, 0.36, 'c8202f'], [0.7, 0.67, 0.44, 'c8202f'], [0.2, 0.79, 0.5, 'f0e6d0'], [0.8, 0.79, 0.3, 'f0e6d0']];
        for (const [x, y, hh, col] of cand.slice(0, 2)) { c.rect(x - 0.045, y - hh, x + 0.045, y, col); c.rect(x + 0.015, y - hh, x + 0.045, y, pdark(col, 0.75)); }
        // the ring of fir, seen a little from above
        c.fill(0.04, 0.58, 0.96, 0.93, (x, y) => { const o = ((x - 0.5) / 0.44) ** 2 + ((y - 0.75) / 0.15) ** 2, i = ((x - 0.5) / 0.25) ** 2 + ((y - 0.74) / 0.065) ** 2; return o <= 1 && i > 1; }, '1d6a30');
        for (let i = 0; i < 46; i++) {
            const t = i / 46 * Math.PI * 2, r = 0.8 + 0.25 * phash(i), x = 0.5 + Math.cos(t) * 0.345 * r, y = 0.745 + Math.sin(t) * 0.11 * r;
            c.rell(x, y, 0.05, 0.016, t + 1.2, phash(i * 3) > 0.5 ? '2a8a40' : '145424');
        }
        for (let i = 0; i < 9; i++) { const t = (i + 0.3) / 9 * Math.PI * 2, x = 0.5 + Math.cos(t) * 0.36, y = 0.75 + Math.sin(t) * 0.12; c.ball(x, y, 0.02, 'e01a2a'); c.ball(x + 0.025, y + 0.01, 0.018, 'e01a2a'); }
        for (const [x, y, hh, col] of cand.slice(2)) { c.rect(x - 0.05, y - hh, x + 0.05, y, col); c.rect(x + 0.017, y - hh, x + 0.05, y, pdark(col, 0.78)); }
        for (const [x, y, hh] of cand) { c.line(x, y - hh, x, y - hh - 0.025, 0.008, '222222'); flamePic(c, x, y - hh - 0.06, 1); }
    } },
    stocking: { name: 'The stockings on the fireplace', emoji: '🧦', draw(c) {
        skyPic(c, '17301f', '0f2216');
        for (let x = Math.floor(c.L * 10) / 10; x < c.R; x += 0.1) c.rect(x, c.T, x + 0.03, 0.37, '1e3a26', 0.7);
        c.rect(0.06, 0.4, 0.94, 1.01, '9a3b2a');
        for (let r = 0; r < 9; r++) {
            const y = 0.4 + r * 0.07;
            c.rect(0.06, y, 0.94, y + 0.008, '6a2a1c');
            for (let x = 0.06 + (r % 2) * 0.07; x < 0.94; x += 0.14) c.rect(x, y, x + 0.008, y + 0.07, '6a2a1c');
        }
        c.rrect(0.27, 0.58, 0.73, 1.06, 0.14, '160a08');
        c.glow(0.5, 0.95, 0.3, 'ff7a20', 0.7);
        c.rell(0.42, 0.96, 0.1, 0.025, 0.2, '5a3018'); c.rell(0.58, 0.96, 0.1, 0.025, -0.2, '5a3018');
        for (const [x, hh, col] of [[0.4, 0.2, 'ff5a10'], [0.5, 0.28, 'ff7a18'], [0.6, 0.19, 'ff5a10'], [0.46, 0.15, 'ffc030'], [0.55, 0.16, 'ffc030'], [0.5, 0.09, 'fff0a0']]) {
            c.poly([x - hh * 0.35, 0.95, x - hh * 0.1, 0.95 - hh * 0.6, x, 0.95 - hh, x + hh * 0.12, 0.95 - hh * 0.55, x + hh * 0.35, 0.95], col);
        }
        c.rect(0.0, 0.34, 1.0, 0.42, '5a3420'); c.rect(0.0, 0.34, 1.0, 0.355, '7a4a2c');
        c.lines([0.02, 0.36, 0.12, 0.4, 0.22, 0.36, 0.32, 0.4, 0.42, 0.36, 0.52, 0.4, 0.62, 0.36, 0.72, 0.4, 0.82, 0.36, 0.92, 0.4, 0.99, 0.36], 0.03, '1d7a34');
        for (let i = 0; i < 10; i++) c.ball(0.07 + i * 0.1, 0.39 - (i % 2) * 0.03, 0.014, ['e01a2a', 'ffd23f', '3a9bff'][i % 3]);
        for (const x of [0.08, 0.92]) { c.rect(x - 0.025, 0.24, x + 0.025, 0.34, 'f0e6d0'); flamePic(c, x, 0.2, 0.8); }
        for (const [x, col, cuff, dir] of [[0.16, 'd62a3a', 'f4f4f4', 1], [0.84, '1f8a3e', 'f4f4f4', -1]]) {
            c.rect(x - 0.065, 0.48, x + 0.065, 0.7, col);
            c.ell(x + dir * 0.03, 0.72, 0.1, 0.06, col);
            c.ell(x + dir * 0.09, 0.73, 0.035, 0.035, cuff);
            c.rect(x - 0.065, 0.59, x + 0.065, 0.615, cuff, 0.8);
            c.rrect(x - 0.08, 0.42, x + 0.08, 0.49, 0.02, cuff);
            c.line(x, 0.4, x, 0.43, 0.01, 'ffd23f');
        }
    } },
    village: { name: 'The starry village', emoji: '🏘️', draw(c) {
        skyPic(c, '050a24', '1e2c66'); starsPic(c, 41, 160, 0.7);
        c.glow(0.82, 0.17, 0.25, 'fff2c0', 0.3); c.circ(0.82, 0.17, 0.085, 'fff4cc'); c.circ(0.855, 0.145, 0.075, pmix('050a24', '1e2c66', 0.2));
        c.ell(0.15, 0.95, 0.75, 0.25, 'dfe8fa'); c.ell(0.95, 0.97, 0.7, 0.24, 'e8eefc');
        const step = 0.17, i0 = Math.floor((c.L - 0.2) / step), i1 = Math.ceil((c.R + 0.2) / step);
        for (let i = i0; i <= i1; i++) {
            const x = i * step + 0.085, hgt = 0.13 + 0.14 * phash(i * 7.7 + 1), wall = ['3a3a62', '4a3048', '2e4058', '503a3a'][((i % 4) + 4) % 4];
            if (Math.abs(x - 0.5) < 0.12) continue;
            housePic(c, x, 0.86 - 0.02 * phash(i), 0.13, hgt, wall, 'eef4ff', i + 5);
        }
        c.rect(0.44, 0.48, 0.56, 0.86, '403858'); c.poly([0.42, 0.48, 0.5, 0.2, 0.58, 0.48], '2a1a2a'); c.poly([0.44, 0.48, 0.5, 0.24, 0.56, 0.48, 0.5, 0.44], 'eef4ff', 0.9);
        c.glow(0.5, 0.6, 0.08, 'ffc860', 0.6); c.rrect(0.47, 0.55, 0.53, 0.66, 0.03, 'ffd36b'); c.rrect(0.475, 0.76, 0.525, 0.86, 0.025, 'ffb040');
        c.star(0.5, 0.17, 0.035, 0.015, 5, 'ffd23f');
        c.rect(c.L, 0.86, c.R, 1.01, 'e6eefc');
        c.poly([0.47, 0.86, 0.53, 0.86, 0.62, 1.01, 0.38, 1.01], 'c8d4ec');
        snowPic(c, 17, 25);
    } },
    penguins: { name: 'The penguin family', emoji: '🐧', draw(c) {
        skyPic(c, '6ab8e8', 'dff2ff');
        c.poly([c.L - 0.1, 0.72, 0.05, 0.5, 0.18, 0.56, 0.3, 0.42, 0.42, 0.72], 'cfe8f8'); c.poly([0.62, 0.72, 0.76, 0.48, 0.86, 0.55, 0.98, 0.4, c.R + 0.1, 0.72], 'c4e2f6');
        c.rect(c.L, 0.7, c.R, 0.76, '2a7ab8');
        c.rect(c.L, 0.74, c.R, 1.01, 'f2f9ff'); c.rect(c.L, 0.74, c.R, 0.765, 'bfe0f5');
        const peng = (x, base, s, kind) => {
            const B = kind === 'chick' ? '8e96a4' : '1c1f2a';
            c.ell(x, base - 0.25 * s, 0.14 * s, 0.26 * s, B);
            c.rell(x - 0.14 * s, base - 0.27 * s, 0.04 * s, 0.13 * s, 0.35, B); c.rell(x + 0.14 * s, base - 0.27 * s, 0.04 * s, 0.13 * s, -0.35, B);
            if (kind !== 'chick') c.ell(x, base - 0.21 * s, 0.1 * s, 0.2 * s, 'f8f8f8');
            else c.ell(x, base - 0.21 * s, 0.09 * s, 0.17 * s, 'c8ccd6');
            c.circ(x, base - 0.5 * s, 0.11 * s, kind === 'chick' ? '5a6070' : B);
            if (kind === 'chick') c.ell(x, base - 0.48 * s, 0.075 * s, 0.065 * s, 'f4f4f4');
            for (const k of [-1, 1]) { c.circ(x + k * 0.04 * s, base - 0.52 * s, 0.022 * s, 'ffffff'); c.circ(x + k * 0.043 * s, base - 0.518 * s, 0.012 * s, '111111'); }
            c.poly([x - 0.03 * s, base - 0.47 * s, x + 0.03 * s, base - 0.47 * s, x, base - 0.42 * s], 'ff9a1a');
            c.ell(x - 0.06 * s, base, 0.05 * s, 0.018 * s, 'ff9a1a'); c.ell(x + 0.06 * s, base, 0.05 * s, 0.018 * s, 'ff9a1a');
            if (kind === 'hat') {
                c.poly([x - 0.1 * s, base - 0.57 * s, x + 0.1 * s, base - 0.57 * s, x + 0.17 * s, base - 0.72 * s], 'd62a3a');
                c.rrect(x - 0.12 * s, base - 0.6 * s, x + 0.12 * s, base - 0.55 * s, 0.02 * s, 'f8f8f8'); c.circ(x + 0.17 * s, base - 0.72 * s, 0.035 * s, 'f8f8f8');
            }
            if (kind === 'scarf') { c.rect(x - 0.11 * s, base - 0.41 * s, x + 0.11 * s, base - 0.37 * s, '2a9a4a'); c.rect(x + 0.04 * s, base - 0.39 * s, x + 0.09 * s, base - 0.25 * s, '2a9a4a'); }
        };
        peng(0.28, 0.9, 1.05, 'hat'); peng(0.72, 0.9, 0.9, 'scarf'); peng(0.5, 0.93, 0.5, 'chick');
        snowPic(c, 23, 20, 0.74, 0.9);
    } },
    reindeer: { name: 'The reindeer in the snow', emoji: '🦌', draw(c) {
        skyPic(c, '1c2a58', '8a9ccc'); snowPic(c, 13, 40);
        const i0 = Math.floor((c.L - 0.1) / 0.13), i1 = Math.ceil((c.R + 0.1) / 0.13);
        for (let i = i0; i <= i1; i++) pinePic(c, i * 0.13 + 0.05 * phash(i), 0.72, 0.18 + 0.12 * phash(i * 3.1), '24405a', false);
        groundPic(c, 0.7);
        const B = '8a5a32', D = '6a4224';
        for (const [x0, x1] of [[0.4, 0.38], [0.47, 0.48]]) { c.line(x0, 0.6, x1, 0.86, 0.034, D); c.rect(x1 - 0.02, 0.85, x1 + 0.02, 0.88, '2a1a12'); }
        c.ell(0.56, 0.54, 0.22, 0.11, B); c.ell(0.57, 0.6, 0.17, 0.05, 'c8a07a', 0.6);
        for (const [x0, x1] of [[0.66, 0.65], [0.72, 0.76]]) { c.line(x0, 0.6, x1, 0.86, 0.036, B); c.rect(x1 - 0.02, 0.85, x1 + 0.02, 0.88, '2a1a12'); }
        c.ell(0.77, 0.48, 0.03, 0.025, 'f4f4f4');
        c.poly([0.36, 0.55, 0.45, 0.47, 0.35, 0.29, 0.26, 0.33], B);
        c.poly([0.34, 0.47, 0.4, 0.52, 0.36, 0.55, 0.31, 0.45], 'b8906a');
        c.ell(0.27, 0.3, 0.08, 0.055, B); c.ell(0.2, 0.33, 0.055, 0.037, '7a4c2a');
        c.circ(0.155, 0.325, 0.02, '24160e'); c.circ(0.27, 0.285, 0.013, '111111');
        c.rell(0.34, 0.255, 0.035, 0.014, -0.5, D);
        const A = 'dcc8a0';
        c.lines([0.3, 0.25, 0.34, 0.13, 0.41, 0.05], 0.02, A); c.lines([0.33, 0.16, 0.27, 0.09], 0.016, A); c.lines([0.37, 0.09, 0.36, 0.02], 0.016, A);
        c.lines([0.25, 0.25, 0.21, 0.13, 0.24, 0.04], 0.02, A); c.lines([0.215, 0.16, 0.15, 0.11], 0.016, A);
        c.lines([0.31, 0.4, 0.36, 0.45, 0.42, 0.44], 0.02, 'c8202f'); c.ball(0.37, 0.47, 0.022, 'ffcc33');
    } },
    presents: { name: 'The pile of presents', emoji: '🎁', draw(c) {
        skyPic(c, '101a3e', '2c1a4e');
        for (let i = 0; i < 14; i++) c.glow(c.L + phash(i * 3.3) * (c.R - c.L), phash(i * 5.1) * 0.7, 0.05 + 0.06 * phash(i), ['ffd23f', 'ff6a8a', '6ac8ff'][i % 3], 0.35);
        c.rect(c.L, 0.9, c.R, 1.01, 'e8dcc8'); c.ell(0.5, 0.92, 0.45, 0.03, 'b8aa98');
        boxPic(c, 0.12, 0.58, 0.6, 0.92, '1f9a4a', 'ffd23f', false);
        boxPic(c, 0.58, 0.66, 0.9, 0.92, 'd62a3a', 'f4f4f4', false);
        boxPic(c, 0.6, 0.5, 0.82, 0.66, '9b4fd8', 'ffd23f', false);
        boxPic(c, 0.22, 0.34, 0.5, 0.58, '2a7ad6', 'e0e6f0', false);
        bowPic(c, 0.36, 0.34, 0.12, 'e0e6f0'); bowPic(c, 0.71, 0.5, 0.07, 'ffd23f');
        for (let i = 0; i < 7; i++) { const x = c.L + phash(i * 9.1 + 2) * (c.R - c.L), y = 0.05 + phash(i * 4.4) * 0.3; c.star(x, y, 0.03, 0.008, 4, 'fff6c8', 0); }
    } },
    ornaments: { name: 'The shiny baubles', emoji: '🔴', draw(c) {
        skyPic(c, '0c2a30', '07121a');
        for (let i = 0; i < 16; i++) c.glow(c.L + phash(i * 2.7) * (c.R - c.L), 0.2 + phash(i * 6.1) * 0.8, 0.04 + 0.07 * phash(i * 1.3), ['ffd23f', 'ff6a6a', '6ac8ff', 'ffffff'][i % 4], 0.3);
        c.line(c.L - 0.1, 0.06, c.R + 0.1, 0.12, 0.035, '4a2c14');
        for (let i = 0, n = Math.ceil((c.R - c.L) * 30); i < n; i++) {
            const x = c.L + i / 30, y = 0.06 + (x - c.L) / (c.R - c.L + 0.2) * 0.06;
            c.line(x, y, x - 0.02, y + 0.07, 0.012, i % 2 ? '1d7a34' : '2a9a4a'); c.line(x, y, x + 0.03, y - 0.05, 0.012, i % 2 ? '2a9a4a' : '1d7a34');
        }
        const hang = (x, y, r, col) => { c.line(x, 0.1, x, y - r, 0.008, 'ffd23f'); c.rect(x - r * 0.2, y - r - 0.03, x + r * 0.2, y - r + 0.01, 'd8b040'); c.ball(x, y, r, col); };
        hang(0.3, 0.55, 0.18, 'd81e2e');
        c.lines([0.13, 0.55, 0.19, 0.5, 0.25, 0.55, 0.31, 0.5, 0.37, 0.55, 0.43, 0.5, 0.47, 0.54], 0.02, 'ffd23f');
        hang(0.66, 0.42, 0.13, 'e8b020');
        for (const [dx, dy] of [[-0.05, -0.03], [0.05, 0.02], [0, 0.07], [-0.06, 0.06], [0.06, -0.06]]) c.circ(0.66 + dx, 0.42 + dy, 0.017, 'c8202f');
        hang(0.84, 0.72, 0.12, '2a6ae0');
        for (const dy of [-0.05, 0, 0.05]) c.fill(0.72, 0.72 + dy - 0.012, 0.96, 0.72 + dy + 0.012, (x, y) => (x - 0.84) ** 2 + (y - 0.72) ** 2 <= 0.0144, 'f4f4ff', 0.85);
        c.ell(0.84, 0.66, 0.03, 0.02, 'ffffff', 0.6);
    } },
    cabin: { name: 'The winter cabin', emoji: '🏡', draw(c) {
        skyPic(c, '060c28', '1a2a5a'); starsPic(c, 51, 90, 0.55);
        for (let i = 0; i < 14; i++) { const x = c.L + (i / 13) * (c.R - c.L); c.glow(x, 0.2 + 0.08 * Math.sin(i * 0.9), 0.14, i % 3 ? '30e090' : '40c0ff', 0.28); }
        groundPic(c, 0.82);
        for (const [x, hh] of [[0.1, 0.5], [0.2, 0.36], [0.9, 0.46], [0.8, 0.32]]) pinePic(c, x, 0.84, hh, '123d2a');
        for (let i = 0; i < 5; i++) c.glow(0.65 + i * 0.015, 0.25 - i * 0.05, 0.03 + i * 0.012, 'b0b8c8', 0.35);
        c.rect(0.62, 0.28, 0.69, 0.42, '5a5a64'); c.rect(0.61, 0.27, 0.7, 0.3, 'eef4ff');
        c.rect(0.28, 0.5, 0.74, 0.82, '7a4a26');
        for (let k = 0; k < 7; k++) { const y = 0.52 + k * 0.045; c.rect(0.28, y, 0.74, y + 0.008, '5a3418'); c.circ(0.28, y + 0.02, 0.02, 'a8743a'); c.circ(0.74, y + 0.02, 0.02, 'a8743a'); }
        c.poly([0.2, 0.53, 0.51, 0.27, 0.82, 0.53], '3a2414'); c.poly([0.2, 0.52, 0.51, 0.26, 0.82, 0.52, 0.8, 0.5, 0.51, 0.3, 0.22, 0.5], 'eef4ff');
        c.poly([0.24, 0.5, 0.51, 0.28, 0.78, 0.5], 'eef4ff');
        for (const x of [0.36, 0.66]) { c.glow(x, 0.63, 0.13, 'ffc860', 0.55); c.rect(x - 0.05, 0.58, x + 0.05, 0.68, 'ffd36b'); c.line(x, 0.58, x, 0.68, 0.01, '5a3418'); c.line(x - 0.05, 0.63, x + 0.05, 0.63, 0.01, '5a3418'); }
        c.rect(0.46, 0.64, 0.56, 0.82, '4a2a14'); c.circ(0.54, 0.73, 0.008, 'ffd23f');
        c.poly([0.36, 0.83, 0.46, 0.83, 0.5, 1.01, 0.22, 1.01], 'ffe8a0', 0.25);
    } },
    bells: { name: 'The golden bells', emoji: '🔔', draw(c) {
        skyPic(c, '5a0a16', '24040a');
        for (let i = 0; i < 12; i++) c.glow(c.L + phash(i * 3.7) * (c.R - c.L), phash(i * 8.3), 0.06, 'ffd080', 0.25);
        bellPic(c, 0.36, 0.55, 1.35, 0.3, 'e8b020');
        bellPic(c, 0.66, 0.55, 1.35, -0.3, 'e8b020');
        c.lines([0.42, 0.24, 0.5, 0.2, 0.58, 0.24], 0.02, 'c8202f');
        bowPic(c, 0.5, 0.2, 0.13, 'd62a3a');
        c.rell(0.45, 0.3, 0.02, 0.09, 0.3, 'd62a3a'); c.rell(0.55, 0.3, 0.02, 0.09, -0.3, 'd62a3a');
        hollyPic(c, 0.5, 0.12, 0.12);
        for (let i = 0; i < 8; i++) c.star(c.L + phash(i * 6.1 + 1) * (c.R - c.L), 0.75 + phash(i * 2.2) * 0.2, 0.022, 0.007, 4, 'fff2c0', 0);
    } },

    // ======== other seasons (for theme packs) ========
    pumpkin: { name: 'The glowing pumpkin', emoji: '🎃', draw(c) {
        skyPic(c, '120822', '3a1450'); starsPic(c, 61, 50, 0.5);
        c.circ(0.84, 0.16, 0.08, 'f4f0c8', 0.9);
        c.rect(c.L, 0.86, c.R, 1.01, '1a0e14');
        c.glow(0.5, 0.6, 0.6, 'ff8a20', 0.3);
        c.ell(0.5, 0.6, 0.38, 0.28, 'd85a08'); c.ell(0.36, 0.6, 0.18, 0.27, 'ec6c12'); c.ell(0.64, 0.6, 0.18, 0.27, 'ec6c12'); c.ell(0.5, 0.6, 0.12, 0.28, 'ff8020');
        c.poly([0.46, 0.34, 0.47, 0.22, 0.52, 0.18, 0.55, 0.2, 0.53, 0.24, 0.54, 0.34], '4a6a1a');
        c.lines([0.53, 0.22, 0.6, 0.17, 0.66, 0.2, 0.63, 0.25], 0.01, '3a5a12');
        const F = 'ffd040';
        c.poly([0.3, 0.55, 0.42, 0.55, 0.36, 0.44], F); c.poly([0.58, 0.55, 0.7, 0.55, 0.64, 0.44], F);
        c.poly([0.47, 0.64, 0.53, 0.64, 0.5, 0.58], F);
        c.poly([0.26, 0.68, 0.34, 0.72, 0.38, 0.69, 0.44, 0.74, 0.5, 0.7, 0.56, 0.74, 0.62, 0.69, 0.66, 0.72, 0.74, 0.68, 0.7, 0.78, 0.6, 0.83, 0.5, 0.84, 0.4, 0.83, 0.3, 0.78], F);
        c.poly([0.4, 0.74, 0.44, 0.74, 0.42, 0.79], 'd85a08'); c.poly([0.56, 0.74, 0.6, 0.74, 0.58, 0.79], 'd85a08');
    } },
    batmoon: { name: 'The bats and the moon', emoji: '🦇', draw(c) {
        skyPic(c, '0a0618', '2c1048'); starsPic(c, 71, 60, 0.9, 'e8e0ff');
        c.glow(0.55, 0.42, 0.45, 'fff0b0', 0.35); c.circ(0.55, 0.42, 0.28, 'fff0b8');
        for (const [x, y, r] of [[0.47, 0.35, 0.05], [0.63, 0.5, 0.04], [0.6, 0.3, 0.025], [0.45, 0.52, 0.03]]) c.circ(x, y, r, 'e8d898');
        const bat = (x, y, s) => {
            const K = '120a18', P = (pts) => pts.map((v, i) => (i % 2 ? y + v * s : x + v * s));
            c.poly(P([0.03, -0.02, 0.12, -0.1, 0.22, -0.12, 0.3, -0.06, 0.25, -0.04, 0.22, 0.02, 0.16, -0.01, 0.12, 0.05, 0.07, 0.01, 0.03, 0.05]), K);
            c.poly(P([-0.03, -0.02, -0.12, -0.1, -0.22, -0.12, -0.3, -0.06, -0.25, -0.04, -0.22, 0.02, -0.16, -0.01, -0.12, 0.05, -0.07, 0.01, -0.03, 0.05]), K);
            c.ell(x, y + 0.01 * s, 0.045 * s, 0.07 * s, K);
            c.poly(P([-0.04, -0.03, -0.035, -0.1, -0.01, -0.05]), K); c.poly(P([0.04, -0.03, 0.035, -0.1, 0.01, -0.05]), K);
        };
        bat(0.5, 0.3, 0.75); bat(0.66, 0.52, 0.5); bat(0.82, 0.16, 0.45); bat(0.22, 0.24, 0.4);
        c.ell(0.5, 1.05, 0.9, 0.2, '0c0610');
        c.lines([0.08, 0.95, 0.1, 0.7, 0.06, 0.55, 0.02, 0.45], 0.04, '0c0610'); c.lines([0.1, 0.72, 0.18, 0.62, 0.26, 0.6], 0.02, '0c0610'); c.lines([0.07, 0.58, 0.13, 0.5, 0.12, 0.42], 0.015, '0c0610');
    } },
    eggs: { name: 'The painted eggs', emoji: '🥚', draw(c) {
        skyPic(c, '8ad0f8', 'e8f8ff');
        c.circ(0.12, 0.12, 0.08, 'fff4a0'); c.glow(0.12, 0.12, 0.2, 'fff4a0', 0.5);
        c.rect(c.L, 0.68, c.R, 1.01, '4ab03a'); c.ell(0.5, 0.7, 0.8, 0.06, '5ac04a');
        const egg = (x, y, rx, ry, base, deco, kind) => {
            const test = (X, Y) => ((X - x) / rx) ** 2 + ((Y - y) / (ry * (Y < y ? 1.1 : 0.9))) ** 2 <= 1;
            c.fill(x - rx, y - ry * 1.1, x + rx, y + ry, test, (X, Y) => pmix(plight(base, 0.3), pdark(base, 0.8), pclamp((X - x + rx) / (2 * rx), 0, 1)));
            const band = (y0, y1, col) => c.fill(x - rx, y0, x + rx, y1, test, col);
            if (kind === 'zig') { band(y - 0.02, y + 0.02, deco); for (let k = -3; k <= 3; k++) c.poly([x + k * rx * 0.3, y - 0.02, x + (k + 0.5) * rx * 0.3, y - 0.06, x + (k + 1) * rx * 0.3, y - 0.02], deco); band(y + 0.06, y + 0.08, plight(deco, 0.4)); }
            if (kind === 'dots') for (const [dx, dy] of [[0, -0.08], [-0.05, 0], [0.05, 0], [0, 0.08], [-0.04, -0.1], [0.04, 0.1]]) if (test(x + dx * rx * 9, y + dy * ry * 5)) c.circ(x + dx * rx * 9, y + dy * ry * 5, rx * 0.16, deco);
            if (kind === 'stripes') { band(y - ry * 0.45, y - ry * 0.3, deco); band(y - ry * 0.05, y + ry * 0.1, deco); band(y + ry * 0.4, y + ry * 0.55, deco); }
        };
        egg(0.27, 0.66, 0.13, 0.18, 'ff7ab0', 'ffe060', 'zig');
        egg(0.53, 0.6, 0.15, 0.21, '5ab0ff', 'ffffff', 'dots');
        egg(0.78, 0.68, 0.12, 0.17, 'ffd030', '8a4ad8', 'stripes');
        for (let i = 0, n = Math.ceil((c.R - c.L) * 40); i < n; i++) { const x = c.L + i / 40 + phash(i) * 0.02; c.line(x, 1.0, x + 0.01 * (phash(i * 2) - 0.5), 0.8 + 0.06 * phash(i * 3), 0.01, i % 2 ? '3a9a2a' : '5ac04a'); }
        for (const [x, col] of [[0.08, 'ffffff'], [0.42, 'ffe060'], [0.92, 'ff9ad0']]) { c.circ(x, 0.86, 0.022, col); c.circ(x, 0.86, 0.01, 'ffb020'); }
    } },
    bunny: { name: 'The spring bunny', emoji: '🐰', draw(c) {
        skyPic(c, '7ac8f8', 'e4f6ff');
        c.ell(0.15, 0.2, 0.14, 0.05, 'ffffff', 0.9); c.ell(0.25, 0.17, 0.1, 0.05, 'ffffff', 0.9); c.ell(0.85, 0.12, 0.12, 0.04, 'ffffff', 0.9);
        c.rect(c.L, 0.78, c.R, 1.01, '5ab84a'); c.ell(0.5, 0.79, 0.9, 0.05, '6ac85a');
        const W = 'f6f4f2', S = 'd8d2cc';
        c.ell(0.56, 0.66, 0.21, 0.18, W); c.ell(0.62, 0.7, 0.12, 0.12, S, 0.5);
        c.circ(0.76, 0.72, 0.05, 'ffffff');
        c.ell(0.42, 0.8, 0.07, 0.035, W); c.ell(0.6, 0.83, 0.09, 0.035, W);
        c.rell(0.35, 0.21, 0.04, 0.13, -0.15, W); c.rell(0.35, 0.22, 0.02, 0.1, -0.15, 'ffb0c8');
        c.rell(0.46, 0.2, 0.04, 0.13, 0.15, W); c.rell(0.46, 0.21, 0.02, 0.1, 0.15, 'ffb0c8');
        c.circ(0.41, 0.42, 0.13, W);
        c.circ(0.36, 0.4, 0.02, '2a1a1a'); c.circ(0.355, 0.395, 0.007, 'ffffff');
        c.circ(0.3, 0.45, 0.018, 'ff8aa8');
        c.ell(0.37, 0.47, 0.03, 0.02, 'ffd0dc', 0.7);
        c.line(0.29, 0.46, 0.2, 0.44, 0.005, '999999'); c.line(0.29, 0.47, 0.2, 0.49, 0.005, '999999');
        for (let i = 0; i < 7; i++) { const x = c.L + (i + 0.5) / 7 * (c.R - c.L), y = 0.88 + 0.06 * phash(i); c.line(x, y, x, y + 0.05, 0.008, '2a8a2a'); for (let k = 0; k < 5; k++) c.circ(x + Math.cos(k * 1.26) * 0.02, y + Math.sin(k * 1.26) * 0.02, 0.014, ['ffffff', 'ffe060', 'ff9ad0'][i % 3]); c.circ(x, y, 0.01, 'ffb020'); }
    } },
    heart: { name: 'The big heart', emoji: '❤️', draw(c) {
        skyPic(c, 'ffd6e6', 'ff96bc');
        for (let i = 0, n = Math.round(14 * (c.R - c.L)); i < n; i++) c.heart(c.L + phash(i * 3.9) * (c.R - c.L), c.T + phash(i * 7.1) * (1 - c.T), 0.03 + 0.03 * phash(i), i % 2 ? 'ffffff' : 'ff6a9a', 0.6);
        c.heart(0.5, 0.52, 0.36, '8a0a24');
        c.heart(0.5, 0.5, 0.34, (x, y) => pmix('ff4a6a', 'c8102e', pclamp((x - 0.2 + y - 0.2) / 1.0, 0, 1)));
        c.rell(0.34, 0.36, 0.08, 0.04, -0.6, 'ffffff', 0.55);
    } },
    cake: { name: 'The birthday cake', emoji: '🎂', draw(c) {
        skyPic(c, '24104a', '5a2080'); confettiPic(c, 3, 40);
        c.rect(c.L, 0.9, c.R, 1.01, '6a3a1a');
        c.ell(0.5, 0.88, 0.4, 0.04, 'f4f4f4');
        c.rect(0.16, 0.6, 0.84, 0.87, 'f4a8c8'); c.rect(0.76, 0.6, 0.84, 0.87, 'e088b0');
        c.rect(0.16, 0.6, 0.84, 0.65, 'fff8f0'); for (let k = 0; k < 8; k++) c.circ(0.2 + k * 0.085, 0.655, 0.025, 'fff8f0');
        c.rect(0.16, 0.76, 0.84, 0.78, 'ffffff', 0.7);
        c.rect(0.26, 0.4, 0.74, 0.6, 'fff0d8'); c.rect(0.68, 0.4, 0.74, 0.6, 'ecd8b8');
        c.rect(0.26, 0.4, 0.74, 0.44, '6a3a1a'); for (let k = 0; k < 6; k++) c.ell(0.3 + k * 0.08, 0.45, 0.02, 0.03 + 0.02 * phash(k), '6a3a1a');
        for (let k = 0; k < 5; k++) c.ball(0.3 + k * 0.1, 0.395, 0.018, 'e01a2a');
        for (const [x, col] of [[0.36, '6ac8ff'], [0.5, 'ffd23f'], [0.64, '7aff6a']]) {
            c.rect(x - 0.02, 0.24, x + 0.02, 0.4, col);
            for (let k = 0; k < 3; k++) c.line(x - 0.02, 0.27 + k * 0.05, x + 0.02, 0.25 + k * 0.05, 0.01, 'ffffff', 0.8);
            flamePic(c, x, 0.2, 1);
        }
    } },
    fireworks: { name: 'The fireworks', emoji: '🎆', draw(c) {
        skyPic(c, '040818', '141c44'); starsPic(c, 81, 40, 0.8);
        const burst = (x, y, r, col, k) => {
            c.glow(x, y, r * 1.3, col, 0.35);
            for (let i = 0; i < k; i++) { const t = i / k * Math.PI * 2 + r, ex = x + Math.cos(t) * r, ey = y + Math.sin(t) * r; c.line(x + Math.cos(t) * r * 0.25, y + Math.sin(t) * r * 0.25, ex, ey, 0.012, col, 0.9); c.circ(ex, ey, 0.016, plight(col, 0.5)); }
            c.circ(x, y, r * 0.12, 'ffffff', 0.8);
        };
        burst(0.3, 0.32, 0.2, 'ffd23f', 16); burst(0.7, 0.25, 0.16, 'ff4fd8', 14); burst(0.62, 0.6, 0.13, '3fd0ff', 12);
        if (c.L < -0.2) burst(c.L + 0.2, 0.4, 0.14, '7aff6a', 12);
        if (c.R > 1.2) burst(c.R - 0.2, 0.35, 0.15, 'ff7a3a', 12);
        c.line(0.3, 0.95, 0.3, 0.55, 0.008, 'ffd23f', 0.4); c.line(0.62, 0.95, 0.62, 0.75, 0.008, '3fd0ff', 0.4);
        const step = 0.07, i0 = Math.floor(c.L / step), i1 = Math.ceil(c.R / step);
        for (let i = i0; i <= i1; i++) { const hh = 0.06 + 0.14 * phash(i * 5.3); c.rect(i * step, 1 - hh, i * step + step + 0.002, 1.01, '0a0c18'); if (phash(i * 2.1) > 0.4) c.rect(i * step + 0.02, 1 - hh + 0.03, i * step + 0.035, 1 - hh + 0.045, 'ffd36b', 0.8); }
    } },
    stars: { name: 'The stars and stripes', emoji: '⭐', draw(c) {
        c.fill(c.L, c.T, c.R, 1, () => true, (x, y) => pcol(Math.floor((y + 0.05 * Math.sin(x * 9)) / 0.1) % 2 ? 'f4f4f4' : 'd8202f'));
        c.circ(0.5, 0.5, 0.34, 'f4f4f4'); c.circ(0.5, 0.5, 0.31, '1a3a8a');
        for (let i = 0; i < 8; i++) { const t = i / 8 * Math.PI * 2; c.star(0.5 + Math.cos(t) * 0.21, 0.5 + Math.sin(t) * 0.21, 0.045, 0.018, 5, 'ffffff'); }
        c.star(0.5, 0.5, 0.12, 0.05, 5, 'ffd23f');
        for (let i = 0, n = Math.round(6 * (c.R - c.L)); i < n; i++) { const x = c.L + phash(i * 4.4) * (c.R - c.L), y = c.T + phash(i * 3.2) * (1 - c.T); if ((x - 0.5) ** 2 + (y - 0.5) ** 2 > 0.14) c.star(x, y, 0.035, 0.014, 5, '1a3a8a'); }
    } },
    flowers: { name: 'The tulips', emoji: '🌷', draw(c) {
        skyPic(c, '8ad8ff', 'f0fbff');
        c.circ(0.85, 0.14, 0.07, 'fff080'); c.glow(0.85, 0.14, 0.18, 'fff080', 0.5);
        c.rect(c.L, 0.84, c.R, 1.01, '5a3a1a'); c.rect(c.L, 0.84, c.R, 0.87, '6a4a22');
        const C = ['e8203a', 'ffd030', 'ff6ab0', '9a4ae0', 'ff7a1a'];
        const i0 = Math.floor((c.L - 0.05) / 0.16), i1 = Math.ceil((c.R + 0.05) / 0.16);
        for (let i = i0; i <= i1; i++) {
            const x = i * 0.16 + 0.08, top = 0.36 + 0.14 * phash(i * 3.7), col = C[((i % 5) + 5) % 5];
            c.line(x, 0.86, x, top + 0.05, 0.016, '2a8a2a');
            c.rell(x - 0.04, 0.72, 0.022, 0.1, -0.4, '3aa03a'); c.rell(x + 0.04, 0.76, 0.02, 0.08, 0.4, '3aa03a');
            c.ell(x, top, 0.055, 0.07, col);
            c.poly([x - 0.055, top, x - 0.05, top - 0.1, x - 0.02, top - 0.04, x, top - 0.11, x + 0.02, top - 0.04, x + 0.05, top - 0.1, x + 0.055, top], col);
            c.ell(x + 0.02, top - 0.01, 0.018, 0.05, plight(col, 0.35), 0.7);
        }
        c.rell(0.3, 0.2, 0.03, 0.02, 0.5, 'ffe060'); c.rell(0.34, 0.2, 0.03, 0.02, -0.5, 'ffe060'); c.line(0.32, 0.18, 0.32, 0.23, 0.008, '222222');
    } },
    weddingbells: { name: 'The wedding bells', emoji: '💒', draw(c) {
        skyPic(c, 'f8eaf2', 'dcc4e4');
        for (let i = 0, n = Math.round(10 * (c.R - c.L)); i < n; i++) c.heart(c.L + phash(i * 2.9) * (c.R - c.L), c.T + phash(i * 6.3) * (1 - c.T), 0.025, 'ff9ac0', 0.5);
        bellPic(c, 0.36, 0.5, 1.3, 0.28, 'dfe4ee');
        bellPic(c, 0.66, 0.5, 1.3, -0.28, 'dfe4ee');
        bowPic(c, 0.5, 0.17, 0.14, 'ffb0cc');
        c.rell(0.44, 0.27, 0.02, 0.1, 0.35, 'ffb0cc'); c.rell(0.56, 0.27, 0.02, 0.1, -0.35, 'ffb0cc');
        c.ring(0.45, 0.86, 0.075, 0.055, 'e8b830'); c.ring(0.55, 0.86, 0.075, 0.055, 'f0c840');
        c.fill(0.37, 0.78, 0.47, 0.94, (x, y) => { const d = (x - 0.45) ** 2 + (y - 0.86) ** 2; return d <= 0.075 ** 2 && d >= 0.055 ** 2 && y > 0.86; }, 'e8b830');
        c.star(0.55, 0.785, 0.022, 0.009, 4, 'ffffff', 0);
    } },
    dove: { name: 'The dove of peace', emoji: '🕊️', draw(c) {
        skyPic(c, '4a9ae0', 'c8e8ff');
        for (const [x, y, s] of [[0.15, 0.8, 1], [0.85, 0.85, 1.2], [0.75, 0.15, 0.7]]) { c.ell(x, y, 0.12 * s, 0.04 * s, 'ffffff', 0.85); c.ell(x - 0.05 * s, y - 0.025 * s, 0.06 * s, 0.035 * s, 'ffffff', 0.85); }
        const W = 'fbfbff', G = 'd4dae6';
        c.poly([0.7, 0.55, 0.92, 0.5, 0.95, 0.6, 0.9, 0.66, 0.72, 0.62], G);
        c.rell(0.52, 0.55, 0.22, 0.1, -0.1, W);
        c.poly([0.42, 0.5, 0.5, 0.12, 0.6, 0.16, 0.66, 0.1, 0.7, 0.2, 0.74, 0.16, 0.72, 0.3, 0.62, 0.5], W);
        for (let k = 0; k < 4; k++) c.line(0.5 + k * 0.05, 0.2 + k * 0.02, 0.48 + k * 0.04, 0.42, 0.006, G);
        c.circ(0.3, 0.46, 0.08, W);
        c.circ(0.28, 0.44, 0.013, '1a1a2a');
        c.poly([0.22, 0.45, 0.16, 0.48, 0.22, 0.5], 'ff9a3a');
        c.lines([0.17, 0.49, 0.1, 0.56, 0.06, 0.62], 0.008, '4a6a1a');
        for (const [x, y, r] of [[0.12, 0.53, -0.8], [0.09, 0.6, 0.6], [0.07, 0.57, -1.2], [0.14, 0.58, 0.9]]) c.rell(x, y, 0.03, 0.012, r, '5a8a2a');
    } },
    mask: { name: 'The carnival mask', emoji: '🎭', draw(c) {
        skyPic(c, '2a0a48', '0a1a40'); confettiPic(c, 9, 50);
        for (const [r, col] of [[-1.0, '20c8b0'], [-0.7, 'ff4fa0'], [-0.4, 'ffd23f'], [-1.3, '8a4ae0']]) c.rell(0.2 + Math.cos(r - 1.2) * 0.12, 0.3 + Math.sin(r - 1.2) * 0.18, 0.04, 0.2, r + 0.6, col);
        const test = (x, y) => (((x - 0.33) / 0.2) ** 2 + ((y - 0.5) / 0.15) ** 2 <= 1 || ((x - 0.67) / 0.2) ** 2 + ((y - 0.5) / 0.15) ** 2 <= 1 || (x > 0.33 && x < 0.67 && y > 0.4 && y < 0.56));
        c.fill(0.1, 0.33, 0.9, 0.66, test, (x) => (x < 0.5 ? pcol('e8b020') : pcol('8a2ad8')));
        c.fill(0.1, 0.33, 0.9, 0.66, test, (x, y) => (Math.floor((x * 20 + y * 20)) % 2 ? pcol('ffffff') : pcol('000000')), 0.08);
        c.ell(0.34, 0.5, 0.08, 0.045, '120820'); c.ell(0.66, 0.5, 0.08, 0.045, '120820');
        c.lines([0.24, 0.42, 0.34, 0.39, 0.44, 0.43], 0.012, 'ffffff'); c.lines([0.56, 0.43, 0.66, 0.39, 0.76, 0.42], 0.012, 'ffffff');
        for (const [x, col] of [[0.5, 'ff3a6a'], [0.2, '3ad0ff'], [0.8, '3aff8a']]) c.star(x, 0.58, 0.035, 0.015, 4, col, 0);
        c.line(0.84, 0.58, 0.95, 0.95, 0.02, 'c89a40');
    } },
    turkey: { name: 'The harvest turkey', emoji: '🦃', draw(c) {
        skyPic(c, 'ff9a50', 'ffd890');
        c.circ(0.15, 0.3, 0.1, 'fff0b0', 0.8);
        c.rect(c.L, 0.82, c.R, 1.01, '8a5a24'); c.rect(c.L, 0.8, c.R, 0.84, 'b88a3a');
        const F = ['a0522d', 'e07a20', 'c8202f', 'ffc030', 'a0522d', 'e07a20', 'c8202f', 'ffc030', 'a0522d'];
        for (let k = 0; k < 9; k++) { const t = -Math.PI + (k + 0.5) / 9 * Math.PI; c.rell(0.55 + Math.cos(t) * 0.22, 0.52 + Math.sin(t) * 0.22, 0.07, 0.2, t + Math.PI / 2, F[k]); }
        c.ell(0.55, 0.6, 0.2, 0.19, '6a3a1a'); c.ell(0.58, 0.64, 0.12, 0.12, '8a4e24', 0.7);
        c.circ(0.42, 0.4, 0.08, 'a07050');
        c.circ(0.4, 0.38, 0.014, '111111');
        c.poly([0.35, 0.4, 0.29, 0.42, 0.35, 0.44], 'ffc030');
        c.ell(0.35, 0.47, 0.018, 0.04, 'd81e2e');
        c.lines([0.5, 0.78, 0.48, 0.86, 0.44, 0.88], 0.014, 'e8a020'); c.lines([0.6, 0.78, 0.62, 0.86, 0.66, 0.88], 0.014, 'e8a020');
        c.ell(0.88, 0.86, 0.09, 0.065, 'e8701a'); c.ell(0.88, 0.86, 0.04, 0.065, 'ff8a2a'); c.rect(0.875, 0.78, 0.89, 0.8, '4a6a1a');
        for (const [x, r, col] of [[0.1, 0.5, 'c8402a'], [0.2, -0.4, 'e8a020'], [0.75, 0.8, 'b8301a']]) c.rell(x, 0.9, 0.04, 0.02, r, col);
    } },
};

/** the Christmas set, in the order the settings list it */
export const CHRISTMAS = ['tree', 'snowman', 'sleigh', 'gingerbread', 'wreath', 'stocking', 'village', 'penguins', 'reindeer', 'presents', 'ornaments', 'cabin', 'bells'];

/** the keys of the season's pictures: THEME.pictures when it names pictures of the library, else Christmas */
export function picSet(theme = THEME) {
    const l = theme && Array.isArray(theme.pictures) ? theme.pictures.filter((k, i, a) => typeof k === 'string' && Object.hasOwn(LIBRARY, k) && a.indexOf(k) === i) : [];
    return l.length ? l : CHRISTMAS.slice();
}

/** a picture's name (a theme can rename one with picNames: { key: 'name' }) */
export function picName(key, theme = THEME) {
    const n = theme && theme.picNames && typeof theme.picNames === 'object' ? theme.picNames[key] : undefined;
    if (typeof n === 'string' && n.trim()) return n.trim().slice(0, 40);
    return Object.hasOwn(LIBRARY, key) ? LIBRARY[key].name : 'A picture';
}

/** the picture as w*h*3 RGB bytes (ss: samples a pixel across; 2 on LEDs, 3 on a screen) */
export function paintPicture(key, w, h, ss = 2) {
    w = Math.max(1, Math.floor(w) || 1); h = Math.max(1, Math.floor(h) || 1);
    ss = Math.max(1, Math.min(4, Math.floor(ss) || 1));
    const c = picCanvas(w, h, ss);
    const pic = Object.hasOwn(LIBRARY, key) ? LIBRARY[key] : LIBRARY.tree;
    try { pic.draw(c); } catch (e) { /* a picture that fails to draw leaves what it drew */ }
    const out = new Uint8Array(w * h * 3), SW = c.W, n = ss * ss;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let r = 0, g = 0, b = 0;
        for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) { const k = ((y * ss + j) * SW + x * ss + i) * 3; r += c.buf[k]; g += c.buf[k + 1]; b += c.buf[k + 2]; }
        const o = (y * w + x) * 3;
        out[o] = pclamp(Math.round(r / n), 0, 255); out[o + 1] = pclamp(Math.round(g / n), 0, 255); out[o + 2] = pclamp(Math.round(b / n), 0, 255);
    }
    return out;
}
