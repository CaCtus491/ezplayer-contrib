// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * The rules of Present Stack, with nothing of the player in them (the phones' page takes this file too, for the shapes):
 * a stack of `w` x `h` squares where presents of 4 squares fall, one at a time, from a fair shuffled bag of the 7 shapes.
 * A present moves left and right, turns (with a small table of nudges when a wall or the stack is in the way), falls
 * faster (soft) or at once (hard), and can be put aside (hold) once per present. A full row flashes and is delivered;
 * the rows above drop. In a versus game, clearing 2 or more rows at once sends rows of coal to the other stack.
 *
 * Squares: 0 empty, 1..7 a present's colour (its shape + 1), 8 coal. A present: { k: shape 0..6, r: turn 0..3, x, y }
 * (x to the right, y down; squares above the top, y < 0, are in the air and free).
 */

// the 7 shapes of 4 squares, each in a box of n x n, as first seen (turned 0)
export const SHAPE_NAMES = ['long', 'cube', 'peak', 'step', 'stair', 'hook', 'crook'];
const BASE = [
    { n: 4, c: [[0, 1], [1, 1], [2, 1], [3, 1]] },   // long
    { n: 2, c: [[0, 0], [1, 0], [0, 1], [1, 1]] },   // cube
    { n: 3, c: [[1, 0], [0, 1], [1, 1], [2, 1]] },   // peak
    { n: 3, c: [[1, 0], [2, 0], [0, 1], [1, 1]] },   // step
    { n: 3, c: [[0, 0], [1, 0], [1, 1], [2, 1]] },   // stair
    { n: 3, c: [[2, 0], [0, 1], [1, 1], [2, 1]] },   // hook
    { n: 3, c: [[0, 0], [0, 1], [1, 1], [2, 1]] },   // crook
];
/** SHAPES[k][r]: the squares of shape k turned r times clockwise, in its box */
export const SHAPES = BASE.map(({ n, c }) => {
    const out = [c];
    for (let r = 1; r < 4; r++) out.push(out[r - 1].map(([x, y]) => [n - 1 - y, x]));
    return out;
});
export const BOX = BASE.map((b) => b.n);
export const COAL = 8;

// our own small table of nudges for a turn that does not fit where it is: in place, one to the side, one up, both, two
// to the side (the long one needs that against a wall)
export const KICKS = [[0, 0], [1, 0], [-1, 0], [0, -1], [1, -1], [-1, -1], [2, 0], [-2, 0]];

export const CLEAR_MS = 450;            // a full row flashes gold, then sparkles away
export const LOCK_MS = 500;             // a present that touched down can still slide this long
export const LOCK_RESETS = 15;          // ...and a move or a turn gives it that time again, this many times
export const SOFT_MS = 40;              // a row this often while falling faster
export const SOFT_HOLD_MS = 650;        // "falling faster" lasts this long after the last softOn (the phone repeats it)
export const SPEEDS = { gentle: 1000, normal: 800, quick: 550 };   // ms a row at level 1
export const POINTS = [0, 100, 300, 500, 800];                     // 1 to 4 rows at once, times the level
export const SENDS = [0, 0, 1, 2, 4];                              // coal rows sent for 1 to 4 rows at once

/** a small seeded random generator (both stacks of a versus game get the same presents) */
export function rng(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** the fair bag: the 7 shapes shuffled, then the next 7 shuffled, and so on */
export class Bag {
    constructor(seed) { this.r = rng(seed); this.left = []; }
    next() {
        if (!this.left.length) {
            const b = [0, 1, 2, 3, 4, 5, 6];
            for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(this.r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
            this.left = b;
        }
        return this.left.shift();
    }
}

/** ms a row at this level: 20% quicker each level, never under 60 ms */
export function fallMs(speed, level) {
    const base = SPEEDS[speed] ?? SPEEDS.normal;
    return Math.max(60, Math.round(base * Math.pow(0.8, Math.max(0, level - 1))));
}

export const cellsOf = (p) => SHAPES[p.k][p.r].map(([cx, cy]) => [p.x + cx, p.y + cy]);

/** where a new present of shape k starts: in the middle, its top row on the top row of the stack */
export function spawnOf(k, w) {
    const top = Math.min(...SHAPES[k][0].map(([, y]) => y));
    return { k, r: 0, x: Math.floor((w - BOX[k]) / 2), y: -top || 0 };
}

/** one player's stack */
export class Stack {
    constructor({ w = 10, h = 20, seed = 1, level = 1, rowsPerLevel = 10, speed = 'normal', preview = 3 } = {}) {
        this.w = w; this.h = h; this.startLevel = level; this.rowsPerLevel = rowsPerLevel; this.speed = speed; this.preview = preview;
        this.grid = Array.from({ length: h }, () => new Uint8Array(w));
        this.bag = new Bag(seed);
        this.gapRng = rng((seed ^ 0x5bd1e995) >>> 0);
        this.queue = [];
        this.cur = null; this.hold = -1; this.holdUsed = false;
        this.score = 0; this.lines = 0; this.level = level; this.pieces = 0; this.best = 0;
        this.pending = 0; this.sent = 0; this.over = false; this.overAt = 0;
        this.clearing = null; this.lastClear = null;
        this.fallAt = 0; this.lockAt = null; this.resets = 0; this.softUntil = 0;
        this.fill();
    }

    fill() { while (this.queue.length < this.preview) this.queue.push(this.bag.next()); }

    /** the present fits there: inside the walls and the floor, on no square of the stack (above the top is free) */
    fits(p) {
        for (const [x, y] of cellsOf(p)) {
            if (x < 0 || x >= this.w || y >= this.h) return false;
            if (y >= 0 && this.grid[y][x]) return false;
        }
        return true;
    }

    /** the next present (from the bag, or the one held) at the top; the stack is over when it does not fit */
    spawn(now, k = null) {
        if (k === null) { k = this.queue.shift(); this.fill(); }
        const p = spawnOf(k, this.w);
        this.cur = p; this.lockAt = null; this.resets = 0; this.fallAt = now + this.interval(now);
        if (!this.fits(p)) { this.topOut(now); return false; }
        return true;
    }

    topOut(now) { if (!this.over) { this.over = true; this.overAt = now; } }

    interval(now) {
        const f = fallMs(this.speed, this.level);
        return now < this.softUntil ? Math.min(f, SOFT_MS) : f;
    }

    grounded() { return !!this.cur && !this.fits({ ...this.cur, y: this.cur.y + 1 }); }

    /** after a move or a turn: touching down starts (or, a limited number of times, restarts) the time to slide */
    afterShift(now) {
        if (this.grounded()) {
            if (this.lockAt === null) this.lockAt = now + LOCK_MS;
            else if (this.resets < LOCK_RESETS) { this.resets++; this.lockAt = now + LOCK_MS; }
        } else this.lockAt = null;
    }

    canAct() { return !this.over && !!this.cur && !this.clearing; }

    move(dx, now) {
        if (!this.canAct()) return false;
        const p = { ...this.cur, x: this.cur.x + dx };
        if (!this.fits(p)) return false;
        this.cur = p; this.afterShift(now);
        return true;
    }

    /** a turn (dir 1 clockwise, -1 the other way), nudged by the table when it does not fit where it is */
    rotate(dir, now) {
        if (!this.canAct()) return false;
        if (this.cur.k === 1) return true;   // the cube looks the same every way
        const r = (this.cur.r + (dir < 0 ? 3 : 1)) % 4;
        for (const [dx, dy] of KICKS) {
            const p = { ...this.cur, r, x: this.cur.x + dx, y: this.cur.y + dy };
            if (this.fits(p)) { this.cur = p; this.afterShift(now); return true; }
        }
        return false;
    }

    /** falling faster for a while (the phone repeats it while the button is held) */
    soft(on, now) {
        if (this.over) return;
        this.softUntil = on ? now + SOFT_HOLD_MS : 0;
        if (on && this.cur && this.fallAt > now + SOFT_MS) this.fallAt = now + SOFT_MS;
    }

    /** the row the present would land on */
    ghostY() {
        if (!this.cur) return null;
        let y = this.cur.y;
        while (this.fits({ ...this.cur, y: y + 1 })) y++;
        return y;
    }

    /** straight down and locked: 2 points a row */
    drop(now) {
        if (!this.canAct()) return 0;
        const y = this.ghostY(), rows = y - this.cur.y;
        this.cur = { ...this.cur, y };
        this.score += 2 * rows;
        return this.lock(now);
    }

    /** put the present aside (or swap with the one aside): once per present */
    holdPiece(now) {
        if (!this.canAct() || this.holdUsed) return false;
        const k = this.cur.k, h = this.hold;
        this.hold = k; this.holdUsed = true;
        this.spawn(now, h >= 0 ? h : null);
        return true;
    }

    /** the present becomes part of the stack; full rows start to flash. -> coal rows to send */
    lock(now) {
        const cells = cellsOf(this.cur), colour = this.cur.k + 1;
        this.cur = null; this.lockAt = null; this.holdUsed = false; this.pieces++;
        let above = true;
        for (const [x, y] of cells) { if (y >= 0) { this.grid[y][x] = colour; above = false; } }
        if (above) { this.topOut(now); return 0; }
        const rows = [];
        for (let y = 0; y < this.h; y++) if (this.grid[y].every((c) => c)) rows.push(y);
        if (!rows.length) {
            this.addPending(now);
            if (!this.over) this.spawn(now);
            return 0;
        }
        const n = Math.min(4, rows.length);
        this.score += POINTS[n] * this.level;
        this.lines += rows.length;
        this.level = this.startLevel + Math.floor(this.lines / this.rowsPerLevel);
        this.clearing = { rows, at: now };
        this.lastClear = { n: rows.length, at: now };
        // rows of coal on the way here are cancelled first; what is left goes to the other stack
        let send = SENDS[n];
        const cancel = Math.min(send, this.pending);
        this.pending -= cancel; send -= cancel;
        this.sent += send;
        return send;
    }

    /** coal on its way here arrives when a present lands without clearing a row */
    addPending(now) {
        if (this.pending > 0) { const n = this.pending; this.pending = 0; this.garbage(n, now); }
    }

    /** n rows of coal pushed in at the bottom, each with one gap (the same gap for one lot) */
    garbage(n, now) {
        n = Math.min(n, this.h);
        const gap = Math.floor(this.gapRng() * this.w);
        for (let i = 0; i < n; i++) {
            const top = this.grid.shift();
            if (top.some((c) => c)) this.topOut(now);   // pushed over the top
            const row = new Uint8Array(this.w).fill(COAL);
            row[gap] = 0;
            this.grid.push(row);
        }
        if (this.cur && !this.fits(this.cur)) {         // the falling present is pushed up with the stack, if it can be
            let p = this.cur;
            for (let i = 0; i < n && !this.fits(p); i++) p = { ...p, y: p.y - 1 };
            if (this.fits(p)) this.cur = p; else this.topOut(now);
        }
    }

    /** the clock: gravity, the time to slide, the flashing rows. -> coal rows to send */
    tick(now) {
        if (this.over) return 0;
        if (this.clearing) {
            if (now - this.clearing.at < CLEAR_MS) return 0;
            const keep = this.grid.filter((_, y) => !this.clearing.rows.includes(y));
            while (keep.length < this.h) keep.unshift(new Uint8Array(this.w));
            this.grid = keep;
            this.clearing = null;
            this.addPending(now);
            if (!this.over) this.spawn(now);
            return 0;
        }
        if (!this.cur) return 0;
        let guard = 0;
        while (now >= this.fallAt && this.cur && guard++ < 40) {
            const p = { ...this.cur, y: this.cur.y + 1 };
            if (this.fits(p)) {
                this.cur = p;
                if (now < this.softUntil) this.score += 1;
                this.fallAt += this.interval(now);
                if (this.grounded()) { if (this.lockAt === null) this.lockAt = now + LOCK_MS; }
            } else {
                if (this.lockAt === null) this.lockAt = now + LOCK_MS;
                this.fallAt = now + this.interval(now);
                break;
            }
        }
        if (now - this.fallAt > 1000) this.fallAt = now + this.interval(now);
        if (this.cur && this.lockAt !== null && now >= this.lockAt) {
            if (this.grounded()) return this.lock(now);
            this.lockAt = null;
        }
        return 0;
    }

    /** how tall the stack is (rows from the floor up to its highest square) */
    height() { for (let y = 0; y < this.h; y++) if (this.grid[y].some((c) => c)) return this.h - y; return 0; }
}
