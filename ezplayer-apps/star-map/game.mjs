// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Star map: a night sky on a matrix of the show, drawn by the visitors. Each visitor adds one star with their first
 * name: they pick a free spot on a small map of the sky on their phone (a tap, or tilting the phone and shaking it), a
 * colour and a kind (small, bright, twinkling, a shooting star). The new star flies in, flares, and its name scrolls by
 * once. The stars of the same night are joined by faint constellation lines (each new star to the nearest star that
 * arrived before it that night), so the street draws its own constellation; every few minutes the sky "shows tonight's
 * constellation": the lines glow one by one and a title scrolls. In between the show plays.
 * The stars are kept between nights in the instance's private "state" document (like the guestbook's book); the older
 * nights are dimmer, the oldest nights go (a setting), and a new sky number starts an empty sky. Names go through the
 * word filter, also the ones already in the sky.
 */

import { num, cleanName } from './player.mjs';
import { Text, plain, isBad, setBadExtra, onScreen } from './lights.mjs';
import { THEME } from './theme.mjs';

export const minSize = { w: 12, h: 6 };

// ---- the theme (theme.mjs), read once and checked: a broken pack falls back to the Christmas defaults ----
const hx = (v, d) => (typeof v === 'string' && /^#?[0-9a-fA-F]{6}$/.test(v) ? v.replace('#', '').toLowerCase() : d);
const word = (v, d, max = 40) => (typeof v === 'string' && plain(v).trim() ? plain(v).trim().slice(0, max) : d);
export const KINDS = ['small', 'bright', 'twinkle', 'shooting'];
const KIND_NAMES0 = { small: 'Small', bright: 'Bright', twinkle: 'Twinkling', shooting: 'Shooting star' };
const KIND_EMOJI0 = { small: '·', bright: '⭐', twinkle: '✨', shooting: '☄️' };
const T = THEME && typeof THEME === 'object' ? THEME : {};
const tObj = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
export const LOOK = {
    title: word(T.title, "Our street's constellation"),
    titleColor: hx(T.titleColor, 'ffd23f'),
    invite: typeof T.invite === 'string' ? plain(T.invite).trim().slice(0, 60) : 'Add your star from your phone!',
    kindNames: Object.fromEntries(KINDS.map((k) => [k, word(tObj(T.kindNames)[k], KIND_NAMES0[k], 20)])),
    kindEmoji: Object.fromEntries(KINDS.map((k) => [k, typeof tObj(T.kindEmoji)[k] === 'string' && tObj(T.kindEmoji)[k] ? String(tObj(T.kindEmoji)[k]).slice(0, 8) : KIND_EMOJI0[k]])),
    starColors: Array.isArray(T.starColors) && T.starColors.filter((c) => hx(c, '')).length >= 2
        ? T.starColors.map((c) => hx(c, '')).filter(Boolean).slice(0, 12)
        : ['ffffff', 'fff1b0', 'ffd23f', 'ff9a3c', 'ff5a5a', 'ff7ad9', 'b48cff', '6fb6ff', '7dffd0'],
    skyTop: hx(T.skyTop, '00020a'),
    skyBottom: hx(T.skyBottom, '000c22'),
    lineColor: hx(T.lineColor, '6f8fd0'),
    moon: ['crescent', 'full', 'none'].includes(T.moon) ? T.moon : 'crescent',
    moonColor: hx(T.moonColor, 'fff3c4'),
    critter: ['sleigh', 'bat', 'none'].includes(T.critter) ? T.critter : 'sleigh',
    critterColor: hx(T.critterColor, 'c8a04a'),
    dust: T.dust !== false,
};
const rgb = (h) => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
const STAR_RGB = LOOK.starColors.map(rgb);

// where the moon is, in the sky's own units: x and y from 0 to 1 across and down, r in heights of the sky
export const MOON = { x: 0.86, y: 0.26, r: 0.17 };

const DEFAULTS = { target: '', fps: 25, brightness: 100, title: LOOK.title, titleColor: LOOK.titleColor, invite: LOOK.invite,
    showNew: true, everyMins: 5, moon: LOOK.moon !== 'none', drift: true, lines: true, tilt: true, badWords: '',
    waitSecs: 300, gap: 10, keepNights: 30, keep: 300, sky: 1 };

export function cleanSettings(raw) {
    const s = { ...DEFAULTS, loaded: false };
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) { setBadExtra(s.badWords); return s; }
    // the real settings (the player's never say loaded: false): only then may a new sky number empty the sky; kept as
    // it is when settings already cleaned are cleaned again
    s.loaded = raw.loaded !== false;
    if (typeof raw.target === 'string') s.target = raw.target.trim().slice(0, 200);
    s.fps = num(raw.fps, 5, 30, s.fps);
    s.brightness = num(raw.brightness, 10, 100, s.brightness);
    if (typeof raw.title === 'string') s.title = plain(raw.title).replace(/\s+/g, ' ').trim().slice(0, 40);
    if (typeof raw.invite === 'string') s.invite = plain(raw.invite).replace(/\s+/g, ' ').trim().slice(0, 60);
    if (typeof raw.titleColor === 'string' && /^#?[0-9a-fA-F]{6}$/.test(raw.titleColor)) s.titleColor = raw.titleColor.replace('#', '').toLowerCase();
    for (const k of ['showNew', 'moon', 'drift', 'lines', 'tilt']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    if (typeof raw.badWords === 'string') s.badWords = raw.badWords.slice(0, 3000);
    setBadExtra(s.badWords);
    for (const [k, lo, hi] of [['everyMins', 0, 240], ['waitSecs', 0, 3600], ['gap', 3, 40], ['keepNights', 1, 365], ['keep', 20, 1000], ['sky', 1, 9999]]) s[k] = num(raw[k], lo, hi, s[k]);
    return s;
}

/** the night a moment belongs to (local time, noon to noon: a star at 1 am belongs to the evening before), as 20261213 */
export function nightOf(at) {
    const d = new Date(at - 12 * 3600000);
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}
/** how bright the stars of an older night are: tonight 1, last night 0.55, then dimmer and dimmer */
export const fadeOf = (rank) => (rank <= 0 ? 1 : Math.max(0.12, 0.55 * 0.75 ** (rank - 1)));

const hash = (n) => { let x = (Math.floor(n) ^ 0x9e3779b9) >>> 0; x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0; x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0; return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (t) => 1 - (1 - clamp01(t)) ** 3;

// the little shapes that cross the sky while the constellation is shown (moving left; '1' is lit)
const CRITTERS = {
    sleigh: [['1........', '11..1...1', '.11.11111']],
    bat: [['1...1', '11111', '..1..'], ['..1..', '11111', '1...1']],
};

const FLY_S = 1.6, FLARE_S = 1.4, HOLD_S = 0.8, FADE_S = 0.5;

export class Game {
    static startTypes = ['star'];

    constructor(s) {
        this.s = s; this.w = 32; this.h = 16; this.stars = []; this.skyNo = s.sky; this.byPhone = new Map();
        this.tonight = nightOf(Date.now()); this.nextShow = null;
        this.reset();
        this.usesBy = {};   // stars added, for the statistics (player.mjs sends it)
    }

    size(w, h) {
        if (!(w > 0 && h > 0)) return;
        if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.dust = null; if (this.cur) this.cur.text = null; }
    }
    reset() { this.phase = 'idle'; this.queue = []; this.cur = null; this.players = []; }
    get aspect() { return Math.max(0.25, Math.min(8, this.w / this.h)); }

    // ---- the sky, kept across restarts ----
    saveState() { return { sky: this.skyNo, stars: this.stars }; }
    restore(st) {
        if (!st || typeof st !== 'object' || !Array.isArray(st.stars)) return;   // a broken document never empties the sky
        this.skyNo = Number.isInteger(st.sky) ? st.sky : 1;
        const ok = st.stars.map((x) => this.cleanStar(x)).filter(Boolean);
        // stars added before the saved sky was read are newer: they go after the saved ones (oldest first)
        const early = this.stars.filter((x) => !ok.some((o) => o.at === x.at && o.n === x.n));
        this.stars = ok.concat(early).slice(-1000);
        this.shown = null;
    }
    cleanStar(x) {
        if (!x || typeof x !== 'object' || typeof x.n !== 'string') return null;
        const n = plain(x.n).trim().slice(0, 16);
        const at = typeof x.at === 'number' && Number.isFinite(x.at) ? x.at : 0;
        if (!n || typeof x.x !== 'number' || typeof x.y !== 'number' || !Number.isFinite(x.x) || !Number.isFinite(x.y)) return null;
        return { n, x: clamp01(x.x), y: clamp01(x.y), k: KINDS.includes(x.k) ? x.k : 'bright',
            c: Number.isInteger(x.c) && x.c >= 0 && x.c < STAR_RGB.length ? x.c : 0, at,
            night: Number.isInteger(x.night) && x.night > 19000000 && x.night < 30000000 ? x.night : nightOf(at) };
    }

    /** the old nights go, a new sky number empties the sky, the most stars kept */
    prune(now) {
        this.tonight = nightOf(now);
        if (this.s.loaded && this.s.sky !== this.skyNo) { this.skyNo = this.s.sky; this.stars = []; this.queue = this.queue.filter((q) => q.kind !== 'star'); }
        const nights = [...new Set(this.stars.map((x) => x.night))].sort((a, b) => b - a);
        const rank = new Map(nights.map((n, i) => [n, nights[0] === this.tonight ? i : i + 1]));
        if (nights.some((n) => rank.get(n) >= this.s.keepNights)) this.stars = this.stars.filter((x) => rank.get(x.night) < this.s.keepNights);
        if (this.stars.length > this.s.keep) this.stars = this.stars.slice(-this.s.keep);
        this.rank = rank;
    }
    /** the stars that may be shown (the word filter applied again; cached until the sky or the blocked words change) */
    visible() {
        const key = [this.stars, this.stars.length, this.stars[this.stars.length - 1], this.s.badWords, this.tonight, this.w, this.h];
        if (!this.shown || this.shown.key.some((v, i) => v !== key[i])) {
            const list = this.stars.filter((x) => !isBad(x.n));
            const nights = [...new Set(list.map((x) => x.night))].sort((a, b) => b - a);
            const rank = new Map(nights.map((n, i) => [n, nights[0] === this.tonight ? i : i + 1]));
            const byNight = new Map();
            for (const x of list) { if (!byNight.has(x.night)) byNight.set(x.night, []); byNight.get(x.night).push(x); }
            // each star joined to the nearest star of the same night that arrived before it: the night's constellation
            const links = [];
            for (const group of byNight.values()) {
                for (let i = 1; i < group.length; i++) {
                    let best = null, bd = Infinity;
                    for (let j = 0; j < i; j++) { const d = this.dist(group[i], group[j]); if (d < bd) { bd = d; best = group[j]; } }
                    links.push([best, group[i]]);
                }
            }
            this.shown = { key, list, rank, links, tonight: byNight.get(this.tonight) ?? [] };
        }
        return this.shown;
    }
    /** a distance in heights of the sky (the matrix's own shape) */
    dist(a, b) { return Math.hypot((a.x - b.x) * this.aspect, a.y - b.y); }
    /** why a spot cannot take a star tonight ('' when it can) */
    blocked(x, y) {
        const g = this.s.gap / 100;
        if (this.s.moon && LOOK.moon !== 'none' && Math.hypot((x - MOON.x) * this.aspect, y - MOON.y) < MOON.r + g / 2) return 'That is the moon: pick another spot.';
        for (const o of this.visible().tonight) if (this.dist({ x, y }, o) < g) return `Too close to ${o.n}'s star: pick a free spot.`;
        return '';
    }

    handle(client, d, now) {
        if (!d || typeof d !== 'object' || d.type !== 'star') return '';
        if (typeof client !== 'string' || !client) return '';
        this.prune(now);
        const last = this.byPhone.get(client) ?? -Infinity;
        const left = Math.ceil((last + this.s.waitSecs * 1000 - now) / 1000);
        if (left > 0) return `You can add another star in ${left} s.`;
        const name = plain(cleanName(d.name, '')).replace(/\s+/g, ' ').trim().slice(0, 16);
        if (!name) return 'Write your first name first.';
        if (isBad(name)) return 'That name cannot go in the sky.';
        if (typeof d.x !== 'number' || typeof d.y !== 'number' || !Number.isFinite(d.x) || !Number.isFinite(d.y)) return 'Tap a spot on the map first.';
        const x = clamp01(d.x), y = clamp01(d.y);
        const why = this.blocked(x, y);
        if (why) return why;
        const k = KINDS.includes(d.kind) ? d.kind : 'bright';
        const c = Number.isInteger(d.color) && d.color >= 0 && d.color < STAR_RGB.length ? d.color : 0;
        const star = { n: name, x, y, k, c, at: now, night: nightOf(now) };
        // a star of an earlier night in the way makes room for tonight's
        const g = this.s.gap / 100;
        this.stars = this.stars.filter((o) => o.night === star.night || this.dist(o, star) >= g * 0.75);
        this.stars.push(star);
        this.prune(now);
        this.usesBy['star'] = (this.usesBy['star'] ?? 0) + 1;
        this.byPhone.set(client, now);
        if (this.byPhone.size > 2000) for (const [key, v] of this.byPhone) if (now - v > 3600000) this.byPhone.delete(key);
        if (this.s.showNew && this.queue.length < 10) this.queue.push({ kind: 'star', star, client });
        return '';
    }

    /** every few minutes: tonight's constellation (or, before there is one, the invitation) */
    show(now) {
        this.nextShow = now + Math.max(1, this.s.everyMins) * 60000;
        const v = this.visible();
        if (v.tonight.length >= 2) this.queue.push({ kind: 'show' });
        else if (this.s.invite) this.queue.push({ kind: 'invite' });
    }

    next(now) {
        const it = this.queue.shift();
        if (!it) { this.cur = null; this.phase = 'idle'; return; }
        if (it.kind === 'star' && !this.stars.includes(it.star)) return this.next(now);   // gone (a new sky)
        it.t0 = now; it.until = now + this.length(it) * 1000;
        this.cur = it; this.phase = 'showing';
    }
    text(it) {
        if (!it.text || it.text.w !== this.w || it.text.h !== this.h) {
            const words = it.kind === 'star' ? it.star.n : it.kind === 'show' ? this.s.title : this.s.invite;
            const col = it.kind === 'star' ? STAR_RGB[it.star.c] : it.kind === 'show' ? rgb(this.s.titleColor) : rgb(LOOK.titleColor);
            it.text = words ? new Text(this.w, this.h, words, col) : null;
        }
        return it.text;
    }
    /** the parts of an episode, in seconds from its start */
    parts(it) {
        const tx = this.text(it), ts = tx ? tx.seconds() : 0;
        if (it.kind === 'star') return { textAt: FLY_S + FLARE_S, ts, end: FLY_S + FLARE_S + ts + HOLD_S };
        if (it.kind === 'show') {
            const n = this.visible().tonight.length - 1, per = Math.min(0.45, 8 / Math.max(1, n));
            return { per, textAt: FADE_S + n * per + 0.4, ts, end: FADE_S + n * per + 0.4 + ts + 2 };
        }
        return { textAt: FADE_S + 0.5, ts, end: FADE_S + 0.5 + ts + 0.8 };
    }
    length(it) { return this.parts(it).end; }

    step(now) {
        this.prune(now);
        if (this.nextShow === null) this.nextShow = now + 60000;
        if (this.cur && now < this.cur.until) return;
        if (!this.cur && !this.queue.length && this.s.everyMins > 0 && now >= this.nextShow) this.show(now);
        if (this.cur || this.queue.length) this.next(now);
    }

    // ---- drawing ----
    render(out, w, h, now) {
        if (!this.cur || !out || out.length < w * h * 3) return;
        this.size(w, h);
        const it = this.cur, t = Math.max(0, (now - it.t0) / 1000), P = this.parts(it), v = this.visible();
        const u = Math.max(1, h / (onScreen() ? 22 : 32));
        const sway = this.s.drift ? Math.sin(now / 180000 * 2 * Math.PI) * 0.05 * w : 0;
        const pos = (st) => [Math.round(st.x * (w - 1) + sway), Math.round(st.y * (h - 1))];
        const put = (x, y, c, k) => {
            if (k <= 0.01) return;
            y = Math.round(y); if (y < 0 || y >= h) return;
            x = ((Math.round(x) % w) + w) % w;   // the sky wraps round while it drifts
            const o = (y * w + x) * 3;
            for (let i = 0; i < 3; i++) { const vv = Math.min(255, c[i] * k); if (vv > out[o + i]) out[o + i] = vv; }
        };
        // the sky
        const top = rgb(LOOK.skyTop), bot = rgb(LOOK.skyBottom);
        for (let y = 0; y < h; y++) {
            const f = h > 1 ? y / (h - 1) : 0, c = [0, 1, 2].map((i) => top[i] + (bot[i] - top[i]) * f);
            for (let x = 0; x < w; x++) { const o = (y * w + x) * 3; out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; }
        }
        if (LOOK.dust) {
            if (!this.dust) { this.dust = []; const n = Math.floor(w * h / 70); for (let i = 0; i < n; i++) this.dust.push([hash(i * 3 + 1) * w, hash(i * 3 + 2) * h, hash(i * 3 + 3)]); }
            for (const [x, y, r] of this.dust) put(x + sway * 0.5, y, [150, 160, 200], 0.1 + 0.08 * Math.sin(now / 900 + r * 40));
        }
        if (this.s.moon && LOOK.moon !== 'none') this.drawMoon(put, w, h, sway * 0.5);
        // the constellation lines
        const lc = rgb(LOOK.lineColor), showing = it.kind === 'show';
        const lineK = (night) => 0.28 * fadeOf(v.rank.get(night) ?? 9);
        const tonightLinks = v.links.filter(([, b]) => b.night === this.tonight);
        if (this.s.lines || showing) {
            for (const link of v.links) {
                const [a, b] = link;
                if (it.kind === 'star' && (a === it.star || b === it.star) && t < FLY_S + FLARE_S * 0.5) continue;   // the new star's line once it is there
                const tonight = b.night === this.tonight;
                if (!this.s.lines && !(showing && tonight)) continue;
                let k = lineK(b.night), part = 1;
                if (showing && tonight) {
                    // line i starts to draw at FADE_S + i * per, one after another, then they glow while the title scrolls
                    const i = tonightLinks.indexOf(link), at = FADE_S + i * P.per;
                    part = clamp01((t - at) / Math.max(0.15, P.per));
                    const since = t - at - P.per;
                    k = part < 1 ? 0.95 : since < 0.6 ? 0.95 - since * 0.4 : 0.6 + 0.2 * Math.sin(t * 3 + i);
                    if (t > P.end - 1.2) k = Math.max(lineK(b.night), k * clamp01((P.end - t) / 1.2));
                }
                this.drawLine(put, pos(a), pos(b), lc, k, part, u);
            }
        }
        // the stars
        for (const st of v.list) {
            if (it.kind === 'star' && st === it.star) continue;
            const r = v.rank.get(st.night) ?? 9;
            const boost = showing && st.night === this.tonight ? 1.15 : 1;
            this.drawStar(put, ...pos(st), st, fadeOf(r) * boost, u, now);
        }
        if (it.kind === 'star') this.drawNew(put, pos(it.star), it.star, t, u, now, w, h);
        if (showing && LOOK.critter !== 'none') this.drawCritter(put, t - P.textAt, P.ts + 2, w, h, u);
        // the words, over the sky
        const tx = this.text(it);
        if (tx && t >= P.textAt && t < P.textAt + P.ts) {
            const f = tx.frame(t - P.textAt);
            for (let i = 0; i < w * h * 3; i += 3) if (f[i] || f[i + 1] || f[i + 2]) { out[i] = f[i]; out[i + 1] = f[i + 1]; out[i + 2] = f[i + 2]; }
        }
        // in and out softly
        const k = Math.min(clamp01(t / FADE_S), clamp01((P.end - t) / FADE_S));
        if (k < 1) for (let i = 0; i < w * h * 3; i++) out[i] = out[i] * k;
    }

    drawStar(put, x, y, st, k, u, now) {
        const c = STAR_RGB[st.c] ?? STAR_RGB[0], ph = hash(st.at) * 6.283;
        const disc = (rad, kk) => {
            const R = Math.ceil(rad + 1);
            for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
                const d = Math.hypot(dx, dy), a = d <= rad ? 1 : 1 - (d - rad) / Math.max(0.6, rad * 0.6);
                if (a > 0) put(x + dx, y + dy, c, kk * a);
            }
        };
        const arms = (len, kk) => { for (let i = 1; i <= len; i++) { const a = kk * (1 - (i - 1) / (len + 0.5)) * 0.45; put(x + i, y, c, a); put(x - i, y, c, a); put(x, y + i, c, a); put(x, y - i, c, a); } };
        if (st.k === 'small') { disc(0.35 * u - 0.35, 0.75 * k); return; }
        if (st.k === 'bright') { disc(0.5 * u - 0.5, k); arms(Math.round(1.4 * u), k); return; }
        if (st.k === 'twinkle') {
            const tw = 0.5 + 0.5 * Math.sin(now / 1000 * 4 + ph) * Math.sin(now / 1000 * 1.7 + ph * 2);
            disc(0.5 * u - 0.5, k * (0.35 + 0.65 * tw));
            if (tw > 0.45) arms(Math.round((1 + tw) * u), k * tw);
            return;
        }
        // a shooting star: its tail behind it, up and to the left, shimmering
        disc(0.45 * u - 0.45, k);
        const len = Math.round(3 * u + 1);
        for (let i = 1; i <= len; i++) put(x - i, y - i * 0.5, c, k * 0.6 * (1 - i / (len + 1)) * (0.75 + 0.25 * Math.sin(now / 150 + i + ph)));
    }

    /** the new star: it flies in from beyond the edge with a trail, flares, then shines like the others */
    drawNew(put, [x, y], st, t, u, now, w, h) {
        if (t < FLY_S) {
            const from = [st.x < 0.5 ? w + 4 * u : -4 * u, -3 * u], c = STAR_RGB[st.c] ?? STAR_RGB[0];
            for (let i = 8; i >= 0; i--) {
                const f = ease((t - i * 0.05) / FLY_S);
                if (t - i * 0.05 < 0) continue;
                const px = from[0] + (x - from[0]) * f, py = from[1] + (y - from[1]) * f;
                put(px, py, i === 0 ? [255, 255, 255] : c, i === 0 ? 1 : 0.7 * (1 - i / 9));
            }
            return;
        }
        const f = clamp01((t - FLY_S) / FLARE_S);
        this.drawStar(put, x, y, st, 1, u, now);
        if (f < 1) {   // the flare: a ring of light that grows and fades
            const R = (1 + f * 3) * u + 0.5, c = STAR_RGB[st.c] ?? STAR_RGB[0];
            for (let a = 0; a < 6.283; a += 0.5 / R) put(x + Math.cos(a) * R, y + Math.sin(a) * R, c, 0.7 * (1 - f));
            put(x, y, [255, 255, 255], 1 - f);
        }
    }

    drawLine(put, [x0, y0], [x1, y1], c, k, part, u) {
        const len = Math.hypot(x1 - x0, y1 - y0);
        if (len < 0.5 || part <= 0) return;
        const n = Math.ceil(len * 2), clear = 1.2 * u;
        for (let i = 0; i <= n * part; i++) {
            const f = i / n, d = f * len;
            if (d < clear || len - d < clear) continue;   // the stars stand clear of their lines
            put(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, c, k);
        }
    }

    drawMoon(put, w, h, sway) {
        const cx = MOON.x * (w - 1) + sway, cy = MOON.y * (h - 1), R = Math.max(1.2, MOON.r * h), c = rgb(LOOK.moonColor);
        const B = Math.ceil(R + 1);
        for (let dy = -B; dy <= B; dy++) for (let dx = -B; dx <= B; dx++) {
            // 3 x 3 samples in each pixel: soft edges
            let s = 0;
            for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
                const px = dx + (i - 1) / 3, py = dy + (j - 1) / 3;
                const inMoon = Math.hypot(px, py) <= R;
                const bite = LOOK.moon === 'crescent' && Math.hypot(px - R * 0.5, py + R * 0.2) <= R * 0.9;
                if (inMoon && !bite) s++;
            }
            if (s) put(Math.round(cx) + dx, Math.round(cy) + dy, c, 0.8 * s / 9);
        }
    }

    drawCritter(put, t, dur, w, h, u) {
        if (t < 0 || t > dur) return;
        const frames = CRITTERS[LOOK.critter], fr = frames[Math.floor(t * 4) % frames.length], sc = Math.max(1, Math.round(u));
        const cw = fr[0].length * sc, x0 = w + 2 - (w + cw + 4) * (t / dur), y0 = Math.max(0, Math.round(MOON.y * (h - 1) - fr.length * sc / 2));
        const c = rgb(LOOK.critterColor);
        for (let r = 0; r < fr.length; r++) for (let q = 0; q < fr[r].length; q++) if (fr[r][q] === '1')
            for (let a = 0; a < sc; a++) for (let b = 0; b < sc; b++) { const x = Math.round(x0) + q * sc + b; if (x >= 0 && x < w) put(x, y0 + r * sc + a, c, 0.9); }
    }

    message() {
        if (!this.cur) return 'Add your star to tonight\'s sky!';
        if (this.cur.kind === 'star') return `On the lights: ${this.cur.star.n}'s star`;
        return this.cur.kind === 'show' ? 'Tonight\'s constellation is on the lights!' : 'The sky is on the lights: add your star!';
    }

    status(now = Date.now()) {
        const s = this.s, v = this.visible();
        const list = v.list.slice(-500), idx = new Map(list.map((x, i) => [x, i]));
        return {
            title: s.title, waitSecs: s.waitSecs, tilt: s.tilt, players: [],
            aspect: Math.round(this.aspect * 1000) / 1000, gap: s.gap / 100,
            moon: s.moon && LOOK.moon !== 'none' ? { ...MOON, shape: LOOK.moon, c: LOOK.moonColor } : null,
            colors: LOOK.starColors, kinds: KINDS.map((k) => [k, LOOK.kindNames[k], LOOK.kindEmoji[k]]),
            sky: { top: LOOK.skyTop, bottom: LOOK.skyBottom, line: LOOK.lineColor },
            // each star: x and y (0..1000), how many nights ago (0 tonight), its colour and kind
            stars: list.map((x) => [Math.round(x.x * 1000), Math.round(x.y * 1000), Math.min(9, v.rank.get(x.night) ?? 9), x.c, KINDS.indexOf(x.k)]),
            lines: s.lines ? v.links.filter(([a, b]) => b.night === this.tonight && idx.has(a) && idx.has(b)).map(([a, b]) => [idx.get(a), idx.get(b)]) : [],
            count: v.tonight.length, total: v.list.length,
            names: v.tonight.slice(-12).reverse().map((x) => ({ n: x.n, c: LOOK.starColors[x.c] ?? 'ffffff', k: x.k })),
            now: this.cur && this.cur.kind === 'star' ? { id: this.cur.client, n: this.cur.star.n } : null,
            queue: this.queue.filter((q) => q.client).map((q) => ({ id: q.client })),
        };
    }
}
