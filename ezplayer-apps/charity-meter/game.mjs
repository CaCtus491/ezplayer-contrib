// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Charity Meter: a goal meter on the lights for a collection the show's host runs (a donation box at the gate, a
 * collection for a local cause). The app handles NO money: no payments, no payment links, no card fields. The host types
 * the amounts given so far on the settings page (➕ buttons that write the private document "raised": { total, prev,
 * add, n }); the app reads it twice a second (multi.mjs: live, onLive).
 *
 * On the lights the meter fills smoothly: a thermometer, a tree filling with lights, a row of hearts or stars or a bar
 * on the optional matrix, and a progress bar left to right across the house's real models the host picks. At every new
 * entry of the host, and at the milestones (25 / 50 / 75 %), a celebration and the amount scrolling; at 100 % a big
 * party and "Thank you!". Between celebrations the meter shows for N seconds every M minutes (or all the time), so the
 * show plays meanwhile: the models and the matrix are only leased while the meter shows (multi.mjs).
 *
 * The phones see the cause, the goal, the progress and where to give (plain text, never a link), and have a
 * "💖 I gave!" cheer button: a short sparkle on the lights, rate limited per phone. Visitors enter no amount and
 * nothing about them is kept (only, in memory, when each phone last cheered, for the rate limit).
 *   📱 shaking the phone (an option) is the same cheer; 🧍 the body sensor (an option): a step towards the lights is a
 *   cheer too, the gesture of walking up to the lights or the box, with no phone at all.
 *
 * No player API here: app.mjs reads where the models' pixels are and multi.mjs sends the frames.
 * Game: handle(client, data, now) for the phones, step(now), render(buf, w, h, now) for the matrix, modelBytes(i, now)
 * for model i of the rig, status(now), onLive(doc, now) for the host's document.
 */

import { sensor, SENSOR_DEFAULTS, cleanSensor } from './sensor.mjs';
import { Text, Fx, FX_NAMES, plain } from './lights.mjs';
import { THEME } from './theme.mjs';

export const minSize = { w: 8, h: 6 };
export const LOOKS = ['thermo', 'tree', 'hearts', 'stars', 'bar'];
const SHOWS = ['both', 'amount', 'percent'];
const MILESTONES = [25, 50, 75];
const MAX_TOTAL = 1e9;
const CHEER_GAP = 1500;     // the least time between two new sparkles on the lights (more cheers in between add to it)
const CHEER_MS = 2500;      // a sparkle lasts this long
const CHEER_SHOW_MS = 6000; // a cheer while the meter is off shows it this long
const AFTER_MS = 8000;      // the meter stays at least this long after a celebration
const BODY_GAP = 5000;      // the least time between two cheers of the body sensor

const hex6 = (v) => (typeof v === 'string' && /^#?[0-9a-fA-F]{6}$/.test(v.trim()) ? v.trim().replace('#', '').toLowerCase() : null);
const str = (v, d, max = 80) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : d);
const PALETTE = ['ff2a2a', '10e040', 'ffffff', 'ffd23f'];
const themePal = () => { const p = Array.isArray(THEME.palette) ? THEME.palette.map(hex6).filter(Boolean) : []; return p.length >= 2 ? p.slice(0, 8) : PALETTE; };
const fxOf = (v, d) => (typeof v === 'string' && FX_NAMES[v] ? v : d);

/** the season's words and defaults (Christmas when the theme is empty) */
export const words = () => ({
    name: str(THEME.name, 'Charity Meter'), emoji: str(THEME.emoji, '💝', 8), cause: str(THEME.cause, 'Our Christmas appeal'),
    thanks: str(THEME.thanks, 'Thank you!'), goalReached: str(THEME.goalReached, 'Goal reached!'), ofGoal: str(THEME.ofGoal, 'of the goal'),
    raisedFor: str(THEME.raisedFor, 'raised for'), now: str(THEME.now, 'Now'), greeting: str(THEME.greeting, 'Merry Christmas!'),
    cheer: str(THEME.cheer, '💖 I gave!', 30),
});

const DEFAULTS = {
    ...SENSOR_DEFAULTS, target: '', fps: 25, brightness: 100, props: '',
    cause: '', goal: 1000, currency: '€', curPos: 'before', show: 'both', where: '', quick: '5, 10, 20, 50, 100',
    look: 'tree', fill: 'ff2a4a', empty: '2a6b3a', text: 'ffd23f', thanks: '',
    milestones: ['25', '50', '75'], entries: true, party: true, celebSecs: 8, partySecs: 30,
    everyMins: 5, showSecs: 30, cheers: true, cheerWait: 30, cheerShows: true, wayShake: true, wayBody: true,
};
const n = (v, lo, hi, d, round = true) => (typeof v === 'number' && Number.isFinite(v) ? (round ? Math.round(Math.min(hi, Math.max(lo, v))) : Math.min(hi, Math.max(lo, v))) : d);
/** a text of the host's for the phones and the lights: one line, no control characters, never a link (an address is
 *  taken out), cut by whole characters (an emoji is never split) with no space left at its ends */
export const cleanText = (v, max) => [...(typeof v === 'string' ? v.slice(0, max * 4) : '').replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\b(?:[a-z][a-z0-9+.-]*:\/\/|www\.)\S*/gi, '').replace(/\s+/g, ' ').trim()].slice(0, max).join('').trim();

/** the settings, cleaned: never throws, a hostile value gives the default, cleaning twice gives the same */
export function cleanSettings(raw) {
    const s = { ...DEFAULTS, milestones: [...DEFAULTS.milestones] };
    s.look = LOOKS.includes(THEME.look) ? THEME.look : DEFAULTS.look;
    s.fill = hex6(THEME.fill) ?? DEFAULTS.fill; s.empty = hex6(THEME.empty) ?? DEFAULTS.empty; s.text = hex6(THEME.text) ?? DEFAULTS.text;
    s.currency = cleanText(THEME.currency, 4) || DEFAULTS.currency;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim().slice(0, 200);
    if (typeof raw.props === 'string') s.props = raw.props.slice(0, 6000);
    s.fps = n(raw.fps, 5, 30, s.fps);
    s.brightness = n(raw.brightness, 10, 100, s.brightness);
    if (typeof raw.cause === 'string') s.cause = cleanText(raw.cause, 60);
    if (typeof raw.where === 'string') s.where = cleanText(raw.where, 120);
    if (typeof raw.thanks === 'string') s.thanks = cleanText(raw.thanks, 40);
    if (typeof raw.currency === 'string') s.currency = cleanText(raw.currency, 4);
    if (typeof raw.quick === 'string') s.quick = quickOf(raw.quick).join(', ');
    s.goal = n(raw.goal, 1, MAX_TOTAL, s.goal, false);
    s.goal = Math.round(s.goal * 100) / 100 || 1;
    if (raw.curPos === 'before' || raw.curPos === 'after') s.curPos = raw.curPos;
    if (SHOWS.includes(raw.show)) s.show = raw.show;
    if (LOOKS.includes(raw.look)) s.look = raw.look;
    for (const k of ['fill', 'empty', 'text']) { const h = hex6(raw[k]); if (h) s[k] = h; }
    if (Array.isArray(raw.milestones)) s.milestones = MILESTONES.map(String).filter((m) => raw.milestones.includes(m));
    for (const k of ['entries', 'party', 'cheers', 'cheerShows', 'wayShake', 'wayBody']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    s.celebSecs = n(raw.celebSecs, 4, 30, s.celebSecs);
    s.partySecs = n(raw.partySecs, 10, 120, s.partySecs);
    s.everyMins = n(raw.everyMins, 0, 120, s.everyMins);
    s.showSecs = n(raw.showSecs, 10, 300, s.showSecs);
    s.cheerWait = n(raw.cheerWait, 5, 600, s.cheerWait);
    cleanSensor(raw, s);
    return s;
}

/** the quick amounts of the settings page's buttons: up to 8 positive numbers */
export function quickOf(text) {
    const out = [];
    for (const p of String(text ?? '').split(/[,;\s]+/)) {
        const v = Number(p);
        if (Number.isFinite(v) && v > 0 && v <= MAX_TOTAL && !out.includes(Math.round(v * 100) / 100)) out.push(Math.round(v * 100) / 100);
        if (out.length >= 8) break;
    }
    return out;
}

// ---- money as text (the app only shows what the host typed) ----
/** an amount: whole numbers as they are (groups of 3 digits with a space from 10 000), else 2 decimals */
export function fmtAmount(v) {
    const x = Math.round((Number.isFinite(v) ? v : 0) * 100) / 100;
    if (Number.isInteger(x)) { const t = String(Math.abs(x)); return (x < 0 ? '-' : '') + (Math.abs(x) >= 10000 ? t.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : t); }
    return x.toFixed(2);
}
// on the lights only plain letters can be drawn: the usual symbols become their codes
const CUR_LIGHTS = { '€': 'EUR', '£': 'GBP', '¥': 'JPY', '₹': 'INR', '₩': 'KRW', '₽': 'RUB', '₺': 'TRY', '₴': 'UAH', '₪': 'ILS', '₦': 'NGN', '₱': 'PHP', '฿': 'THB', '¢': 'c', '₫': 'VND', 'zł': 'PLN' };
export function curFor(cur, lights) {
    if (!lights) return cur;
    if (CUR_LIGHTS[cur]) return CUR_LIGHTS[cur];
    return [...cur].map((ch) => CUR_LIGHTS[ch] ?? ch).join('').replace(/[^\x20-\x7e]/g, '');
}
export function money(v, s, lights = false) {
    const c = curFor(s.currency, lights), a = fmtAmount(v);
    if (!c) return a;
    if (s.curPos === 'after') return a + ' ' + c;
    return /^[A-Za-z]{2,}$/.test(c) || /[A-Za-z]$/.test(c) ? c + ' ' + a : c + a;
}

const frac = (x) => x - Math.floor(x);
const clamp01 = (v) => Math.max(0, Math.min(1, v));
/** a repeatable random number 0..1 for two integers */
function hash(a, b) {
    let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
}
const rgb = (h) => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
const RAINBOW = ['ff0000', 'ff8000', 'ffff00', '00ff00', '00ffff', '0000ff', 'ff00ff'].map(rgb);
const CHEER_COLS = ['ff4fd8', 'ffffff', 'ff2a4a', 'ffd0f0'].map(rgb);

// ---- small pictures for the matrix ----
// digits and % in a 3 x 5 font (scaled up by whole pixels)
const F3 = { 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001',
    5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111', '%': '101001010100101', k: '100101110101101' };
// a heart and a star, 7 x 7
const ICONS = {
    hearts: ['0110110', '1111111', '1111111', '1111111', '0111110', '0011100', '0001000'],
    stars: ['0001000', '0001000', '1111111', '0111110', '0011100', '0110110', '1100011'],
};

export class Game {
    static startTypes = ['cheer'];   // refused (with the reason) while the app is not set up (multi.mjs)

    constructor(s) {
        this.s = s;
        this.statusMs = 300;
        this.live = 'raised';      // the host's document, written by the settings page's ➕ buttons (read by multi.mjs, onLive)
        this.liveN = null;         // the last document seen (null: not read yet)
        this.total = 0;            // what the host says was given so far
        this.passed = new Set();   // the milestones already celebrated (25, 50, 75, 100)
        this.goalSeen = s.goal;
        this.usesBy = {};          // cheers, for the statistics (multi.mjs sends it)
        this.rig = [];             // the models: { g, gu (across the whole rig), buf }
        this.mat = null;           // the optional matrix (a grid geom), drawn by render()
        this.byPhone = new Map();  // phone -> when it last cheered (in memory only, for the rate limit)
        this.cheers = 0;           // cheers tonight (a count, nothing about who)
        this.anims = new Map();    // texts and effects for the matrix, by size and words
        this.disp = 0;             // the meter as drawn (0..1), moving smoothly to the real one
        this.lastStep = null;
        this.stage = 'idle';       // idle | showing | celebrating
        this.showStart = 0; this.showUntil = 0; this.nextShow = null; this.showKind = 'timer';
        this.cel = null; this.celQ = [];   // the celebration on now, and those waiting: { kind: entry | milestone | goal, add, pct, t0, until }
        this.celN = 0;
        this.cheerAt = -Infinity; this.cheerUntil = 0; this.cheerLevel = 0;
        this.body = null; this.bodyAt = -Infinity;
    }

    get phase() { return this.stage; }
    goal() { return Math.max(1, this.s.goal); }
    pct() { return this.total / this.goal() * 100; }
    fracNow() { return clamp01(this.total / this.goal()); }
    always() { return this.s.everyMins === 0; }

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

    // ---- the host's document: { total, prev, add, n } ----
    onLive(o, now) {
        const ok = o && typeof o === 'object' && !Array.isArray(o) && typeof o.total === 'number' && Number.isFinite(o.total);
        const total = ok ? Math.round(Math.min(MAX_TOTAL, Math.max(0, o.total)) * 100) / 100 : 0;
        const first = this.liveN === null;
        this.liveN = ok ? total : 'none';
        if (total === this.total && !first) return;
        const old = this.total, oldPct = this.pct();
        this.total = total;
        const pct = this.pct();
        if (first || total < old) {   // the first reading (a restart: nothing is celebrated again) or a correction downwards
            this.markPassed(pct);
            return;
        }
        // more was given: a milestone crossed is celebrated (the biggest), else the entry itself
        const marks = [...this.s.milestones.map(Number), 100].filter((m) => oldPct < m && pct >= m && !this.passed.has(m));
        this.markPassed(pct);
        const add = Math.round((total - old) * 100) / 100, goalHit = marks.includes(100), ms = marks.filter((m) => m < 100);
        if (goalHit && this.s.party) this.queue({ kind: 'goal', add, pct: 100 }, now);
        else if (ms.length || goalHit) this.queue({ kind: 'milestone', add, pct: goalHit ? 100 : Math.max(...ms) }, now);   // (no party: 100 % is a milestone)
        else if (this.s.entries) this.queue({ kind: 'entry', add, pct }, now);
    }
    markPassed(pct) {
        for (const m of [25, 50, 75, 100]) { if (pct >= m) this.passed.add(m); else this.passed.delete(m); }
        this.goalSeen = this.s.goal;
    }

    queue(c, now) {
        const last = this.celQ[this.celQ.length - 1];
        if (c.kind === 'entry' && last && last.kind === 'entry') { last.add = Math.round((last.add + c.add) * 100) / 100; last.pct = c.pct; return; }   // two entries in a row: one celebration
        if (this.celQ.length >= 6) this.celQ.shift();
        this.celQ.push({ ...c, id: ++this.celN });
        if (!this.cel) this.nextCel(now);
    }
    nextCel(now) {
        const c = this.celQ.shift();
        if (!c) { this.cel = null; return; }
        const s = this.s, textSecs = this.textSecs(this.celText(c, true));
        const secs = c.kind === 'goal' ? Math.max(s.partySecs, textSecs * 2 + 4) : c.kind === 'milestone' ? Math.max(s.celebSecs + 4, textSecs + 4) : Math.max(s.celebSecs, textSecs + 3);
        c.t0 = now; c.until = now + secs * 1000; c.textSecs = textSecs; c.from = this.disp;
        this.cel = c;
    }
    /** how long the words take to cross the matrix (a guess of 32 wide without one: only the length of a celebration) */
    textSecs(t) {
        const w = this.mat ? this.mat.w : 32, h = this.mat ? this.mat.h : 8;
        return this.text(w, h, t, this.s.text).seconds();
    }

    // ---- words ----
    causeName() { return this.s.cause || words().cause; }
    thanksText() { return this.s.thanks || words().thanks; }
    progress(lights) {
        const s = this.s, W = words(), p = Math.floor(this.pct()) + '%';
        if (s.show === 'percent') return `${p} ${W.ofGoal}`;
        if (s.show === 'amount') return `${money(this.total, s, lights)} of ${money(s.goal, s, lights)}`;
        return `${money(this.total, s, lights)} of ${money(s.goal, s, lights)} (${p})`;
    }
    infoText(lights = true) {
        const where = this.s.where ? '  *  ' + this.s.where : '';
        return `${this.causeName()}: ${this.progress(lights)}${where}`;
    }
    celText(c, lights = true) {
        const s = this.s, W = words(), amt = s.show !== 'percent', add = amt && c.add > 0 ? '+' + money(c.add, s, lights) + '! ' : '';
        if (c.kind === 'goal') return `${this.thanksText()} ${W.goalReached} ` + (amt ? `${money(this.total, s, lights)} ${W.raisedFor} ${this.causeName()}` : `100% ${W.ofGoal}: ${this.causeName()}`);
        if (c.kind === 'milestone') return `${add}${c.pct}% ${W.ofGoal}! ` + (amt ? `${money(this.total, s, lights)} ${W.raisedFor} ${this.causeName()}` : this.causeName());
        return `${add || this.thanksText() + ' '}${W.now} ${this.progress(lights)}`;
    }

    // ---- the phones ----
    handle(client, d, now) {
        if (!d || typeof d !== 'object' || d.type !== 'cheer' || typeof client !== 'string' || !client) return '';
        const s = this.s;
        if (!s.cheers) return 'Cheers are switched off tonight.';
        if (d.how === 'shake' && !s.wayShake) return '';
        const last = this.byPhone.get(client) ?? -Infinity, left = Math.ceil((last + s.cheerWait * 1000 - now) / 1000);
        if (left > 0 && now >= last) return `You can cheer again in ${left} s.`;
        this.byPhone.set(client, now);
        if (this.byPhone.size > 2000) for (const [k, v] of this.byPhone) if (now - v > s.cheerWait * 1000 || now < v) this.byPhone.delete(k);
        this.cheer(now);
        return '';
    }

    /** a cheer: a short sparkle on the lights (more cheers close together make it bigger, never more often) */
    cheer(now) {
        this.cheers++;
        this.usesBy.cheer = (this.usesBy.cheer ?? 0) + 1;
        if (now - this.cheerAt < CHEER_GAP && now >= this.cheerAt) { this.cheerLevel = Math.min(1, this.cheerLevel + 0.15); this.cheerUntil = Math.max(this.cheerUntil, now + CHEER_MS * 0.6); }
        else { this.cheerAt = now; this.cheerUntil = now + CHEER_MS; this.cheerLevel = 0.6; }
        if (this.stage === 'idle' && this.s.cheerShows) this.show(now, CHEER_SHOW_MS, 'cheer');
        else if (this.stage !== 'idle') this.showUntil = Math.max(this.showUntil, Math.min(now + CHEER_SHOW_MS, this.cheerUntil + 1000));
    }

    show(now, ms, kind) {
        if (this.stage === 'idle') this.showKind = kind;
        this.showUntil = Math.max(this.showUntil, now + ms);
    }

    step(now) {
        const s = this.s;
        if (this.lastStep === null || now < this.lastStep) this.lastStep = now;
        const dt = Math.min(0.25, (now - this.lastStep) / 1000);
        this.lastStep = now;
        if (this.goalSeen !== s.goal) this.markPassed(this.pct());   // a new goal: nothing celebrated for it
        if (this.nextShow === null || now + s.everyMins * 60000 < this.nextShow) this.nextShow = now + 5000;
        if (now < this.showStart) { this.showStart = now; this.showUntil = Math.min(this.showUntil, now + s.showSecs * 1000); }   // a clock that went back
        if (this.cheerAt > now) { this.cheerAt = -Infinity; this.cheerUntil = 0; }

        // the celebrations, one after another
        if (this.cel && (now >= this.cel.until || now < this.cel.t0)) { this.cel = null; this.showUntil = Math.max(this.showUntil, now + AFTER_MS); this.nextCel(now); }
        if (!this.cel && this.celQ.length) this.nextCel(now);
        // the meter every few minutes (or all the time)
        if (!this.always() && this.stage === 'idle' && !this.cel && now >= this.nextShow) {
            this.show(now, s.showSecs * 1000, 'timer');
            this.nextShow = now + s.everyMins * 60000;
        }
        const was = this.stage;
        this.stage = this.cel ? 'celebrating' : this.always() || now < this.showUntil ? 'showing' : 'idle';
        if (was === 'idle' && this.stage !== 'idle') {   // the meter comes on: from empty it fills up (a celebration starts from before the gift)
            this.showStart = now;
            if (!this.cel) this.disp = 0;
            if (this.always() && !this.cel) this.showKind = 'timer';
        }
        if (this.stage === 'idle') { this.anims.clear(); this.showKind = 'timer'; }
        // a celebration or a cheer just showed the meter: the next showing waits its minutes from now
        else if (!this.always() && (this.cel || this.showKind !== 'timer')) this.nextShow = Math.max(this.nextShow, now + s.everyMins * 60000);

        // the meter moves smoothly to where it is (up and down)
        const want = this.fracNow(), d = want - this.disp;
        if (Math.abs(d) < 0.001) this.disp = want;
        else this.disp += Math.sign(d) * Math.min(Math.abs(d), Math.max(0.12 * dt, Math.abs(d) * (1 - Math.exp(-dt * 1.6))));

        // 🧍 the body sensor: a step towards the lights is a cheer
        sensor.configure(s);
        const useBody = s.cheers && s.wayBody && !!s.sensorUrl;
        sensor.tick(now, !(useBody && this.stage !== 'idle'));
        if (useBody) this.useBody(now);
    }

    useBody(now) {
        const p = sensor.player(0, 1);
        if (!p) { this.body = null; return; }
        if (!this.body || now - this.body.at > 1500 || now < this.body.at) { this.body = { w: p.w, at: now }; return; }
        if (this.body.w - p.w > 0.15 && now - this.bodyAt > BODY_GAP) { this.bodyAt = now; this.body = null; this.cheer(now); return; }
        if (p.w > this.body.w) this.body = { w: p.w, at: now };   // stepping back: measured from the farthest point
    }

    // ---- the drawing ----
    cols() { const s = this.s; return { fill: rgb(s.fill), empty: rgb(s.empty), text: rgb(s.text), pal: themePal().map(rgb) }; }

    /** what every pixel needs to know this frame */
    ctx(now) {
        const c = { t: now / 1000, disp: this.disp, ...this.cols() };
        const cel = this.cel;
        c.kind = cel ? cel.kind : '';
        c.ct = cel ? Math.max(0, (now - cel.t0) / 1000) : 0;
        c.cfrom = cel ? cel.from : 0;
        // the cheer's sparkle, fading out at its end
        c.cheer = now >= this.cheerAt && now < this.cheerUntil ? this.cheerLevel * clamp01((this.cheerUntil - now) / 800) : 0;
        c.ct0 = Math.floor((now - (Number.isFinite(this.cheerAt) ? this.cheerAt : 0)) / 1000 * 4);
        // a soft start and end of a showing (the models go back to the show without a jump)
        const fin = this.stage === 'showing' && !this.always() ? clamp01((this.showUntil - now) / 600) : 1;
        c.fade = Math.min(fin, clamp01((now - this.showStart) / 400 + 0.05));
        return c;
    }

    /** a twinkle at pixel i: 0..1 (and its colour index in k) */
    twinkle(i, t, rate, level, c) {
        const ph = t * rate + hash(i, 7) * 4, cell = Math.floor(ph), f = ph - cell;
        if (hash(i, cell) >= level) return 0;
        c.k = hash(i, cell + 99);
        return (1 - f) * (1 - f);
    }

    /**
     * the colour of one place of the meter into out at o: u = how far along the meter (0 = start), lit = is this place
     * filled, edge = how close to the filling's front (1 at it), i = the pixel's number (for twinkles), part = 0..1
     * how much of the place is filled (its front pixel)
     */
    meterPx(c, out, o, lit, edge, i, u, part = 1) {
        let r, g, b;
        const F = c.fill, E = c.empty;
        if (c.kind === 'goal') {   // the big party: the meter flows with the rainbow and breathes softly
            const R = RAINBOW, p = frac(u * 0.8 - c.t * 0.3) * R.length, k = Math.floor(p) % R.length, k2 = (k + 1) % R.length, x = p - Math.floor(p);
            const br = 0.65 + 0.35 * Math.sin(c.t * Math.PI);
            r = (R[k][0] + (R[k2][0] - R[k][0]) * x) * br; g = (R[k][1] + (R[k2][1] - R[k][1]) * x) * br; b = (R[k][2] + (R[k2][2] - R[k][2]) * x) * br;
        } else {
            const sh = 0.78 + 0.22 * Math.sin(c.t * 2.4 - u * 11);
            const k = lit ? part * sh : 0, e = 0.12 * (1 - (lit ? part : 0));
            r = F[0] * k + E[0] * e; g = F[1] * k + E[1] * e; b = F[2] * k + E[2] * e;
            if (lit && edge > 0) { const w = 0.45 * edge * part; r += (255 - r) * w; g += (255 - g) * w; b += (255 - b) * w; }   // the bright front
            if (c.kind === 'entry' && c.ct < 1.6 && lit) {   // the new gift runs up the meter from the start to the front
                const pos = c.ct / 1.4 * Math.max(0.05, c.disp), wv = Math.max(0, 1 - Math.abs(u - pos) / 0.08);
                r += (255 - r) * wv; g += (255 - g) * wv; b += (255 - b) * wv;
            }
            if (c.kind === 'milestone') {   // a band of colours sweeping along, over and over
                const pos = frac(c.ct / 1.5), wv = Math.max(0, 1 - Math.abs(u - pos) / 0.1);
                if (wv > 0) { const P = c.pal[Math.floor(c.ct / 1.5) % c.pal.length]; r += (P[0] - r) * wv; g += (P[1] - g) * wv; b += (P[2] - b) * wv; }
            }
        }
        // sparkles: the celebrations' confetti and the cheers
        const lvl = c.kind === 'goal' ? 0.45 : c.kind === 'milestone' ? 0.3 : c.kind === 'entry' && lit ? 0.18 : 0;
        if (lvl > 0) {
            const tw = this.twinkle(i, c.t, 3, lvl, c);
            if (tw > 0) { const P = c.pal[Math.floor(c.k * c.pal.length) % c.pal.length]; r = Math.max(r, P[0] * tw); g = Math.max(g, P[1] * tw); b = Math.max(b, P[2] * tw); }
        }
        if (c.cheer > 0) {
            const tw = this.twinkle(i + 5003, c.t, 4, 0.12 + 0.3 * c.cheer, c);
            if (tw > 0) { const P = CHEER_COLS[Math.floor(c.k * CHEER_COLS.length) % CHEER_COLS.length], k = tw * Math.min(1, c.cheer * 1.6); r = Math.max(r, P[0] * k); g = Math.max(g, P[1] * k); b = Math.max(b, P[2] * k); }
        }
        const fd = c.fade;
        out[o] = Math.max(0, Math.min(255, r * fd)); out[o + 1] = Math.max(0, Math.min(255, g * fd)); out[o + 2] = Math.max(0, Math.min(255, b * fd));
    }

    /** the bytes for model i of the rig now (RGB per pixel): the meter fills left to right across all the models */
    modelBytes(i, now, c = this.ctx(now)) {
        const r = this.rig[i];
        if (!r) return null;
        const g = r.g, out = r.buf, f = c.disp;
        for (let k = 0; k < g.n; k++) {
            const u = r.gu[k], lit = f > 0 && u <= f, edge = lit ? Math.max(0, 1 - (f - u) / 0.04) : 0;
            this.meterPx(c, out, k * 3, lit, edge, k + i * 7919, u);
            if (!lit && c.kind !== 'goal' && MILESTONES.some((m) => Math.abs(u - m / 100) < 0.006)) {   // the milestones marked, faintly
                const T = c.text; out[k * 3] = T[0] * 0.3 * c.fade; out[k * 3 + 1] = T[1] * 0.3 * c.fade; out[k * 3 + 2] = T[2] * 0.3 * c.fade;
            }
        }
        return out;
    }

    // ---- the matrix ----
    text(w, h, t, col) {
        const key = `t|${w}x${h}|${col}|${t}`;
        let a = this.anims.get(key);
        if (!a) { if (this.anims.size > 24) this.anims.clear(); a = new Text(w, h, plain(t) || ' ', rgb(col)); this.anims.set(key, a); }
        return a;
    }
    fx(w, h, key, id) {
        const k = `f|${w}x${h}|${key}|${id}`;
        let a = this.anims.get(k);
        if (!a) { if (this.anims.size > 24) this.anims.clear(); a = new Fx(w, h, key, this.cols().pal); this.anims.set(k, a); }
        return a;
    }

    render(buf, w, h, now) {
        if (!(w > 0 && h > 0) || buf.length < w * h * 3) return;
        buf.fill(0, 0, w * h * 3);
        if (this.stage === 'idle') return;
        const c = this.ctx(now), cel = this.cel, s = this.s;
        if (cel && (cel.kind !== 'goal' ? c.ct < cel.textSecs : (now - cel.t0) < (cel.until - cel.t0) - 4000)) {
            // a celebration's words cross the whole matrix over the party (or over the meter, dimmed, for an entry)
            if (cel.kind === 'entry') { this.drawMeter(buf, w, h, 0, 0, w, h, c); dim(buf, w * h * 3, 0.35); }
            else {
                const fxKey = cel.kind === 'goal' ? fxOf(THEME.goalFx, 'fireworks') : fxOf(THEME.milestoneFx, 'bursts');
                buf.set(this.fx(w, h, fxKey, cel.id).frame(c.ct).subarray(0, w * h * 3));
                dim(buf, w * h * 3, 0.6 * c.fade);
            }
            const tx = this.text(w, h, this.celText(cel, true), s.text).frame(c.ct);
            over(buf, tx, w * h * 3);
            return;
        }
        // the meter, with the words under it when the matrix is tall enough, else now and then over it
        const lh = h >= 48 ? 16 : h >= 24 ? 8 : 0, ah = lh ? h - lh - 1 : h;
        this.drawMeter(buf, w, h, 0, 0, w, ah, c);
        const info = this.infoText(true);
        if (lh) {
            const tx = this.text(w, lh, info, s.text).frame((now - this.showStart) / 1000);
            const o = w * (ah + 1) * 3;
            for (let k = 0; k < w * lh * 3; k++) buf[o + k] = tx[k] * c.fade;
            return;
        }
        if (cel || this.showKind === 'cheer') return;
        const tx = this.text(w, h, info, s.text), secs = tx.seconds();
        const cyc = ((now - this.showStart) / 1000) % Math.max(60, secs + 20);   // the words once at the start, then every minute
        if (cyc >= 2.5 && cyc < 2.5 + secs) { dim(buf, w * h * 3, 0.25); over(buf, tx.frame(cyc - 2.5), w * h * 3, c.fade); }
    }

    /** the meter in the box (x0, y0, bw, bh) of the matrix, in the look of the settings */
    drawMeter(buf, w, h, x0, y0, bw, bh, c) {
        if (bw < 1 || bh < 1) return;
        const s = this.s, f = c.disp;
        const put = (x, y, lit, edge, u, part = 1) => {
            if (x < 0 || y < 0 || x >= w || y >= h) return;
            this.meterPx(c, buf, (y * w + x) * 3, lit, edge, y * w + x, u, part);
        };
        // the number next to the meter (percent, or the amount) when there is room
        const num = s.show === 'amount' ? shortAmount(this.total) : Math.floor(this.pct()) + '%';
        let mw = bw;
        if (s.look !== 'bar' && bw >= bh * 1.5 && bh >= 5) {
            const room = Math.min(Math.floor(bw / 2), bw - Math.max(5, Math.round(bh * (s.look === 'thermo' ? 0.7 : 1))) - 1);   // the meter keeps at least half
            const fit = fitDigits(num, room, bh);
            if (fit) { mw = bw - fit.tw - 2; drawDigits(buf, w, h, num, x0 + mw + 1 + Math.floor((bw - mw - 1 - fit.tw) / 2), y0 + Math.floor((bh - fit.th) / 2), fit.k, c.text, c.fade); }
        }
        const look = s.look;
        if (look === 'bar') {
            const nh = bh >= 13 ? 5 * Math.max(1, Math.floor((bh - 5) / 10)) : 0;   // the number above the bar on a tall matrix
            const barH = Math.max(1, Math.min(bh - nh - (nh ? 1 : 0), Math.max(3, Math.round(bh * 0.4)))), by = y0 + nh + (nh ? 1 : 0) + Math.floor((bh - nh - (nh ? 1 : 0) - barH) / 2);
            if (nh) { const fit = fitDigits(num, bw, nh); if (fit) drawDigits(buf, w, h, num, x0 + Math.floor((bw - fit.tw) / 2), y0 + Math.floor((nh - fit.th) / 2), fit.k, c.text, c.fade); }
            const fx = f * bw;
            for (let x = 0; x < bw; x++) {
                const part = clamp01(fx - x), lit = part > 0, edge = lit ? Math.max(0, 1 - (fx - x - 1) / 2) : 0;
                for (let y = by; y < by + barH; y++) put(x0 + x, y, lit, edge, (x + 0.5) / bw, part);
            }
            return;
        }
        if (look === 'hearts' || look === 'stars') return this.drawIcons(buf, w, h, x0, y0, mw, bh, c, ICONS[look], put);
        if (look === 'tree') return this.drawTree(buf, w, h, x0, y0, mw, bh, c, put);
        this.drawThermo(x0, y0, mw, bh, c, put, buf, w, h);
    }

    drawThermo(x0, y0, bw, bh, c, put, buf, w, h) {
        const f = c.disp, r = Math.max(1, Math.min(Math.floor((bw - 1) / 2), Math.floor(bh / 5))), cx = x0 + Math.floor((bw - 1) / 2);
        const cy = y0 + bh - 1 - r, tw = Math.max(1, Math.min(bw, r <= 1 ? 1 : 2 * Math.floor(r / 2) + 1)), top = y0, tubeH = Math.max(1, cy - top);
        const level = f * tubeH;   // filled rows of the tube from the bulb's centre up
        for (let y = top; y <= cy + r; y++) {
            for (let x = cx - r; x <= cx + r; x++) {
                const inBulb = (x - cx) ** 2 + (y - cy) ** 2 <= r * r + r * 0.6, inTube = Math.abs(x - cx) <= (tw - 1) / 2 && y <= cy;
                if (!inBulb && !inTube) continue;
                if (inBulb && y >= cy) { put(x, y, f > 0, 0, 0, f > 0 ? 1 : 0); continue; }
                const k = cy - y, part = clamp01(level - k), lit = part > 0, edge = lit ? Math.max(0, 1 - (level - k - 1) / 2) : 0;
                put(x, y, lit, edge, (cy - y) / tubeH, part);
            }
        }
        if (bw >= tw + 4) for (const m of MILESTONES) {   // the milestones marked beside the tube
            const y = Math.round(cy - m / 100 * tubeH), x = cx + Math.floor(tw / 2) + 2;
            if (y > top && y < cy && x < x0 + bw && x < w && y < h) { const o = (y * w + x) * 3, T = c.text, k = (f * 100 >= m ? 0.8 : 0.3) * c.fade; buf[o] = T[0] * k; buf[o + 1] = T[1] * k; buf[o + 2] = T[2] * k; }
        }
    }

    drawTree(buf, w, h, x0, y0, bw, bh, c, put) {
        const f = c.disp, trunk = bh >= 10 ? Math.max(1, Math.round(bh / 10)) : 0, starH = bh >= 8 ? 1 : 0;
        const th = Math.max(1, bh - trunk - starH), cx = (bw - 1) / 2, half = (bw - 1) / 2;
        const level = f * th;   // filled rows from the bottom of the tree
        for (let row = 0; row < th; row++) {
            const y = y0 + starH + row, k = th - 1 - row, hw = half * (row + 1) / th;
            const part = clamp01(level - k), lit = part > 0, edge = lit ? Math.max(0, 1 - (level - k - 1) / 2) : 0;
            for (let x = 0; x < bw; x++) {
                if (Math.abs(x - cx) > hw + 0.5) continue;
                const px = x0 + x;
                if (lit && c.kind !== 'goal' && hash(px * 31 + y, 3) < 0.28 && px >= 0 && px < w && y >= 0 && y < h) {   // the lights on the filled part
                    const P = c.pal[Math.floor(hash(px, y) * c.pal.length) % c.pal.length], tw = 0.55 + 0.45 * Math.sin(c.t * 3 + hash(px, y * 7) * 6.28);
                    const o = (y * w + px) * 3, k2 = tw * part * c.fade; buf[o] = P[0] * k2; buf[o + 1] = P[1] * k2; buf[o + 2] = P[2] * k2;
                    continue;
                }
                put(px, y, lit, edge, (k + 0.5) / th, part);
            }
        }
        const T = c.text;
        if (starH) {   // the star on top: dim until the goal, then shining
            const x = x0 + Math.round(cx), o = (y0 * w + x) * 3, k = (f >= 1 ? 0.7 + 0.3 * Math.sin(c.t * 4) : 0.25) * c.fade;
            if (x >= 0 && x < w && y0 >= 0 && y0 < h) { buf[o] = T[0] * k; buf[o + 1] = T[1] * k; buf[o + 2] = T[2] * k; }
        }
        for (let t = 0; t < trunk; t++) {   // the trunk, brown
            const y = y0 + starH + th + t, tw = Math.max(1, Math.round(bw / 8));
            for (let x = Math.round(cx - (tw - 1) / 2); x < Math.round(cx - (tw - 1) / 2) + tw; x++) {
                const px = x0 + x;
                if (px >= 0 && px < w && y >= 0 && y < h) { const o = (y * w + px) * 3; buf[o] = 110 * c.fade; buf[o + 1] = 60 * c.fade; buf[o + 2] = 20 * c.fade; }
            }
        }
    }

    drawIcons(buf, w, h, x0, y0, bw, bh, c, icon, put) {
        // as many icons as fit at a size of at least 5 pixels (up to 10), on one row or two
        let best = null;
        for (const rows of [1, 2]) {
            for (let K = 10; K >= 3; K--) {
                const per = Math.ceil(K / rows), sz = Math.min(Math.floor((bw - (per - 1)) / per), Math.floor((bh - (rows - 1)) / rows));
                if (sz >= 5 && (!best || sz * K > best.sz * best.K * 1.2)) best = { K, rows, per, sz };
                if (sz >= 5) break;
            }
        }
        if (!best) {   // a tiny matrix: up to 5 small ones
            const K = Math.max(1, Math.min(5, Math.floor((bw + 1) / 3)));
            best = { K, rows: 1, per: K, sz: Math.max(1, Math.min(bh, Math.floor((bw - (K - 1)) / K))) };
        }
        const { K, rows, per, sz } = best, f = c.disp;
        const gw = per * sz + (per - 1), gh = rows * sz + (rows - 1), ox = x0 + Math.floor((bw - gw) / 2), oy = y0 + Math.floor((bh - gh) / 2);
        for (let n = 0; n < K; n++) {
            const ix = ox + (n % per) * (sz + 1), iy = oy + Math.floor(n / per) * (sz + 1), part = clamp01(f * K - n);   // each icon fills from its bottom
            for (let y = 0; y < sz; y++) {
                const ry = Math.min(6, Math.floor(y * 7 / sz)), up = (sz - y - 0.5) / sz, lit = part > 0 && up <= part, edge = lit ? Math.max(0, 1 - (part - up) * sz / 2) : 0;
                for (let x = 0; x < sz; x++) if (icon[ry][Math.min(6, Math.floor(x * 7 / sz))] === '1') put(ix + x, iy + y, lit, edge, (n + up) / K);
            }
        }
    }

    message() {
        const W = words(), cel = this.cel;
        if (cel && cel.kind === 'goal') return `🎉 ${this.thanksText()} ${W.goalReached}`;
        if (cel && cel.kind === 'milestone') return `🎉 ${cel.pct}% ${W.ofGoal}!`;
        if (cel) return `✨ ${this.thanksText()}`;
        return this.pct() >= 100 ? `${W.emoji} ${W.goalReached} ${this.thanksText()}` : '';
    }

    status() {
        const s = this.s, W = words(), amt = s.show !== 'percent', cel = this.cel;
        const r2 = (x) => Math.round(x * 100) / 100;
        return {
            stage: this.stage, cause: this.causeName(), where: s.where, show: s.show, look: s.look,
            currency: s.currency, curPos: s.curPos,
            total: amt ? r2(this.total) : null, goal: amt ? r2(s.goal) : null, pct: Math.floor(this.pct() * 10) / 10,
            totalText: amt ? money(this.total, s) : '', goalText: amt ? money(s.goal, s) : '',
            reached: this.pct() >= 100, thanks: this.thanksText(),
            cel: cel ? { kind: cel.kind, pct: cel.pct, until: cel.until, text: this.celText(cel, false) } : null,
            cols: { fill: s.fill, empty: s.empty, text: s.text },
            cheers: s.cheers, cheerWait: s.cheerWait, cheerCount: this.cheers,
            ways: { shake: s.cheers && s.wayShake, body: s.cheers && s.wayBody && !!s.sensorUrl },
            sensor: sensor.state(), words: W, matrix: !!this.mat, models: this.rig.length,
            showUntil: this.stage === 'showing' && !this.always() ? this.showUntil : 0, always: this.always(),
            quick: quickOf(s.quick),
        };
    }
}

// ---- helpers for the matrix ----
function dim(buf, n, k) { for (let i = 0; i < n; i++) buf[i] = buf[i] * k; }
/** the lit pixels of a frame over the picture (the rest darkened so the words read) */
function over(buf, fr, n, k = 1) {
    for (let i = 0; i < n; i += 3) {
        if (fr[i] || fr[i + 1] || fr[i + 2]) { buf[i] = fr[i] * k; buf[i + 1] = fr[i + 1] * k; buf[i + 2] = fr[i + 2] * k; }
        else { buf[i] >>= 1; buf[i + 1] >>= 1; buf[i + 2] >>= 1; }
    }
}
/** an amount in at most 4 characters of the 3 x 5 font: 950, 1250, 12k, 999k… */
export function shortAmount(v) {
    const x = Math.floor(Number.isFinite(v) ? Math.max(0, v) : 0);
    if (x < 10000) return String(x);
    if (x < 1e6) return Math.floor(x / 1000) + 'k';
    return Math.min(999, Math.floor(x / 1e6)) + 'kk';
}
const digitsW = (t) => [...t].filter((ch) => F3[ch]).length * 4 - 1;
/** the biggest whole scale that fits the digits in aw x ah: { k, tw, th } or null */
export function fitDigits(t, aw, ah) {
    const tw = digitsW(t);
    if (tw <= 0) return null;
    const k = Math.floor(Math.min(aw / tw, ah / 5));
    return k >= 1 ? { k, tw: tw * k, th: 5 * k } : null;
}
function drawDigits(buf, w, h, t, x, y, k, col, fade) {
    for (const ch of t) {
        const g = F3[ch];
        if (!g) continue;
        for (let r = 0; r < 5; r++) for (let cx = 0; cx < 3; cx++) {
            if (g[r * 3 + cx] !== '1') continue;
            for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) {
                const px = x + cx * k + dx, py = y + r * k + dy;
                if (px < 0 || py < 0 || px >= w || py >= h) continue;
                const o = (py * w + px) * 3; buf[o] = col[0] * fade; buf[o + 1] = col[1] * fade; buf[o + 2] = col[2] * fade;
            }
        }
        x += 4 * k;
    }
}
