// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * "Along the house": the house's icicle models made into one long, low "ribbon" the text scrolls along, following the
 * roofline. Everything is found from where EZPlayer says each pixel is (targets?detail=nodes, world x, y up, z):
 *   - each icicle model's pixels are split into drops (pixels one above the other), the drops put in order along the
 *     house; a drop's row 0 is its own top pixel, so the text goes up and down a gable with the eaves;
 *   - the letter height is the most common drop length, the shortest one, or a fixed number of rows;
 *   - outline models (one pixel high) take, at each pixel, the colour of the letter passing the nearest drop.
 * The owner never enters a count or a length. No dependencies; nothing here talks to the player (house.mjs does).
 */

import { hsv, plain } from './lights.mjs';
import { textBitmap } from './fonts.mjs';

// ---- the letters (fonts.mjs: the visitor's font and style; the classic letters fit the drops as before)
/** the letters' columns: [{ bits (row r lit when bits & 1 << r), li (which letter, for its colour; -1 for a space) }], h rows;
 *  o = { font, style } */
export function layoutText(text, rows, o = {}) {
    const tb = textBitmap(plain(text) || '?', Math.min(rows, 30), { ...o, house: true }), sc = tb.sc, cols = [];   // (a column holds 32 rows: room for an underline or an outline)
    for (const c of tb.cols) {
        let bits = 0;
        if (sc === 1) bits = c.bits;
        else for (let r = 0; r < tb.h; r++) if (c.bits & (1 << r)) for (let k = 0; k < sc; k++) bits |= 1 << (r * sc + k);
        for (let k = 0; k < sc; k++) cols.push({ bits, li: c.li });
    }
    return { cols, h: tb.h * sc };
}

// ---- geometry
const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

/** the main horizontal direction of some points [x, z] (seen from above), pointing to +x (or +z) */
function mainDir(pts) {
    let mx = 0, mz = 0;
    for (const [x, z] of pts) { mx += x; mz += z; }
    mx /= pts.length || 1; mz /= pts.length || 1;
    let sxx = 0, szz = 0, sxz = 0;
    for (const [x, z] of pts) { const a = x - mx, b = z - mz; sxx += a * a; szz += b * b; sxz += a * b; }
    const tr = sxx + szz, det = sxx * szz - sxz * sxz, l1 = tr / 2 + Math.sqrt(Math.max(0, tr * tr / 4 - det));
    let ex = 1, ez = 0;
    if (Math.abs(sxz) > 1e-12) { ex = l1 - szz; ez = sxz; const m = Math.hypot(ex, ez); ex /= m; ez /= m; } else if (szz > sxx) { ex = 0; ez = 1; }
    if (ex < -1e-9 || (Math.abs(ex) <= 1e-9 && ez < 0)) { ex = -ex; ez = -ez; }
    return [ex, ez];
}

/**
 * one icicle model's drops, from its pixels' world positions (flat x, y, z per node). Pixels next to each other in the
 * wiring that stand (almost) one above the other are one drop; a drop wired in two pieces is joined again.
 * -> [{ x, z, top, nodes: [node index from the top down] }]
 */
export function dropsOf(world, n) {
    const P = (i) => [world[i * 3] ?? 0, world[i * 3 + 1] ?? 0, world[i * 3 + 2] ?? 0];
    const steps = [];
    for (let i = 1; i < n; i++) { const a = P(i - 1), b = P(i), d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); if (d > 1e-9) steps.push(d); }
    const step = median(steps) || 1, tol = 0.3 * step;   // the usual distance from one pixel to the next: mostly down a drop
    const drops = [];
    let cur = null;
    for (let i = 0; i < n; i++) {
        const [x, y, z] = P(i);
        if (!cur || Math.hypot(x - cur.x, z - cur.z) > tol) { cur = { x, z, list: [] }; drops.push(cur); }
        cur.list.push([i, y]);
    }
    const out = [];
    for (const d of drops) {   // join pieces of one drop (wired down, then up again elsewhere)
        const same = out.find((o) => Math.hypot(o.x - d.x, o.z - d.z) <= tol);
        if (same) same.list.push(...d.list); else out.push(d);
    }
    for (const d of out) { d.list.sort((a, b) => b[1] - a[1]); d.nodes = d.list.map(([i]) => i); d.top = d.list[0][1]; delete d.list; }
    return { drops: out, step };
}

/**
 * the ribbon: models = [{ name, world, n }] icicle models (in the order chosen), outlines = [{ name, world, n }],
 * opts = { order: 'list' | 'pos', reverse, rows: 'common' | 'shortest' | 3..12, sides: 'along' | 'street' }.
 * -> { cols (drops and gaps along the house, left to right), W, rows (letter height), common, shortest, maps (per model:
 *      Int32Array column per node and Int16Array row per node; outlines: row -1), info, problems }
 */
export function buildRibbon(models, outlines = [], opts = {}) {
    const problems = [];
    let ms = models.filter((m) => m.n > 0).map((m) => ({ ...m, ...dropsOf(m.world, m.n) }));
    for (const m of models) if (!(m.n > 0)) problems.push(`${m.name} has no pixels`);
    if (!ms.length) return { cols: [], W: 0, rows: 0, maps: [], problems: problems.length ? problems : ['no icicle models'], info: 'No icicle models.' };
    const all = ms.flatMap((m) => m.drops.map((d) => [d.x, d.z]));
    // left to right as seen from the street: along x, as the layout is drawn (the house's own main line only for a house
    // drawn along the depth)
    let [ex, ez] = mainDir(all);
    if (Math.abs(ex) >= 0.5) { ex = 1; ez = 0; }
    if (opts.reverse) { ex = -ex; ez = -ez; }
    const along = (x, z) => x * ex + z * ez;
    for (const m of ms) { m.cx = m.drops.reduce((a, d) => a + d.x, 0) / m.drops.length; m.cz = m.drops.reduce((a, d) => a + d.z, 0) / m.drops.length; }
    if (opts.order === 'pos') ms = [...ms].sort((a, b) => along(a.cx, a.cz) - along(b.cx, b.cz));
    // a list given from right to left (e.g. the models tapped from the garage to the gable) is read from its other end
    else if (ms.length > 1 && along(ms[0].cx, ms[0].cz) > along(ms[ms.length - 1].cx, ms[ms.length - 1].cz)) ms = [...ms].reverse();
    // each model's drops along its own line, always turned so it reads left to right seen from the front (never from the
    // model before: a model wired the other way, or listed out of order, would come out mirrored). A model that goes back
    // from the front (a side of the house, the corner of a porch) is turned to follow on from its neighbours.
    const spacings = [];
    const turn = [];
    ms.forEach((m, k) => {
        const [mx, mz] = m.drops.length > 1 ? mainDir(m.drops.map((d) => [d.x, d.z])) : [ex, ez];
        m.drops.sort((a, b) => (a.x * mx + a.z * mz) - (b.x * mx + b.z * mz));
        m.dot = mx * ex + mz * ez;
        if (Math.abs(m.dot) >= 0.3) { if (m.dot < 0) m.drops.reverse(); turn[k] = true; }
        for (let i = 1; i < m.drops.length; i++) spacings.push(Math.hypot(m.drops[i].x - m.drops[i - 1].x, m.drops[i].z - m.drops[i - 1].z));
    });
    const near = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
    for (let pass = 0; pass < ms.length && turn.filter(Boolean).length < ms.length; pass++)
        ms.forEach((m, k) => {
            if (turn[k]) return;
            const prev = turn[k - 1] ? ms[k - 1].drops[ms[k - 1].drops.length - 1] : null, next = turn[k + 1] ? ms[k + 1].drops[0] : null;
            const first = m.drops[0], last = m.drops[m.drops.length - 1];
            if (prev) { if (near(last, prev) < near(first, prev)) m.drops.reverse(); }
            else if (next) { if (near(first, next) < near(last, next)) m.drops.reverse(); }
            else if (ms.length > 1) return;   // wait for a neighbour
            turn[k] = true;
        });
    const spacing = median(spacings) || 1;
    // the columns. opts.sides 'along' (the default): every drop a column, the letters follow the eaves all round (a porch
    // corner seen at an angle from the street shows its letters too). opts.sides 'street', as seen from the front: a drop takes a column of its own when it is at
    // least half a spacing further along the house than the last one, otherwise it shows the same column (so a side going
    // back, or the corner of a porch, does not squash the letters: from the street it is only as wide as it looks);
    // Dark columns for a gap between two models (a door, the garage further on), at most 12.
    const front = opts.sides === 'street';
    const cols = [];
    let lastAt = null;
    ms.forEach((m, k) => {
        if (k) {
            const a = cols[cols.length - 1], b = m.drops[0];
            const dist = front ? Math.abs(along(b.x, b.z) - along(a.x, a.z)) : Math.hypot(b.x - a.x, b.z - a.z);
            const gap = Math.max(0, Math.min(12, Math.round(dist / spacing) - 1));
            for (let g = 0; g < gap; g++) cols.push({ gap: true, x: a.x + (b.x - a.x) * (g + 1) / (gap + 1), z: a.z + (b.z - a.z) * (g + 1) / (gap + 1), len: 0 });
            if (gap) lastAt = null;
        }
        for (const d of m.drops) {
            const at = along(d.x, d.z), cur = cols[cols.length - 1];
            if (front && lastAt !== null && cur && !cur.gap && Math.abs(at - lastAt) < 0.5 * spacing) { (cur.more ??= []).push({ model: m.name, nodes: d.nodes }); continue; }
            cols.push({ model: m.name, x: d.x, z: d.z, top: d.top, len: d.nodes.length, nodes: d.nodes });
            lastAt = at;
        }
    });
    const lens = cols.filter((c) => !c.gap).map((c) => c.len);
    const count = new Map();
    for (const l of lens) count.set(l, (count.get(l) ?? 0) + 1);
    const common = [...count].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
    const shortest = Math.min(...lens);
    let rows = opts.rows === 'shortest' ? shortest : Number.isInteger(+opts.rows) && +opts.rows > 0 ? +opts.rows : common;
    rows = Math.max(1, Math.min(32, rows));
    // node -> column and row, for each model
    const maps = [];
    const colOf = new Map(cols.map((c, i) => [c, i]));
    for (const m of ms) {
        const col = new Int32Array(m.n).fill(-1), row = new Int16Array(m.n).fill(-1);
        for (const c of cols) {
            if (c.model === m.name) c.nodes.forEach((ni, r) => { col[ni] = colOf.get(c); row[ni] = r; });
            for (const o of c.more ?? []) if (o.model === m.name) o.nodes.forEach((ni, r) => { col[ni] = colOf.get(c); row[ni] = r; });
        }
        maps.push({ name: m.name, n: m.n, col, row, outline: false });
    }
    // outlines: each pixel takes the nearest drop (seen from above); a pixel far from every drop shows the background only
    const real = cols.map((c, i) => [c, i]).filter(([c]) => !c.gap);
    for (const o of outlines) {
        if (!(o.n > 0)) { problems.push(`${o.name} has no pixels`); continue; }
        const col = new Int32Array(o.n).fill(-1), row = new Int16Array(o.n).fill(-1);
        for (let i = 0; i < o.n; i++) {
            const x = o.world[i * 3] ?? 0, z = o.world[i * 3 + 2] ?? 0;
            let best = -1, bd = Infinity;
            for (const [c, ci] of real) { const d = Math.hypot(c.x - x, c.z - z); if (d < bd) { bd = d; best = ci; } }
            if (bd <= 3 * spacing) col[i] = best;
        }
        maps.push({ name: o.name, n: o.n, col, row, outline: true });
    }
    const drops = real.length;
    const info = `${ms.length} icicle model${ms.length > 1 ? 's' : ''}: ${drops} drops (most ${common} pixels long, the shortest ${shortest}), letters ${rows} rows high`
        + (outlines.length ? `, ${outlines.length} outline model${outlines.length > 1 ? 's' : ''}` : '') + '. Order: ' + ms.map((m) => m.name).join(' → ');
    return { cols, W: cols.length, rows, common, shortest, maps, order: ms.map((m) => m.name), problems, info };
}

// ---- drawing
const SNOW_BASE = [6, 8, 14], WHITE = [255, 255, 255];

/** the text and the background on the ribbon, frame by frame; bytes(mapIndex) -> RGB per node of that model */
export class Scene {
    constructor(rib) {
        this.rib = rib;
        this.flakes = rib.cols.map(() => []);
        this.tw = rib.maps.map((m) => new Float32Array(m.n));
        this.twc = rib.maps.map((m) => new Uint8Array(m.n));
        this.last = 0;
    }

    /**
     * o = { t (s), bg: 'snow' | 'twinkle' | 'rainbow' | 'steady' | 'none', bgColor [r,g,b], dim (0..1, the background),
     *       text: { lay, pos (columns scrolled), colour(li) -> [r,g,b], top } | null, sweep: 0..1 a rainbow sweep or null,
     *       flash: [[r,g,b] per map] the models' order test, digits: [{ lay, at (column), colour }],
     *       window: { from, to, fade } (columns) or null }
     * -> [Uint8Array per map]: RGB per node, or with a window RGBA, the alpha 255 over the columns from..to and fading
     *    to 0 over fade columns each side, so the rest of the house shows the show under it (letters always 255)
     */
    frame(o) {
        const rib = this.rib, W = rib.W, t = o.t, dt = Math.max(0, Math.min(0.2, t - this.last || 0));
        this.last = t;
        if (o.bg === 'snow') this.snow(dt);
        // what each column shows of the text: bits and colour
        const tb = new Int32Array(W), tc = new Array(W);
        const paint = (lay, x0, colour) => {
            for (let ci = 0; ci < lay.cols.length; ci++) {
                const x = x0 + ci;
                if (x < 0 || x >= W) continue;
                const c = lay.cols[ci];
                if (c.bits) { tb[x] = c.bits; tc[x] = colour(c.li); }
            }
        };
        let top = 0;
        if (o.text) { top = o.text.top; paint(o.text.lay, Math.round(W - o.text.pos), o.text.colour); }
        for (const d of o.digits ?? []) { top = d.top; paint(d.lay, d.at, () => d.colour); }
        const win = o.window, ch = win ? 4 : 3;
        let alpha = null;
        if (win) {   // per column: 1 over the text, a smooth ramp to 0 over fade columns each side
            alpha = new Uint8Array(W);
            const f = Math.max(1, win.fade), lo = Math.max(0, Math.floor(win.from - f)), hi = Math.min(W - 1, Math.ceil(win.to + f));
            for (let x = lo; x <= hi; x++) {
                const d = x < win.from ? win.from - x : x > win.to ? x - win.to : 0, k = Math.max(0, 1 - d / (f + 1));
                alpha[x] = Math.round(255 * k * k * (3 - 2 * k));
            }
        }
        return rib.maps.map((m, mi) => {
            const out = new Uint8Array(m.n * ch);
            const flash = o.flash?.[mi];
            for (let i = 0; i < m.n; i++) {
                const c = m.col[i], r = m.row[i];
                const bg = this.bgPx(o, mi, i, c, r, dt);
                let px = flash ?? bg, k = flash ? 0.4 : o.dim, a = alpha ? (c >= 0 ? alpha[c] : 0) : 255;   // the order test: each model in its own colour
                if (c >= 0 && tb[c] && (m.outline || (r >= top && r - top < 32 && (tb[c] >> (r - top)) & 1))) { px = tc[c]; k = 1; a = 255; }
                const q = i * ch;
                out[q] = px[0] * k; out[q + 1] = px[1] * k; out[q + 2] = px[2] * k;
                if (alpha) out[q + 3] = a;
            }
            return out;
        });
    }

    /** a background pixel (full brightness; frame() dims it) */
    bgPx(o, mi, i, c, r, dt) {
        const rib = this.rib, W = Math.max(1, rib.W);
        if (o.sweep != null && c >= 0) {   // a rainbow going along the house, and fading out at its end
            const f = o.sweep * 1.4, front = c / W;
            if (front < f) { const k = Math.min(1, (f - front) * 6) * (o.sweep > 0.8 ? Math.max(0, 1 - (o.sweep - 0.8) * 5) : 1); const h = hsv(front * 1.5 - o.t * 0.4); if (k > 0.02) return [h[0] * k, h[1] * k, h[2] * k]; }
        }
        const bg = o.bg;
        if (bg === 'none') return [0, 0, 0];
        if (bg === 'steady') return o.bgColor;
        if (bg === 'rainbow') return c >= 0 ? hsv(c / W * 1.5 - o.t * 0.25) : hsv(i / 40 - o.t * 0.25);
        if (bg === 'twinkle' || (bg === 'snow' && (r < 0 || c < 0))) {   // outlines get a few sparkles when it snows
            const st = this.tw[mi], cc = this.twc[mi], white = bg === 'snow';
            st[i] *= dt ? 0.25 ** (dt * 3) : 1;
            if (Math.random() < dt * (white ? 0.15 : 0.6)) { st[i] = 1; cc[i] = Math.floor(Math.random() * 256); }
            const base = white ? SNOW_BASE : [8, 6, 2], col = white ? WHITE : (cc[i] & 1 ? WHITE : hsv(cc[i] / 256, 0.6, 1));
            return [Math.max(base[0], col[0] * st[i]), Math.max(base[1], col[1] * st[i]), Math.max(base[2], col[2] * st[i])];
        }
        // snow on a drop: flakes falling down it, a bright head and a short fading tail, on a very dim cool white
        for (const f of this.flakes[c]) {
            const d = f.y - r;   // rows above the head
            if (d >= 0 && d < 3) { const k = [1, 0.35, 0.12][Math.floor(d)]; return [Math.max(SNOW_BASE[0], 255 * k), Math.max(SNOW_BASE[1], 255 * k), Math.max(SNOW_BASE[2], 255 * k)]; }
        }
        return SNOW_BASE;
    }

    /** moves the flakes on: a few at a time on each drop, each at its own speed, starting at the drop's top */
    snow(dt) {
        const cols = this.rib.cols;
        for (let c = 0; c < cols.length; c++) {
            const len = cols[c].len, fl = this.flakes[c];
            if (!len) continue;
            for (const f of fl) f.y += f.v * dt;
            for (let k = fl.length - 1; k >= 0; k--) if (fl[k].y - 3 >= len) fl.splice(k, 1);
            if (fl.length < Math.max(1, Math.round(len / 6)) && Math.random() < dt * 0.6) fl.push({ y: 0, v: 3 + Math.random() * 7 });
        }
    }
}

/** letter colours: 'alt' two colours one letter each, 'one' a single colour, 'rainbow' a colour per letter */
export function letterColours(kind, c1, c2, one) {
    if (kind === 'rainbow') return (li) => hsv(((li * 0.13) % 1 + 1) % 1);
    if (kind === 'one') return () => one;
    return (li) => (((li % 2) + 2) % 2 ? c2 : c1);
}
