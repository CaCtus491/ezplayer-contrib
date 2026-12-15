// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Break the Ice for one player: rows of ice blocks at the top of the matrix, a sled at the bottom and a snowball that
 * bounces between them. The phone moves the sled (hold left / right, or slide to a place), or tilting the phone does, or
 * the body sensor follows the player left and right in front of the lights. Golden presents drop a bonus.
 *
 * The field is the matrix divided into "field pixels" (u x u real pixels each, u = 1 on LEDs, more on big screens). The
 * ball moves in virtual time with sub-pixel positions, in small steps (never more than 0.4 of a field pixel), one axis at a
 * time, so it can never pass through a block or the sled however fast it goes.
 */

import { cleanEnd } from './ending.mjs';
import { painter, cleanName, num, hex, hexRgb, pick } from './player.mjs';
import { sensor, SENSOR_DEFAULTS, cleanSensor } from './sensor.mjs';
import { THEME } from './theme.mjs';

export const minSize = { w: 12, h: 12 };
const SPEEDS = { slow: 0.5, normal: 0.7, fast: 0.95 };   // ball speed: field sizes ((w + h) / 2) a second, at level 1
const TICK = 5;                                          // ms of virtual time per physics tick
const MAX_CATCHUP = 250;                                 // a stalled clock is not caught up further than this
const MAX_BALLS = 5;
// the season's words and looks (theme.mjs; empty for Christmas)
const PADDLE = THEME.paddle ?? 'sled';
const LOST = THEME.lost ?? 'Out of snowballs!';
const SLED = ['sled', 'basket', 'bar'].includes(THEME.sled) ? THEME.sled : 'sled';
const BACK = THEME.back ?? 'snow';
const SHAPES = Array.isArray(THEME.shapes) && THEME.shapes.length ? THEME.shapes : ['lake', 'snowflake', 'tree', 'garlands', 'igloo'];
const BONUS = { wide: `↔️ Wide ${PADDLE}`, slow: '🐢 Slow ball', multi: THEME.multi ?? '⚪ Extra ball', life: '❤️ Extra life' };
const DEFAULTS = { ...SENSOR_DEFAULTS, target: '', speed: 'normal', lives: 3, bonuses: true, maxMinutes: 5, partySecs: 8,
    iceColor: THEME.iceColor ?? 'a8e6ff', toughColor: THEME.toughColor ?? '2f6bff', sledColor: THEME.sledColor ?? 'ff3030', ballColor: THEME.ballColor ?? 'ffffff' };

function cleanGame(raw) {
    const s = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim();
    if (typeof raw.speed === 'string' && Object.hasOwn(SPEEDS, raw.speed)) s.speed = raw.speed;
    s.lives = num(raw.lives, 1, 9, s.lives);
    if (typeof raw.bonuses === 'boolean') s.bonuses = raw.bonuses;
    s.maxMinutes = num(raw.maxMinutes, 1, 20, s.maxMinutes);
    s.partySecs = num(raw.partySecs, 3, 30, s.partySecs);
    for (const k of ['iceColor', 'toughColor', 'sledColor', 'ballColor']) s[k] = hex(raw[k], s[k]);
    cleanSensor(raw, s);
    return s;
}

const ctlOf = (d) => (d && (d.control === 'tilt' || d.control === 'body') ? d.control : 'finger');
const NO_SENSOR = 'The body sensor is not answering: play with the finger or tilt.';

export const END_TEXTS = {"endWinText": THEME.endWinText ?? "{winner} broke the ice: {score} points!", "endLoseText": THEME.endLoseText ?? "Out of snowballs! {score} points", "endRecordText": "New record: {score}!"};
export function cleanSettings(raw) { return cleanEnd(raw, cleanGame(raw), END_TEXTS); }

const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
// what falls behind in a theme pack, dim (Christmas: the snow, drawn in render)
const BACK_COL = { confetti: [[80, 25, 25], [80, 65, 18], [25, 62, 80], [80, 28, 70], [35, 72, 35]], petals: [[80, 45, 62]], bubbles: [[40, 62, 85]],
    bats: [[45, 18, 70]], leaves: [[75, 36, 8], [64, 52, 10]], stars: [[70, 70, 52]] };
const WHITE = [255, 255, 255], GOLD = THEME.gift ? hexRgb(THEME.gift) : [255, 190, 20], RIBBON = THEME.ribbon ? hexRgb(THEME.ribbon) : [230, 20, 40];

/** one block of a wall shape at row r, column c: 0 empty, 1 one hit, 2 two hits (the first five: Christmas' own) */
function shapeAt(name, r, c, cols, rows) {
    const mid = (cols - 1) / 2, rmid = (rows - 1) / 2;
    const x = (c - mid) / Math.max(1, cols / 2), y = rows > 1 ? (r - rmid) / Math.max(0.5, rows / 2) : 0;   // about -1 to 1 across and down
    // a round face (a smile, a pumpkin): two eyes and a mouth left open
    const face = (stem) => {
        if (x * x + y * y * 0.8 > 1.05) return 0;
        const eyeRow = Math.round(rmid * 0.6), mouthRow = Math.round(rmid + (rows - 1 - rmid) * 0.6);
        const ex = Math.max(1, Math.round(cols / 5));
        if (rows >= 4 && r === eyeRow && (c === Math.round(mid - ex) || c === Math.round(mid + ex))) return 0;
        if (rows >= 4 && r === mouthRow && Math.abs(c - mid) <= cols / 4 && r !== eyeRow) return 0;
        if (stem && r === 0) return Math.abs(c - mid) <= 1 ? 2 : 0;
        return x * x + y * y * 0.8 > 0.6 ? 2 : 1;
    };
    switch (name) {
        case 'lake': return r === 0 ? 2 : 1;                                                                    // a frozen lake: thick ice on top
        case 'snowflake': return (Math.abs(c - mid) < 1 || Math.abs(r - rmid) < 1) ? 2 : (c + r) % 3 ? 1 : 0;  // a snowflake cross
        case 'tree': {                                                                                         // a fir tree, a thick trunk
            const half = ((r + 1) / rows) * (cols / 2);
            let t = Math.abs(c - mid) <= half ? 1 : 0;
            if (r === rows - 1 && Math.abs(c - mid) <= Math.max(0.5, cols / 10)) t = 2;
            return t;
        }
        case 'garlands': return r % 2 ? (c % 2 ? 2 : 0) : 1;                                                    // garlands
        case 'igloo': {                                                                                        // an igloo with a door
            const door = r >= rows / 2 && Math.abs(c - mid) <= Math.max(0.5, cols / 8);
            return door ? 0 : r === 0 ? (Math.abs(c - mid) <= cols / 3 ? 2 : 0) : 1;
        }
        case 'heart': {                                                                                        // a heart, its point down
            const hx = x * 1.2, hy = -y * 1.15 + 0.15, k = hx * hx + hy * hy - 1;
            return k * k * k - hx * hx * hy * hy * hy <= 0 ? (r === 0 ? 2 : 1) : 0;
        }
        case 'star': {                                                                                         // a five-pointed star
            const sy = y - 0.1, d = Math.hypot(x, sy);
            if (d <= 0.3) return 2;
            let a = Math.atan2(x, -sy);                                       // 0 straight up, a point every 72 degrees
            a = Math.PI * 0.2 - Math.abs(((a % (Math.PI * 0.4)) + Math.PI * 0.4) % (Math.PI * 0.4) - Math.PI * 0.2);   // 0 at a point, 36 degrees between two
            return d <= 1.25 * 0.42 / (0.42 + 0.58 * (a / (Math.PI * 0.2))) ? 1 : 0;
        }
        case 'egg': {                                                                                          // a painted egg, a thick band
            const ey = y < 0 ? y * 0.9 : y * 1.1;
            if (x * x * 1.4 + ey * ey > 1.2) return 0;
            return r === Math.round(rmid) ? 2 : 1;
        }
        case 'pumpkin': return face(true);                                                                    // a carved pumpkin with a stem
        case 'smile': return face(false);                                                                     // a smiling face
        case 'cake': {                                                                                         // a layer cake, candles on top
            if (r === 0 && rows >= 3) return Math.abs(c - mid) <= cols / 4 && c % 2 === 0 ? 2 : 0;
            const tier = Math.ceil(((r + 1) / rows) * 3);
            return Math.abs(c - mid) <= (cols / 2) * (0.35 + 0.22 * tier) ? (r === rows - 1 ? 2 : 1) : 0;
        }
        case 'flag': return c < cols * 0.4 && r < Math.max(1, rows / 2) ? 2 : r % 2 ? 0 : 1;                 // stars and stripes
        case 'ring': {                                                                                         // a ring with its jewel
            const d = Math.hypot(x, y * 1.1);
            if (r === 0 && Math.abs(c - mid) <= 1) return 2;
            return d >= 0.5 && d <= 1.05 ? 1 : 0;
        }
        case 'mask': {                                                                                         // a carnival mask, two eye holes
            if (Math.abs(x) > 1 - Math.max(0, y) * 0.6) return 0;
            const eye = Math.abs(Math.abs(c - mid) - cols / 4) < Math.max(0.6, cols / 12) && Math.abs(r - rmid) < 0.6;
            return eye ? 0 : r === 0 ? 2 : 1;
        }
        case 'diamond': { const d = Math.abs(x) + Math.abs(y); return d <= 0.35 ? 2 : d <= 1.1 ? 1 : 0; }  // a diamond
        case 'wave': {                                                                                         // a wave
            const top = rmid - rmid * Math.sin((c / Math.max(1, cols)) * Math.PI * 2);
            return r < Math.round(top) ? 0 : r === Math.round(top) ? 2 : 1;
        }
        case 'checker': return (c + r) % 2 ? 0 : r === 0 ? 2 : 1;                                             // a chequer board
        case 'stripes': return c % 3 === 2 ? 0 : c % 3 === 0 ? 2 : 1;                                         // stripes down
        case 'arch': {                                                                                         // a rainbow arch
            const d = Math.hypot(x, (r + 1 - rows) / Math.max(1, rows) * 1.2);
            return d > 1.05 || d < 0.45 ? 0 : d > 0.8 ? 2 : 1;
        }
        default: return 1;
    }
}

/** the block pattern of a level: 0 empty, 1 ice, 2 thick ice (2 hits). The season's shapes in turn (Christmas: five
 * original winter shapes), then again, harder. */
function pattern(level, cols, rows) {
    const g = [], n = SHAPES.length, shape = SHAPES[(level - 1) % n], round = Math.floor((level - 1) / n);
    for (let r = 0; r < rows; r++) {
        const row = [];
        for (let c = 0; c < cols; c++) {
            let t = shapeAt(shape, r, c, cols, rows);
            if (t === 1 && round > 0 && (c * 7 + r * 13 + level) % (6 - Math.min(4, round)) === 0) t = 2;   // later rounds: more thick ice
            row.push(t);
        }
        g.push(row);
    }
    if (!g.some((row) => row.some((t) => t))) for (const row of g) row.fill(1);
    return g;
}

export class Game {
    constructor(s) { this.s = s; this.id = 0; this.best = 0; this.statusMs = 250; this.size(24, 24); this.reset(); }

    /** the field: field pixels of u x u real pixels, the blocks' size and place */
    size(w, h) {
        w = Math.max(minSize.w, Math.floor(w) || minSize.w); h = Math.max(minSize.h, Math.floor(h) || minSize.h);
        const changed = w !== this.w || h !== this.h;
        this.w = w; this.h = h;
        this.u = Math.max(1, Math.floor(Math.min(w, h) / 32));
        this.W = Math.floor(w / this.u); this.H = Math.floor(h / this.u);
        this.bw = this.W >= 48 ? 4 : this.W >= 24 ? 3 : 2;
        this.bh = this.H >= 40 ? 2 : 1;
        this.top = this.H >= 24 ? 2 : 1;
        this.cols = Math.floor(this.W / this.bw);
        this.bx = Math.floor((this.W - this.cols * this.bw) / 2);
        this.PY = this.H - 1;
        this.basePw = Math.max(3, Math.round(this.W * 0.22));
        if (changed && (this.phase === 'ready' || this.phase === 'playing')) {   // the matrix changed during a game: the level again, on the new field
            this.build();
            this.px = this.W / 2; this.goal = null;
            if (this.phase === 'playing') this.serve(this.t);
        }
    }

    reset() {
        this.phase = 'idle';
        this.players = [];
        this.score = 0; this.reason = ''; this.level = 1; this.lives = this.s.lives;
        this.grid = []; this.rows = 0; this.left = 0;
        this.balls = []; this.drops = []; this.px = this.W / 2; this.hold = 0; this.goal = null;
        this.wideUntil = 0; this.slowUntil = 0; this.serveAt = 0; this.lostAt = 0; this.levelAt = 0;
        this.t0 = 0; this.t = 0; this.next = 0; this.endsAt = 0; this.died = 0; this.until = 0;
        this.ctl = 'finger';
    }

    pw(now) { return Math.min(this.W - 1, this.wideUntil > now ? Math.round(this.basePw * 1.6) : this.basePw); }
    speed(now) {
        const L = (this.W + this.H) / 2;
        return SPEEDS[this.s.speed] * L * Math.min(1.8, 1 + 0.1 * (this.level - 1)) * (this.slowUntil > now ? 0.65 : 1);
    }

    /** the blocks of the level: { t: 1 ice | 2 thick | 3 present, hp } or null */
    build() {
        const maxRows = Math.max(1, Math.floor((this.H * 0.45 - this.top) / this.bh));
        // the rows from the field's height (no setting): 5 on a 64 x 32 matrix, 2 to 10, never more than fit
        this.rows = Math.max(1, Math.min(Math.max(2, Math.min(10, Math.round(this.H / 6))), maxRows));
        const p = pattern(this.level, this.cols, this.rows);
        this.grid = p.map((row) => row.map((t) => (t ? { t, hp: t === 2 ? 2 : 1 } : null)));
        if (this.s.bonuses) {
            const ice = [];
            this.grid.forEach((row) => row.forEach((b) => { if (b && b.t === 1) ice.push(b); }));
            for (let n = Math.max(1, Math.round(ice.length / 10)); n > 0 && ice.length; n--) {
                const b = ice.splice(Math.floor(Math.random() * ice.length), 1)[0];
                b.t = 3;
            }
        }
        this.left = this.grid.reduce((n, row) => n + row.filter(Boolean).length, 0);
    }

    serve(now) { this.balls = []; this.drops = []; this.serveAt = now + 1500; }

    launch(now) {
        const a = (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.35), v = this.speed(now);
        this.balls = [{ x: this.px, y: this.PY - 0.5, vx: Math.sin(a) * v, vy: -Math.cos(a) * v }];
        this.serveAt = 0;
    }

    handle(client, d, now) {
        if (!d || typeof d !== 'object') return '';
        const mine = this.players[0]?.id === client, live = this.phase === 'ready' || this.phase === 'playing';
        if (d.type === 'new') {
            if (live) return 'A game is already on. Wait for it to end.';
            if (ctlOf(d) === 'body' && !sensor.ok()) return NO_SENSOR;
            this.reset();
            this.ctl = ctlOf(d);
            this.id += 1;
            this.players = [{ id: client, name: cleanName(d.name, 'Player') }];
            this.bestBefore = this.best;
            this.build();
            this.px = this.W / 2;
            this.phase = 'ready'; this.t0 = now; this.next = now + 3000;
            this.endsAt = now + 3000 + this.s.maxMinutes * 60000;
            return '';
        }
        if (!mine) return d.type === 'hold' || d.type === 'go' ? 'You are watching this game.' : '';
        if (d.type === 'hold') {
            if (!live || ![-1, 0, 1].includes(d.d)) return '';
            this.hold = d.d;
            if (d.d) this.goal = null;
            return '';
        }
        if (d.type === 'go') {
            if (!live || typeof d.x !== 'number' || !Number.isFinite(d.x)) return '';
            this.goal = Math.max(0, Math.min(1, d.x)) * this.W;
            this.hold = 0;
            return '';
        }
        if (d.type === 'quit' && live) this.finish('You stopped the game.', now);
        return '';
    }

    /** how bright the game still is on the lights, 0 to 1 (player.mjs gives the lights back to the show at 0, and the phones
     * still show the result until the end): a game stopped gives the lights back at once; an ending blinks 3 s and fades out. */
    lights(now) {
        if (this.phase !== 'over') return 1;
        if (/stopped|nobody was playing/i.test(this.reason)) return 0;
        const end = Math.min(this.until, this.died + 4000);
        return Math.max(0, Math.min(1, (end - now) / 1000));
    }

    finish(reason, now) {
        this.phase = 'over'; this.reason = reason; this.died = now; this.until = now + this.s.partySecs * 1000;
        this.best = Math.max(this.best, this.score);
    }

    /** what happened, for the ending: a new best score, the time up (a win), or out of snowballs */
    outcome() {
        if (this.reason === 'You stopped the game.') return null;
        const vars = { winner: this.players[0]?.name ?? 'Player', colour: '', score: this.score };
        if (this.bestBefore > 0 && this.score > this.bestBefore) return { kind: 'record', vars };
        return { kind: this.reason === 'Time is up!' ? 'win' : 'lose', vars };
    }

    /** the game for the statistics (player.mjs sends it when the game ends): null when it did not really end */
    statResult() {
        const p = this.players[0];
        if (!p || this.reason === 'You stopped the game.') return null;
        return { players: [{ name: p.name, score: this.score }], winner: this.reason === 'Time is up!' ? p.name : '', cpuWon: false };
    }

    /** the block under a field point, as [row, col], or null */
    blockAt(x, y) {
        const r = Math.floor((y - this.top) / this.bh), c = Math.floor((x - this.bx) / this.bw);
        if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) return null;
        return this.grid[r]?.[c] ? [r, c] : null;
    }

    hit([r, c], now) {
        const b = this.grid[r][c];
        b.hp -= 1;
        if (b.hp > 0) { this.score += 5; return; }
        this.score += b.t === 2 ? 25 : b.t === 3 ? 15 : 10;
        this.grid[r][c] = null;
        this.left -= 1;
        if (b.t === 3) {
            const kinds = Object.keys(BONUS).filter((k) => k !== 'life' || this.lives < 9);
            this.drops.push({ x: this.bx + (c + 0.5) * this.bw, y: this.top + (r + 0.5) * this.bh, k: pick(kinds) });
        }
        if (this.left <= 0) {   // the level is clear: the next one, faster
            this.score += 50 * this.level;
            this.level += 1;
            this.levelAt = now;
            this.build();
            this.serve(now);
        }
    }

    bonus(k, now) {
        if (k === 'wide') this.wideUntil = now + 15000;
        else if (k === 'slow') {
            const before = this.speed(now);
            this.slowUntil = now + 10000;
            this.rescale(before, now);
        } else if (k === 'life') this.lives = Math.min(9, this.lives + 1);
        else if (k === 'multi' && this.balls.length) {
            const b = this.balls[0];
            if (this.balls.length < MAX_BALLS) this.balls.push({ x: b.x, y: b.y, vx: -b.vx || this.speed(now) * 0.4, vy: -Math.abs(b.vy) });
            if (this.balls.length < MAX_BALLS) this.balls.push({ x: b.x, y: b.y, vx: b.vx * 0.5, vy: -Math.abs(b.vy) });
        }
    }

    /** keeps the balls' directions, at the speed now */
    rescale(before, now) {
        const v = this.speed(now);
        if (before > 0) for (const b of this.balls) { b.vx *= v / before; b.vy *= v / before; }
    }

    /** one physics tick of dt ms */
    tick(dt, now) {
        const s = dt / 1000, W = this.W, PY = this.PY;
        // the sled
        const pw = this.pw(now), half = pw / 2;
        if (this.hold) this.px += this.hold * W * 0.9 * s;
        else if (this.goal !== null) {
            const d = this.goal - this.px, m = W * 2.5 * s;
            this.px += Math.abs(d) <= m ? d : Math.sign(d) * m;
        }
        this.px = Math.max(half, Math.min(W - half, this.px));
        // the slow bonus running out
        if (this.slowUntil && now >= this.slowUntil) { const before = this.speed(now - dt); this.slowUntil = 0; this.rescale(before, now); }
        if (this.serveAt) { if (now >= this.serveAt) this.launch(now); return; }
        // the presents falling
        for (const p of this.drops) {
            p.y += this.H * 0.3 * s;
            if (p.y >= PY && p.y < PY + 1.5 && Math.abs(p.x - this.px) <= half + 0.5) { p.done = true; this.bonus(p.k, now); }
            else if (p.y >= this.H) p.done = true;
        }
        this.drops = this.drops.filter((p) => !p.done);
        // the balls
        for (const b of this.balls) {
            const n = Math.max(1, Math.ceil((Math.abs(b.vx) + Math.abs(b.vy)) * s / 0.4));
            for (let i = 0; i < n && !b.lost; i++) {
                let nx = b.x + b.vx * s / n;
                if (nx < 0) { nx = -nx; b.vx = Math.abs(b.vx); }
                else if (nx >= W) { nx = 2 * W - nx - 0.001; b.vx = -Math.abs(b.vx); }
                const hx = this.blockAt(nx, b.y);
                if (hx) { b.vx = -b.vx; nx = b.x; this.hit(hx, now); if (this.serveAt) return; }
                b.x = Math.max(0, Math.min(W - 0.001, nx));
                let ny = b.y + b.vy * s / n;
                if (ny < 0) { ny = -ny; b.vy = Math.abs(b.vy); }
                const hy = this.blockAt(b.x, ny);
                if (hy) { b.vy = -b.vy; ny = b.y; this.hit(hy, now); if (this.serveAt) return; }
                else if (b.vy > 0 && b.y < PY && ny >= PY && Math.abs(b.x - this.px) <= half + 0.5) {
                    // the sled: the angle depends on where it hits (the middle straight up, the ends up to 60 degrees; a little
                    // wobble, like snow, so a ball never bounces straight up and down the same column for ever)
                    const f = Math.max(-1, Math.min(1, (b.x - this.px) / (half + 0.5) + (Math.random() - 0.5) * 0.1)), a = f * Math.PI / 3, v = Math.hypot(b.vx, b.vy) || this.speed(now);
                    b.vx = Math.sin(a) * v; b.vy = -Math.cos(a) * v;
                    ny = PY - (ny - PY);
                } else if (ny >= this.H) b.lost = true;
                b.y = ny;
            }
        }
        this.balls = this.balls.filter((b) => !b.lost);
        if (!this.balls.length) {   // the last snowball is gone
            this.lives -= 1;
            this.lostAt = now;
            if (this.lives <= 0) { this.lives = 0; this.finish(LOST, now); return; }
            this.serve(now);
        }
    }

    /** played with the body: the sensor moves the sled to where the person stands (left to right across the play area) */
    useSensor(now) {
        sensor.configure(this.s);
        const body = this.ctl === 'body' && (this.phase === 'ready' || this.phase === 'playing');
        sensor.tick(now, !body);
        if (!body) return;
        const pos = sensor.player(0, 1);
        if (pos) { this.goal = pos.u * this.W; this.hold = 0; }
    }

    step(now) {
        this.useSensor(now);
        if (this.phase === 'over') { if (now > this.until) this.reset(); return; }
        if (this.phase !== 'ready' && this.phase !== 'playing') return;
        if (now > this.endsAt) { this.finish('Time is up!', now); return; }
        if (this.phase === 'ready') {
            if (now < this.next) return;
            this.phase = 'playing'; this.t = now; this.serveAt = now; this.launch(now);
        }
        if (now - this.t > MAX_CATCHUP) this.t = now - MAX_CATCHUP;
        while (this.t + TICK <= now && this.phase === 'playing') { this.t += TICK; this.tick(TICK, this.t); }
    }

    message() {
        if (this.phase === 'idle') return 'Start a game!';
        const n = this.players[0]?.name;
        if (this.phase === 'ready') return 'Get ready…';
        if (this.phase === 'playing') return `${n}: ${this.score} point${this.score === 1 ? '' : 's'}, level ${this.level}`;
        return `${this.reason} ${n} scored ${this.score}.`;
    }

    status() {
        const now = this.t || 0;
        const bonus = [];
        if (this.wideUntil > now) bonus.push(BONUS.wide);
        if (this.slowUntil > now) bonus.push(BONUS.slow);
        return { game: this.id, players: this.players.map((p) => ({ id: p.id, name: p.name })), score: this.score, best: this.best,
            level: this.level, lives: this.lives, left: this.left, balls: this.balls.length, bonus,
            pos: Math.round((this.px / this.W) * 1000) / 1000, sensor: sensor.state(), ctl: this.ctl,
            startsAt: this.phase === 'ready' ? this.next : null, endsAt: this.phase === 'playing' ? this.endsAt : null };
    }

    render(out, w, h, now) {
        const set = painter(out, w, h), t = now / 1000, u = this.u, W = this.W, H = this.H;
        const ox = Math.floor((w - W * u) / 2), oy = Math.floor((h - H * u) / 2);
        const rect = (x0, y0, x1, y1, c, k = 1) => { for (let y = Math.floor(y0); y < y1; y++) for (let x = Math.floor(x0); x < x1; x++) set(x, y, c, k); };
        const fpx = (fx, fy, c, k = 1) => rect(ox + fx * u, oy + fy * u, ox + fx * u + u, oy + fy * u + u, c, k);
        const over = this.phase === 'over', flash = over && Math.floor((now - this.died) / 250) % 2 === 0;
        // falling snow (a theme pack: its own), dim, behind everything
        if (BACK !== 'none') for (let i = 0, n = Math.max(3, Math.floor((W * H) / 70)); i < n; i++) {
            const a = (i * 0.6180339887) % 1, b = (i * 0.3819660113 * 7) % 1;
            if (BACK === 'snow' || !BACK_COL[BACK]) {
                const fy = (b * H + t * (0.6 + a) * 1.5) % H, fx = (a * W + Math.sin(t * 0.7 + i) * 0.8 + W) % W;
                fpx(Math.floor(fx), Math.floor(fy), [45, 55, 80]);
                continue;
            }
            const cols = BACK_COL[BACK], c = cols[i % cols.length];
            if (BACK === 'stars') { fpx(Math.floor(a * W), Math.floor(b * H), c, 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * (1 + (i % 5) * 0.4) + i))); continue; }
            const up = BACK === 'bubbles', slow = BACK === 'bats' ? 0.5 : BACK === 'leaves' || BACK === 'petals' ? 0.8 : 1.5;
            const sway = BACK === 'leaves' || BACK === 'petals' ? 2 : BACK === 'bats' ? 2.5 : 0.8;
            let fy = (b * H + t * (0.6 + a) * slow) % H;
            if (up) fy = H - 1 - fy;
            if (BACK === 'bats') fy = (b * H + Math.sin(t * 2 + i) * 1.5 + H) % H;
            const fx = (a * W + (BACK === 'bats' ? t * (0.5 + a) : 0) + Math.sin(t * 0.7 + i) * sway + W * 4) % W;
            fpx(Math.floor(fx), Math.floor(fy), c);
            if (BACK === 'bats' && Math.floor(t * 6 + i) % 2) { fpx((Math.floor(fx) + 1) % W, Math.max(0, Math.floor(fy) - 1), c); fpx((Math.floor(fx) + W - 1) % W, Math.max(0, Math.floor(fy) - 1), c); }
        }
        // a level cleared: the field's sides blink white
        if (this.levelAt && now - this.levelAt < 1500 && Math.floor((now - this.levelAt) / 200) % 2 === 0) {
            for (let y = 0; y < H; y++) { fpx(0, y, WHITE, 0.6); fpx(W - 1, y, WHITE, 0.6); }
        }
        // the ice blocks
        const ice = hexRgb(this.s.iceColor), tough = hexRgb(this.s.toughColor);
        const gap = u >= 3 ? 1 : 0;
        for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
            const b = this.grid[r]?.[c];
            if (!b) continue;
            const x0 = ox + (this.bx + c * this.bw) * u, y0 = oy + (this.top + r * this.bh) * u;
            const x1 = x0 + this.bw * u - gap, y1 = y0 + this.bh * u - gap;
            let col = b.t === 3 ? GOLD : b.t === 2 ? (b.hp > 1 ? tough : mix(tough, ice, 0.5)) : mix(ice, WHITE, (r % 3) * 0.22);
            if (b.t === 3) col = mix(GOLD, WHITE, 0.25 * (0.5 + 0.5 * Math.sin(t * 5 + c)));
            rect(x0, y0, x1, y1, col);
            if (!gap && this.bw >= 3) rect(x0 + (this.bw - 1) * u, y0, x1, y1, col, 0.4);   // a darker edge: the blocks stay apart
            if (b.t === 3) { const mx = x0 + Math.floor((this.bw * u - gap) / 2); rect(mx, y0, mx + Math.max(1, Math.floor(u / 2)), y1, RIBBON); }
            if (b.t === 2 && b.hp === 1) set(x0 + Math.floor((x1 - x0) / 3), y0 + Math.floor((y1 - y0) / 2), [10, 20, 60]);   // a crack
        }
        // the presents falling
        for (const p of this.drops) {
            const fx = Math.floor(p.x), fy = Math.floor(p.y);
            fpx(fx, fy, Math.floor(t * 6) % 2 ? GOLD : RIBBON);
        }
        // the sled: a bar with its runners curled up at the front and back (a theme pack: both ends raised, or a flat bar)
        const sled = hexRgb(this.s.sledColor), pw = this.pw(now);
        const x0 = this.px - pw / 2;
        const sc = flash ? WHITE : sled;
        rect(ox + x0 * u, oy + this.PY * u, ox + (x0 + pw) * u, oy + H * u, sc);
        if (SLED !== 'bar') {
            const basket = SLED === 'basket', k1 = basket ? 1 : 0.5, k2 = basket ? 1 : 0.6, eh = basket ? u : Math.ceil(u / 2), ew = Math.ceil(u / 2);
            if (H >= 16 && u === 1) { set(ox + x0, oy + this.PY - 1, sc, k1); set(ox + x0 + pw - 1, oy + this.PY - 1, sc, k1); }
            else if (u > 1) { rect(ox + x0 * u, oy + this.PY * u - eh, ox + x0 * u + ew, oy + this.PY * u, sc, k2); rect(ox + (x0 + pw) * u - ew, oy + this.PY * u - eh, ox + (x0 + pw) * u, oy + this.PY * u, sc, k2); }
        }
        // a ball just lost: the bottom glows red
        if (this.lostAt && now - this.lostAt < 600 && !over) for (let x = 0; x < W; x++) if (Math.abs(x + 0.5 - this.px) > pw / 2) fpx(x, H - 1, [255, 0, 0], 0.5);
        // the snowballs (on the sled while it waits to be served)
        const ballC = hexRgb(this.s.ballColor);
        const balls = this.serveAt && this.phase === 'playing' ? [{ x: this.px, y: this.PY - 0.5 }] : this.phase === 'ready' ? [{ x: this.px, y: this.PY - 0.5 }] : this.balls;
        const blink = this.phase === 'ready' && Math.floor((now - this.t0) / 333) % 2;
        for (const b of balls) {
            const c = blink ? sled : flash ? [255, 60, 60] : ballC;
            if (u >= 3) {   // a round snowball at its exact place, soft edges
                const cx = ox + b.x * u, cy = oy + b.y * u, rr = u * 0.6;
                for (let y = Math.floor(cy - rr - 1); y <= cy + rr + 1; y++) for (let x = Math.floor(cx - rr - 1); x <= cx + rr + 1; x++) {
                    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy), a = Math.max(0, Math.min(1, rr + 0.5 - d));
                    if (a > 0) set(x, y, c, a);
                }
            } else fpx(Math.floor(b.x), Math.min(H - 1, Math.floor(b.y)), c);
        }
    }
}
