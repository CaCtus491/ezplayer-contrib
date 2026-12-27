// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Wish Tree: a visitor writes a short wish on the phone (or picks a ready one), picks a colour and sends it; a light on
 * the tree of the show (any model with pixels, several models, or a matrix) lights up in that colour and stays lit for
 * the evening, so the tree fills up as the night goes on. Right after sending, that light sparkles for a few seconds so
 * the visitor can spot it, and "✨ Find my light" on the phone makes it sparkle again. Every few minutes a "wish moment"
 * ripples up the tree, from the bottom to the top. When the tree is full a new wish takes the place of the oldest; at
 * the reset hour (noon by default) a new evening starts with an empty tree.
 *
 * Where the lights go: the app asks EZPlayer where every pixel of the models is (models.mjs, overlay targets with
 * detail=nodes, as the props apps and Decorate the tree do) and picks the places ("slots") once, in a well-spread
 * pseudo-random order (best candidate: each next slot is the one of 24 random pixels furthest from the slots before
 * it), so the first wishes are spread over the whole tree, never next to each other, and later ones fill the biggest
 * gaps. The order is seeded by the models' names, so the same tree gets the same places after a restart. A wish light is
 * a small cluster: its pixel and 0 to 2 of the pixels next to it on the string (a soft glow), gently twinkling.
 *
 * Wishes go through the word filter of lights.mjs (as in Guestbook and Messages: the built-in Portuguese and English
 * list plus the host's own words), also the ones already on the tree, so a word added to the list takes a wish off.
 * They are kept in the instance's private "state" document (they survive a restart) for the current evening only. The
 * settings page lists them and can take one off or clear the tree: it writes the private "admin" document
 * ({ ops: [{ n, del: [ids] }] }), which the app reads twice a second (multi.mjs: live, onLive); taking off the same id
 * twice changes nothing, so an op read again after a restart is harmless.
 *
 * No player API here: multi.mjs talks to the player (settings, events, one lease per model, status, documents).
 */

import { geomsFor } from './models.mjs';
import { num } from './multi-helpers.mjs';
import { isBad, setBadExtra } from './lights.mjs';
import { ownerOf } from './owner.mjs';
import { THEME } from './theme.mjs';

const MAX_MODELS = 32;
const MAX_KEPT = 600;        // wishes kept in the state at most (the shown ones and those taken off by the filter)
const RIPPLE_MS = 5000;      // a wish moment: the wave from the bottom to the top
const MOMENT_MS = 14000;     // "only for the moments": how long the tree shows for a wish moment
const FIND_GAP = 2500;       // the least time between two "find my light" of one phone

const hex6 = (v) => (typeof v === 'string' && /^#?[0-9a-fA-F]{6}$/.test(v.trim()) ? v.trim().replace('#', '').toLowerCase() : null);
const str = (v, d, max = 80) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : d);

/** the colours visitors pick from */
export const PALETTES = {
    theme: ['ffd23f', 'ffffff', 'ff2a2a', '39d353', '2bb7ff', '9b5cff', 'ff4fd8', 'ff7a1a'],
    warm: ['ffd23f', 'ffb347', 'ff7a1a', 'ff2a2a', 'fff1c4', 'ff4f7a'],
    cool: ['2bb7ff', '7ad7ff', 'ffffff', '9b5cff', '3cf0c0', '2a5bff'],
    rainbow: ['ff2a2a', 'ff7a1a', 'ffd23f', '39d353', '2bb7ff', '9b5cff', 'ff4fd8'],
};
const themeCols = () => { const p = Array.isArray(THEME.colors) ? THEME.colors.map(hex6).filter(Boolean) : []; return p.length >= 2 ? p.slice(0, 12) : PALETTES.theme; };

/** the season's words (Christmas when the theme is empty) */
export const words = () => ({
    name: str(THEME.name, 'Wish Tree', 30), emoji: str(THEME.emoji, '🌟', 8),
    button: str(THEME.button, '🌟 Hang my wish', 30), placeholder: str(THEME.placeholder, 'A white Christmas', 40),
});

const DEFAULTS = {
    target: '', more: '', maxWishes: 60, size: 'auto', palette: 'theme', ownColors: '', twinkle: true,
    glow: 4, glowColor: hex6(THEME.glowColor) ?? 'ffb060', rippleMins: 5, when: 'always', sparkleSecs: 8,
    showOthers: true, free: true,
    suggestions: typeof THEME.suggestions === 'string' ? THEME.suggestions : 'Peace on earth\nSnow for Christmas\nHealth for my family\nA happy new year\nMore hugs\nA puppy!\nGood grades\nMerry Christmas to all',
    badWords: '', waitMins: 3, resetHour: 12, shake: true, gamma: 2.2,
};

export function cleanSettings(raw) {
    const s = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object') { setBadExtra(''); return s; }
    for (const k of ['target', 'more']) if (typeof raw[k] === 'string') s[k] = raw[k].trim().slice(0, 2000);
    if (['auto', '1', '2', '3'].includes(String(raw.size))) s.size = String(raw.size);
    if (typeof raw.palette === 'string' && (PALETTES[raw.palette] || raw.palette === 'own')) s.palette = raw.palette;
    if (typeof raw.ownColors === 'string') s.ownColors = raw.ownColors.slice(0, 300);
    if (raw.when === 'always' || raw.when === 'moments') s.when = raw.when;
    for (const k of ['twinkle', 'showOthers', 'free', 'shake']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    const g = hex6(raw.glowColor); if (g) s.glowColor = g;
    if (typeof raw.suggestions === 'string') s.suggestions = raw.suggestions.slice(0, 2000);
    if (typeof raw.badWords === 'string') s.badWords = raw.badWords.slice(0, 3000);
    for (const [k, lo, hi] of [['maxWishes', 5, 300], ['glow', 0, 30], ['rippleMins', 0, 120], ['sparkleSecs', 3, 30], ['waitMins', 0, 60], ['resetHour', 0, 23], ['gamma', 1, 3]]) {
        const v = typeof raw[k] === 'string' && raw[k].trim() !== '' ? Number(raw[k]) : raw[k];
        s[k] = num(v, lo, hi, s[k]);
    }
    s.maxWishes = Math.round(s.maxWishes); s.resetHour = Math.round(s.resetHour);
    setBadExtra(s.badWords);
    return s;
}

/** the colours offered to the phones */
export function coloursOf(s) {
    if (s.palette === 'own') {
        const own = String(s.ownColors).split(/[\s,;]+/).map(hex6).filter(Boolean);
        if (own.length >= 1) return [...new Set(own)].slice(0, 12);
    }
    return s.palette === 'theme' || !PALETTES[s.palette] ? themeCols() : PALETTES[s.palette];
}

/** a wish as written: letters, numbers, punctuation and spaces (no emoji, no control characters), at most 60 */
export const cleanWish = (t) => String(typeof t === 'string' ? t : '').normalize('NFC').replace(/[^\p{L}\p{M}\p{N}\p{P}\p{Zs}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 60);
export const suggestionsOf = (s) => [...new Set(String(s.suggestions).split('\n').map(cleanWish).filter((x) => x && !isBad(x)))].slice(0, 16);

/** the evening a time belongs to: an evening runs from the reset hour to the reset hour of the next day (local time) */
export function eveningOf(ms, hour) {
    const d = new Date(ms - hour * 3600000);
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** a small seeded random generator (the slots of a tree are the same after a restart) */
function rng(seedText) {
    let h = 2166136261;
    for (let i = 0; i < seedText.length; i++) h = Math.imul(h ^ seedText.charCodeAt(i), 16777619);
    let a = h >>> 0;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const fixed = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };   // a fixed random number per pixel or slot

/**
 * The places of the wishes on the pixels (u across, v up, 0..1, one list over all the models), worked out once:
 * slots: { c (the middle pixel), v (its height), glow: [pixels of the cluster], halo: [pixels around, for the sparkle] }
 */
export function makeSlots(U, V, want, size, seed) {
    const N = U.length;
    if (!N) return { slots: [], size: 1 };
    const per = size === 'auto' ? (N / want >= 30 ? 3 : N / want >= 12 ? 2 : 1) : Number(size);
    const count = Math.max(1, Math.min(want, Math.floor(N / (per * 3)) || 1));
    const R = rng(seed + '|' + N), centres = [];
    const d2 = (i, j) => (U[i] - U[j]) ** 2 + (V[i] - V[j]) ** 2;
    const taken = new Uint8Array(N);
    for (let k = 0; k < count; k++) {
        let best = -1, bestD = -1;
        for (let c = 0; c < (k ? 24 : 1); c++) {
            const i = Math.floor(R() * N);
            if (taken[i]) continue;
            let d = Infinity;
            for (const j of centres) { const x = d2(i, j); if (x < d) d = x; }
            if (d > bestD) { bestD = d; best = i; }
        }
        if (best < 0) for (let i = 0; i < N; i++) if (!taken[i]) { best = i; break; }
        if (best < 0) break;
        taken[best] = 1; centres.push(best);
    }
    // the usual distance between two pixels next to each other on the string (for the clusters)
    const steps = [];
    for (let i = 1; i < N; i += Math.max(1, Math.floor(N / 2000))) steps.push(Math.sqrt(d2(i - 1, i)));
    steps.sort((a, b) => a - b);
    const step = steps.length ? Math.max(1e-6, steps[Math.floor(steps.length / 2)]) : 0.01;
    const sep = Math.sqrt(1 / Math.max(1, centres.length)) * 0.45;   // the halo of the sparkle: about half the way to the next slot
    const slots = centres.map((c) => {
        const glow = [];
        // the cluster: the pixels before and after it on the string when they are really next to it, else the nearest
        const near = (j) => j >= 0 && j < N && j !== c && Math.sqrt(d2(c, j)) <= step * 2.5;
        if (per >= 2) { if (near(c + 1)) glow.push(c + 1); else if (near(c - 1)) glow.push(c - 1); }
        if (per >= 3) { const o = glow[0] === c + 1 ? c - 1 : c + 1; if (near(o)) glow.push(o); }
        const best = [];   // the nearest pixels: [d, i], up to 18
        const r2 = Math.max(sep, step * 2.2) ** 2;
        for (let j = 0; j < N; j++) {
            if (j === c) continue;
            const d = d2(c, j);
            if (d > r2) continue;
            if (best.length < 18) best.push([d, j]);
            else if (d < best[17][0]) best[17] = [d, j];
            else continue;
            best.sort((a, b) => a[0] - b[0]);
        }
        for (const [, j] of best) if (glow.length < per - 1 && !glow.includes(j)) glow.push(j);
        const halo = best.map(([, j]) => j).filter((j) => !glow.includes(j)).slice(0, 14);
        return { c, v: V[c], glow, halo };
    });
    return { slots, size: per };
}

export class App {
    static startTypes = ['wish', 'find'];   // refused (with the reason) while the app is not set up (multi.mjs)

    constructor(s) {
        this.s = s;
        this.ready = false; this.problems = []; this.notReady = 'Not set up yet: pick the tree in the app settings.';
        this.statusMs = 300;
        this.live = 'admin';         // the host's document (take a wish off, clear the tree), written by the settings page
        this.adminN = 0;             // the last op of the host's document done
        this.wishes = [];            // { id, t, c, o, at, slot }: newest last
        this.tonight = 0; this.tonightKey = '';   // wishes made this evening (also those replaced since)
        this.byPhone = new Map();    // client -> when it last wished / looked for its light (in memory, for the waits)
        this.findAt = new Map();
        this.sparks = new Map();     // slot -> { t0, until }: the sparkle of a new wish or of "find my light"
        this.ripple = null; this.nextRipple = 0; this.momentUntil = 0;
        this.twinkles = []; this.nextTwinkle = 0;
        this.geoms = []; this.U = new Float32Array(0); this.V = new Float32Array(0); this.slots = []; this.per = 1;
        this.usesBy = {};            // wishes and finds, for the statistics (multi.mjs sends it)
        this.ver = 0; this.shownCache = null;
        this.seq = 0;
    }

    // ---- the tree: where its pixels are, and the places of the wishes
    async prepare({ base, groups }) {
        const s = this.s, names = [];
        for (const x of [s.target, ...String(s.more).split(/[,\n]+/)].map((y) => y.trim()).filter(Boolean))
            for (const m of Object.hasOwn(groups ?? {}, x) ? groups[x] : [x]) if (!names.includes(m)) names.push(m);
        const problems = [];
        if (names.length > MAX_MODELS) problems.push(`only the first ${MAX_MODELS} models are lit`);
        const r = names.length ? await geomsFor(base, names.slice(0, MAX_MODELS), true) : { geoms: [], problems: [] };
        problems.push(...r.problems);
        this.setTree(r.geoms, names.join('|'));
        this.problems = problems;
        this.ready = this.slots.length > 0;
        this.notReady = !names.length ? 'Not set up yet: pick the tree in the app settings.' : 'The tree is not in the show: check the app settings.';
        this.nextRipple = Date.now() + Math.max(1, this.s.rippleMins) * 60000;
    }

    /** the models (Geoms of models.mjs) -> one list of pixels, and the slots */
    setTree(geoms, seed) {
        this.geoms = (geoms ?? []).filter((g) => g && g.n > 0).map((g) => ({ g, bytes: new Uint8Array(g.n * 3) }));
        const N = this.geoms.reduce((a, x) => a + x.g.n, 0);
        this.U = new Float32Array(N); this.V = new Float32Array(N);
        let o = 0;
        for (const { g } of this.geoms) { for (let i = 0; i < g.n; i++) { this.U[o + i] = g.u[i]; this.V[o + i] = g.v[i]; } o += g.n; }
        this.L = new Float32Array(N * 3);   // the light of each pixel this frame, linear 0..1
        const m = makeSlots(this.U, this.V, this.s.maxWishes, this.s.size, seed);
        this.slots = m.slots; this.per = m.size;
        this.rehome();
        this.ver++;
    }

    // ---- the wishes
    /** the wishes the filter lets through (cached: the filter runs again only when the wishes or the words change) */
    shown() {
        const key = this.ver + '|' + this.wishes.length + '|' + this.s.badWords;
        if (!this.shownCache || this.shownCache.key !== key) this.shownCache = { key, list: this.wishes.filter((w) => !isBad(w.t)) };
        return this.shownCache.list;
    }
    /** the wishes lit on the tree: slot -> wish (the newest wins a slot) */
    lit() {
        const out = new Map();
        for (const w of this.shown()) if (w.slot >= 0 && w.slot < this.slots.length) out.set(w.slot, w);
        return out;
    }
    /** a wish with no place (the tree got smaller, two on one slot) gets a free one, if any */
    rehome() {
        const used = new Set(), homeless = [];
        for (const w of [...this.shown()].reverse()) {   // newest first: they keep their place
            if (w.slot >= 0 && w.slot < this.slots.length && !used.has(w.slot)) used.add(w.slot);
            else homeless.push(w);
        }
        for (const w of homeless.reverse()) {
            const k = this.freeSlot(used);
            w.slot = k; if (k >= 0) used.add(k);
        }
    }
    freeSlot(used) { for (let k = 0; k < this.slots.length; k++) if (!used.has(k)) return k; return -1; }

    /** a new evening: an empty tree */
    checkEvening(now) {
        const key = eveningOf(now, this.s.resetHour);
        if (key === this.tonightKey) return;
        const old = this.tonightKey;
        this.tonightKey = key;
        const before = this.wishes.length;
        this.wishes = this.wishes.filter((w) => eveningOf(w.at, this.s.resetHour) === key);
        if (old) this.tonight = this.wishes.length;
        if (this.wishes.length !== before) { this.ver++; this.sparks.clear(); }
    }

    handle(client, d, now) {
        if (!d || typeof d !== 'object') return '';
        if (d.type === 'wish') return this.wish(client, d, now);
        if (d.type === 'find') return this.find(client, now);
        return '';
    }

    waitLeft(client, now) {
        const o = ownerOf(client);
        let last = this.byPhone.get(client) ?? -Infinity;
        for (const w of this.wishes) if (w.o === o && w.at > last) last = w.at;   // kept across restarts too
        return Math.ceil((last + this.s.waitMins * 60000 - now) / 1000);
    }

    wish(client, d, now) {
        const left = this.waitLeft(client, now);
        if (left > 0) return `You can make another wish in ${left >= 60 ? Math.ceil(left / 60) + ' min' : left + ' s'}.`;
        const t = cleanWish(d.text);
        if (!t) return 'Write or pick a wish first.';
        if (!this.s.free && !suggestionsOf(this.s).includes(t)) return 'Pick one of the wishes.';
        if (isBad(t)) return 'That wish cannot go on the tree.';
        const cols = coloursOf(this.s);
        const c = Number.isInteger(d.color) && d.color >= 0 && d.color < cols.length ? cols[d.color] : cols[0];
        this.checkEvening(now);
        const lit = this.lit(), used = new Set(lit.keys());
        let slot = this.freeSlot(used);
        if (slot < 0) {   // the tree is full: the new wish takes the place of the oldest
            const oldest = [...lit.values()].reduce((a, b) => (b.at < a.at ? b : a));
            slot = oldest.slot;
            this.wishes = this.wishes.filter((w) => w !== oldest);
        }
        const w = { id: (now.toString(36) + Math.floor(Math.random() * 1e6).toString(36)).slice(-12) + (++this.seq).toString(36), t, c, o: ownerOf(client), at: now, slot };
        this.wishes.push(w);
        if (this.wishes.length > MAX_KEPT) this.wishes.splice(0, this.wishes.length - MAX_KEPT);
        this.tonight++; this.ver++;
        this.byPhone.set(client, now);
        if (this.byPhone.size > 3000) for (const [k, v] of this.byPhone) if (now - v > 3600000) this.byPhone.delete(k);
        this.usesBy.wish = (this.usesBy.wish ?? 0) + 1;
        this.sparkle([slot], now);
        return '';
    }

    find(client, now) {
        if (now - (this.findAt.get(client) ?? -Infinity) < FIND_GAP) return '';
        this.findAt.set(client, now);
        if (this.findAt.size > 3000) for (const [k, v] of this.findAt) if (now - v > 600000) this.findAt.delete(k);
        const o = ownerOf(client), mine = [...this.lit().values()].filter((w) => w.o === o).map((w) => w.slot);
        if (!mine.length) return 'You have no light on the tree yet: make a wish!';
        this.usesBy.find = (this.usesBy.find ?? 0) + 1;
        this.sparkle(mine, now);
        return '';
    }

    sparkle(slots, now) {
        const until = now + this.s.sparkleSecs * 1000;
        for (const k of slots) this.sparks.set(k, { t0: now, until });
        this.momentUntil = Math.max(this.momentUntil, until + 3000);
    }

    // ---- the host's document: { ops: [{ n, del: [ids] }] } (a "clear" lists every id the page showed)
    onLive(doc, now) {
        const ops = doc && typeof doc === 'object' && Array.isArray(doc.ops) ? doc.ops : [];
        let changed = false;
        for (const op of ops) {
            if (!op || typeof op !== 'object' || !Number.isFinite(op.n) || op.n <= this.adminN) continue;
            this.adminN = op.n;
            const del = new Set((Array.isArray(op.del) ? op.del : []).filter((x) => typeof x === 'string'));
            if (!del.size) continue;
            const before = this.wishes.length;
            for (const w of this.wishes) if (del.has(w.id)) this.sparks.delete(w.slot);
            this.wishes = this.wishes.filter((w) => !del.has(w.id));
            if (this.wishes.length !== before) changed = true;
        }
        if (changed) { this.ver++; this.rehome(); }
    }

    // ---- kept across restarts (multi.mjs: the private "state" document)
    saveState() {
        return { v: 1, evening: this.tonightKey, tonight: this.tonight, adminN: this.adminN,
            wishes: this.wishes.map((w) => ({ id: w.id, t: w.t, c: w.c, o: w.o, at: w.at, slot: w.slot })) };
    }
    restore(st) {
        if (!st || typeof st !== 'object' || !Array.isArray(st.wishes)) return;
        const early = this.wishes;   // (none: restore comes before the first event)
        const ok = st.wishes.filter((w) => w && typeof w.id === 'string' && typeof w.t === 'string' && Number.isFinite(w.at))
            .map((w) => ({ id: w.id.slice(0, 24), t: cleanWish(w.t), c: hex6(w.c) ?? 'ffd23f', o: typeof w.o === 'string' ? w.o.slice(0, 30) : '', at: +w.at, slot: Number.isInteger(w.slot) ? w.slot : -1 }))
            .filter((w) => w.t);
        this.wishes = ok.concat(early).slice(-MAX_KEPT);
        if (typeof st.evening === 'string') this.tonightKey = st.evening;
        if (Number.isInteger(st.tonight) && st.tonight >= 0) this.tonight = Math.max(st.tonight, this.wishes.length);
        if (Number.isFinite(st.adminN)) this.adminN = st.adminN;
        this.ver++;
    }

    // ---- time
    step(now) {
        if (!this.ready) return;   // (the evening is checked with the real settings only: before them the reset hour may be another)
        this.checkEvening(now);
        for (const [k, sp] of this.sparks) if (now >= sp.until) this.sparks.delete(k);
        if (this.ripple && now - this.ripple.t0 > RIPPLE_MS) this.ripple = null;
        if (this.s.rippleMins > 0 && now >= this.nextRipple) {
            this.nextRipple = now + this.s.rippleMins * 60000;
            if (this.lit().size >= 2) this.startRipple(now);
        }
    }
    startRipple(now) {
        this.ripple = { t0: now + (this.s.when === 'moments' ? 800 : 0) };   // (when the tree comes on for it: a moment first)
        this.momentUntil = Math.max(this.momentUntil, now + MOMENT_MS);
    }
    /** "only for the moments": the tree is lit only while something happens on it */
    active(now) { return this.s.when === 'always' || now < this.momentUntil || this.sparks.size > 0; }

    // ---- the frames
    frames(now) {
        if (!this.ready || !this.active(now)) return [];
        this.paint(now);
        const L = this.L;   // (linear light already: the bytes are the light)
        let o = 0;
        const out = [];
        for (const x of this.geoms) {
            const b = x.bytes, n = x.g.n;
            for (let i = 0; i < n * 3; i++) { const v = L[o * 3 + i]; b[i] = v >= 1 ? 255 : v > 0 ? Math.round(v * 255) : 0; }
            o += n;
            out.push({ geom: x.g, bytes: b });
        }
        return out;
    }

    /** sRGB "rrggbb" -> linear light [0..1] x3 (LEDs are linear: without this a gold comes out pale yellow) */
    lin(h) {
        const key = h + this.s.gamma;
        this.linCache ??= new Map();
        let v = this.linCache.get(key);
        if (!v) { v = [0, 2, 4].map((k) => (parseInt(h.slice(k, k + 2), 16) / 255) ** this.s.gamma); if (this.linCache.size > 200) this.linCache.clear(); this.linCache.set(key, v); }
        return v;
    }

    /** the light of every pixel now, in this.L */
    paint(now) {
        const s = this.s, L = this.L, N = this.U.length, t = now / 1000;
        const put = (i, c, k, white = 0) => {   // the brighter of what is there and this colour at k, mixed towards white
            const j = i * 3;
            for (let q = 0; q < 3; q++) { const v = (c[q] + (1 - c[q]) * white) * k; if (v > L[j + q]) L[j + q] = v; }
        };
        // the soft glow of the whole tree, slowly breathing pixel by pixel (never dark, also before the first wish)
        const g = this.lin(s.glowColor), lv = s.glow / 100;
        for (let i = 0; i < N; i++) {
            const k = lv * (0.75 + 0.25 * Math.sin(t * 0.5 + fixed(i) * 6.283));
            L[i * 3] = g[0] * k; L[i * 3 + 1] = g[1] * k; L[i * 3 + 2] = g[2] * k;
        }
        const lit = this.lit();
        // a few slow twinkles on the tree (more while it has no wish yet, so it is not a still, empty tree)
        if (s.twinkle && N) {
            const want = Math.max(2, Math.min(14, Math.round(N / (lit.size ? 160 : 60))));
            this.twinkles = this.twinkles.filter((x) => now < x.t0 + x.dur);
            if (this.twinkles.length < want && now >= this.nextTwinkle) {
                this.twinkles.push({ i: Math.floor(Math.random() * N), t0: now, dur: 2500 + Math.random() * 2500 });
                this.nextTwinkle = now + 300 + Math.random() * 500;
            }
            const warm = this.lin('fff0d0');
            for (const x of this.twinkles) put(x.i, warm, 0.45 * Math.sin(Math.PI * (now - x.t0) / x.dur) ** 2);
        }
        // the wish moment: a wave from the bottom to the top, a faint band on the tree and each wish flaring as it passes
        let wave = null;
        if (this.ripple && now >= this.ripple.t0) {
            wave = -0.15 + 1.3 * (now - this.ripple.t0) / RIPPLE_MS;
            const band = this.lin('ffe9b0'), V = this.V;
            for (let i = 0; i < N; i++) { const d = (V[i] - wave) / 0.05; if (d > -3 && d < 3) put(i, band, 0.12 * Math.exp(-d * d)); }
        }
        // the wishes
        for (const [k, w] of lit) {
            const sl = this.slots[k], c = this.lin(w.c), ph = fixed(k + 1) * 6.283, sp = this.sparks.get(k);
            let b = 0.85, white = 0;
            if (s.twinkle) {
                b = 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(t * (0.6 + fixed(k + 7) * 0.8) + ph));
                const glint = Math.max(0, Math.sin(t * (0.25 + fixed(k + 3) * 0.2) + ph)) ** 60;   // now and then a short white glint
                white = 0.55 * glint; b = Math.max(b, glint);
            }
            let halo = 0;
            if (wave !== null) { const d = (sl.v - wave) / 0.07; const f = Math.exp(-d * d); b = Math.min(1, b + 0.6 * f); white = Math.max(white, 0.5 * f); halo = 0.45 * f; }
            if (sp) {   // "here I am": it blinks white and its colour (2.5 times a second) with sparkles round it, fading at the end
                const e = (now - sp.t0) / 1000, fade = Math.min(1, (sp.until - now) / 1500);
                const on = Math.floor(e * 5) % 2 === 0;
                b = 1; white = Math.max(white, on ? 0.75 * fade : 0);
                sl.halo.forEach((j, m) => { const f = Math.max(0, Math.sin(e * (7 + fixed(j) * 5) + m * 2.3)) ** 6 * fade; if (f > 0.02) put(j, c, f, 0.3 * f); });
            }
            put(sl.c, c, b, white);
            for (const j of sl.glow) put(j, c, b * 0.38, white * 0.4);
            if (halo > 0.02) for (const j of sl.halo) put(j, c, halo * 0.6);
        }
    }

    // ---- for the phones
    message() {
        const n = this.lit().size;
        if (!n) return `${words().emoji} The tree is waiting for its first wish. Make one!`;
        return `${words().emoji} ${this.tonight} wish${this.tonight === 1 ? '' : 'es'} tonight`;
    }

    status() {
        const s = this.s, lit = this.lit(), owners = {};
        for (const w of lit.values()) { const o = owners[w.o] ?? (owners[w.o] = { k: 0, at: 0 }); o.k++; if (w.at > o.at) o.at = w.at; }
        // the last wish time of each phone also counts when its wish is no longer lit (the wait)
        for (const w of this.wishes) if (w.o && !owners[w.o] && w.at > Date.now() - s.waitMins * 60000) owners[w.o] = { k: 0, at: w.at };
        const latest = s.showOthers ? [...lit.values()].sort((a, b) => b.at - a.at).slice(0, 12).map((w) => ({ t: w.t, c: w.c })) : null;
        return {
            words: words(), colors: coloursOf(s), suggestions: suggestionsOf(s), free: s.free,
            count: lit.size, tonight: this.tonight, room: this.slots.length, full: lit.size >= this.slots.length && this.slots.length > 0,
            showOthers: s.showOthers, latest, owners, waitSecs: s.waitMins * 60, sparkleSecs: s.sparkleSecs, shake: s.shake,
            moment: !!this.ripple, models: this.geoms.length,
        };
    }
}
