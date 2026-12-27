// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Light DJ: one visitor at a time gets a short turn "on the decks" and plays the show's real models like a DJ while
 * the music plays; the others wait in a line on their phones. The phone is a deck:
 *   - 8 pads (each an effect: strobe, sweep, colour wash, sparkle, chase, pulse, rainbow, and a blackout-drop);
 *   - a colour row (the palette of the settings, or all of them mixed) and an intensity slider;
 *   - a sweep strip (a finger moves a band of colour across the models), a tap-tempo button;
 *   - 📱 the phone's moves (settings): shake = a drop (a big flash on everything), tilt left / right = the sweep,
 *     tilt forward / back = the intensity;
 *   - 🧍 the body sensor (settings): leaning (moving) left / right = the sweep, a quick step towards the lights = a drop.
 * Everything follows a beat: the player's API gives no tempo or song position, so the beat is the BPM setting (120),
 * and the DJ can tap the tempo. Flashes land on the next quarter beat, a drop on the next half bar.
 * Safety: never more than maxFlash (1 to 3) flashes a second, and with strobes off a flash is a soft swell instead.
 * At the end of a turn, a short applause (confetti in the palette) and the next DJ. The host can pass a turn on or
 * stop and clear the line from the settings page (the private document "host", read by multi.mjs: onLive).
 *
 * No player API here: app.mjs reads where the models' pixels are and multi.mjs sends the frames.
 * Game: handle(client, data, now) for the phones, step(now), render(buf, w, h, now) for the optional matrix (a
 * spectrum-like picture of what the DJ does), modelBytes(i, now) for model i of the rig, status().
 */

import { sensor, SENSOR_DEFAULTS, cleanSensor } from './sensor.mjs';
import { palLut, PALETTES } from './models.mjs';
import { THEME } from './theme.mjs';
import { Turns } from './turns.mjs';

export const minSize = { w: 8, h: 4 };
export const PAD_KEYS = ['strobe', 'sweep', 'wash', 'sparkle', 'chase', 'pulse', 'rainbow', 'drop'];
const PAD_NAMES = { strobe: '⚡ Strobe', sweep: '➡️ Sweep', wash: '🎨 Wash', sparkle: '✨ Sparkle', chase: '🏃 Chase', pulse: '💓 Pulse', rainbow: '🌈 Rainbow', drop: '💥 Drop' };
export const PALETTE = ['ff1a1a', '10e040', 'ffffff', 'ffd23f', '2a9bff', 'b04cff'];
const PAL_KEYS = ['pal1', 'pal2', 'pal3', 'pal4', 'pal5', 'pal6'];
const MAX_NAME = 16;
const SWEEP_MS = 2000;     // a sweep position (finger, tilt, body) holds this long after the last one
const SOFT_MS = 600;       // a soft swell (strobes off)
const SOFT_GAP = 700;      // the least time between two soft swells

const hex6 = (v) => (typeof v === 'string' && /^#?[0-9a-fA-F]{6}$/.test(v.trim()) ? v.trim().replace('#', '').toLowerCase() : null);
const themePal = () => { const p = Array.isArray(THEME.palette) ? THEME.palette.map(hex6).filter(Boolean) : []; return p.length >= 6 ? p.slice(0, 6) : PALETTE; };
const themePad = (k) => { const t = THEME.pads && typeof THEME.pads[k] === 'string' && THEME.pads[k].trim() ? THEME.pads[k].trim() : PAD_NAMES[k]; const i = t.indexOf(' '); return i > 0 ? [t.slice(0, i), t.slice(i + 1)] : ['🎛️', t]; };
const str = (v, d) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : d);
export const words = () => ({
    name: str(THEME.name, 'Light DJ'), deck: str(THEME.deck, '🎧 Turn on the decks'), onDecks: str(THEME.onDecks, '{name} is on the decks!'),
    applause: str(THEME.applause, 'Give it up for {name}!'), idle: str(THEME.idle, 'The decks are free: be the next DJ!'), greeting: str(THEME.greeting, 'Merry Christmas!'),
});

const DEFAULTS = {
    ...SENSOR_DEFAULTS, target: '', props: '',
    turnSecs: 45, queueMax: 20, applauseSecs: 4,
    bpm: 120, tapTempo: true, strobe: true, maxFlash: 3, pads: [...PAD_KEYS],
    wayTilt: true, wayShake: true, wayBody: true,
};
const n = (v, lo, hi, d, round = true) => (typeof v === 'number' && Number.isFinite(v) ? (round ? Math.round(Math.min(hi, Math.max(lo, v))) : Math.min(hi, Math.max(lo, v))) : d);

/** the settings, cleaned: never throws, a hostile value gives the default, cleaning twice gives the same */
export function cleanSettings(raw) {
    const s = { ...DEFAULTS, pads: [...DEFAULTS.pads] };
    const pal = themePal();
    PAL_KEYS.forEach((k, i) => { s[k] = pal[i]; });
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim().slice(0, 200);
    if (typeof raw.props === 'string') s.props = raw.props.slice(0, 6000);
    s.turnSecs = n(raw.turnSecs, 20, 90, s.turnSecs);
    s.queueMax = n(raw.queueMax, 1, 50, s.queueMax);
    s.applauseSecs = n(raw.applauseSecs, 2, 10, s.applauseSecs);
    s.bpm = n(raw.bpm, 60, 200, s.bpm);
    s.maxFlash = n(raw.maxFlash, 1, 3, s.maxFlash);
    for (const k of ['tapTempo', 'strobe', 'wayTilt', 'wayShake', 'wayBody']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    if (Array.isArray(raw.pads)) { const p = PAD_KEYS.filter((k) => raw.pads.includes(k)); if (p.length) s.pads = p; }
    PAL_KEYS.forEach((k) => { const h = hex6(raw[k]); if (h) s[k] = h; });
    cleanSensor(raw, s);
    return s;
}

export const cleanName = (name, d) => (typeof name === 'string' ? name : '').replace(/[^\p{L}\p{N} '.-]/gu, '').trim().slice(0, MAX_NAME) || d;
const frac = (x) => x - Math.floor(x);
const mod = (a, m) => ((a % m) + m) % m;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
/** a repeatable random number 0..1 for two integers */
function hash(a, b) {
    let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
}
const rgb = (h) => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];

export class Game {
    static startTypes = ['dj'];   // refused (with the reason) while the app is not set up (multi.mjs)

    constructor(s, rnd = Math.random) {
        this.s = s; this.rnd = rnd;
        this.statusMs = 200;
        this.live = 'host';          // the settings page's "Next DJ" / "Stop" buttons (read by multi.mjs, onLive)
        this.hostN = null;           // the last "host" document seen (null: not read yet)
        this.usesBy = {};            // turns given, for the statistics (multi.mjs sends it)
        this.rig = [];               // the models: { g, gu (across the whole rig), buf }
        this.mat = null;             // the optional matrix (a grid geom), drawn by render()
        this.peaks = null; this.luts = new Map(); this.djN = 0;
        this.c = {};                 // the frame's context (made by ctx())
        this.lastFlash = -Infinity;  // the last flash, whoever made it (kept from one DJ to the next: the safety counts them all)
        // the line and the DJ (turns.mjs): a turn of turnSecs, none during the applause; a phone whose page has closed leaves
        this.turns = new Turns({ holdSecs: () => this.s.turnSecs, maxQueue: () => this.s.queueMax, canStart: () => this.stage !== 'applause',
            onTurn: (e, now) => this.started(e, now), onEnd: (e, why, now) => this.ended(e, why, now) });
        this.reset();
    }

    reset() {
        this.stage = 'idle';         // idle | playing | applause
        this.dj = null;              // the turn (turns.mjs): { id, name, t0, until, way: 'pads' | 'body' }
        this.turns.clear();
        this.endAt = 0; this.last = '';
        this.deck = this.newDeck(0);
    }

    newDeck(now) {
        return { pad: 'wash', col: -1, int: 0.7, bpm: this.s.bpm, anchor: now, sweep: 0.5, sweepAt: -Infinity,
            flashAt: -Infinity, flashSoft: false, flashWhite: true, pending: 0, dropFrom: 0, dropAt: 0,
            strobeIdx: null, body: null, bodyDropAt: -Infinity, pads: 0 };
    }

    get phase() { return this.stage; }
    cols() { return PAL_KEYS.map((k) => hex6(this.s[k]) ?? PALETTE[0]); }

    // ---- the rig: the models to light (Geoms from models.mjs, with across = true: u runs over all the models together)
    setRig(geoms) {
        const list = (Array.isArray(geoms) ? geoms : []).filter((g) => g && Number.isInteger(g.n) && g.n > 0);
        const xs = list.map((g) => (Number.isFinite(g.x) ? g.x : 0)), x0 = Math.min(...xs, 0), x1 = Math.max(...xs, 0);
        this.rig = list.map((g) => {
            const gu = new Float32Array(g.n);
            const mid = x1 > x0 ? ((Number.isFinite(g.x) ? g.x : 0) - x0) / (x1 - x0) : 0.5;
            for (let i = 0; i < g.n; i++) gu[i] = g.fmt === 'grid' ? clamp01(mid + ((g.u?.[i] ?? 0.5) - 0.5) * 0.15) : clamp01(g.u?.[i] ?? 0.5);
            return { g, gu, buf: new Uint8Array(g.n * 3) };
        });
    }
    setMatrix(g) { this.mat = g && g.fmt === 'grid' && g.w >= minSize.w && g.h >= minSize.h ? g : null; }

    // ---- turns
    get queue() { return this.turns.queue; }

    /** the next DJ in line, if any (the applause is over, or cut short) */
    next(now) { this.stage = 'idle'; this.turns.step(now); }

    started(e, now) {
        e.way = 'pads';
        this.dj = e;
        this.deck = this.newDeck(now);
        this.stage = 'playing';
        this.usesBy.turn = (this.usesBy.turn ?? 0) + 1;
    }

    /** a turn ended: applause when it ran its time or the DJ stopped after a real go; else the next DJ at once */
    ended(e, why, now) {
        this.last = e.name;
        this.dj = null;
        if (why === 'time' || why === 'done') { this.stage = 'applause'; this.endAt = now + this.s.applauseSecs * 1000; this.deck.flashAt = -Infinity; this.deck.dropAt = 0; this.deck.pending = 0; }
        else this.stage = 'idle';   // (turns.mjs gives the turn to the next in line)
    }

    /** the host's buttons end a turn without the applause */
    endTurn(now) { if (this.dj) this.turns.end(this.dj.id, now, 'host'); }

    /** the player's presence events (multi.mjs): a phone whose page has closed leaves the line or the decks */
    presence(client, state, now) { if (state === 'gone') this.turns.gone(client, now); }

    /** the settings page's buttons: { cmd: 'next' | 'stop', n } in the private document "host" */
    onLive(o, now) {
        const k = o && typeof o === 'object' && typeof o.n === 'number' && Number.isFinite(o.n) ? o.n : 'none';
        if (k === this.hostN) return;
        const first = this.hostN === null;
        this.hostN = k;
        if (first || k === 'none') return;   // left from before the app started: not done again
        if (o.cmd === 'stop') { this.turns.queue.length = 0; this.endTurn(now); if (this.stage === 'applause') this.stage = 'idle'; }
        else if (o.cmd === 'next') { if (this.stage === 'applause') this.next(now); else this.endTurn(now); }
    }

    // ---- the beat
    beatMs() { return 60000 / this.deck.bpm; }
    beat(now) { return (now - this.deck.anchor) / this.beatMs(); }
    /** the next time on the grid of `div` beats (at least `min` ms from now) */
    nextOn(now, div, min = 0) {
        const g = this.beatMs() * div, a = this.deck.anchor;
        let t = a + Math.ceil((now - a) / g) * g;
        while (t - now < min) t += g;
        return t;
    }
    /** a flash, if the safety allows it now: never more than maxFlash a second (a soft swell when strobes are off) */
    tryFlash(now, white) {
        const d = this.deck, soft = !this.s.strobe, gap = soft ? SOFT_GAP : 1000 / this.s.maxFlash;
        if (now - this.lastFlash < gap) return false;   // (a clock that went back waits too: safe)
        this.lastFlash = now; d.flashAt = now; d.flashSoft = soft; d.flashWhite = white;
        return true;
    }

    handle(client, d, now) {
        if (!d || typeof d !== 'object' || d.type !== 'dj' || typeof client !== 'string' || !client) return '';
        const a = d.a, s = this.s, mine = !!this.dj && this.dj.id === client;
        if (a === 'join') {
            const r = this.turns.join(client, { name: cleanName(d.name, `DJ ${this.djN + 1}`) }, now);   // (already in line or on the decks: nothing)
            if (r === 'full') return 'The line is full. Try again in a moment!';
            if (!r) this.djN++;
            return '';
        }
        if (a === 'leave') {
            if (mine) this.turns.end(client, now, now - this.dj.t0 > 5000 ? 'done' : 'left');
            else this.turns.leave(client, now);
            return '';
        }
        if (!mine || this.stage !== 'playing') return a === 'pad' ? 'It is not your turn yet.' : '';
        const deck = this.deck;
        switch (a) {
            case 'pad': {
                if (typeof d.k !== 'string' || !s.pads.includes(d.k)) return '';
                deck.pads++;
                if (d.k === 'drop') {   // a blackout, then a big flash on the next half bar
                    if (deck.dropAt) return '';
                    deck.dropFrom = now; deck.dropAt = this.nextOn(now, 2, this.beatMs() / 2);
                } else { deck.pad = d.k; deck.strobeIdx = null; }
                return '';
            }
            case 'col': if (Number.isInteger(d.c) && d.c >= -1 && d.c < 6) deck.col = d.c; return '';
            case 'int': deck.int = n(d.v, 0, 1, deck.int, false); return '';
            case 'sweep': if (typeof d.x === 'number' && Number.isFinite(d.x)) { deck.sweep = clamp01(d.x); deck.sweepAt = now; } return '';
            case 'tilt':   // 📱 tilt: left / right = the sweep, forward / back = the intensity
                if (!s.wayTilt) return '';
                if (typeof d.x === 'number' && Number.isFinite(d.x)) { deck.sweep = clamp01(d.x); deck.sweepAt = now; }
                if (typeof d.y === 'number' && Number.isFinite(d.y)) deck.int = clamp01(d.y);
                return '';
            case 'shake':   // 📱 shake: a drop, a big flash on the next quarter beat
                if (!s.wayShake) return '';
                if (!deck.pending) deck.pending = this.nextOn(now, 0.25);
                return '';
            case 'bpm':     // tap tempo: the phone times the taps and sends the tempo at the last one (now is the beat)
                if (!s.tapTempo) return '';
                if (typeof d.bpm === 'number' && Number.isFinite(d.bpm) && d.bpm >= 60 && d.bpm <= 200) { deck.bpm = Math.round(d.bpm); deck.anchor = now; deck.strobeIdx = null; }
                return '';
            case 'way':
                if (d.way === 'body') {
                    if (!s.wayBody || !s.sensorUrl) return 'Playing with the body sensor is switched off.';
                    if (!sensor.ok()) return 'The body sensor is not answering: play with the pads.';
                    this.dj.way = 'body'; deck.body = null;
                } else this.dj.way = 'pads';
                return '';
            default: return '';
        }
    }

    step(now) {
        const s = this.s;
        sensor.configure(s);
        const body = !!this.dj && this.dj.way === 'body' && s.wayBody;
        sensor.tick(now, !body);
        if (this.stage === 'applause' && now >= this.endAt) this.stage = 'idle';
        this.turns.step(now);   // a turn that ran its time ends (applause), the next DJ in line starts
        if (this.stage !== 'playing' || !this.dj) return;
        const d = this.deck;
        if (d.pending && now >= d.pending && this.tryFlash(now, true)) d.pending = 0;
        if (d.pending && d.pending - now > 2000) d.pending = 0;   // (a clock that went back)
        if (d.dropAt && now >= d.dropAt && this.tryFlash(now, true)) d.dropAt = 0;
        if (d.dropAt && d.dropAt - now > 10000) d.dropAt = 0;
        if (d.pad === 'strobe' && !d.dropAt) {   // a flash on each beat step, as the safety allows
            const idx = Math.floor(this.beat(now) * this.mult());
            if (idx !== d.strobeIdx) { d.strobeIdx = idx; this.tryFlash(now, d.col < 0); }
        }
        if (body) this.useBody(now);
    }

    /** 🧍 the body sensor: where the DJ stands across the play area is the sweep; a quick step towards the lights, a drop */
    useBody(now) {
        const p = sensor.player(0, 1), d = this.deck;
        if (!p) { d.body = null; return; }
        d.sweep = clamp01(p.u); d.sweepAt = now;
        if (!d.body || now - d.body.at > 700 || now < d.body.at) { d.body = { w: p.w, at: now }; return; }
        if (d.body.w - p.w > 0.18 && now - d.bodyDropAt > 1500) { d.bodyDropAt = now; d.body = null; if (!d.pending) d.pending = this.nextOn(now, 0.25); }
    }

    mult() { const i = this.deck.int; return i < 0.34 ? 0.5 : i < 0.75 ? 1 : 2; }

    lut(key) {
        let l = this.luts.get(key);
        if (!l) {
            const cols = this.cols();
            l = key === 'rainbow' ? palLut(PALETTES.rainbow[1]) : key === 'all' ? palLut(cols) : palLut([cols[key], cols[key]]);
            if (this.luts.size > 20) this.luts.clear();
            this.luts.set(key, l);
        }
        return l;
    }

    /** what every pixel needs to know this frame */
    ctx(now) {
        const d = this.deck, c = this.c, s = this.s;
        const beat = this.beat(now);
        c.beat = beat; c.bar = beat / 4; c.env = Math.exp(-frac(beat) * 4);
        c.mult = this.mult(); c.envM = Math.exp(-frac(beat * c.mult) * 3.5);
        c.int = d.int; c.bright = 0.3 + 0.7 * d.int;
        c.pad = this.stage === 'applause' ? 'applause' : d.pad;
        c.strobe = s.strobe;
        const cols = this.cols(), sig = cols.join('');
        if (sig !== this.lutSig) { this.lutSig = sig; this.luts.clear(); }   // the host changed the palette
        c.lut = this.lut(c.pad === 'rainbow' ? 'rainbow' : d.col >= 0 ? d.col : 'all');
        c.flashCol = d.col >= 0 && !d.flashWhite ? rgb(cols[d.col]) : [255, 255, 255];
        const ft = now - d.flashAt;
        c.flash = ft < 0 ? 0 : d.flashSoft ? (ft < SOFT_MS ? 0.55 * Math.sin(Math.PI * ft / SOFT_MS) : 0) : ft < 500 ? Math.exp(-ft / 110) : 0;
        if (d.flashSoft && d.col >= 0) c.flashCol = rgb(cols[d.col]);
        c.black = this.stage === 'playing' && d.dropAt > 0 && now >= d.dropFrom && now < d.dropAt;
        c.rise = c.black ? clamp01((now - d.dropFrom) / Math.max(1, d.dropAt - d.dropFrom)) : 0;
        c.sweep = now - d.sweepAt < SWEEP_MS && now >= d.sweepAt ? d.sweep : -1;
        c.sweepCol = rgb(cols[d.col >= 0 ? d.col : mod(Math.floor(beat / 4), 6)]);
        // the applause fades out at its end when nobody is next (the models go back to the show)
        c.fade = this.stage === 'applause' && !this.queue.length ? clamp01((this.endAt - now) / 600) : 1;
        return c;
    }

    /** one pixel of the current effect: c.p (where in the palette) and c.b (how bright, 0..1) */
    px(c, u, v, o, i) {
        let p = 0, b = 0;
        switch (c.pad) {
            case 'wash': p = frac(c.bar * 0.25 + u * 0.3); b = 0.8 + 0.2 * c.env; break;
            case 'pulse': p = frac(Math.floor(c.beat * c.mult) * 0.17 + u * 0.1); b = 0.08 + 0.92 * c.envM; break;
            case 'sweep': { const pos = frac(c.beat * c.mult / 4), dd = Math.abs(u - pos); p = frac(pos + u * 0.2); b = Math.max(0.05, 1 - dd / 0.18); break; }
            case 'chase': { const st = Math.floor(c.beat * c.mult * 2); p = frac(o + st * 0.07); b = mod(Math.floor(o * 12) + st, 4) === 0 ? 1 : 0.05; break; }
            case 'rainbow': p = frac(u * 0.8 + v * 0.2 - c.beat * c.mult / 8); b = 0.75 + 0.25 * c.env; break;
            case 'strobe': p = frac(c.bar * 0.25 + u * 0.2); b = c.strobe ? 0.08 : 0.15 + 0.3 * (1 - Math.cos(2 * Math.PI * frac(c.beat / 2))); break;
            case 'sparkle': case 'applause': {
                const ap = c.pad === 'applause', rate = ap ? 3 : 2 * c.mult, ph = c.beat * rate + hash(i, 7) * 4, cell = Math.floor(ph), f = ph - cell;
                const lit = hash(i, cell) < (ap ? 0.35 : 0.1 + 0.3 * c.int);
                p = hash(i, cell + 99); b = lit ? (1 - f) * (1 - f) : ap ? 0.04 : 0.03;
                if (!ap) b = Math.max(b, 0.12 * c.env);
                break;
            }
            default: p = frac(u * 0.3); b = 0.6;
        }
        c.p = p; c.b = b;
    }

    /** the colour of a pixel into out at o3 (RGB), after the effect, the sweep, a flash, the drop's blackout */
    paint(c, out, o3, u, v, o, i) {
        let r = 0, g = 0, b = 0;
        if (c.black) {   // the drop: dark, with a low glow that rises towards the hit
            const k = 0.12 * c.rise * c.rise;
            r = 255 * k; g = 255 * k; b = 255 * k;
        } else {
            this.px(c, u, v, o, i);
            const L = c.lut, li = (Math.floor(clamp01(c.p) * 255.99) & 255) * 3, k = c.b * c.bright;
            r = L[li] * k; g = L[li + 1] * k; b = L[li + 2] * k;
            if (c.sweep >= 0) {   // a band of colour where the finger, the tilt or the body says
                const w = Math.max(0, 1 - Math.abs(u - c.sweep) / 0.12);
                if (w > 0) { const sc = c.sweepCol; r += (sc[0] - r) * w; g += (sc[1] - g) * w; b += (sc[2] - b) * w; }
            }
        }
        if (c.flash > 0) { const f = c.flash, fc = c.flashCol; r += (fc[0] - r) * f; g += (fc[1] - g) * f; b += (fc[2] - b) * f; }
        const fd = c.fade;
        out[o3] = Math.max(0, Math.min(255, r * fd)); out[o3 + 1] = Math.max(0, Math.min(255, g * fd)); out[o3 + 2] = Math.max(0, Math.min(255, b * fd));
    }

    /** the bytes for model i of the rig now (RGB per pixel), or null */
    modelBytes(i, now, c = this.ctx(now)) {
        const r = this.rig[i];
        if (!r) return null;
        const g = r.g, out = r.buf;
        for (let k = 0; k < g.n; k++) this.paint(c, out, k * 3, r.gu[k], g.v?.[k] ?? 0.5, g.order?.[k] ?? k / Math.max(1, g.n - 1), k + i * 7919);
        return out;
    }

    /** the matrix: a spectrum of what the DJ does, one bar a column, coloured and moving like the models */
    render(buf, w, h, now) {
        if (!(w > 0 && h > 0) || buf.length < w * h * 3) return;
        buf.fill(0);
        if (this.stage === 'idle') return;
        const c = this.ctx(now), px = new Uint8Array(3), fade = c.fade;
        c.fade = 1;   // (the bars fade below, after their colour is made full)
        if (!this.peaks || this.peaks.length !== w) this.peaks = new Float32Array(w);
        for (let x = 0; x < w; x++) {
            const u = w > 1 ? x / (w - 1) : 0.5;
            let lvl;
            if (c.black) lvl = 0.12 * c.rise;
            else {
                this.px(c, u, 0.5, u, x);
                lvl = c.b * (0.55 + 0.45 * hash(x, Math.floor(c.beat * 2))) * c.bright;
                if (c.sweep >= 0) lvl = Math.max(lvl, 1 - Math.abs(u - c.sweep) / 0.12);
            }
            lvl = Math.max(lvl, c.flash);
            const top = Math.round(clamp01(lvl) * h);
            this.peaks[x] = Math.max(top, (this.peaks[x] || 0) - 0.35);
            for (let y = 0; y < h; y++) {
                const fromBottom = h - 1 - y, o3 = (y * w + x) * 3;
                if (fromBottom < top) {
                    this.paint(c, px, 0, u, fromBottom / Math.max(1, h - 1), u, x);
                    const k = 0.45 + 0.55 * (fromBottom + 1) / Math.max(1, top);
                    const mx = Math.max(px[0], px[1], px[2], 1), boost = (c.black ? 1 : Math.min(3, 255 / mx)) * fade;   // bars at full colour
                    buf[o3] = Math.min(255, px[0] * boost * k); buf[o3 + 1] = Math.min(255, px[1] * boost * k); buf[o3 + 2] = Math.min(255, px[2] * boost * k);
                } else if (fromBottom === Math.floor(this.peaks[x]) && this.peaks[x] >= 1 && !c.black) {
                    buf[o3] = 160 * fade; buf[o3 + 1] = 160 * fade; buf[o3 + 2] = 160 * fade;   // the falling peak
                }
            }
        }
        c.fade = fade;
    }

    message() {
        const W = words();
        if (this.stage === 'playing' && this.dj) return W.onDecks.replace('{name}', this.dj.name);
        if (this.stage === 'applause') return W.applause.replace('{name}', this.last || 'the DJ');
        return W.idle;
    }

    status() {
        const s = this.s, d = this.deck, dj = this.dj;
        const r2 = (x) => Math.round(x * 100) / 100;
        return {
            stage: this.stage,
            dj: dj ? { id: dj.id, name: dj.name, way: dj.way } : null,
            until: dj ? dj.until : 0, endAt: this.stage === 'applause' ? this.endAt : 0, last: this.last,
            queue: this.queue.map((q) => ({ id: q.id, name: q.name })),
            turnSecs: s.turnSecs, applauseSecs: s.applauseSecs, queueMax: s.queueMax,
            pads: s.pads.map((k) => [k, ...themePad(k)]), cols: this.cols(),
            pad: d.pad, col: d.col, int: r2(d.int), bpm: d.bpm, anchor: d.anchor, dropAt: d.dropAt || 0,
            strobe: s.strobe, maxFlash: s.maxFlash, tapTempo: s.tapTempo,
            ways: { tilt: s.wayTilt, shake: s.wayShake, body: s.wayBody && !!s.sensorUrl },
            sensor: sensor.state(), words: words(), matrix: !!this.mat, models: this.rig.length,
        };
    }
}
