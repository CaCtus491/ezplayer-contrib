// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Flying Reindeer, a one-button game for one player: a reindeer with a red nose flies across a matrix of the show,
 * gravity pulls it down and every tap on the phone makes it hop up. Chimneys rise from the bottom and icicles hang from
 * the top, with a gap to fly through; they scroll from right to left. One point per gap passed. Hitting one (or the
 * ground) costs a life; after a hit the reindeer floats again until the next tap. The best score of the day is kept.
 *
 * The world is measured in matrix heights (the play area is 1 high), so the game feels the same on any matrix; it is
 * drawn on a grid of square cells (about 10 rows on LEDs, more on a projector or a screen) as big as fits.
 * The physics runs in virtual time: step(now) advances it in fixed 10 ms steps; a tap is applied when it arrives.
 *
 * Ways to play (the phone sends `control` with `new`): 👆 tap (the default), 📱 flick (the phone feels a quick flick
 * or shake and sends the same `flap` as a tap) and 🧍 body, with the body sensor (sensor.mjs), in one of two ways
 * (`body`): `step`, a quick step towards the lights is a flap, or `height`, the reindeer's height follows how near the
 * person stands (near = high), with no gravity while someone is seen.
 */

import { cleanEnd } from './ending.mjs';
import { onScreen } from './lights.mjs';
import { painter, cleanName, num, hex, hexRgb } from './player.mjs';
import { sensor, SENSOR_DEFAULTS, cleanSensor } from './sensor.mjs';
import { THEME } from './theme.mjs';

export const minSize = { w: 12, h: 10 };
// g: gravity, flap: the speed up a tap gives, fall: the fastest fall (heights/s², heights/s); gap: the opening (part of
// the height) and margin: at least that many cells more than the reindeer; speed: scrolling (heights/s); every: room
// between two obstacles (heights); grow: how much faster per point, up to top
const LEVELS = {
    little: { g: 1.25, flap: 0.62, fall: 0.75, gap: 0.56, margin: 3.8, speed: 0.28, every: 0.9, grow: 0.01, top: 1.25 },
    normal: { g: 2.1, flap: 0.8, fall: 1.1, gap: 0.42, margin: 2.8, speed: 0.42, every: 0.85, grow: 0.02, top: 1.45 },
    hard: { g: 2.9, flap: 0.95, fall: 1.45, gap: 0.36, margin: 2.2, speed: 0.56, every: 0.72, grow: 0.025, top: 1.6 },
};
const DT = 10;                 // ms per physics step
const READY_MS = 30000;        // no first tap for this long: nobody is playing
const FLOAT_MS = 25000;        // after a hit, no tap for this long: the game ends
const SAFE_MS = 1500;          // after a hit, the reindeer cannot be hit again for this long
// the body sensor: a step is the person's distance to the radar getting at least STEP_M smaller within STEP_MS (the
// radar's distance is its steadiest reading; across is worked out from an angle and wobbles more far away); after a
// flap the next one needs REFRACT_MS. Height: near (the start of the play area) is the top, far the bottom; the reindeer
// moves there at most FOLLOW heights a second; nobody seen for LOST_MS and it sinks like with no taps.
const STEP_M = 0.2, STEP_MS = 450, REFRACT_MS = 350, MOVE_M = 0.15, FOLLOW = 1.6, LOST_MS = 600;
const FLICK_MS = 150;          // a flick: flaps closer together than this from the phone are one
const CTLS = ['tap', 'flick', 'body'];
const ctlOf = (d) => (d && typeof d.control === 'string' && CTLS.includes(d.control) ? d.control : 'tap');
const bodyOf = (d) => (d && d.body === 'height' ? 'height' : 'step');
const NO_SENSOR = 'The body sensor is not answering: play with a tap or a flick.';
const WHITE = [255, 255, 255], GOLD = [255, 200, 60];
// the season (theme.mjs; empty for Christmas): a colour from the theme (hex), or the Christmas one
const tc = (k, def) => (typeof THEME[k] === 'string' && /^[0-9a-f]{6}$/i.test(THEME[k]) ? hexRgb(THEME[k]) : def);
const TC = THEME.colors ?? {};
const DEFAULTS = { ...SENSOR_DEFAULTS, target: '', difficulty: 'normal', lives: 1, maxMinutes: 5, partySecs: 8, snow: true,
    colorDeer: TC.colorDeer ?? '9c5a28', colorNose: TC.colorNose ?? 'ff1e1e', colorChimney: TC.colorChimney ?? 'c0392b', colorIce: TC.colorIce ?? '9fe6ff' };
const ANTLER = tc('deco', [235, 190, 100]), HEAD = tc('head', null);
const CAP = THEME.cap === 'none' ? null : tc('cap', WHITE), TIP = tc('tip', WHITE), LIT = tc('lit', [255, 210, 63]);
const GROUND = THEME.ground === 'none' ? null : tc('ground', WHITE);
const BOTTOM = ['bricks', 'stripes', 'windows'].includes(THEME.bottomStyle) ? THEME.bottomStyle : 'bricks';
const BACK = typeof THEME.back === 'string' ? THEME.back : 'snow';
const TOP = ['antlers', 'ears', 'none'].includes(THEME.top) ? THEME.top : 'antlers';

// the reindeer, facing right: B body, H head, N nose, A antlers, L legs (a small one for a few rows, a bigger one for
// more; the small one gets its antlers drawn over the head when the cells have room). A theme pack: its own flyer.
const rowsOk = (r, w, h) => Array.isArray(r) && r.length === h && r.every((x) => typeof x === 'string' && x.length === w);
const SMALL = rowsOk(THEME.small, 4, 2) ? THEME.small : ['..HN', 'BBB.'];
const BIG = rowsOk(THEME.big, 6, 4) ? THEME.big : ['....A.', '....HN', 'BBBBH.', 'L..L..'];
const cellsOf = (rows) => { const out = []; rows.forEach((r, y) => [...r].forEach((c, x) => { if (c !== '.') out.push([x, y, c]); })); return out; };
const SPRITES = { small: { w: 4, h: 2, cells: cellsOf(SMALL) }, big: { w: 6, h: 4, cells: cellsOf(BIG) } };
const EYE_SMALL = THEME.eyeSmall === null ? null : THEME.eyeSmall ?? [2, 0], EYE_BIG = THEME.eyeBig === null ? null : THEME.eyeBig ?? [4, 1];
const CONFETTI = [[255, 80, 80], [255, 210, 60], [80, 200, 255], [255, 90, 220], [120, 230, 120]];

// the local date (not UTC, which turns the day in the evening in the Americas)
const day = (now) => { const d = new Date(now); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

function cleanGame(raw) {
    const s = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim();
    if (typeof raw.difficulty === 'string' && Object.hasOwn(LEVELS, raw.difficulty)) s.difficulty = raw.difficulty;
    const l = typeof raw.lives === 'number' || typeof raw.lives === 'string' ? Number(raw.lives) : NaN;
    if (l === 1 || l === 3) s.lives = l;
    s.maxMinutes = num(raw.maxMinutes, 1, 20, s.maxMinutes);
    s.partySecs = num(raw.partySecs, 3, 30, s.partySecs);
    if (typeof raw.snow === 'boolean') s.snow = raw.snow;
    for (const k of ['colorDeer', 'colorNose', 'colorChimney', 'colorIce']) s[k] = hex(raw[k], s[k]);
    cleanSensor(raw, s);
    return s;
}

export const END_TEXTS = {"endWinText": THEME.endWinText ?? "{winner} flew all the way: {score} points!", "endLoseText": THEME.endLoseText ?? "Bump! {score} points", "endRecordText": THEME.endRecordText ?? "New record: {score}!"};
export function cleanSettings(raw) { return cleanEnd(raw, cleanGame(raw), END_TEXTS); }

export class Game {
    constructor(s) { this.s = s; this.id = 0; this.statusMs = 250; this.w = 24; this.h = 12; this.best = { name: '', score: 0 }; this.bestDay = ''; this.reset(); }

    size(w, h) { if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) { this.w = Math.floor(w); this.h = Math.floor(h); } }

    reset() {
        this.phase = 'idle';
        this.players = [];
        this.score = 0; this.lives = 1; this.reason = '';
        this.y = 0.4; this.vy = 0; this.floating = true; this.floatAt = 0; this.safeUntil = 0; this.hitAt = 0;
        this.obs = []; this.scroll = 0; this.sim = 0; this.lastGapMid = 0.5;
        this.t0 = 0; this.endsAt = 0; this.died = 0; this.until = 0; this.bestBefore = 0; this.newBest = false; this.flaps = 0;
        this.ctl = 'tap'; this.body = 'step'; this.lastFlap = 0; this.trail = []; this.bodyRef = null; this.seenAt = 0; this.goalY = null;
    }

    L() { return LEVELS[this.s.difficulty] ?? LEVELS.normal; }

    /** the grid the game is drawn on: u pixels a cell, gw x gh cells, centred (ox, oy); the reindeer's picture */
    geo() {
        const w = Math.max(minSize.w, this.w), h = Math.max(minSize.h, this.h);
        const rows = onScreen() ? 24 : 10;
        const u = Math.max(1, Math.min(Math.floor(h / rows), Math.floor(w / 12)));
        const gw = Math.floor(w / u), gh = Math.floor(h / u);
        const spr = gh >= 24 ? SPRITES.big : SPRITES.small;
        return { u, gw, gh, ox: Math.floor((w - gw * u) / 2), oy: Math.floor((h - gh * u) / 2), spr, cell: 1 / gh, view: gw / gh };
    }

    deerX(g) { return Math.max(1, Math.round(g.gw * 0.22)) * g.cell; }
    speed() { const L = this.L(); return L.speed * Math.min(L.top, 1 + L.grow * this.score); }

    handle(client, d, now) {
        const mine = this.players[0]?.id === client;
        const t = d && typeof d === 'object' ? d.type : '';
        if (t === 'new') {
            if (this.phase === 'ready' || this.phase === 'playing') return 'A game is already on. Wait for it to end.';
            if (ctlOf(d) === 'body' && !sensor.ok()) return NO_SENSOR;
            this.reset();
            this.ctl = ctlOf(d); this.body = bodyOf(d);
            this.id += 1;
            this.players = [{ id: client, name: cleanName(d.name, 'Player') }];
            if (this.bestDay !== day(now)) { this.best = { name: '', score: 0 }; this.bestDay = day(now); }
            this.bestBefore = this.best.score;
            this.lives = this.s.lives === 3 ? 3 : 1;
            this.phase = 'ready'; this.t0 = now; this.floatAt = now; this.sim = now;
            this.endsAt = now + this.s.maxMinutes * 60000;
            this.y = 0.5 - this.geo().spr.h * this.geo().cell / 2;
            return '';
        }
        if (!mine) return t === 'flap' ? 'You are watching this game.' : '';
        if (t === 'flap') {
            if (this.ctl === 'body') return '';                               // the body sensor flies it, not the phone
            if (this.ctl === 'flick' && now - this.lastFlap < FLICK_MS) return '';
            this.flap(now);
            return '';
        }
        if (t === 'quit' && (this.phase === 'ready' || this.phase === 'playing')) this.finish('You stopped the game.', now);
        return '';
    }

    /** one hop up, applied on arrival: the next physics step uses it (the first one takes off) */
    flap(now) {
        if (this.phase !== 'ready' && this.phase !== 'playing') return;
        if (this.phase === 'ready') this.phase = 'playing';
        this.floating = false;
        this.vy = -this.L().flap;
        this.flaps += 1; this.lastFlap = now;
    }

    /** reads the body sensor (slowly between games, so the phones know it answers) and turns the person into flaps or a height */
    useSensor(now) {
        sensor.configure(this.s);
        const body = this.ctl === 'body' && (this.phase === 'ready' || this.phase === 'playing');
        sensor.tick(now, !body);
        if (!body) return;
        const pos = sensor.player(0, 1);
        if (!pos) { this.trail = []; this.bodyRef = null; return; }
        const m = pos.w * (this.s.sensorFar - this.s.sensorNear);            // metres from the start of the play area
        this.seenAt = now;
        if (this.body === 'height') {
            this.goalY = pos.w;
            // a step (either way) takes off, or flies again after a bump
            if (this.bodyRef === null) this.bodyRef = m;
            if (Math.abs(m - this.bodyRef) >= MOVE_M) { this.bodyRef = m; if (this.floating) { this.flap(now); this.vy = 0; } }
            return;
        }
        // step: the distance getting STEP_M smaller within STEP_MS (from the farthest point of that time) is a flap
        this.trail.push([now, m]);
        while (this.trail.length && now - this.trail[0][0] > STEP_MS) this.trail.shift();
        const far = Math.max(...this.trail.map((p) => p[1]));
        if (far - m >= STEP_M && now - this.lastFlap >= REFRACT_MS) { this.flap(now); this.trail = [[now, m]]; }
    }

    /** how bright the game still is on the lights, 0 to 1: a game stopped (or nobody playing) gives the lights back at once;
     * the end blinks 3 s and fades out */
    lights(now) {
        if (this.phase !== 'over') return 1;
        if (/stopped|nobody was playing/i.test(this.reason)) return 0;
        const end = Math.min(this.until, this.died + 4000);
        return Math.max(0, Math.min(1, (end - now) / 1000));
    }

    finish(reason, now) {
        this.phase = 'over'; this.reason = reason; this.died = now; this.until = now + this.s.partySecs * 1000;
        if (/stopped|nobody was playing/i.test(reason)) return;
        if (this.bestDay !== day(now)) { this.best = { name: '', score: 0 }; this.bestDay = day(now); this.bestBefore = 0; }
        if (this.score > this.best.score) { this.best = { name: this.players[0]?.name ?? 'Player', score: this.score }; this.newBest = this.bestBefore > 0; }
    }

    won() { return this.reason === 'Time is up!'; }

    /** what happened, for the ending: a new best score of the day, flying until the time was up, or game over */
    outcome() {
        if (/stopped|nobody was playing/i.test(this.reason) || !this.players.length) return null;
        const vars = { winner: this.players[0]?.name ?? 'Player', colour: '', score: this.score };
        if (this.newBest) return { kind: 'record', vars };
        return { kind: this.won() ? 'win' : 'lose', vars };
    }

    /** the game for the statistics (player.mjs sends it when the game ends): null when it did not really end */
    statResult() {
        const p = this.players[0];
        if (!p || /stopped|nobody was playing/i.test(this.reason)) return null;
        return { players: [{ name: p.name, score: this.score }], winner: this.won() ? p.name : '', cpuWon: false, what: this.s.difficulty };
    }

    /** a new obstacle at x: a chimney from the bottom and icicles from the top, with a gap that does not jump too far */
    spawn(x, g) {
        const L = this.L(), c = g.cell;
        const gap = Math.min(0.8, Math.max(g.spr.h * c + L.margin * c, L.gap));
        const lo = gap / 2 + c, hi = 1 - gap / 2 - c;
        const jump = this.s.difficulty === 'little' ? 0.25 : this.s.difficulty === 'normal' ? 0.35 : 0.45;
        let mid = this.lastGapMid + (Math.random() * 2 - 1) * jump;
        mid = hi > lo ? Math.max(lo, Math.min(hi, mid)) : 0.5;
        this.lastGapMid = mid;
        const ow = Math.max(2, Math.round(0.16 * g.gh)) * c;
        this.obs.push({ x, w: ow, top: mid - gap / 2, bot: mid + gap / 2, passed: false, seed: Math.floor(Math.random() * 1000) });
    }

    /** the reindeer's body, head and nose cells as boxes (in heights), a little smaller than drawn so a graze is forgiven */
    hits(g) {
        const c = g.cell, x0 = this.deerX(g), k = 0.18 * c;
        for (const [cx, cy, part] of g.spr.cells) {
            if (part === 'A' || part === 'L') continue;                      // antlers and legs never count
            const ax = x0 + cx * c + k, bx = x0 + (cx + 1) * c - k, ay = this.y + cy * c + k, by = this.y + (cy + 1) * c - k;
            if (by > 1) return true;                                         // the ground
            for (const o of this.obs) if (bx > o.x && ax < o.x + o.w && (ay < o.top || by > o.bot)) return true;
        }
        return false;
    }

    hit(now, g) {
        this.hitAt = now;
        this.lives -= 1;
        if (this.lives <= 0) { this.finish('Bump!', now); return; }
        // another go: the reindeer floats in the middle again, the obstacles near it are taken away, until the next tap
        this.floating = true; this.floatAt = now; this.vy = 0; this.safeUntil = now + SAFE_MS;
        this.y = 0.5 - g.spr.h * g.cell / 2;
        const x0 = this.deerX(g);
        this.obs = this.obs.filter((o) => o.x > x0 + 0.6);
        this.lastGapMid = 0.5;
    }

    step(now) {
        this.useSensor(now);
        if (this.phase === 'over') { if (now > this.until) this.reset(); return; }
        if (this.phase !== 'ready' && this.phase !== 'playing') return;
        if (now > this.endsAt) { this.finish('Time is up!', now); return; }
        if (this.phase === 'ready' && now - this.t0 > READY_MS) { this.finish('Nobody was playing.', now); return; }
        if (this.phase === 'playing' && this.floating && now - this.floatAt > FLOAT_MS) { this.finish(this.ctl === 'body' ? 'Nobody moved for a long time.' : 'No tap for a long time.', now); return; }
        if (now - this.sim > 250) this.sim = now - 250;                       // a stall is not caught up all at once
        const g = this.geo(), L = this.L(), dt = DT / 1000;
        while (this.sim + DT <= now && this.phase === 'playing') {
            this.sim += DT;
            if (this.floating) continue;                                      // the world waits for the tap
            if (this.ctl === 'body' && this.body === 'height' && this.goalY !== null && this.sim - this.seenAt < LOST_MS) {
                // the height follows the person: near is the top, far the bottom
                const hgt = g.spr.h * g.cell, goal = this.goalY * (1 - hgt);
                const d = goal - this.y, mx = FOLLOW * dt;
                this.vy = Math.max(-mx, Math.min(mx, d * 0.25)) / dt;
                this.y += this.vy * dt;
            } else {
                this.vy = Math.min(L.fall, this.vy + L.g * dt);
                this.y += this.vy * dt;
            }
            if (this.y < 0) { this.y = 0; this.vy = Math.max(0, this.vy); }   // the sky: no harm, it just stops there
            const dx = this.speed() * dt;
            this.scroll += dx;
            for (const o of this.obs) o.x -= dx;
            this.obs = this.obs.filter((o) => o.x + o.w > -0.2);
            const last = this.obs[this.obs.length - 1];
            if (!last) this.spawn(g.view + 0.3, g);
            else if (last.x < g.view + 0.1) this.spawn(Math.max(g.view, last.x + last.w + L.every), g);
            const x0 = this.deerX(g);
            for (const o of this.obs) if (!o.passed && o.x + o.w < x0) { o.passed = true; this.score += 1; }
            if (this.sim >= this.safeUntil && this.hits(g)) { this.hit(this.sim, g); if (this.phase !== 'playing') return; }
        }
        if (this.phase === 'ready') this.sim = now;
    }

    saveState() { return { best: this.best, day: this.bestDay }; }
    restore(st) {
        if (!st || typeof st !== 'object' || typeof st.day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(st.day)) return;
        const b = st.best;
        if (b && typeof b === 'object' && Number.isInteger(b.score) && b.score >= 0 && b.score < 1e6) { this.best = { name: cleanName(b.name, 'Player'), score: b.score }; this.bestDay = st.day; }
    }

    message() {
        if (this.phase === 'idle') return THEME.idle ?? 'Fly the reindeer!';
        const n = this.players[0]?.name ?? 'Player';
        const go = this.ctl === 'flick' ? 'flick the phone' : this.ctl === 'body' ? 'step' : 'tap';
        if (this.phase === 'ready') return `${n}: ${go} to take off!`;
        if (this.phase === 'playing') return this.floating ? `${n}: ${go} to fly again!` : `${n}: ${this.score} point${this.score === 1 ? '' : 's'}`;
        if (/stopped|nobody was playing/i.test(this.reason)) return this.reason;
        return `${this.reason} ${n} scored ${this.score}.${this.newBest ? ' Best of the day! 🏆' : ''}`;
    }

    status() {
        const now = Date.now(), today = this.bestDay === day(now);
        return { game: this.id, players: this.players.map((p) => ({ id: p.id, name: p.name })), score: this.score,
            best: today ? this.best.score : 0, bestName: today ? this.best.name : '', lives: this.lives, livesMax: this.s.lives === 3 ? 3 : 1,
            floating: this.floating, level: this.s.difficulty, newBest: this.newBest, won: this.phase === 'over' && this.won(),
            endsAt: this.phase === 'playing' ? this.endsAt : null, sensor: sensor.state(), ctl: this.ctl, body: this.body };
    }

    render(out, w, h, now) {
        const set = painter(out, w, h), t = now / 1000;
        this.size(w, h);
        const g = this.geo(), u = g.u, P = g.gh * u;                  // P: pixels in one height
        const px = (v) => g.ox + v * P, py = (v) => g.oy + v * P;
        const box = (x1, y1, x2, y2, c, k = 1) => {                    // a box in pixels, cut to the play area
            const a = Math.max(g.ox, Math.round(x1)), b = Math.min(g.ox + g.gw * u, Math.round(x2));
            const c1 = Math.max(g.oy, Math.round(y1)), d = Math.min(g.oy + P, Math.round(y2));
            for (let y = c1; y < d; y++) for (let x = a; x < b; x++) set(x, y, c, k);
        };
        // snowflakes drifting down (and left as the reindeer flies), dim so they never look like an obstacle (a theme
        // pack: its own things in the back, drifting, rising, fluttering or twinkling)
        if (this.s.snow && BACK !== 'none') {
            const n = Math.max(6, Math.round(g.gw * g.gh / 9)), fs = Math.max(1, Math.round(u / 4));
            for (let i = 0; i < n; i++) {
                const fx = (((hash(i) * g.view - this.scroll * (0.25 + 0.2 * hash(i + 7)) + Math.sin(t * 0.8 + i) * 0.02) % g.view) + g.view) % g.view;
                let fy = ((hash(i + 3) + t * (0.05 + 0.05 * hash(i + 11))) % 1), col = WHITE, k = 0.18 + 0.15 * hash(i + 5);
                if (BACK === 'bubbles') { fy = 1 - fy; col = [150, 210, 255]; }
                else if (BACK === 'stars') { fy = hash(i + 3) * 0.85; col = [255, 245, 190]; k *= 0.4 + 0.9 * (0.5 + 0.5 * Math.sin(t * (1.5 + hash(i + 9) * 2) + i)); }
                else if (BACK === 'bats') { fy = (hash(i + 3) * 0.8 + Math.sin(t * 2 + i) * 0.03 + 1) % 1; col = [150, 90, 230]; }
                else if (BACK === 'confetti') col = CONFETTI[i % CONFETTI.length];
                else if (BACK === 'petals') col = [255, 150, 200];
                else if (BACK === 'hearts') col = i % 2 ? [255, 70, 110] : [255, 150, 200];
                else if (BACK === 'leaves') col = i % 2 ? [230, 110, 20] : [200, 160, 30];
                box(px(fx), py(fy), px(fx) + fs, py(fy) + fs, col, k);
                if (BACK === 'bats' && Math.floor(t * 6 + i) % 2) { box(px(fx) - fs, py(fy) - fs, px(fx), py(fy), col, k); box(px(fx) + fs, py(fy) - fs, px(fx) + 2 * fs, py(fy), col, k); }
            }
        }
        // the ground: a thin line of snow when there is room
        if (P >= 16 && GROUND) box(g.ox, g.oy + P - 1, g.ox + g.gw * u, g.oy + P, GROUND, 0.35);
        const brick = hexRgb(this.s.colorChimney), ice = hexRgb(this.s.colorIce);
        const dark = brick.map((v) => v * 0.55);
        for (const o of this.obs) {
            const x1 = px(o.x), x2 = px(o.x + o.w);
            // the chimney: bricks (mortar lines when the cells are big enough), a white cap of snow on top
            const top = py(o.bot);
            box(x1, top, x2, py(1), brick);
            if (BOTTOM === 'stripes') {   // a theme pack: layers (cakes, hay bales, carrots…)
                const bh = Math.max(2, u);
                for (let y = Math.round(top) + bh; y < g.oy + P; y += bh) box(x1, y, x2, y + 1, dark);
            } else if (BOTTOM === 'windows') {   // a theme pack: towers with lit windows
                const step = Math.max(2, u), wsz = Math.max(1, Math.round(u / 2));
                for (let y = Math.round(top) + step; y + wsz <= g.oy + P; y += step) for (let x = Math.round(x1) + 1; x + wsz < x2; x += step)
                    if (hash(o.seed + x * 7 + y * 13) > 0.3) box(x, y, x + wsz, y + wsz, LIT, 0.85);
            } else if (u >= 3) {
                const bh = Math.max(2, Math.round(u / 2));
                for (let y = Math.round(top) + u; y < g.oy + P; y += bh) {
                    box(x1, y, x2, y + 1, dark);
                    const off = (Math.floor((y - top) / bh) % 2) * Math.round(u * 0.75);
                    for (let x = Math.round(x1) + off; x < x2; x += Math.round(u * 1.5)) box(x, y, x + 1, y + bh, dark);
                }
            } else for (let cy = Math.ceil(o.bot * g.gh) + 1; cy < g.gh; cy++) { const bx = cy % 2 ? x1 : x2 - u; box(bx, py(cy * g.cell), bx + u, py((cy + 1) * g.cell), dark); }
            if (CAP) box(x1 - (u >= 2 ? 1 : 0), top, x2 + (u >= 2 ? 1 : 0), top + Math.max(1, Math.round(u * 0.6)), CAP, 0.9);
            // the icicles: from the top down to the gap, a lighter tip on each column, longer and shorter ones
            const cols = Math.max(1, Math.round((x2 - x1) / Math.max(1, Math.round(u / 2))));
            const cw = (x2 - x1) / cols, bottom = py(o.top);
            for (let i = 0; i < cols; i++) {
                const short = (i + o.seed) % 2 ? Math.min(u, (bottom - g.oy) * 0.3) : 0;
                const cx1 = x1 + i * cw, cx2 = x1 + (i + 1) * cw;
                box(cx1, g.oy, cx2, bottom - short, ice, 0.75);
                if (u >= 3) {   // a pointed tip
                    const tip = Math.max(2, Math.round(u * 0.8));
                    for (let k = 0; k < tip; k++) { const inset = (cx2 - cx1) * k / (tip * 2.2); box(cx1 + inset, bottom - short - tip + k, cx2 - inset, bottom - short - tip + k + 1, TIP, 0.9); }
                } else box(cx1, bottom - short - 1, cx2, bottom - short, TIP, 0.9);
            }
        }
        // the reindeer: bobbing while it floats, blinking just after a hit, white flashes when the game ends
        const over = this.phase === 'over';
        const flash = over && !this.won() && now - this.died < 3000 && Math.floor((now - this.died) / 200) % 2 === 0;
        const blink = !over && now < this.safeUntil && Math.floor(now / 120) % 2 === 0;
        if (this.phase !== 'idle' && !blink) {
            const bob = this.floating && !over ? Math.sin(t * 4) * 0.25 * g.cell : 0;
            const x0 = px(this.deerX(g)), y0 = py(this.y + bob);
            const body = hexRgb(this.s.colorDeer), nose = hexRgb(this.s.colorNose);
            const glow = 0.75 + 0.25 * Math.sin(t * (this.floating ? 10 : 5));
            for (const [cx, cy, c] of g.spr.cells) {
                const col = flash ? WHITE : c === 'N' ? nose : c === 'A' ? ANTLER : c === 'L' ? body.map((v) => v * 0.6) : c === 'H' ? (HEAD ?? body.map((v) => Math.min(255, v * 1.15))) : body;
                box(x0 + cx * u, y0 + cy * u, x0 + (cx + 1) * u, y0 + (cy + 1) * u, col, c === 'N' && !flash ? glow : 1);
            }
            if (g.spr === SPRITES.small && u >= 2 && TOP === 'ears') {   // a theme pack: two long ears over the head
                const a = Math.max(1, Math.round(u * 0.8)), hx = x0 + 2 * u, ew = Math.max(1, Math.round(u / 4));
                box(hx, y0 - a, hx + ew, y0, flash ? WHITE : ANTLER);
                box(hx + Math.round(u / 2), y0 - a, hx + Math.round(u / 2) + ew, y0, flash ? WHITE : ANTLER);
            }
            if (g.spr === SPRITES.small && u >= 2 && TOP === 'antlers') {   // little antlers over the head when the cells have room
                const a = Math.max(1, Math.round(u / 2)), hx = x0 + 2 * u;
                box(hx, y0 - a, hx + 1, y0, flash ? WHITE : ANTLER);
                box(hx + u - 1, y0 - a, hx + u, y0, flash ? WHITE : ANTLER);
                if (u >= 4) { box(hx - 1, y0 - a, hx, y0 - a + 1, flash ? WHITE : ANTLER); box(hx + u, y0 - a, hx + u + 1, y0 - a + 1, flash ? WHITE : ANTLER); }
            }
            const eye = g.spr === SPRITES.big ? EYE_BIG : EYE_SMALL;
            if (u >= 3 && !flash && eye) {   // an eye
                const [ex, ey] = eye;
                const e = Math.max(1, Math.round(u / 4));
                box(x0 + ex * u + u * 0.3, y0 + ey * u + u * 0.25, x0 + ex * u + u * 0.3 + e, y0 + ey * u + u * 0.25 + e, [10, 10, 10]);
            }
        }
        // the lives left: little red hearts (dots) in the top right corner
        if (this.s.lives === 3 && !over) for (let i = 0; i < this.lives; i++) {
            const d = Math.max(1, Math.round(u / 2)), x = g.ox + g.gw * u - (i + 1) * (d + 1) - 1;
            box(x, g.oy + 1, x + d, g.oy + 1 + d, [255, 40, 60]);
        }
        // the end: gold sparkles for flying until the time was up or a new best of the day
        if (over && (this.won() || this.newBest)) {
            for (let i = 0; i < 20; i++) {
                const k = Math.sin(t * 6 + i * 1.7);
                if (k > 0.3) set(g.ox + hash(i + Math.floor(t * 2)) * g.gw * u, g.oy + hash(i + 50 + Math.floor(t * 2)) * P, GOLD, k);
            }
        }
    }
}
