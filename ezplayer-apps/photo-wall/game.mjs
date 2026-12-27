// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Photo wall: visitors read a QR code, take a photo on their phone and it joins a wall of everyone's photos on a matrix
 * (or an LED screen): a grid of small photos sliding the way the host picks, looping through all of them, growing as
 * more come in. A new photo is shown big for a few seconds first. Photos are kept (in the instance's private documents)
 * until the host deletes them or the day the host set, e.g. the end of Christmas. The host may approve each photo first,
 * and can delete any photo, on the settings page.
 *
 * The phone sends a square photo of n x n pixels (n: the matrix's own size, 48 to 192; the camera picture itself never
 * leaves the phone), in parts when it is big (an event is at most 64 KB), squeezed with deflate when the phone can.
 * The photos are kept in documents of CHUNK photos ("wall-0", "wall-1"…) and "wall-meta"; the settings page writes
 * its commands in "wall-cmd" ({ n, what, id }).
 */

import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { num } from './player.mjs';
import { hexRgb, Text } from './lights.mjs';
import { qrCode } from './qr.mjs';
import { THEME } from './theme.mjs';

export const PHOTO = 48;                 // the side of a kept photo, in pixels, when nothing else says (the older photos)
export const SIZES = [48, 64, 96, 128, 160, 192];   // the sizes the host can pick (automatic: the matrix's own, up to 192)
export const MIN_N = 16, MAX_N = 192;    // any kept photo is between these
export const CHUNK = 25;                 // photos in one document (25 big photos stay well under the 4 MB of a document)
export const MAX_PHOTOS = 1500;          // what the app's 16 MB of documents can hold
export const PART = 45000;               // characters of base64 in one part of a photo (an event is at most 64 KB)
export const minSize = { w: 8, h: 8 };
const bytesOf = (n) => n * n * 3;
// the room of the documents, in photo bytes (the same at every size: 1500 small photos or 400 of 96 x 96, 100 of 192 x
// 192); a photo kept smaller takes less of it, so a bigger matrix picked later does not delete the photos on the wall
const ROOM = 400 * bytesOf(96);
const capOf = (n) => Math.max(1, Math.min(MAX_PHOTOS, Math.floor(ROOM / bytesOf(n))));
const DIRS = ['left', 'right', 'up', 'down'];
const LOOKS = ['natural', 'vivid', 'bw', 'warm'];
const CORNERS = ['br', 'bl', 'tr', 'tl'];
export const FRAMES = ['none', 'plain', 'candy', 'lights', 'gold', 'holly', 'snow'];
export const CENTRES = ['none', 'emblem', 'rosette', 'star', 'snowflake', 'tree', 'fireworks', 'heart', 'hearts', 'dove', 'egg', 'pumpkin', 'turkey', 'mask', 'cake', 'balloons'];
export const LAYOUTS = ['auto', 'slide', 'rows', 'spotlight', 'frame'];
/** 'auto': on a matrix half as wide again as it is high (or the other way) a big photo and the others beside it, so a
 * photo is seen at the matrix's full height (a grid there makes each photo small); else the grid sliding */
export const autoLayout = (w, h) => (Math.max(w, h) >= 1.5 * Math.min(w, h) ? 'spotlight' : 'slide');
const EMBLEM = THEME.emblem ?? 'tree';      // the season's own picture: a Christmas tree here

const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** how far inside a sharp n-pointed star a point is (>0 inside): points of radius r1, inner corners of radius r2 */
function inStar(d, a, n, r1, r2) {
    const half = Math.PI / n, f = Math.abs((((a / half) % 2) + 2) % 2 - 1) * half;     // folded to [0, half]: 0 at a point
    const p1x = r1, p1y = 0, p2x = r2 * Math.cos(half), p2y = r2 * Math.sin(half), ex = p2x - p1x, ey = p2y - p1y;
    const rb = (p1x * ey - p1y * ex) / (Math.cos(f) * ey - Math.sin(f) * ex);         // the star's edge along this angle
    return rb - d;
}
// the season's colours: Christmas here; a theme pack sets its own in theme.mjs (THEME.petals, ring, bulbs, stripes, leaf,
// berry, ice, sky, flakes), each a colour 'rrggbb' or a list of them
const TC = (v, d) => (typeof v === 'string' && /^[0-9a-f]{6}$/i.test(v) ? hexRgb(v) : d);
const TL = (v, d) => (Array.isArray(v) && v.length && v.every((x) => typeof x === 'string' && /^[0-9a-f]{6}$/i.test(x)) ? v.map(hexRgb) : d);
const PETALS = TL(THEME.petals, [[215, 25, 35], [30, 70, 210]]);
const RED = PETALS[0], BLUE = PETALS[1 % PETALS.length], WHITE = [255, 250, 240], GOLD = TC(THEME.ring, [255, 190, 40]), DEEP = [25, 10, 45];
const STRIPES = TL(THEME.stripes, [[235, 20, 30], [255, 255, 255]]), LEAF = TC(THEME.leaf, [20, 130, 40]), BERRY = TC(THEME.berry, [230, 20, 30]);
const ICE = TC(THEME.ice, [150, 200, 255]), SKY = TL(THEME.sky, [[8, 12, 40], [18, 30, 70]]), FLAKES = TL(THEME.flakes, [[200, 200, 220], [230, 230, 255], [255, 255, 255]]);

/** the picture in the middle of the wall at (x, y), from -1 to 1 across it: [r, g, b, alpha]. rosette: a stained-glass
 * rosette of the season's colours (a ring of gold with little lights, red and blue petals, white and gold petals, a sharp
 * glowing eight-pointed star) turning slowly; star: a sharp double star glowing over the photos; snowflake: an icy flake */
function centrePixel(kind, x, y, t) {
    if (kind === 'emblem') kind = EMBLEM;
    if (!['rosette', 'star', 'snowflake'].includes(kind)) return emblemPixel(kind, x, y, t);
    const d = Math.sqrt(x * x + y * y), a = Math.atan2(y, x);
    if (kind === 'star') {
        const tw = 0.85 + 0.15 * Math.sin(t * 2.2);
        const s1 = inStar(d, a - t * 0.15, 8, 0.95, 0.42), s2 = inStar(d, a + Math.PI / 8 - t * 0.15, 8, 0.6, 0.3);
        if (s2 > 0) return [...mix(WHITE, [255, 255, 255], 0), 1];
        if (s1 > 0) { const k = clamp01(s1 / 0.25); return [...mix([255, 160, 20], [255, 235, 150], k * tw), 1]; }
        if (s1 > -0.045) return [110, 50, 0, 1];                                                  // a dark edge, so it stands out from the photos
        const glow = Math.pow(clamp01(1 - d), 2) * 0.4 * tw;
        return [255, 210, 90, glow];
    }
    if (kind === 'snowflake') {
        const sec = Math.PI / 3, f = Math.abs((((a + t * 0.1) / sec) % 1 + 1) % 1 - 0.5) * sec, along = d * Math.cos(f), off = d * Math.sin(f);
        let on = off < 0.04 && d < 0.92;                                                       // the six arms
        for (const b of [0.35, 0.6, 0.8]) {                                                    // and their twigs, at 60 degrees
            const u = along - b, len = 0.28 - b * 0.18;
            if (u > 0 && u < len && Math.abs(off - u * Math.tan(Math.PI / 3)) < 0.035) on = true;
        }
        if (d < 0.14 && inStar(d, a + t * 0.1, 6, 0.14, 0.08) > 0) on = true;
        const shine = 0.75 + 0.25 * Math.sin(t * 2 - d * 6);
        if (on) return [...mix(ICE, WHITE, shine), 1];
        return [120, 180, 255, clamp01(0.95 - d) * 0.35];
    }
    // rosette
    if (d > 1) return [0, 0, 0, 0];
    if (d > 0.9) {                                                                             // the gold ring with little lights
        const n = 32, k = (a / (2 * Math.PI) + 1 + t * 0.02) * n, b = Math.floor(k), fr = k - b, dist = Math.hypot((fr - 0.5) * 0.19, d - 0.95);
        if (dist < 0.03) { const on = 0.5 + 0.5 * Math.sin(t * 4 + b * 2.1); return [...mix([120, 20, 20], b % 2 ? [255, 255, 255] : [255, 40, 40], on), 1]; }
        return [...mix(GOLD, [255, 230, 140], 0.5 + 0.5 * Math.cos(a * 4 - t)), 1];
    }
    if (d > 0.875) return [...DEEP, 1];
    // the star: a big gold-and-white eight-pointed star over a pale blue one turned half a point (like a compass rose)
    const rot = t * 0.12, big = inStar(d, a - rot, 8, 0.6, 0.26), back = inStar(d, a - rot - Math.PI / 8, 8, 0.44, 0.2);
    if (big > 0) { const k = clamp01(big / 0.18), f = Math.abs((((a - rot) / (Math.PI / 8)) % 2 + 2) % 2 - 1);   // f: lit on one side of each point
        return [...mix(f < 0.5 ? [255, 175, 30] : [255, 215, 90], WHITE, k), 1]; }
    if (big > -0.022) return [...DEEP, 1];
    if (back > 0) return [...mix([120, 170, 255], [220, 235, 255], clamp01(back / 0.12)), 1];
    if (back > -0.02) return [...DEEP, 1];
    // a ring of 16 red and blue petals turning the other way
    const sec = (2 * Math.PI) / 16, kk = (a - t * 0.1) / sec, idx = Math.floor(kk + 0.5), f = Math.abs(kk - idx) * 2;
    const u = (d - 0.4) / 0.48, width = Math.sin(Math.PI * clamp01(u)) * 0.95, edge = width - f, pi = ((idx % 16) + 16) % 16;
    if (u > 0 && edge > 0.08) { const light = clamp01(1 - u) * 0.55 + 0.12 * Math.sin(t * 1.5 + pi); return [...mix(pi % 2 ? BLUE : RED, WHITE, clamp01(light)), 1]; }
    if (u > 0 && edge > 0) return [...DEEP, 1];
    // little gold sparks between the petals' tips
    if (u > 0.82 && f > 0.75 && Math.abs(d - 0.83) < 0.025) return [...GOLD, 1];
    // between the petals: deep blue with a soft glow from the star
    return [...mix([20, 25, 90], [90, 60, 160], clamp01(1 - d * 1.3)), 1];
}

const inEll = (x, y, cx, cy, rx, ry, rot = 0) => { const c = Math.cos(rot), s = Math.sin(rot), dx = x - cx, dy = y - cy, u = (dx * c + dy * s) / rx, v = (-dx * s + dy * c) / ry; return 1 - (u * u + v * v); };
const inTri = (x, y, ax, ay, bx, by, cx, cy) => { const s1 = (x - bx) * (ay - by) - (ax - bx) * (y - by), s2 = (x - cx) * (by - cy) - (bx - cx) * (y - cy), s3 = (x - ax) * (cy - ay) - (cx - ax) * (y - ay); return !((s1 < 0 || s2 < 0 || s3 < 0) && (s1 > 0 || s2 > 0 || s3 > 0)); };
const hash1 = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
/** the season's own picture at (x, y), from -1 to 1 across it (y going down): [r, g, b, alpha] on a dark round medallion
 * with the season's ring. tree, fireworks, heart(s), dove, egg, pumpkin, turkey, mask, cake, balloons */
function emblemPixel(kind, x, y, t) {
    const d = Math.sqrt(x * x + y * y);
    if (d > 1) return [0, 0, 0, 0];
    if (d > 0.93) return [...mix(GOLD, [255, 230, 140], 0.5 + 0.5 * Math.cos(Math.atan2(y, x) * 4 - t)), 1];   // the ring
    const back = [...mix(SKY[SKY.length - 1], SKY[0], clamp01(d)), 1];
    const B = (i) => BULBS[((i % BULBS.length) + BULBS.length) % BULBS.length];
    if (kind === 'tree') {
        if (inStar(Math.hypot(x, y + 0.72), Math.atan2(y + 0.72, x) - Math.PI / 2, 5, 0.17, 0.07) > 0) return [255, 220 + 35 * Math.sin(t * 3), 60, 1];
        const tiers = [[-0.62, -0.18, 0.32], [-0.4, 0.18, 0.5], [-0.15, 0.55, 0.68]];
        for (const [i, [b, cy, r]] of [[0, [0.17, -0.45, 0.06]], [1, [-0.2, -0.05, 0.06]], [2, [0.25, 0.05, 0.06]], [3, [-0.3, 0.38, 0.065]], [4, [0.05, 0.3, 0.06]], [5, [0.38, 0.45, 0.06]], [6, [-0.05, -0.28, 0.05]]])
            if (Math.hypot(x - b, y - cy) < r) { const k = 0.6 + 0.4 * Math.sin(t * 3 + i * 1.9); return [...B(i).map((v) => v * k), 1]; }
        for (const [top, bot, wd] of tiers) if (y >= top && y <= bot && Math.abs(x) <= wd * (y - top) / (bot - top)) { const k = 0.55 + 0.45 * (1 - Math.abs(x) / wd); return [20 * k, 150 * k, 50 * k, 1]; }
        if (Math.abs(x) < 0.09 && y > 0.55 && y < 0.78) return [110, 60, 20, 1];
        return back;
    }
    if (kind === 'fireworks') {
        let c = null;
        for (let k = 0; k < 4; k++) {
            const tt = t * 0.5 + k * 0.33, cyc = Math.floor(tt), age = tt - cyc;
            const cx = (hash1(k * 3 + cyc) - 0.5) * 0.7, cy = (hash1(k * 7 + cyc) - 0.5) * 0.5 - 0.1, col = B(k + cyc);
            const dx = x - cx, dy = y - cy - age * age * 0.25, rr = Math.hypot(dx, dy), r0 = 0.12 + age * 0.62, a = Math.atan2(dy, dx);
            const ray = Math.abs(((a / (Math.PI / 8)) % 1 + 1) % 1 - 0.5), fade = Math.max(0, 1 - age * age);
            if (rr < r0 && rr > r0 - 0.16 && ray < 0.22 * (rr / r0)) { const k2 = fade * (0.5 + 0.5 * (rr - r0 + 0.16) / 0.16); const v = col.map((q) => Math.min(255, q * k2 + 120 * k2 * (rr > r0 - 0.04 ? 1 : 0))); if (!c || v[0] + v[1] + v[2] > c[0] + c[1] + c[2]) c = v; }
            if (age < 0.1 && Math.hypot(x - cx, y - cy - (0.1 - age) * 3) < 0.04) c = [255, 240, 200];   // the rocket going up
        }
        return c ? [...c, 1] : back;
    }
    if (kind === 'heart' || kind === 'hearts') {
        const heart = (cx, cy, s) => { const X = (x - cx) / s, Y = -(y - cy) / s + 0.15; return X * X + (Y - Math.pow(Math.abs(X), 2 / 3)) ** 2 - 1; };
        const beat = 1 + 0.06 * Math.max(0, Math.sin(t * 5)) ;
        const hs = kind === 'heart' ? [[0, 0.02, 0.52 * beat, RED]] : [[-0.22, 0.0, 0.38 * beat, RED], [0.24, 0.1, 0.34 * beat, BLUE]];
        for (const [cx, cy, sz, col] of hs) { const v = heart(cx, cy, sz); if (v < 0) { const hl = Math.hypot(x - cx + sz * 0.35, y - cy + sz * 0.3) < sz * 0.22; return [...(hl ? mix(col, WHITE, 0.6) : col), 1]; } if (v < 0.12) return [...WHITE, 1]; }
        for (let k = 0; k < 6; k++) { const fx = (hash1(k) - 0.5) * 1.4, fy = 0.8 - ((t * 0.15 + hash1(k + 9)) % 1) * 1.6; if (heart(fx, fy, 0.07) < 0) return [...mix(RED, WHITE, 0.4), 1]; }
        return back;
    }
    if (kind === 'dove') {
        const flap = Math.sin(t * 3) * 0.35;
        const ice = ICE, white = [250, 250, 255];
        if (Math.hypot(x - 0.42, y + 0.2) < 0.035) return [20, 20, 30, 1];                       // the eye
        if (inTri(x, y, 0.48, -0.24, 0.74, -0.15, 0.48, -0.06)) return [255, 150, 30, 1];              // the beak
        const body = Math.max(inEll(x, y, 0.02, 0.08, 0.45, 0.2, -0.15), inEll(x, y, 0.38, -0.15, 0.15, 0.14));
        const wing = inEll(x, y, -0.05, -0.12 - flap * 0.3, 0.42, 0.15, -0.5 - flap);
        const tail = inTri(x, y, -0.4, 0.1, -0.78, -0.05, -0.75, 0.3);
        if (wing > 0) return [...mix(white, ice, clamp01(0.35 - wing)), 1];
        if (body > 0 || tail) return [...mix(white, ice, body > 0 ? clamp01(0.25 - body) : 0.3), 1];
        if (wing > -0.12 || body > -0.1) return [...mix(ice, back, 0.4), 1];
        if (Math.abs(y - 0.45 - 0.03 * Math.sin(x * 9)) < 0.02 && Math.abs(x) < 0.6) return [90, 170, 90, 1];   // an olive branch
        return back;
    }
    if (kind === 'egg') {
        const rot = Math.sin(t) * 0.12, c = Math.cos(rot), sn = Math.sin(rot), X = x * c + y * sn, Y = -x * sn + y * c;
        const e = (X / 0.52) ** 2 + (Y / 0.72) ** 2 * (1 + 0.22 * Y);
        if (e > 1) return e < 1.12 ? [...WHITE.map((v) => v * 0.9), 1] : back;
        const bandCol = [PETALS[1 % PETALS.length], STRIPES[0], RED];
        for (const [i, by] of [[0, -0.34], [1, 0.06], [2, 0.42]]) { const dd = Math.abs(Y - by - 0.07 * Math.sin(X * 20 + t)); if (dd < 0.09) return [...(dd > 0.065 ? WHITE : bandCol[i].map((v) => v * 0.85)), 1]; }
        const dot = Math.hypot(((X * 7) % 1 + 1) % 1 - 0.5, (((Y + 0.14) * 7) % 1 + 1) % 1 - 0.5) < 0.2 && Math.abs(Y + 0.14) < 0.1;
        return [...(dot ? GOLD : mix(PETALS[0], WHITE, clamp01(0.3 + 0.18 * Y))), 1];
    }
    if (kind === 'pumpkin') {
        const glow = 0.5 + 0.5 * Math.sin(t * 9 + Math.sin(t * 13));
        const eyeL = inTri(x, y, -0.32, -0.02, -0.12, -0.02, -0.22, -0.2), eyeR = inTri(x, y, 0.12, -0.02, 0.32, -0.02, 0.22, -0.2), nose = inTri(x, y, -0.06, 0.1, 0.06, 0.1, 0, 0.02);
        const mouth = Math.abs(x) < 0.38 && y > 0.18 && y < 0.36 - 0.12 * (1 - (x / 0.38) ** 2) && !(Math.abs(((x * 6) % 1 + 1) % 1 - 0.5) < 0.18 && y < 0.24);
        const body = Math.max(inEll(x, y, 0, 0.12, 0.42, 0.52), inEll(x, y, -0.3, 0.14, 0.34, 0.46), inEll(x, y, 0.3, 0.14, 0.34, 0.46));
        if (body > 0) {
            if (eyeL || eyeR || nose || mouth) return [255, 225 + 30 * glow, 110 + 100 * glow, 1];   // a candle inside, flickering
            const rib = Math.min(Math.abs(x + 0.28), Math.abs(x), Math.abs(x - 0.28)) < 0.025;
            return [...(rib ? [170, 70, 0] : mix([255, 120, 10], [200, 80, 0], clamp01(Math.abs(x) * 1.4))), 1];
        }
        if (Math.abs(x + 0.02 - (y + 0.45) * 0.3) < 0.06 && y > -0.62 && y < -0.36) return [60, 130, 40, 1];   // the stem
        return back;
    }
    if (kind === 'turkey') {
        if (Math.hypot(x - 0.06, y + 0.12) < 0.035 || Math.hypot(x + 0.06, y + 0.12) < 0.035) return [20, 20, 20, 1];      // the eyes
        if (inTri(x, y, -0.06, -0.06, 0.06, -0.06, 0, 0.06)) return [255, 170, 30, 1];                // the beak
        if (inEll(x, y, 0.07, 0.07, 0.04, 0.09) > 0) return [220, 30, 30, 1];                          // the wattle
        if (Math.hypot(x, y + 0.08) < 0.19 || inEll(x, y, 0, 0.42, 0.38, 0.32) > 0) return [...mix([150, 90, 35], [100, 55, 20], clamp01(y)), 1];   // the head and the body
        if (y < 0.35) {                                                                                  // the tail: a fan of feathers behind
            const a = Math.atan2(y - 0.35, x), r = Math.hypot(x, y - 0.35);
            if (r < 0.85 && a < -0.15 && a > -Math.PI + 0.15) { const f = Math.floor((a + Math.PI) / (Math.PI / 9)); return [...(r > 0.72 ? GOLD : B(f).map((v) => v * (0.75 + 0.25 * Math.sin(t * 2 + f)))), 1]; }
        }
        if (Math.abs(x) < 0.2 && Math.abs(y - 0.78) < 0.03) return [255, 170, 30, 1];
        return back;
    }
    if (kind === 'mask') {
        const sway = Math.sin(t * 1.5) * 0.04, X = x - sway;
        for (const [i, ang] of [[0, -0.45], [1, 0], [2, 0.45]]) if (inEll(X, y, Math.sin(ang) * 0.35, -0.42 - Math.cos(ang) * 0.12, 0.09, 0.32, ang) > 0) return [...B(i + 1), 1];   // feathers
        const m = Math.max(inEll(X, y, -0.3, 0.05, 0.38, 0.26, 0.2), inEll(X, y, 0.3, 0.05, 0.38, 0.26, -0.2));
        const eye = Math.max(inEll(X, y, -0.28, 0.04, 0.15, 0.08, 0.15), inEll(X, y, 0.28, 0.04, 0.15, 0.08, -0.15));
        if (m > 0 && eye <= 0) { const spark = eye > -0.35 && Math.sin(Math.atan2(y, X) * 14 + t * 4) > 0.8; return [...(spark ? GOLD : mix(PETALS[0], PETALS[1 % PETALS.length], clamp01((X + 0.6) / 1.2))), 1]; }
        if (m > -0.08 && eye <= 0) return [...GOLD, 1];
        if (Math.abs(X - 0.66) < 0.02 && y > 0.05 && y < 0.6) return [...GOLD, 1];                  // the stick
        return back;
    }
    if (kind === 'cake') {
        for (const [i, cx] of [[0, -0.24], [1, 0], [2, 0.24]]) {
            const fl = 0.04 * Math.sin(t * 11 + i * 2);
            if (inEll(x, y, cx + fl * 0.5, -0.5, 0.045, 0.09) > 0) return [255, 200 + 55 * Math.sin(t * 9 + i), 60, 1];   // the flames
            if (Math.abs(x - cx) < 0.035 && y > -0.42 && y < -0.18) return [...(Math.floor((y + 0.42) * 25) % 2 ? WHITE : B(i)), 1];
        }
        const frost = (yy) => yy + 0.03 * Math.sin(x * 30);
        if (Math.abs(x) < 0.42 && y > -0.18 && y < 0.14) return [...(y < frost(-0.1) ? WHITE : PETALS[0]), 1];
        if (Math.abs(x) < 0.62 && y > 0.14 && y < 0.58) return [...(y < frost(0.22) ? WHITE : mix(PETALS[0], PETALS[1 % PETALS.length], 0.5)), 1];
        if (Math.abs(x) < 0.75 && y > 0.58 && y < 0.64) return [200, 200, 210, 1];                  // the plate
        return back;
    }
    if (kind === 'balloons') {
        const bs = [[-0.32, -0.25, 0.22, 0], [0.05, -0.38, 0.24, 1], [0.36, -0.18, 0.21, 2], [-0.05, -0.02, 0.2, 3]];
        for (const [bx, by0, r, i] of bs) {
            const by = by0 + 0.04 * Math.sin(t * 1.5 + i * 1.3);
            const e = inEll(x, y, bx, by, r * 0.85, r);
            if (e > 0) return [...(Math.hypot(x - bx + r * 0.3, y - by + r * 0.35) < r * 0.18 ? WHITE : B(i)), 1];
            if (inTri(x, y, bx - 0.03, by + r + 0.04, bx + 0.03, by + r + 0.04, bx, by + r - 0.01)) return [...B(i), 1];
        }
        for (const [bx, by0, r, i] of bs) { const by = by0 + 0.04 * Math.sin(t * 1.5 + i * 1.3), y0 = by + r + 0.04; if (y > y0 && y < 0.7) { const k = (y - y0) / (0.7 - y0), sx = bx + (0 - bx) * k + 0.02 * Math.sin(y * 20 + t); if (Math.abs(x - sx) < 0.012) return [230, 230, 230, 1]; } }
        return back;
    }
    return back;
}
const BULBS = TL(THEME.bulbs, [[255, 30, 30], [255, 190, 20], [30, 220, 60], [40, 120, 255], [255, 60, 200]]);

/** the colour of a frame's pixel: i is its place round the frame (0 at the top left, clockwise), n the photo's number
 * (so that neighbours do not blink together), t the time in seconds, plain the frame colour of "plain" */
function frameColour(style, i, n, t, plain) {
    if (style === 'candy') return STRIPES[Math.floor((i + t * 3) / 2) % STRIPES.length];          // a candy cane, the stripes walking round
    if (style === 'lights') {                                                                              // a string of bulbs on a green wire, twinkling
        if (i % 3) return [0, 70, 10];
        const b = Math.floor(i / 3), c = BULBS[(b + n) % BULBS.length], k = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 3 + b * 1.7 + n * 2.3));
        return c.map((v) => v * k);
    }
    if (style === 'gold') { const k = 0.55 + 0.45 * Math.max(0, Math.cos(((i - t * 12) % 24) / 24 * Math.PI * 2)); return [255 * k, 190 * k, 40 * k]; }   // gold with a shine going round
    if (style === 'holly') return i % 6 === 0 || i % 6 === 1 && (i / 6 + n) % 2 < 1 ? BERRY : LEAF;   // green leaves and red berries
    if (style === 'snow') { const sp = Math.sin(i * 12.9898 + n * 78.233 + Math.floor(t * 4) * 3.1) > 0.85; return sp ? [255, 255, 255] : ICE; }   // icy blue with sparkles
    return plain;
}

const DEFAULTS = { target: '', approve: false, dir: 'left', speed: 6, bg: '000000',
    photoSize: 0, look: 'natural', layout: THEME.layout ?? 'auto', spotSecs: 5, emptyShow: true, emptyText: THEME.emptyText ?? 'Take a photo for the wall!', emptyColor: THEME.emptyColor ?? 'ffd23f', wallFrame: THEME.wallFrame ?? 'lights', centre: 'none', centreSize: 60, tileFrame: THEME.tileFrame ?? 'lights', newBig: true, newSecs: 6, when: 'always', afterSecs: 120, keepUntil: '', maxPhotos: 1000, full: 'oldest',
    waitSecs: 60, perPhone: 5, qr: false, qrUrl: '', qrCorner: 'br', frame: THEME.frame ?? 'ffffff' };

export function cleanSettings(raw) {
    const s = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object') return s;
    s.loaded = true;
    if (typeof raw.target === 'string') s.target = raw.target.trim();
    for (const k of ['approve', 'newBig', 'qr', 'emptyShow']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    if (typeof raw.emptyText === 'string') s.emptyText = raw.emptyText.replace(/\s+/g, ' ').trim().slice(0, 80);
    if (typeof raw.emptyColor === 'string' && /^#?[0-9a-fA-F]{6}$/.test(raw.emptyColor)) s.emptyColor = raw.emptyColor.replace('#', '').toLowerCase();
    for (const [k, lo, hi] of [['speed', 0, 60], ['newSecs', 2, 30], ['afterSecs', 10, 3600],
        ['maxPhotos', 20, MAX_PHOTOS], ['waitSecs', 0, 3600], ['perPhone', 0, 100]]) s[k] = num(raw[k], lo, hi, s[k]);
    if (DIRS.includes(raw.dir)) s.dir = raw.dir;
    if (LOOKS.includes(raw.look)) s.look = raw.look;
    if (CORNERS.includes(raw.qrCorner)) s.qrCorner = raw.qrCorner;
    if (FRAMES.includes(raw.tileFrame)) s.tileFrame = raw.tileFrame;
    if (SIZES.includes(+raw.photoSize)) s.photoSize = +raw.photoSize;   // (a select on the settings page saves text); 0: automatic
    if (FRAMES.includes(raw.wallFrame)) s.wallFrame = raw.wallFrame;
    if (CENTRES.includes(raw.centre)) s.centre = raw.centre;
    if (LAYOUTS.includes(raw.layout)) s.layout = raw.layout;
    s.spotSecs = num(raw.spotSecs, 2, 60, s.spotSecs);
    s.centreSize = num(raw.centreSize, 20, 100, s.centreSize);
    if (raw.when === 'always' || raw.when === 'after') s.when = raw.when;
    if (raw.full === 'oldest' || raw.full === 'refuse') s.full = raw.full;
    for (const k of ['bg', 'frame']) if (typeof raw[k] === 'string' && /^#?[0-9a-fA-F]{6}$/.test(raw[k])) s[k] = raw[k].replace('#', '').toLowerCase();
    if (typeof raw.keepUntil === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.keepUntil.trim())) s.keepUntil = raw.keepUntil.trim();
    if (typeof raw.qrUrl === 'string') s.qrUrl = raw.qrUrl.trim().slice(0, 200);
    return s;
}

/** today as YYYY-MM-DD, in this computer's time */
const today = (now) => { const d = new Date(now); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** a colour as LEDs show it best: natural (a little brighter and more colourful: LEDs look pale), vivid, black and white, warm */
function looked(look, r, g, b) {
    if (look === 'bw') { const v = Math.round(0.3 * r + 0.59 * g + 0.11 * b); return [v, v, v]; }
    if (look === 'warm') { const v = 0.3 * r + 0.59 * g + 0.11 * b; return [Math.min(255, v * 1.15 + 20), Math.min(255, v * 0.95 + 8), Math.max(0, v * 0.7)]; }
    const k = look === 'vivid' ? 1.6 : 1.25, m = (r + g + b) / 3;
    return [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round((m + (v - m) * k) * 1.1))));
}

/** a kept photo (n x n) made t x t pixels: smaller, each pixel the average of the ones it covers; bigger, smoothly
 * (bilinear), so a new photo shown big on a big screen is not made of blocks */
function scaled(px, n, t, look) {
    const out = new Uint8Array(t * t * 3), f = n / t;
    for (let y = 0; y < t; y++) for (let x = 0; x < t; x++) {
        let r = 0, g = 0, b = 0;
        if (t > n) {
            const sx = Math.max(0, Math.min(n - 1, (x + 0.5) * f - 0.5)), sy = Math.max(0, Math.min(n - 1, (y + 0.5) * f - 0.5));
            const x0 = Math.floor(sx), y0 = Math.floor(sy), x1 = Math.min(n - 1, x0 + 1), y1 = Math.min(n - 1, y0 + 1), fx = sx - x0, fy = sy - y0;
            for (let c = 0; c < 3; c++) {
                const v = (px[(y0 * n + x0) * 3 + c] * (1 - fx) + px[(y0 * n + x1) * 3 + c] * fx) * (1 - fy) + (px[(y1 * n + x0) * 3 + c] * (1 - fx) + px[(y1 * n + x1) * 3 + c] * fx) * fy;
                if (c === 0) r = v; else if (c === 1) g = v; else b = v;
            }
        } else {
            let k = 0;
            const x0 = Math.floor(x * f), x1 = Math.max(x0 + 1, Math.floor((x + 1) * f)), y0 = Math.floor(y * f), y1 = Math.max(y0 + 1, Math.floor((y + 1) * f));
            for (let yy = y0; yy < y1 && yy < n; yy++) for (let xx = x0; xx < x1 && xx < n; xx++) { const i = (yy * n + xx) * 3; r += px[i]; g += px[i + 1]; b += px[i + 2]; k++; }
            r /= k; g /= k; b /= k;
        }
        const c = looked(look, r, g, b), o = (y * t + x) * 3;
        out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2];
    }
    return out;
}

export class Game {
    static startTypes = ['photo'];

    constructor(s) {
        this.s = s; this.w = 32; this.h = 32;
        this.photos = [];          // { id, at, ok, px: Uint8Array }, oldest first
        this.nextId = 1; this.byPhone = new Map(); this.usesBy = {};
        this.docs = null; this.loaded = false; this.dirty = new Set(); this.metaDirty = false; this.savedAt = 0; this.chunksSaved = 0;
        this.cache = new Map();    // "id|tile|look" -> scaled photo
        this.big = [];             // new photos to show big: { id, until }
        this.lastNewAt = 0; this.anchor = { k: 0, idx: 0, n: 0, t0: Date.now() };
        this.live = 'wall-cmd'; this.liveN = null; this.liveSettings = true;
        this.qr = null; this.storeError = '';
        this.phase = 'idle'; this.players = [];
    }

    size(w, h) { this.w = w; this.h = h; }

    // ---- sizes from the matrix or screen in use (no settings: the photos, the frames, the gaps and the QR code follow its pixels) ----
    /** the detail a new photo keeps: enough to be sharp when shown big on this screen */
    /** automatic: the size a new photo is shown big on this matrix or screen (its height, less the frame), so nothing is
     * blown up into blocks; at least 48, at most 192 */
    photoSize() { if (this.s.photoSize) return this.s.photoSize; return Math.max(48, Math.min(MAX_N, Math.min(this.w, this.h) - 4)); }
    maxPhotos() { return Math.min(this.s.maxPhotos, capOf(this.photoSize())); }
    /** the room the kept photos take, in bytes */
    used() { let b = 0; for (const p of this.photos) b += bytesOf(p.n ?? PHOTO); return b; }
    /** room for one more photo of n x n: at most the settings' number, and what the documents hold */
    roomFor(n) { return this.photos.length < this.s.maxPhotos && this.used() + bytesOf(n) <= ROOM; }
    /** the oldest photos go while there are too many (extra: the bytes of a photo about to be added) */
    trim(extra = 0) {
        let b = this.used(), cut = 0;
        const more = extra ? 1 : 0;
        while (cut < this.photos.length && (this.photos.length - cut + more > this.s.maxPhotos || b + extra > ROOM)) { b -= bytesOf(this.photos[cut].n ?? PHOTO); cut++; }
        if (cut) { this.photos.splice(0, cut); this.touch(0); }
    }
    /** the frame round the whole wall: about 1 pixel for every 48 of the screen */
    wallWidth(w, h) { return this.s.wallFrame === 'none' ? 0 : Math.min(Math.max(1, Math.round(Math.min(w, h) / 48)), Math.floor(Math.min(w, h) / 6)); }
    /** the space between two photos: 1 pixel on LEDs, about 1 for every 120 pixels of a screen (at most 4) */
    gapOf(w, h) { return Math.max(1, Math.min(4, Math.round(Math.min(w, h) / 120))); }
    /** the photos' lanes across the wall (g: the gap between them): fills it exactly with photos of about 36 pixels (fewer
     * and bigger on a small matrix) */
    layout(across, g) {
        const lanes = Math.max(1, Math.round(across / 36));
        const t = Math.max(4, Math.min(96, Math.floor((across - (lanes - 1) * g) / lanes)));
        return { t, lanes, off: Math.floor((across - (lanes * (t + g) - g)) / 2) };
    }
    /** player.mjs calls reset() after an error: the photos are kept, only what is being shown starts again */
    reset() { this.big = []; }

    // ---- the photos, kept in the private documents ----
    async attach(docs) {
        this.docs = docs;
        await this.load();
    }
    async load() {
        try {
            const meta = await this.docs.get('wall-meta');
            const list = [];
            const chunks = meta && Number.isInteger(meta.chunks) ? Math.min(meta.chunks, Math.ceil(MAX_PHOTOS / CHUNK) + 2) : 0;
            for (let c = 0; c < chunks; c++) {
                const d = await this.docs.get(`wall-${c}`);
                for (const p of (d && Array.isArray(d.photos) ? d.photos : [])) {
                    if (!p || !Number.isInteger(p.id) || typeof p.px !== 'string') continue;
                    const n = Number.isInteger(p.n) && p.n >= MIN_N && p.n <= MAX_N ? p.n : PHOTO;
                    let px = Buffer.from(p.px, 'base64');
                    if (p.z) { try { px = inflateRawSync(px); } catch { continue; } }
                    if (px.length !== bytesOf(n)) continue;
                    list.push({ id: p.id, at: +p.at || 0, ok: p.ok !== false, n, px: new Uint8Array(px) });
                }
            }
            const early = this.photos;      // photos taken before the saved ones were read: kept, after them
            this.photos = list.concat(early).sort((a, b) => a.id - b.id);
            this.nextId = Math.max(meta && Number.isInteger(meta.nextId) ? meta.nextId : 1, ...this.photos.map((p) => p.id + 1), 1);
            this.chunksSaved = chunks;
            this.loaded = true; this.storeError = '';
            if (early.length || (list.length && meta.per !== CHUNK)) this.touch(0);   // (documents of the older size: written again)
            console.log(`photo wall: ${list.length} photos read`);
        } catch (e) {
            this.storeError = e.message;
            console.log(`photo wall: the photos could not be read (${e.message}); tried again in a moment`);
        }
    }
    /** the photos from index i on changed: their documents are written again */
    touch(i) {
        const n = Math.ceil(Math.max(this.photos.length, 1) / CHUNK);
        for (let c = Math.floor(Math.max(0, i) / CHUNK); c < Math.max(n, this.chunksSaved); c++) this.dirty.add(c);
        this.metaDirty = true;
    }
    async flush(now, force = false) {
        if (!this.docs) return;
        if (!this.loaded) { if (force || now - (this.triedAt ?? 0) > 10000) { this.triedAt = now; await this.load(); } return; }
        if (!this.metaDirty || (!force && now - this.savedAt < 2000)) return;
        this.savedAt = now;
        const n = Math.ceil(this.photos.length / CHUNK);
        try {
            for (const c of [...this.dirty].sort((a, b) => a - b)) {
                if (c < n) await this.docs.put(`wall-${c}`, { photos: this.photos.slice(c * CHUNK, (c + 1) * CHUNK).map((p) => ({ id: p.id, at: p.at, ok: p.ok, n: p.n, z: true, px: deflateRawSync(p.px, { level: 9 }).toString('base64') })) });
                else await this.docs.del(`wall-${c}`);
                this.dirty.delete(c);
            }
            await this.docs.put('wall-meta', { v: 1, chunks: n, per: CHUNK, nextId: this.nextId, count: this.photos.length, size: this.photoSize() });
            this.chunksSaved = n; this.metaDirty = false; this.storeError = '';
        } catch (e) {
            this.storeError = e.message;
            console.log(`photo wall: could not save the photos (${e.message})`);
        }
    }

    shown() { return this.photos.filter((p) => p.ok); }
    remove(pred) {
        const i = this.photos.findIndex(pred);
        if (i < 0) return false;
        this.photos = this.photos.filter((p) => !pred(p));
        this.touch(i);
        return true;
    }

    // ---- the settings page's commands ("wall-cmd": { n, what, id }) ----
    onLive(doc) {
        if (!doc || typeof doc !== 'object') { if (this.liveN === null) this.liveN = 0; return; }
        if (this.liveN === null) { this.liveN = doc.n; return; }      // the last command before a restart is not done again
        if (doc.n === this.liveN) return;
        this.liveN = doc.n;
        const id = doc.id, now = Date.now();
        if (doc.what === 'approve' && Number.isInteger(id)) {
            const i = this.photos.findIndex((p) => p.id === id && !p.ok);
            if (i >= 0) { this.photos[i].ok = true; this.touch(i); this.arrived(id, now); }
        } else if (doc.what === 'approveAll') {
            const i = this.photos.findIndex((p) => !p.ok);
            if (i >= 0) { for (const p of this.photos) if (!p.ok) { p.ok = true; this.arrived(p.id, now); } this.touch(i); }
        } else if ((doc.what === 'reject' || doc.what === 'delete') && Number.isInteger(id)) {
            this.remove((p) => p.id === id);
            this.big = this.big.filter((b) => b.id !== id);
        } else if (doc.what === 'deleteAll') {
            if (this.photos.length) { this.photos = []; this.touch(0); }
            this.big = [];
            console.log('photo wall: all the photos were deleted from the settings page');
        }
    }

    /** a photo now on the wall: shown big first (when set), and the wall shows again for a while */
    arrived(id, now) {
        this.lastNewAt = now;
        if (!this.s.newBig) return;
        this.big.push({ id, until: 0 });
        // many at once (a busy moment, "approve all"): only the latest few are shown big, the wall shows them all anyway
        while (this.big.length > 3) this.big.splice(this.big[0].until ? 1 : 0, 1);
    }

    handle(client, d, now) {
        if (d.type !== 'photo') return '';
        if (this.closed(now)) return 'The photo wall is closed for this season. Thank you!';
        const me = this.byPhone.get(client) ?? { last: -Infinity, n: 0 };
        const left = Math.ceil((me.last + this.s.waitSecs * 1000 - now) / 1000);
        if (left > 0) return `You can send another photo in ${left} s.`;
        if (this.s.perPhone && me.n >= this.s.perPhone) return `That is ${this.s.perPhone} photos from this phone: thank you!`;
        // a big photo comes in parts ({ part, parts, id }): kept until all are here (30 s at most), then read as one
        let b64 = d.px;
        if (typeof b64 !== 'string' || b64.length > PART + 100) return 'That photo could not be read.';
        const parts = d.parts ?? 1, part = d.part ?? 0;
        if (!Number.isInteger(parts) || parts < 1 || parts > 12 || !Number.isInteger(part) || part < 0 || part >= parts) return 'That photo could not be read.';
        if (parts > 1) {
            this.parts ??= new Map();
            for (const [c, x] of this.parts) if (now - x.at > 30000) this.parts.delete(c);
            let x = this.parts.get(client);
            if (!x || x.id !== d.id || x.parts !== parts) { x = { id: d.id, parts, got: new Array(parts).fill(null), at: now }; this.parts.set(client, x); }
            x.got[part] = b64;
            if (this.parts.size > 200) this.parts.delete(this.parts.keys().next().value);
            if (x.got.some((v) => v === null)) return '';      // more parts to come: nothing to say yet
            this.parts.delete(client);
            b64 = x.got.join('');
        }
        const n = d.n ?? this.photoSize();   // (a page from before version 6 sends the size the status asked for)
        if (!Number.isInteger(n) || n < MIN_N || n > MAX_N) return 'That photo could not be read. Reload the page and try again.';
        let px = Buffer.from(b64, 'base64');
        if (d.z) { try { px = inflateRawSync(px, { maxOutputLength: bytesOf(MAX_N) + 1 }); } catch { return 'That photo could not be read.'; } }
        if (px.length !== bytesOf(n)) return 'That photo could not be read. Reload the page and try again.';
        if (!this.loaded) return 'The wall is not ready yet: try again in a moment.';
        if (!this.roomFor(n)) {
            if (this.s.full === 'refuse') return 'The wall is full: thank you!';
            this.trim(bytesOf(n));
        }
        const p = { id: this.nextId++, at: now, ok: !this.s.approve, n, px: new Uint8Array(px) };
        this.photos.push(p);
        this.touch(this.photos.length - 1);
        this.byPhone.set(client, { last: now, n: me.n + 1 });
        if (this.byPhone.size > 5000) this.byPhone.delete(this.byPhone.keys().next().value);
        this.usesBy._ = (this.usesBy._ ?? 0) + 1;
        if (p.ok) { this.arrived(p.id, now); return '📸 Your photo is on the wall! Look at the lights.'; }
        return '📸 Thank you! Your photo is on the wall as soon as the host approves it.';
    }

    /** after the day the host set, the photos are deleted and no more are taken */
    closed(now) { return !!this.s.keepUntil && today(now) > this.s.keepUntil; }

    step(now) {
        if (this.closed(now) && this.photos.length) {
            this.photos = []; this.touch(0); this.big = [];
            console.log(`photo wall: ${this.s.keepUntil} has passed, the photos were deleted`);
        }
        this.trim();
        if (!this.s.newBig) this.big = [];
        if (this.big.length) {
            const b = this.big[0];
            if (!this.photos.some((p) => p.id === b.id && p.ok)) this.big.shift();
            else if (!b.until) b.until = now + this.s.newSecs * 1000;
            else if (now >= b.until) this.big.shift();
        }
        if (this.cache.size > 3000) this.cache.clear();
        const n = this.shown().length;
        const on = (n > 0 || this.s.emptyShow || (this.s.qr && this.qrNow())) && (this.s.when === 'always' || now < this.lastNewAt + this.s.afterSecs * 1000 || this.big.length > 0);
        this.phase = on && this.s.target ? 'showing' : 'idle';
    }

    message() {
        if (this.closed(Date.now())) return 'The photo wall is closed for this season. Thank you!';
        const n = this.shown().length;
        return n ? `${n} photo${n === 1 ? '' : 's'} on the wall. Take yours!` : 'Be the first on the photo wall!';
    }

    status() {
        return { size: [this.photoSize(), this.photoSize()], part: PART, count: this.shown().length, waiting: this.photos.length - this.shown().length, approve: this.s.approve,
            look: this.s.look, waitSecs: this.s.waitSecs, closed: this.closed(Date.now()), full: this.s.full === 'refuse' && !this.roomFor(this.photoSize()),
            stored: this.photos.length, max: this.maxPhotos(), storeError: this.storeError || undefined };
    }

    // ---- the drawing ----
    tileOf(p, t) {
        const key = `${p.id}|${t}|${this.s.look}`;
        let v = this.cache.get(key);
        if (!v) { v = scaled(p.px, p.n ?? PHOTO, t, this.s.look); this.cache.set(key, v); }
        return v;
    }
    qrNow() {
        const url = this.s.qrUrl;
        if (!url) return null;
        if (!this.qr || this.qr.url !== url) this.qr = { url, code: qrCode(url) };
        return this.qr.code;
    }

    /** the picture in the middle at (cx, cy), radius r: worked out a third of its rows at a time (it turns slowly: nobody
     * sees it), 2 x 2 samples a pixel for smooth edges, and kept between frames: fast enough for a big LED screen */
    drawCentre(out, w, h, kind, r, cx, cy, tsec) {
        const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(w - 1, Math.ceil(cx + r)), y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(h - 1, Math.ceil(cy + r));
        if (x1 < x0 || y1 < y0) return;
        const bwid = x1 - x0 + 1, bh = y1 - y0 + 1, key = `${kind}|${w}|${h}|${r}|${cx}|${cy}`;
        if (!this.cBuf || this.cBuf.key !== key) this.cBuf = { key, px: new Float32Array(bwid * bh * 4), row: 0, filled: false };
        const B = this.cBuf;
        for (let y = y0 + (B.filled ? B.row : 0); y <= y1; y += B.filled ? 3 : 1) for (let x = x0; x <= x1; x++) {
            let cr = 0, cg = 0, cb = 0, ca = 0;
            for (let sy = 0; sy < 2; sy++) for (let sx = 0; sx < 2; sx++) {
                const c = centrePixel(kind, (x - cx + (sx - 0.5) / 2) / r, (y - cy + (sy - 0.5) / 2) / r, tsec);
                cr += c[0] * c[3]; cg += c[1] * c[3]; cb += c[2] * c[3]; ca += c[3];
            }
            const o = ((y - y0) * bwid + (x - x0)) * 4;
            B.px[o] = ca > 0 ? cr / ca : 0; B.px[o + 1] = ca > 0 ? cg / ca : 0; B.px[o + 2] = ca > 0 ? cb / ca : 0; B.px[o + 3] = ca / 4;
        }
        B.filled = true; B.row = (B.row + 1) % 3;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            const b = ((y - y0) * bwid + (x - x0)) * 4, al = B.px[b + 3];
            if (al <= 0) continue;
            const o = (y * w + x) * 3;
            out[o] = out[o] * (1 - al) + B.px[b] * al; out[o + 1] = out[o + 1] * (1 - al) + B.px[b + 1] * al; out[o + 2] = out[o + 2] * (1 - al) + B.px[b + 2] * al;
        }
    }

    /** the wall before the first photo: a night sky with falling snow, the picture in the middle (the star when none is
     * picked) and the words scrolling below it (above it when the QR code is in a bottom corner) */
    drawEmpty(out, w, h, tsec) {
        const s = this.s, bw = this.wallWidth(w, h);
        for (let y = 0; y < h; y++) {
            const c = mix(SKY[0], SKY[SKY.length - 1], y / h);
            for (let x = 0; x < w; x++) { const o = (y * w + x) * 3; out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; }
        }
        const flakes = Math.round(w * h / 60);
        for (let i = 0; i < flakes; i++) {
            const hx = Math.sin(i * 12.9898) * 43758.5453, hy = Math.sin(i * 78.233) * 12345.678;
            const fx = (hx - Math.floor(hx)) * w, sp = 4 + ((hy - Math.floor(hy)) * 10), fy = ((hy - Math.floor(hy)) * h + tsec * sp) % h;
            const x = Math.floor(fx + Math.sin(tsec * 0.8 + i) * 1.5), y = Math.floor(fy), c = FLAKES[i % FLAKES.length];   // snow (confetti, petals… in a pack)
            if (x >= 0 && x < w && y >= 0 && y < h) { const o = (y * w + x) * 3; out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; }
        }
        const words = s.emptyText, inner = h - 2 * bw;
        const band = words ? Math.max(8, Math.min(32, Math.round(inner * 0.24))) : 0;
        const qrBottom = s.qr && s.qrCorner.includes('b') && this.qrNow();
        const bandY = qrBottom ? bw + 1 : h - bw - band - 1;
        const picTop = qrBottom ? bandY + band : bw, picBottom = qrBottom ? h - bw : bandY;
        const r = Math.max(3, Math.floor(Math.min(w - 2 * bw, picBottom - picTop) * 0.46));
        this.drawCentre(out, w, h, s.centre !== 'none' ? s.centre : 'emblem', r, (w - 1) / 2, (picTop + picBottom - 1) / 2, tsec);
        if (words) {
            const tw = w - 2 * bw;
            if (!this.emptyText || this.emptyText.key !== `${words}|${tw}|${band}|${s.emptyColor}`) this.emptyText = { key: `${words}|${tw}|${band}|${s.emptyColor}`, anim: new Text(tw, band, words, hexRgb(s.emptyColor)) };
            const A = this.emptyText.anim, f = A.frame(tsec % A.seconds());
            for (let y = 0; y < band; y++) for (let x = 0; x < tw; x++) {
                const i = (y * tw + x) * 3; if (!(f[i] || f[i + 1] || f[i + 2])) continue;
                const xx = bw + x, yy = bandY + y; if (yy < 0 || yy >= h) continue;
                const o = (yy * w + xx) * 3; out[o] = f[i]; out[o + 1] = f[i + 1]; out[o + 2] = f[i + 2];
                if (yy + 1 < h && xx + 1 < w) { const sh = ((yy + 1) * w + xx + 1) * 3; if (!(f[i + tw * 3 + 3] || 0)) { out[sh] >>= 2; out[sh + 1] >>= 2; out[sh + 2] >>= 2; } }   // a soft shadow
            }
        }
    }

    render(out, w, h, now) {
        const s = this.s, bg = hexRgb(s.bg), lay = s.layout === 'auto' ? autoLayout(w, h) : s.layout, gap = this.gapOf(w, h);
        for (let i = 0; i < w * h; i++) { out[i * 3] = bg[0]; out[i * 3 + 1] = bg[1]; out[i * 3 + 2] = bg[2]; }
        const list = this.shown(), N = list.length;
        // a photo of t x t at (x0, y0), only inside the clip box (the whole matrix unless given)
        let clip = [0, 0, w, h];
        const blit = (src, t, x0, y0) => {
            const [cx0, cy0, cx1, cy1] = clip;
            for (let y = 0; y < t; y++) {
                const yy = y0 + y; if (yy < cy0 || yy >= cy1) continue;
                for (let x = 0; x < t; x++) {
                    const xx = x0 + x; if (xx < cx0 || xx >= cx1) continue;
                    const i = (y * t + x) * 3, o = (yy * w + xx) * 3;
                    out[o] = src[i]; out[o + 1] = src[i + 1]; out[o + 2] = src[i + 2];
                }
            }
        };
        const tsec = now / 1000, plainC = hexRgb(s.frame);
        // a frame of fw pixels on the edge of a photo of t x t at (x0, y0), in the style picked
        const frameAt = (x0, y0, t, fw, n, style, box = [0, 0, w, h]) => {
            if (style === 'none' || fw <= 0) return;
            const per = 4 * (t - 1);
            for (let d = 0; d < fw; d++) {
                const tt = t - 2 * d; if (tt <= 0) break;
                for (let j = 0; j < 4 * (tt - 1); j++) {
                    let x, y;
                    if (j < tt - 1) { x = j; y = 0; } else if (j < 2 * (tt - 1)) { x = tt - 1; y = j - (tt - 1); } else if (j < 3 * (tt - 1)) { x = tt - 1 - (j - 2 * (tt - 1)); y = tt - 1; } else { x = 0; y = tt - 1 - (j - 3 * (tt - 1)); }
                    const xx = x0 + d + x, yy = y0 + d + y; if (xx < box[0] || yy < box[1] || xx >= box[2] || yy >= box[3]) continue;
                    const c = frameColour(style, Math.round(j * per / Math.max(1, 4 * (tt - 1))), n, tsec, plainC), o = (yy * w + xx) * 3;
                    out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2];
                }
            }
        };
        const bwall = this.wallWidth(w, h), fwOf = (t) => (t >= 40 ? 3 : t >= 24 ? 2 : t >= 8 ? 1 : 0);
        // lanes of photos sliding in a box: the whole wall (slide, rows), beside the big photo (spotlight)
        const grid = (bx, by, bwid, bht, dir, alternate, key) => {
            const horiz = dir === 'left' || dir === 'right', across = horiz ? bht : bwid, along = horiz ? bwid : bht;
            const L = this.layout(across, gap);
            const t = L.t, lanes = L.lanes, step = t + gap, fw = fwOf(t);
            // the slide: a whole number of pixels from the start; a photo added or removed keeps the first column in place
            const A = (this.anchors ??= {})[key] ??= { k: 0, idx: 0, n: 0, lanes: 0, t0: now };
            const p = Math.floor(((now - A.t0) / 1000) * s.speed), k0 = Math.floor(p / step);
            if (A.n !== N || A.lanes !== lanes) { const idx0 = A.n ? (((A.idx + (k0 - A.k) * A.lanes) % A.n) + A.n) % A.n : 0; Object.assign(A, { k: k0, idx: Math.min(idx0, N - 1), n: N, lanes }); }
            clip = [bx, by, bx + bwid, by + bht];
            for (let c = 0; c < Math.ceil(along / step) + 2; c++) {
                const k = k0 + c, pos = k * step - p;
                for (let r = 0; r < lanes; r++) {
                    const ph = list[(((A.idx + (k - A.k) * lanes + r) % N) + N) % N], src = this.tileOf(ph, t);
                    const fwd = (dir === 'left' || dir === 'up') !== (alternate && r % 2 === 1);   // rows: every other lane goes the other way
                    const a = fwd ? pos : along - t - pos, o = L.off + r * step;
                    const x0 = horiz ? bx + a : bx + o, y0 = horiz ? by + o : by + a;
                    if (x0 + t <= bx || y0 + t <= by || x0 >= bx + bwid || y0 >= by + bht) continue;
                    blit(src, t, x0, y0); frameAt(x0, y0, t, fw, ph.id, s.tileFrame, clip);
                }
            }
            clip = [0, 0, w, h];
        };
        const ix = bwall, iy = bwall, iw = w - 2 * bwall, ih = h - 2 * bwall;
        if (N && (lay === 'slide' || lay === 'rows')) {
            grid(ix, iy, iw, ih, s.dir, lay === 'rows', 'main');
            if (s.centre !== 'none') this.drawCentre(out, w, h, s.centre, Math.max(3, Math.floor(Math.min(w, h) * s.centreSize / 200)), (w - 1) / 2, (h - 1) / 2, tsec);
        } else if (N && lay === 'spotlight') {
            // a big photo that changes every few seconds (in its frame), the others sliding beside it
            const wide = iw >= ih, side = Math.max(4, Math.min(wide ? ih : iw, Math.floor((wide ? iw : ih) * 0.62))) - 2;
            const ph = list[Math.floor(now / 1000 / s.spotSecs) % N], bwf = Math.max(1, Math.min(6, Math.round(side / 28)));
            const t = side - 2 * bwf, bx0 = ix + 1 + bwf, by0 = iy + Math.floor((ih - side) / 2) + bwf;
            const px0 = wide ? bx0 : ix + Math.floor((iw - side) / 2) + bwf, py0 = wide ? by0 : iy + 1 + bwf;
            blit(this.tileOf(ph, t), t, px0, py0); frameAt(px0 - bwf, py0 - bwf, t + 2 * bwf, bwf, ph.id, s.tileFrame === 'none' ? 'plain' : s.tileFrame);
            if (wide) { const gx = ix + side + 3; if (iw - side - 3 >= 4) grid(gx, iy, iw - side - 3, ih, 'up', false, 'spot'); }
            else { const gy = iy + side + 3; if (ih - side - 3 >= 4) grid(ix, gy, iw, ih - side - 3, 'left', false, 'spot'); }
        } else if (N && lay === 'frame') {
            // the photos go round the edge like a picture frame; the season's picture big in the middle
            const t = Math.max(4, Math.min(Math.floor(Math.min(iw, ih) / 4.2), 96)), step = t + gap, fw = fwOf(t);
            const W = iw - t, H = ih - t, per = 2 * (W + H);
            if (W > 0 && H > 0) {
                const slots = Math.max(1, Math.floor(per / step)), stp = per / slots, p = ((now / 1000) * s.speed) % per;
                for (let k = 0; k < slots; k++) {
                    let q = (k * stp + p) % per, x, y;
                    if (q < W) { x = q; y = 0; } else if ((q -= W) < H) { x = W; y = q; } else if ((q -= H) < W) { x = W - q; y = H; } else { q -= W; x = 0; y = H - q; }
                    const lap = Math.floor((k * stp + ((now / 1000) * s.speed)) / per), ph = list[(((k - lap * slots) % N) + N) % N];
                    const x0 = ix + Math.round(x), y0 = iy + Math.round(y);
                    blit(this.tileOf(ph, t), t, x0, y0); frameAt(x0, y0, t, fw, ph.id, s.tileFrame);
                }
                // the middle: the night sky of the season, then its picture
                for (let y = iy + t + gap; y < iy + ih - t - gap; y++) { const c = mix(SKY[0], SKY[SKY.length - 1], y / h); for (let x = ix + t + gap; x < ix + iw - t - gap; x++) { const o = (y * w + x) * 3; out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; } }
                const r = Math.max(3, Math.floor((Math.min(iw, ih) - 2 * t) / 2) - 2);
                this.drawCentre(out, w, h, s.centre !== 'none' ? s.centre : 'emblem', r, (w - 1) / 2, (h - 1) / 2, tsec);
            }
        }
        // no photos yet: a decorated wall (night sky, falling snow, the picture in the middle, the words to take a photo)
        if (!N && s.emptyShow) this.drawEmpty(out, w, h, tsec);
        if (s.wallFrame !== 'none') {
            const ww = this.wallWidth(w, h), per = 2 * (w + h);
            for (let d = 0; d < ww; d++) {
                const W2 = w - 2 * d, H2 = h - 2 * d; if (W2 <= 0 || H2 <= 0) break;
                for (let j = 0; j < 2 * (W2 + H2) - 4; j++) {
                    let x, y;
                    if (j < W2) { x = j; y = 0; } else if (j < W2 + H2 - 1) { x = W2 - 1; y = j - W2 + 1; } else if (j < 2 * W2 + H2 - 2) { x = W2 - 1 - (j - (W2 + H2 - 1)) - 1; y = H2 - 1; } else { x = 0; y = H2 - 1 - (j - (2 * W2 + H2 - 2)) - 1; }
                    const c = frameColour(s.wallFrame, Math.round(j * per / (2 * (W2 + H2))), d * 7, tsec, plainC), o = ((y + d) * w + x + d) * 3;
                    out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2];
                }
            }
        }
        // the QR code to the visitors' page, in a corner, on a white square (4 modules of white around it as the standard
        // wants, or 3 or 2 when the matrix is too small for that)
        const q = s.qr ? this.qrNow() : null;
        if (q) {
            // automatic: the biggest that takes at most a third of the screen's height (at least 1 pixel a square)
            const sc = Math.max(1, Math.floor(Math.min(w, h) / 3 / (q.size + 8))), m = [4, 3, 2].find((k) => (q.size + 2 * k) * sc <= Math.min(w, h)) ?? 2, side = (q.size + 2 * m) * sc;
            if (side <= Math.min(w, h)) {
                const x0 = s.qrCorner.includes('l') ? 0 : w - side, y0 = s.qrCorner.includes('t') ? 0 : h - side;
                for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
                    const d = q.dark(Math.floor(x / sc) - m, Math.floor(y / sc) - m), o = ((y0 + y) * w + x0 + x) * 3, v = d ? 0 : 255;
                    out[o] = v; out[o + 1] = v; out[o + 2] = v;
                }
            }
        }
        // a new photo, big in the middle, over the wall (dimmed), in a frame, growing in at first
        const b = this.big[0];
        if (b && b.until) {
            const ph = list.find((x) => x.id === b.id);
            if (ph) {
                for (let i = 0; i < out.length; i++) out[i] >>= 2;
                const full = Math.max(4, Math.min(w, h) - 4), grow = Math.min(1, (now - (b.until - s.newSecs * 1000)) / 400);
                const t = Math.max(4, Math.round(full * (0.4 + 0.6 * grow))), x0 = Math.floor((w - t) / 2), y0 = Math.floor((h - t) / 2);
                blit(this.tileOf(ph, t), t, x0, y0);
                const bw = Math.max(1, Math.min(8, Math.round(t / 28)));     // the frame round it: the same style, a little wider, just outside the photo
                frameAt(x0 - bw, y0 - bw, t + 2 * bw, bw, ph.id, s.tileFrame === 'none' ? 'plain' : s.tileFrame);
            }
        }
    }
}
