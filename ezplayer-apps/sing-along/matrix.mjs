// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * The lyrics on a matrix of the show: the word being sung (as big as it fits), or the whole line (wrapped on as many
 * rows as fit, the sung part filling with colour like a karaoke screen), and a gentle glow between songs. Letters are the
 * shared bitmap fonts of lights.mjs (Text), so they look like the other apps' words. Nothing here talks to the player.
 */

import { Text, Anim, plain } from './lights.mjs';
import { view } from './timeline.mjs';

const glyphCache = new Map();
/** the columns of a word at one size: { cols, fw, sc, fh, tw } (cached) */
function glyphs(word, hh) {
    const k = hh + '|' + word;
    let g = glyphCache.get(k);
    if (!g) {
        if (glyphCache.size > 3000) glyphCache.clear();
        const t = new Text(1, hh, word, [255, 255, 255]);
        g = { cols: t.cols, fw: t.fw, sc: t.sc, fh: t.fh, tw: t.tw };
        glyphCache.set(k, g);
    }
    return g;
}

/** the letter sizes that fit a matrix h pixels high, biggest first: the height to ask Text for */
function sizes(h) {
    const out = [];
    for (let sc = Math.floor(h / 16); sc >= 1; sc--) out.push(16 * sc);
    out.push(8);
    return out;
}

const mix = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

export class Painter extends Anim {
    constructor(w, h) { super(w, h); }

    put(x, y, c) {
        if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
        const i = (y * this.w + x) * 3;
        this.buf[i] = Math.min(255, c[0]); this.buf[i + 1] = Math.min(255, c[1]); this.buf[i + 2] = Math.min(255, c[2]);
    }

    /** a word's glyphs at (x0, y0); col(i) -> the colour of its column i */
    word(g, x0, y0, col) {
        for (let ci = 0; ci < g.tw; ci++) {
            const x = x0 + ci;
            if (x < 0 || x >= this.w) continue;
            const c = col(ci);
            for (const r of g.cols[ci]) for (let k = 0; k < g.sc; k++) this.put(x, y0 + r * g.sc + k, c);
        }
    }

    /** a soft, slowly moving glow in colour c, k its strength (never dark) */
    glow(c, t, k = 1) {
        const { w, h } = this;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const wave = (Math.sin(x * 0.21 + t * 0.7) + Math.sin(y * 0.33 - t * 0.5) + Math.sin((x + y) * 0.13 + t * 0.3) + 3) / 6;
            let v = 0.12 + 0.14 * wave;
            const hsh = ((x * 73856093) ^ (y * 19349663)) >>> 0;
            if (hsh % 29 === 0) v = Math.max(v, 0.75 * Math.max(0, Math.sin(t * 0.9 + (hsh % 628) / 100)) ** 6);   // a few slow twinkles
            const i = (y * w + x) * 3;
            this.buf[i] = c[0] * v * k; this.buf[i + 1] = c[1] * v * k; this.buf[i + 2] = c[2] * v * k;
        }
    }
}

/** the words of a line, ASCII only (the lights' font); a word that has no letters left is left out */
function lineWords(L) {
    return (L.w || []).map((x, i) => ({ i, t: plain(x.t).trim() })).filter((x) => x.t);
}

/**
 * Draws the lyrics at lyric time t: mode 'word' or 'line'. cols = { word, rest, idle } as [r, g, b].
 * -> what was drawn: 'word' | 'line' | 'soon' | 'glow'
 */
export function drawLyrics(p, lyr, t, mode, cols, clockS) {
    const v = view(lyr, t);
    const L = v.li >= 0 ? lyr.lines[v.li] : null;
    p.glow(cols.rest, clockS, 0.35);
    if (!L) return 'glow';
    const words = lineWords(L);
    if (!words.length) return 'glow';
    const { w, h } = p;
    const sung = (i) => (v.state === 'done' ? true : v.state === 'soon' ? false : i < v.sung && i !== v.wi);
    const cw = cols.word, cs = mix(cols.word, 0.55), cu = v.state === 'soon' ? mix(cols.rest, 0.6) : cols.rest;

    if (mode === 'word') {
        // the word being sung; just after it, the last one sung, dimmer; before the line, its first word, dim
        let it = null, col = cw;
        if (v.state === 'sing' && v.wi >= 0) it = words.find((x) => x.i === v.wi);
        else if (v.state === 'sing' && v.sung > 0) { const last = L.w[v.sung - 1]; if (t - last.e < 600) { it = words.find((x) => x.i === v.sung - 1); col = cs; } }
        else if (v.state === 'soon') { it = words[0]; col = mix(cols.rest, 0.6); }
        if (!it) return 'glow';
        const opts = sizes(h);
        let hh = opts[opts.length - 1];
        for (const o of opts) if (glyphs(it.t, o).tw <= w) { hh = o; break; }
        const g = glyphs(it.t, hh), gh = g.fh * g.sc;
        let x0 = Math.floor((w - g.tw) / 2);
        if (g.tw > w) x0 = -Math.round((g.tw - w) * (v.wi === it.i ? v.wp : 0));   // too long even small: it slides by as it is sung
        const fade = v.wi === it.i ? Math.min(1, 0.35 + (t - L.w[it.i].s) / 150) : 1;
        p.word(g, x0, Math.floor((h - gh) / 2), () => mix(col, fade));
        return v.state === 'soon' ? 'soon' : 'word';
    }

    // the line: wrapped on as many rows as fit, at the biggest size that holds it all; else one row that follows the word
    const opts = sizes(h);
    let lay = null;
    for (const o of opts) {
        const gs = words.map((x) => glyphs(x.t, o)), sp = gs[0].fw * gs[0].sc, rh = gs[0].fh * gs[0].sc;
        if (gs.some((g) => g.tw > w)) continue;
        const rows = [[]];
        let x = 0;
        gs.forEach((g, k) => {
            if (x > 0 && x + sp + g.tw > w) { rows.push([]); x = 0; }
            if (x > 0) x += sp;
            rows[rows.length - 1].push({ k, x, g }); x += g.tw;
        });
        let gap = rows.length > 1 ? Math.max(1, Math.floor(rh / 8)) : 0;
        if (rows.length * rh + (rows.length - 1) * gap > h) gap = 0;   // tight: the rows touch (the font has room under its letters)
        if (rows.length * rh + (rows.length - 1) * gap <= h) { lay = { rows, rh, gap }; break; }
    }
    let shift = 0;
    if (!lay) {   // one row at the smallest size, moved along so the word being sung stays in sight
        const o = opts[opts.length - 1], gs = words.map((x) => glyphs(x.t, o)), sp = gs[0].fw * gs[0].sc;
        const row = [];
        let x = 0;
        gs.forEach((g, k) => { if (k) x += sp; row.push({ k, x, g }); x += g.tw; });
        lay = { rows: [row], rh: gs[0].fh * gs[0].sc, gap: 0 };
        const cur = row.find((r) => words[r.k].i === (v.wi >= 0 ? v.wi : Math.max(0, v.sung - 1))) ?? row[0];
        const focus = v.state === 'soon' ? 0 : cur.x + cur.g.tw * (v.wi >= 0 ? v.wp : 1);
        shift = Math.round(Math.min(Math.max(0, x - w), Math.max(0, focus - w / 2)));
    }
    const total = lay.rows.length * lay.rh + (lay.rows.length - 1) * lay.gap;
    let y = Math.floor((h - total) / 2);
    for (const row of lay.rows) {
        const rw = row.length ? row[row.length - 1].x + row[row.length - 1].g.tw : 0;
        const x0 = shift ? -shift : Math.floor((w - rw) / 2);
        for (const r of row) {
            const wi = words[r.k].i;
            const now = v.state === 'sing' && wi === v.wi;
            const cut = now ? Math.round(r.g.tw * v.wp) : 0;
            p.word(r.g, x0 + r.x, y, now ? (ci) => (ci < cut ? cw : mix(cw, 0.8)) : sung(wi) ? () => cs : () => cu);
        }
        y += lay.rh + lay.gap;
    }
    return v.state === 'soon' ? 'soon' : 'line';
}

/** between songs: the glow in the idle colour, and the idle words scrolling by now and then */
export class Idle {
    constructor() { this.text = null; this.key = ''; this.t0 = 0; this.next = 0; }
    draw(p, now, color, words, wordColor, everyMs = 25_000) {
        p.glow(color, now / 1000, 1);
        if (!words) return;
        const k = `${p.w}x${p.h}|${words}`;
        if (k !== this.key) { this.key = k; this.text = new Text(p.w, p.h, words, wordColor); this.t0 = 0; this.next = now + 4000; }
        if (!this.t0 && now >= this.next) this.t0 = now;
        if (!this.t0) return;
        const s = (now - this.t0) / 1000;
        if (s >= this.text.seconds()) { this.t0 = 0; this.next = now + everyMs; return; }
        const f = this.text.frame(s);
        for (let i = 0; i < f.length; i += 3) if (f[i] || f[i + 1] || f[i + 2]) { p.buf[i] = f[i]; p.buf[i + 1] = f[i + 1]; p.buf[i + 2] = f[i + 2]; }
    }
}
