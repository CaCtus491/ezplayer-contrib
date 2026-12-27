// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Present Stack: wrapped presents of 4 squares fall into the sleigh on a matrix of the show, and a visitor moves and
 * turns them from the phone so they fill whole rows; a full row flashes gold and is delivered. Alone, or two phones
 * against each other (👥 Versus): two stacks side by side on the matrix, or one on each of two matrices, and clearing
 * 2 or more rows at once sends rows of coal to the other stack; the last one standing wins.
 *
 * The rules are in rules.mjs (the phones' page takes that file too). The phones send what to do (act: left, right, cw,
 * ccw, softOn, softOff, drop, hold); the app is the one that decides. While friends join, and in the count-in, the
 * lights show a few presents slowly stacking up on a softly glowing background; at the end the stack fades row by row
 * and a short party in the presents' colours follows.
 */

import { cleanEnd } from './ending.mjs';
import { THEME } from './theme.mjs';
import { painter, cleanName, num, hex, hexRgb } from './player.mjs';
import { sensor, SENSOR_DEFAULTS, cleanSensor } from './sensor.mjs';
import { Stack, cellsOf, SHAPES, COAL, CLEAR_MS, SPEEDS, rng } from './rules.mjs';

export const minSize = { w: 10, h: 12 };
const TC = THEME.colors ?? {};
const GREETING = THEME.greeting ?? 'Merry Christmas!';
export const TITLE = THEME.title ?? 'Present Stack';
export const WORDS = { look: THEME.look ?? 'presents', one: THEME.one ?? 'present', junk: THEME.junk ?? 'coal', place: THEME.place ?? 'sleigh' };
WORDS.places = THEME.places ?? WORDS.place + 's';
const SLEIGH = hexRgb(hex(THEME.sleigh, '8a3a1c'));
const COLOR_DEFAULTS = ['e8302e', '2fbf5a', 'f2c12e', '3a7bff', 'a35cff', 'ff6fb5', 'd8dde6'];
const READY_MS = 3000;               // the count-in
const FADE_MS = 1600;                // the stack fades row by row at the end
const BODY_STEP_MS = 120;            // a present follows a body-sensor player one column this often
const ACTS = ['left', 'right', 'cw', 'ccw', 'softOn', 'softOff', 'drop', 'hold'];

const DEFAULTS = { ...SENSOR_DEFAULTS, target: '', target2: '', boardWidth: 10, startLevel: 1, rowsPerLevel: 10, speed: 'normal',
    ghost: true, versus: true, garbage: true, tilt: true, lobbySecs: 30, idleSecs: 60, partySecs: 8, coal: hex(TC.coal, '505060') };
for (let i = 0; i < 7; i++) DEFAULTS['color' + (i + 1)] = hex(TC['color' + (i + 1)], COLOR_DEFAULTS[i]);

// a select gives its value as text ("10"); a number field as a number
const numOf = (v, lo, hi, d) => num(typeof v === 'string' && v.trim() !== '' ? Number(v) : v, lo, hi, d);

function cleanGame(raw) {
    const s = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim();
    if (typeof raw.target2 === 'string') s.target2 = raw.target2.trim().slice(0, 120);
    if (s.target2 === s.target) s.target2 = '';
    s.boardWidth = numOf(raw.boardWidth, 8, 12, s.boardWidth);
    s.startLevel = numOf(raw.startLevel, 1, 10, s.startLevel);
    s.rowsPerLevel = numOf(raw.rowsPerLevel, 5, 20, s.rowsPerLevel);
    if (typeof raw.speed === 'string' && Object.hasOwn(SPEEDS, raw.speed)) s.speed = raw.speed;
    for (const k of ['ghost', 'versus', 'garbage', 'tilt']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    s.lobbySecs = numOf(raw.lobbySecs, 10, 120, s.lobbySecs);
    s.idleSecs = numOf(raw.idleSecs, 20, 300, s.idleSecs);
    s.partySecs = numOf(raw.partySecs, 3, 30, s.partySecs);
    for (let i = 1; i <= 7; i++) s['color' + i] = hex(raw['color' + i], s['color' + i]);
    s.coal = hex(raw.coal, s.coal);
    cleanSensor(raw, s);
    return s;
}

// the season's greeting goes into the ending's words ({greeting}), so the same settings page serves every pack
export const END_TEXTS = { endWinText: '{winner} wins the stack! {greeting}', endLoseText: 'All wrapped up: {score} points. {greeting}',
    endRecordText: 'New record: {score}! {greeting}' };
export function cleanSettings(raw) {
    const s = cleanEnd(raw, cleanGame(raw), END_TEXTS);
    for (const k of Object.keys(END_TEXTS)) s[k] = String(s[k]).replace(/\{greeting\}/g, GREETING).replace(/\s+/g, ' ').trim();
    return s;
}

const ctlOf = (d, s) => (d && d.control === 'body' ? 'body' : d && d.control === 'tilt' && s.tilt ? 'tilt' : 'finger');
const NO_SENSOR = 'The body sensor is not answering: play with the finger or tilt.';
// the local date (not UTC, which turns the day in the evening in the Americas)
const day = (now) => { const d = new Date(now); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const WHITE = [255, 255, 255], GOLD = [255, 200, 60];
function hash(a, b, c) {
    let n = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 1274126177)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1103515245);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// digits of 3 x 5 pixels for the score on the lights
const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001',
    '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'];
function digit(set, d, x, y, col, sc = 1, k = 1) {
    const g = DIGITS[d];
    if (!g) return;
    for (let r = 0; r < 5; r++) for (let q = 0; q < 3; q++) if (g[r * 3 + q] === '1')
        for (let a = 0; a < sc; a++) for (let b = 0; b < sc; b++) set(x + q * sc + b, y + r * sc + a, col, k);
}

/** how many rows the stack has on a w x h matrix with n stacks side by side, cols squares wide: 20 when they fit, fewer
 * (16 at the least) to give the squares more pixels, fewer still (12 at the least) on a very low matrix */
export function fitRows(w, h, n, cols) {
    for (let c = Math.max(1, Math.floor(h / 12)); c >= 1; c--) {
        const rows = Math.min(20, Math.floor(h / c));
        if (rows < 16 && c > 1) continue;
        if (n * c * cols + (n - 1) * 3 <= w) return Math.max(Math.min(12, h), rows);
    }
    return Math.min(20, h);
}

/** where n stacks of cols x rows squares go on a w x h matrix: the size of a square, the stacks, the walls of the
 * sleigh, and a side panel (the next present, the one held, the score) where there is room */
export function layout(w, h, n, cols, rows) {
    let c = 1;
    for (let k = Math.max(1, Math.floor(h / rows)); k >= 1; k--) if (n * k * cols + (n - 1) * 3 <= w) { c = k; break; }
    const bw = c * cols, bh = c * rows, oy = Math.max(0, h - bh - (h - bh >= 2 ? 1 : 0));   // sitting on the floor of the sleigh
    const pc = c >= 4 ? 2 : 1, pw = Math.max(4 * pc, 11);
    const free = w - n * bw;
    const walls = free >= 2 * n + (n - 1) ? 1 : 0;
    const panel = free >= n * (2 * walls + pw + 2) + (n - 1) * 3;
    const boards = [], panels = [];
    const total = n * (bw + 2 * walls) + (n - 1) * (walls ? 1 : 3) + (panel ? n * (pw + 2) : 0);
    let x = Math.floor((w - total) / 2);
    for (let i = 0; i < n; i++) {
        const leftPanel = panel && n > 1 && i === 0;
        if (leftPanel) { panels.push({ x, y: oy, w: pw, h: Math.min(bh, h - oy), pc }); x += pw + 2; }
        x += walls;
        boards.push({ ox: x, oy });
        x += bw + walls;
        if (panel && !leftPanel) { panels.push({ x: x + 2, y: oy, w: pw, h: Math.min(bh, h - oy), pc }); x += pw + 2; }
        if (!panel) panels.push(null);
        if (i < n - 1) x += walls ? 1 : 3;
    }
    return { c, bw, bh, boards, panels, walls, floor: oy + bh < h };
}

const newPlayer = (id, name, ctl, now) => ({ id, name, ctl, left: false, lastAct: now });

export class Game {
    static heartbeat = true;   // a waiting player whose page was closed is taken out (player.mjs)
    static lib = null;         // the player's app library (main.mjs puts it here): the second matrix's lease
    static seconds = new Set();   // second leases open (closed when the app stops)

    constructor(s) {
        this.s = s; this.id = 0; this.statusMs = 200; this.mw = 32; this.mh = 32;
        this.best = []; this.bestDay = '';
        this.size2 = null; this.size2For = ''; this.size2At = -Infinity;
        this.lease2 = null; this.lease2Busy = false; this.lease2Fails = 0; this.lease2At = -Infinity;
        this.reset();
    }

    size(w, h) { this.mw = w; this.mh = h; }
    cols() { return [1, 2, 3, 4, 5, 6, 7].map((i) => this.s['color' + i]); }

    reset() {
        this.phase = 'idle';
        this.players = []; this.stacks = [];
        this.mode = '';
        this.lobbyEndsAt = null; this.startsAt = null; this.t0 = 0;
        this.winner = 0; this.reason = ''; this.counted = false; this.newBest = false; this.diedAt = 0; this.until = 0;
        this.split = false; this.cols_ = this.s.boardWidth; this.rows = 20;
        this.demo = null; this.bodyAt = 0; this.usesBy = this.usesBy ?? {};
    }

    /** two matrices in a versus game: the second one is set and its size known */
    canSplit() { return !!(this.s.target2 && Game.lib && this.size2 && this.size2For === this.s.target2); }

    handle(client, d, now) {
        if (client === 'cpu') return 'Please reload the page.';
        const me = this.players.findIndex((p) => p.id === client);
        if (d.type === 'new') {
            if (this.phase === 'lobby') return me >= 0 ? 'You are in the game: tap Start now, or wait for a friend.' : 'A game is open: tap Join the game.';
            if (this.phase === 'ready' || this.phase === 'playing') return 'A game is already on. Wait for it to end.';
            const ctl = ctlOf(d, this.s);
            if (ctl === 'body' && !sensor.ok()) return NO_SENSOR;
            const mode = d.mode === 'versus' ? 'versus' : 'alone';
            if (mode === 'versus' && !this.s.versus) return 'Versus games are switched off.';
            this.reset();
            this.id += 1;
            this.mode = mode;
            this.split = mode === 'versus' && this.canSplit();
            this.players = [newPlayer(client, cleanName(d.name, 'Player 1'), ctl, now)];
            if (mode === 'alone') this.ready(now);
            else { this.phase = 'lobby'; this.lobbyEndsAt = now + this.s.lobbySecs * 1000; this.t0 = now; this.fit(2); }
            return '';
        }
        if (d.type === 'join') {
            if (this.phase !== 'lobby') return 'There is no game waiting for a friend.';
            if (me >= 0) return 'You are already in this game. Ask a friend to join from their phone.';
            if (this.players.length >= 2) return 'The game is full.';
            const ctl = ctlOf(d, this.s);
            if (ctl === 'body' && !sensor.ok()) return NO_SENSOR;
            this.players.push(newPlayer(client, cleanName(d.name, 'Player 2'), ctl, now));
            this.ready(now);
            return '';
        }
        if (me < 0) return d.type === 'act' ? 'You are watching this game.' : '';
        const p = this.players[me];
        if (d.type === 'start') { if (this.phase === 'lobby') this.ready(now); return ''; }
        if (d.type === 'act') {
            if (this.phase !== 'playing' || p.left || typeof d.a !== 'string' || !ACTS.includes(d.a)) return '';
            p.lastAct = now;
            this.act(me, d.a, now);
            return '';
        }
        if (d.type === 'quit') {
            if (this.phase === 'lobby') {
                this.players.splice(me, 1);
                if (!this.players.length) this.reset();
            } else if (this.phase === 'ready' || this.phase === 'playing') {
                if (this.players.length < 2) { this.finish(now, false, 'You stopped the game.'); return ''; }
                p.left = true;
                this.stacks[me]?.topOut(now);
                if (this.players.every((x) => x.left)) this.finish(now, false, 'Everyone left the game.');
            }
        }
        return '';
    }

    /** the count-in: the stacks are made (the same presents for both in a versus game) */
    ready(now) {
        const s = this.s, n = this.players.length;
        if (n < 2) { this.split = false; this.mode = 'alone'; }
        this.fit(n);
        const cols = this.cols_, rows = this.rows;
        const seed = (Math.random() * 2 ** 31) >>> 0;
        this.stacks = this.players.map(() => new Stack({ w: cols, h: rows, seed, level: s.startLevel, rowsPerLevel: s.rowsPerLevel, speed: s.speed }));
        this.phase = 'ready'; this.lobbyEndsAt = null; this.startsAt = now + READY_MS;
        for (const p of this.players) p.lastAct = now;
        this.usesBy[this.mode] = (this.usesBy[this.mode] ?? 0) + 1;
    }

    /** the size of the stacks for n players: as wide as set (narrower only when it cannot fit), rows as fit the matrices */
    fit(n) {
        const onOne = n > 1 && !this.split ? 2 : 1;
        let cols = this.s.boardWidth;
        while (cols > 6 && onOne * cols + (onOne - 1) * 3 > this.mw) cols--;
        let rows = fitRows(this.mw, this.mh, onOne, cols);
        if (this.split) rows = Math.min(rows, fitRows(this.size2.w, this.size2.h, 1, cols));
        this.cols_ = cols; this.rows = rows;
    }

    act(i, a, now) {
        const st = this.stacks[i];
        if (!st || st.over) return;
        if (a === 'left') st.move(-1, now);
        else if (a === 'right') st.move(1, now);
        else if (a === 'cw') st.rotate(1, now);
        else if (a === 'ccw') st.rotate(-1, now);
        else if (a === 'softOn') st.soft(true, now);
        else if (a === 'softOff') st.soft(false, now);
        else if (a === 'hold') st.holdPiece(now);
        else if (a === 'drop') this.junk(i, st.drop(now));
    }

    /** coal rows cleared by stack i go to the other stack (versus, when the setting allows) */
    junk(i, n) {
        if (!n || this.mode !== 'versus' || !this.s.garbage) return;
        const o = this.stacks[1 - i], op = this.players[1 - i];
        if (o && !o.over && op && !op.left) o.pending += n;
    }

    /** body-sensor players: the falling present follows where they stand, one column at a time */
    useSensor(now) {
        sensor.configure(this.s);
        const body = (this.phase === 'ready' || this.phase === 'playing') && this.players.some((p) => p.ctl === 'body' && !p.left);
        sensor.tick(now, !body);
        if (!body || this.phase !== 'playing' || now - this.bodyAt < BODY_STEP_MS) return;
        this.bodyAt = now;
        const n = this.players.length;
        this.players.forEach((p, i) => {
            const st = this.stacks[i];
            if (p.ctl !== 'body' || p.left || !st?.cur) return;
            const pos = sensor.player(i, n);
            if (!pos) return;
            p.lastAct = now;
            const xs = cellsOf(st.cur).map(([x]) => x), mid = (Math.min(...xs) + Math.max(...xs)) / 2;
            const want = pos.u * (st.w - 1);
            if (want > mid + 0.6) st.move(1, now); else if (want < mid - 0.6) st.move(-1, now);
        });
    }

    /** how bright the game still is on the lights, 0 to 1 (player.mjs gives the lights back to the show at 0, and the phones
     * still show the result until the end): a game stopped, left or nobody playing gives the lights back at once; a real end
     * fades the stack, shows the party and fades out in its last second. */
    lights(now) {
        if (this.phase !== 'over') return 1;
        if (!this.counted) return 0;
        return clamp01((this.until - now) / 1000);
    }

    finish(now, counted, reason, winner = 0) {
        this.phase = 'over'; this.counted = counted; this.reason = reason; this.winner = winner;
        this.diedAt = now; this.until = now + FADE_MS + this.s.partySecs * 1000;
        this.startsAt = null; this.lobbyEndsAt = null;
        if (this.bestDay !== day(now)) { this.best = []; this.bestDay = day(now); }
        if (!counted) return;
        const before = this.best[0]?.score ?? 0;
        this.players.forEach((p, i) => { const sc = this.stacks[i]?.score ?? 0; if (!p.left && sc > 0) this.best.push({ name: p.name, score: sc }); });
        const top = Math.max(0, ...this.players.map((p, i) => (p.left ? 0 : this.stacks[i]?.score ?? 0)));
        this.newBest = before > 0 && top > before;
        this.best.sort((a, b) => b.score - a.score); this.best = this.best.slice(0, 5);
    }

    /** who is still playing in a versus game; the end when one is left standing (or a stack alone tops out) */
    checkEnd(now) {
        const live = this.players.map((p, i) => (!p.left && !this.stacks[i].over ? i : -1)).filter((i) => i >= 0);
        const someoneLeft = this.players.some((p) => p.left);
        const nameOf = (i) => this.players[i]?.name ?? 'Player';
        if (this.players.length < 2 || someoneLeft) {          // alone (or the friend left): until the stack tops out
            if (!live.length) {
                const i = this.players.findIndex((p) => !p.left);
                if (i < 0) this.finish(now, false, 'Everyone left the game.');
                else this.finish(now, true, `The ${WORDS.place} is full! ${nameOf(i)} scored ${this.stacks[i].score}.`, 0);
            }
            return;
        }
        if (live.length === 1) { this.finish(now, true, `${nameOf(1 - live[0])}'s ${WORDS.place} is full.`, live[0] + 1); return; }
        if (!live.length) {   // both at the same moment: the higher score
            const [a, b] = this.stacks.map((st) => st.score);
            this.finish(now, true, `Both ${WORDS.places} are full!`, a === b ? 0 : a > b ? 1 : 2);
        }
    }

    /** what happened, for the ending: alone, a new best of the day or "all wrapped up"; versus, who won */
    outcome() {
        if (!this.counted) return null;
        if (this.winner) { const i = this.winner - 1; return { kind: 'win', vars: { winner: this.players[i].name, colour: '', score: this.stacks[i].score } }; }
        const i = Math.max(0, this.players.findIndex((p) => !p.left)), p = this.players[i], sc = this.stacks[i]?.score ?? 0;
        if (this.players.length > 1 && !this.players.some((x) => x.left)) return { kind: 'win', vars: { winner: this.players.map((x) => x.name).join(' & '), colour: '', score: sc } };
        return { kind: this.newBest ? 'record' : 'lose', vars: { winner: p?.name ?? 'Player', colour: '', score: sc } };
    }

    /** the game for the statistics (player.mjs sends it when the game ends): null when it did not really end */
    statResult() {
        if (!this.counted) return null;
        const w = this.winner ? this.players[this.winner - 1] : null;
        return { players: this.players.map((p, i) => ({ name: p.name, score: this.stacks[i]?.score ?? 0 })), winner: w ? w.name : '', cpuWon: false, what: this.mode };
    }

    step(now) {
        this.useSensor(now);
        this.watchSecond(now);
        if (this.phase === 'idle') return;
        if (this.phase === 'lobby') { this.demoStep(now); if (now > this.lobbyEndsAt) this.ready(now); return; }
        if (this.phase === 'over') { if (now > this.until) this.reset(); return; }
        if (this.phase === 'ready') {
            this.demoStep(now);
            if (now < this.startsAt) return;
            this.phase = 'playing'; this.startsAt = null; this.demo = null;
            this.stacks.forEach((st, i) => { if (!this.players[i].left) st.spawn(now); });
        }
        this.stacks.forEach((st, i) => { if (!this.players[i].left) this.junk(i, st.tick(now)); });
        this.checkEnd(now);
        if (this.phase === 'playing' && this.players.every((p) => p.left || now - p.lastAct > this.s.idleSecs * 1000)) this.finish(now, false, 'Nobody was playing.');
    }

    // ---- the gentle look while waiting: a few presents slowly stacking up by themselves
    demoStep(now) {
        if (!this.demo || this.demo.st.w !== this.cols_) {
            const st = new Stack({ w: this.cols_, h: this.rows, seed: (Math.random() * 2 ** 31) >>> 0, speed: 'gentle' });
            this.demo = { st, r: rng(this.id * 7 + 3), next: now, goal: null, fadeAt: 0 };
            st.spawn(now);
        }
        const d = this.demo, st = d.st;
        if (d.fadeAt) { if (now - d.fadeAt > 1500) this.demo = null; return; }
        if (now < d.next) return;
        d.next = now + 180;
        if (st.over || st.height() > st.h * 0.55) { d.fadeAt = now; return; }
        if (st.clearing) { st.tick(now); return; }
        if (!st.cur) { st.tick(now); return; }
        if (!d.goal || d.goal.k !== st.pieces) d.goal = { k: st.pieces, r: Math.floor(d.r() * 4), x: Math.floor(d.r() * st.w) };
        const g = d.goal;
        if (st.cur.r !== g.r && st.cur.k !== 1) st.rotate(1, now);
        else if (cellsOf(st.cur)[0][0] < g.x) { if (!st.move(1, now)) g.x = -1; }
        else if (cellsOf(st.cur)[0][0] > g.x && g.x >= 0) { if (!st.move(-1, now)) g.x = 99; }
        const p = { ...st.cur, y: st.cur.y + 1 };
        if (st.fits(p)) st.cur = p; else st.lock(now);
    }

    // ---- the second matrix (versus on two matrices): its size between games, its lease while a versus game is on
    watchSecond(now) {
        const s = this.s, lib = Game.lib;
        if (this.phase === 'idle' && s.target2 && lib && now - this.size2At > 10000) {
            this.size2At = now;
            const want = s.target2;
            Promise.resolve(lib.target(want)).then((t) => {
                let w = t?.width ?? t?.buffer?.width, h = t?.height ?? t?.buffer?.height;
                if (!t || !(w >= minSize.w && h >= minSize.h)) { this.size2 = null; return; }
                if (w * h > 40000) { const k = Math.sqrt(40000 / (w * h)); w = Math.max(minSize.w, Math.round(w * k)); h = Math.max(minSize.h, Math.round(h * k)); }
                this.size2 = { w, h, format: t.width ? 'grid' : t.buffer ? 'buffer' : 'grid', name: t.target ?? t.model ?? want };
                this.size2For = want;
            }).catch(() => { this.size2 = null; });
        }
        const want = this.split && this.phase !== 'idle' && this.lights(now) > 0;
        if (!want) { if (this.lease2) this.closeSecond(); return; }
        if (!this.lease2) {
            if (this.lease2Busy || now - this.lease2At < 3000) return;
            this.lease2Busy = true; this.lease2At = now;
            const z = this.size2;
            Promise.resolve(lib.lease({ target: z.name, format: z.format, width: z.w, height: z.h, name: 'present-stack:second', ttlMs: 10_000 }))
                .then((l) => {
                    if (!l) throw new Error('no answer');
                    if (!(this.split && this.phase !== 'idle')) { void l.close(); return; }
                    this.lease2 = l; this.lease2Fails = 0; Game.seconds.add(l);
                    console.log(`Second lease ${l.info?.id ?? ''} on ${z.name} (${l.width} x ${l.height})`);
                })
                .catch((e) => {
                    console.log(`Could not open the second matrix: ${e.message}; both stacks on the first one`);
                    this.split = false;   // both stacks on the first matrix (as big as fits)
                })
                .finally(() => { this.lease2Busy = false; });
            return;
        }
        if (this.lease2Busy) return;
        const l = this.lease2;
        l.payload.fill(0);
        this.paint(l.payload, l.width, l.height, now, [1]);
        const k = this.lights(now);
        if (k < 1) for (let i = 0; i < l.payload.length; i++) l.payload[i] *= k;
        this.lease2Busy = true;
        Promise.resolve(l.send()).then((ok) => {
            if (ok) this.lease2Fails = 0;
            else if (++this.lease2Fails >= 3) { console.log('Second matrix: frames refused, opening it again'); this.closeSecond(); }
        }).catch(() => {}).finally(() => { this.lease2Busy = false; });
    }

    closeSecond() {
        const l = this.lease2;
        this.lease2 = null;
        if (!l) return;
        Game.seconds.delete(l);
        if (!l.lost) Promise.resolve(l.close()).catch(() => {});
    }

    message() {
        const names = this.players.map((p) => p.name), L = WORDS.look;
        if (this.phase === 'idle') return `Stack the ${L}!`;
        if (this.phase === 'lobby') return `${names[0]} is waiting for a friend to join.`;
        if (this.phase === 'ready') return 'Get ready…';
        if (this.phase === 'playing') {
            return this.players.map((p, i) => `${p.name} ${this.stacks[i]?.score ?? 0}${p.left ? ' (left)' : ''}`).join(' · ');
        }
        if (!this.counted) return this.reason;
        if (this.winner) { const i = this.winner - 1; return `${names[i]} wins with ${this.stacks[i].score} points! ${this.reason}`; }
        return this.reason;
    }

    status() {
        const s = this.s;
        return {
            game: this.id, mode: this.mode, title: TITLE, words: WORDS,
            players: this.players.map((p, i) => {
                const st = this.stacks[i];
                return { id: p.id, name: p.name, ctl: p.ctl, left: p.left, score: st?.score ?? 0, lines: st?.lines ?? 0, level: st?.level ?? s.startLevel,
                    next: st ? st.queue.slice(0, 3) : [], hold: st?.hold ?? -1, holdUsed: !!st?.holdUsed, alive: !!st && !st.over, pending: st?.pending ?? 0,
                    height: st ? st.height() : 0 };
            }),
            lobbyEndsAt: this.lobbyEndsAt, startsAt: this.startsAt, winner: this.winner, counted: this.counted, newBest: this.newBest,
            best: this.best, colors: this.cols(), coal: s.coal, versus: s.versus, garbage: s.garbage, tilt: s.tilt, sensor: sensor.state(),
            cols: this.cols_, rows: this.rows, split: this.split, lobbySecs: s.lobbySecs,
        };
    }

    saveState() { return { best: this.best, day: this.bestDay }; }
    restore(st) {
        if (st && Array.isArray(st.best) && typeof st.day === 'string') {
            this.best = st.best.filter((b) => b && typeof b.name === 'string' && Number.isFinite(b.score)).slice(0, 5);
            this.bestDay = st.day;
        }
    }

    // ---- the lights
    render(out, w, h, now) {
        const two = this.mode === 'versus' && !this.split && (this.phase === 'lobby' || this.players.length > 1);
        const all = two ? [0, 1] : [0];
        this.paint(out, w, h, now, all);
    }

    /** draws the stacks `which` (indices) on a w x h frame */
    paint(out, w, h, now, which) {
        const set = painter(out, w, h), t = now / 1000;
        const cols = this.cols().map(hexRgb), coal = hexRgb(this.s.coal);
        const L = layout(w, h, which.length, this.cols_, this.rows);
        const waiting = this.phase === 'lobby' || this.phase === 'ready';
        if (waiting) this.glow(set, w, h, t, cols);
        const over = this.phase === 'over', fadeT = over ? now - this.diedAt : 0;
        which.forEach((idx, slot) => {
            const { ox, oy } = L.boards[slot];
            this.frame(set, L, ox, oy, idx, now);
            if (waiting) {
                const st = this.demo?.st;
                const k = this.demo?.fadeAt ? clamp01(1 - (now - this.demo.fadeAt) / 1200) : 1;
                if (st && this.phase === 'lobby') this.drawStack(set, st, L, ox, oy, now, cols, coal, { ghost: false, k: 0.75 * k });
                if (this.phase === 'ready') {
                    const n = Math.max(1, Math.ceil((this.startsAt - now) / 1000));
                    const sc = Math.max(1, Math.floor(Math.min(L.bw / 4, L.bh / 7)));
                    digit(set, n, ox + Math.floor((L.bw - 3 * sc) / 2), oy + Math.floor((L.bh - 5 * sc) / 2), GOLD, sc, 0.6 + 0.4 * Math.sin(t * 9));
                }
            } else {
                const st = this.stacks[idx];
                if (st) {
                    const left = this.players[idx]?.left;
                    this.drawStack(set, st, L, ox, oy, now, cols, coal, { ghost: this.s.ghost && !over, k: left ? 0.25 : 1, fade: over ? fadeT : st.over && !left ? now - st.overAt : -1 });
                }
            }
            const pn = L.panels[slot];
            if (pn && this.stacks[idx]) this.drawPanel(set, pn, this.stacks[idx], cols, now);
        });
        if (over && this.counted && fadeT > FADE_MS) this.party(set, w, h, now, cols, L, which);
    }

    /** a soft glow over the whole matrix while waiting, drifting through the presents' colours (never dark) */
    glow(set, w, h, t, cols) {
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const u = (x / Math.max(1, w) + y / Math.max(1, h) * 0.6 + t * 0.05) % 1;
            const i = Math.floor(u * cols.length), f = u * cols.length - i;
            const c = mix(cols[i % cols.length], cols[(i + 1) % cols.length], f);
            const k = 0.12 + 0.05 * Math.sin(t * 0.9 + x * 0.3 + y * 0.2);
            set(x, y, c, k);
        }
    }

    /** the sleigh round a stack: its walls and floor, the stack's background, the coal on its way (a red mark on the wall) */
    frame(set, L, ox, oy, idx, now) {
        const { c, bw, bh } = L;
        for (let y = oy; y < oy + bh; y++) for (let x = ox; x < ox + bw; x++) set(x, y, [6, 6, 18]);
        if (L.walls) for (let y = oy; y < oy + bh; y++) { set(ox - 1, y, SLEIGH, 0.55); set(ox + bw, y, SLEIGH, 0.55); }
        if (L.floor) for (let x = ox - L.walls; x < ox + bw + L.walls; x++) set(x, oy + bh, SLEIGH, 0.8);
        const st = this.stacks[idx];
        if (st && st.pending > 0 && L.walls && this.phase === 'playing') {
            const n = Math.min(bh, st.pending * c), k = 0.6 + 0.4 * Math.sin(now / 120);
            for (let y = oy + bh - n; y < oy + bh; y++) set(ox - 1, y, [255, 40, 30], k);
        }
    }

    /** one square of the stack: a present in its paper with a lighter ribbon across (3 pixels a square or more), or coal */
    square(set, x, y, c, col, k, coal) {
        const m0 = c >= 5 ? Math.floor((c - 1) / 2) : Math.floor(c / 2), m1 = Math.floor(c / 2);
        const ribbon = mix(col, WHITE, 0.6), dark = mix(col, [0, 0, 0], 0.35);
        for (let dy = 0; dy < c; dy++) for (let dx = 0; dx < c; dx++) {
            let cc = col;
            if (coal) cc = (dx + dy * 2) % 5 === 0 && c >= 3 ? mix(col, WHITE, 0.25) : col;
            else if (c >= 3 && ((dx >= m0 && dx <= m1) || (dy >= m0 && dy <= m1))) cc = ribbon;
            else if (c >= 4 && (dx === c - 1 || dy === c - 1)) cc = dark;
            set(x + dx, y + dy, cc, k);
        }
    }

    drawStack(set, st, L, ox, oy, now, cols, coal, { ghost = true, k = 1, fade = -1 } = {}) {
        const c = L.c;
        const colOf = (v) => (v === COAL ? coal : cols[(v - 1) % 7]);
        const rowK = (y) => (fade < 0 ? 1 : clamp01(1 - (fade - (y / Math.max(1, st.h)) * (FADE_MS - 400)) / 400));   // top row first
        const clear = st.clearing, ct = clear ? now - clear.at : 0;
        for (let y = 0; y < st.h; y++) {
            const rk = rowK(y) * k;
            if (rk <= 0) continue;
            if (clear && clear.rows.includes(y)) {
                if (ct < CLEAR_MS * 0.6) {   // flashing gold
                    const on = Math.floor(ct / 70) % 2 === 0;
                    for (let x = 0; x < st.w; x++) this.square(set, ox + x * c, oy + y * c, c, on ? GOLD : WHITE, rk, false);
                } else {                      // delivered: sparkles fading away
                    const f = 1 - (ct - CLEAR_MS * 0.6) / (CLEAR_MS * 0.4);
                    for (let px = 0; px < st.w * c; px++) for (let py = 0; py < c; py++)
                        if (hash(px, y * c + py, Math.floor(now / 40)) < 0.35 * f) set(ox + px, oy + y * c + py, hash(px, py, 9) < 0.5 ? GOLD : WHITE, rk * f);
                }
                continue;
            }
            for (let x = 0; x < st.w; x++) { const v = st.grid[y][x]; if (v) this.square(set, ox + x * c, oy + y * c, c, colOf(v), rk, v === COAL); }
        }
        if (!st.cur || st.over || fade >= 0) return;   // the falling present goes with the end
        const col = cols[st.cur.k];
        if (ghost) {
            const gy = st.ghostY();
            if (gy !== null && gy !== st.cur.y) for (const [x, y] of cellsOf({ ...st.cur, y: gy })) {
                if (y < 0) continue;
                const px = ox + x * c, py = oy + y * c;
                for (let dy = 0; dy < c; dy++) for (let dx = 0; dx < c; dx++) {
                    const edge = c < 3 || dx === 0 || dy === 0 || dx === c - 1 || dy === c - 1;
                    if (edge) set(px + dx, py + dy, col, 0.22 * k);
                }
            }
        }
        for (const [x, y] of cellsOf(st.cur)) if (y >= 0) this.square(set, ox + x * c, oy + y * c, c, col, k, false);
    }

    /** the side panel: the next present, the one held (dim once used), the score in small digits */
    drawPanel(set, pn, st, cols, now) {
        const pc = pn.pc;
        const shape = (k, x, y, kk) => {
            if (k < 0) return;
            const cells = SHAPES[k][0], mx = Math.min(...cells.map(([a]) => a)), my = Math.min(...cells.map(([, b]) => b));
            for (const [a, b] of cells) for (let dy = 0; dy < pc; dy++) for (let dx = 0; dx < pc; dx++) set(x + (a - mx) * pc + dx, y + (b - my) * pc + dy, cols[k], kk);
        };
        let y = pn.y;
        if (y + 2 * pc <= pn.y + pn.h) shape(st.queue[0], pn.x, y, 1);
        y += 2 * pc + 2;
        if (y + 2 * pc <= pn.y + pn.h) { for (let x = 0; x < 4 * pc; x++) set(pn.x + x, y - 1, [40, 40, 60]); shape(st.hold, pn.x, y + 1, st.holdUsed ? 0.3 : 0.9); }
        y += 2 * pc + 4;
        const txt = String(st.score), per = Math.max(1, Math.floor((pn.w + 1) / 4));
        for (let i = 0; i < txt.length; i += per) {
            if (y + 5 > pn.y + pn.h) break;
            [...txt.slice(i, i + per)].forEach((ch, j) => digit(set, +ch, pn.x + j * 4, y, [255, 230, 160], 1, 0.9));
            y += 6;
        }
        // the level as small dots under the score
        if (y + 1 <= pn.y + pn.h) for (let i = 0; i < Math.min(st.level, pn.w); i++) set(pn.x + i, y, GOLD, i % 5 === 4 ? 1 : 0.5);
    }

    /** the party at the end: confetti in the presents' colours, brighter on the winner's sleigh */
    party(set, w, h, now, cols, L, which) {
        const t = Math.floor(now / 90), fade = clamp01((now - this.diedAt - FADE_MS) / 400);
        const win = this.winner ? which.indexOf(this.winner - 1) : -1;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const r = hash(x, y + t, 17);
            const onWin = win >= 0 && x >= L.boards[win].ox && x < L.boards[win].ox + L.bw;
            if (r < (onWin ? 0.22 : 0.1)) set(x, y, cols[Math.floor(hash(x, y, t) * cols.length)], fade * (0.5 + 0.5 * hash(y, x, t)));
        }
    }
}
