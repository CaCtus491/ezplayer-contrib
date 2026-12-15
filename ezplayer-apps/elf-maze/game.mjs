// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Elf Maze for one player: the phone steers an elf through a maze drawn on the matrix, eating the candy dots while the
 * snowmen chase it. A star melts the snowmen for a few seconds: then the elf can catch them. All candy eaten: the next
 * level, a new maze, a bit faster. Caught: a life lost.
 *
 * The maze is made new for every level: a grid of tiles (1 = path) sized to the matrix, left half carved as a maze and
 * mirrored, then its dead ends opened so there are loops to run round, with a snow square in the middle (where the
 * snowmen start) and a tunnel across the sides.
 *
 * Ways to play (the "control" of the `new` event): finger (the arrows or swipes, the default), tilt (the phone sends a
 * turn when tilted clearly one way, the same `dir` event) and body (the body sensor in sensor.mjs: a step of about
 * 30 cm left, right, towards the lights or away is a turn).
 */

import { cleanEnd } from './ending.mjs';
import { painter, cleanName, num, hex, hexRgb } from './player.mjs';
import { onScreen } from './lights.mjs';
import { sensor, SENSOR_DEFAULTS, cleanSensor, StepTurns } from './sensor.mjs';
import { THEME } from './theme.mjs';

export const minSize = { w: 15, h: 15 };
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];            // up, right, down, left
const SPEEDS = { slow: 250, normal: 195, fast: 150 };       // ms the elf takes for one tile at level 1
// a theme pack's colour ("rrggbb") or the Christmas one
const tc = (v, d) => (typeof v === 'string' && /^[0-9a-f]{6}$/i.test(v) ? hexRgb(v) : d);
const DEFAULTS = { ...SENSOR_DEFAULTS, target: '', speed: 'normal', lives: 3, snowmen: 4, maxMinutes: 5, partySecs: 8,
    elfColor: hex(THEME.heroColor, '20ff40'), wallColor: hex(THEME.wallColor, 'd01030') };
// the snowmen: each its own way of chasing, its own tint (white to ice blue) and scarf (a theme pack: its own names and colours)
const SNOWMEN = [
    { name: 'Flurry', way: 'follow', body: [255, 255, 255], scarf: [255, 40, 40] },     // goes straight for the elf
    { name: 'Sleet', way: 'cut', body: [120, 200, 255], scarf: [255, 150, 20] },        // heads for where the elf is going
    { name: 'Drift', way: 'wander', body: [200, 245, 255], scarf: [190, 80, 255] },     // takes any turn
    { name: 'Frost', way: 'patrol', body: [160, 220, 255], scarf: [255, 80, 200] },     // goes round the corners, chases when near
].map((k, i) => {
    const t = (Array.isArray(THEME.chasers) && THEME.chasers[i]) || {};
    return { ...k, name: typeof t.name === 'string' ? t.name : k.name, body: tc(t.body, k.body), scarf: tc(t.scarf, k.scarf) };
});
const MELT = tc(THEME.melt, [40, 80, 255]);      // a melted snowman
const CANDY = tc(THEME.candy, [170, 125, 35]), CANDY_BIG = tc(THEME.candyBig, [255, 225, 150]), STAR = tc(THEME.star, [255, 200, 0]);
const HAT = tc(THEME.hat, [255, 30, 30]), HAT_TOP = tc(THEME.hatTop, [255, 255, 255]);
const STAR_SHAPE = ['heart', 'egg'].includes(THEME.starShape) ? THEME.starShape : 'star';
const CHASER_SHAPE = ['ghost', 'ball'].includes(THEME.chaserShape) ? THEME.chaserShape : 'snowman';
const CAUGHT = THEME.caught ?? 'Caught by the snowmen!';     // the reason when the last life is lost

function cleanGame(raw) {
    const s = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim();
    if (typeof raw.speed === 'string' && Object.hasOwn(SPEEDS, raw.speed)) s.speed = raw.speed;
    s.lives = num(raw.lives, 1, 5, s.lives);
    s.snowmen = num(raw.snowmen, 2, 4, s.snowmen);
    s.maxMinutes = num(raw.maxMinutes, 1, 20, s.maxMinutes);
    s.partySecs = num(raw.partySecs, 3, 30, s.partySecs);
    s.elfColor = hex(raw.elfColor, s.elfColor);
    s.wallColor = hex(raw.wallColor, s.wallColor);
    cleanSensor(raw, s);
    return s;
}

export const END_TEXTS = {"endWinText": THEME.endWinText ?? "{winner} beat the snowmen!", "endLoseText": THEME.endLoseText ?? "Caught by the snowmen! {score} points", "endRecordText": THEME.endRecordText ?? "New record: {score}!"};
export function cleanSettings(raw) { return cleanEnd(raw, cleanGame(raw), END_TEXTS); }

const ctlOf = (d) => (d && (d.control === 'tilt' || d.control === 'body') ? d.control : 'finger');
const NO_SENSOR = 'The body sensor is not answering: play with the finger or tilt.';
// a step (StepTurns' names: 'up' = away from the sensor, 'down' = towards it) to a maze direction: towards the lights is up
const STEP_DIR = { down: 0, right: 1, up: 2, left: 3 };
const DIR_STEP = ['down', 'right', 'up', 'left'];

const rnd = (n) => Math.floor(Math.random() * n);
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// the most tiles on the longer side of the maze: a bigger matrix (or a projector) gets bigger tiles, not a longer maze
export const MAZE_TILES = 31;

/** the maze's size in tiles for a w x h matrix (its own shape, no setting): as many as fit, at most `limit` on the longer
 * side (then each tile is several pixels), the width 3 more than a multiple of 4 (so the middle column is a path) and
 * both at least 11 */
export function mazeDims(w, h, limit = MAZE_TILES) {
    let k = Math.max(1, Math.ceil(Math.max(w, h) / limit));
    k = Math.max(1, Math.min(k, Math.floor(Math.min(w, h) / 11)));
    let W = Math.floor(w / k), H = Math.floor(h / k);
    while (W > 11 && W % 4 !== 3) W--;
    if (H % 2 === 0) H--;
    return { W: Math.max(11, W), H: Math.max(11, H) };
}

/** a new maze: { W, H, grid (1 = path), c (the middle column), cy (the middle row), plaza (tiles of the snow square) } */
export function makeMaze(W, H) {
    const g = new Uint8Array(W * H), c = (W - 1) / 2;
    const open = (x, y) => { g[y * W + x] = 1; g[y * W + (W - 1 - x)] = 1; };     // always both sides: the maze is mirrored
    const at = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? g[y * W + x] : 0);
    // the left half (and the middle column) carved as a maze, from the top left room
    const seen = new Set(), stack = [[1, 1]];
    seen.add('1,1'); open(1, 1);
    while (stack.length) {
        const [x, y] = stack[stack.length - 1];
        const next = shuffle(DIRS.map(([dx, dy]) => [x + dx * 2, y + dy * 2, x + dx, y + dy]))
            .find(([nx, ny]) => nx >= 1 && ny >= 1 && nx <= c && ny <= H - 2 && !seen.has(nx + ',' + ny));
        if (!next) { stack.pop(); continue; }
        const [nx, ny, wx, wy] = next;
        seen.add(nx + ',' + ny); open(wx, wy); open(nx, ny); stack.push([nx, ny]);
    }
    // the snow square in the middle, where the snowmen start
    let cy = Math.floor((H - 1) / 2); if (cy % 2 === 0) cy -= 1;
    const plaza = [];
    for (let y = cy - 1; y <= cy + 1; y++) for (let x = c - 2; x <= c + 2; x++) { open(x, y); plaza.push([x, y]); }
    // dead ends opened (a wall knocked through to the next room), so the maze has loops to run round
    const exits = (x, y) => DIRS.reduce((n, [dx, dy]) => n + (at(x + dx, y + dy) ? 1 : 0), 0);
    for (let pass = 0; pass < 3; pass++) {
        const rooms = [];
        for (let y = 1; y < H - 1; y += 2) for (let x = 1; x <= c; x += 2) rooms.push([x, y]);
        let left = 0;
        for (const [x, y] of shuffle(rooms)) {
            if (exits(x, y) > 1) continue;
            const walls = shuffle(DIRS.map(([dx, dy]) => [x + dx, y + dy, x + dx * 2, y + dy * 2]))
                .filter(([wx, wy, nx, ny]) => nx >= 1 && ny >= 1 && nx <= W - 2 && ny <= H - 2 && !at(wx, wy));
            if (!walls.length) { left++; continue; }
            walls.sort((a, b) => exits(a[2], a[3]) - exits(b[2], b[3]));   // best: into another dead end
            open(walls[0][0], walls[0][1]);
        }
        if (!left) break;
    }
    // a few more walls knocked out for more ways round
    const extra = Math.floor((W * H) / 90);
    for (let i = 0, made = 0; i < extra * 20 && made < extra; i++) {
        const x = 1 + rnd(c), y = 1 + rnd(H - 2);
        if (at(x, y)) continue;
        const horiz = x % 2 === 0 && y % 2 === 1, vert = x % 2 === 1 && y % 2 === 0;   // a wall between two rooms
        if (!horiz && !vert) continue;
        open(x, y); made++;
    }
    // the tunnel across the sides, on the middle row
    open(0, cy);
    return { W, H, grid: g, c, cy, plaza };
}

export class Game {
    constructor(s) {
        this.s = s; this.id = 0; this.best = 0; this.statusMs = 300;
        this.mw = minSize.w; this.mh = minSize.h;
        this.maze = null;
        this.reset();
    }

    size(w, h) {
        if (!(w >= minSize.w && h >= minSize.h)) return;
        this.mw = Math.floor(w); this.mh = Math.floor(h);
        const m = this.maze;
        if (!m || (this.phase !== 'ready' && this.phase !== 'playing')) return;
        const d = mazeDims(this.mw, this.mh);
        // a game made for another size (the lease is a different size than the settings said): a maze that fits
        if (d.W !== m.W || d.H !== m.H) { this.newMaze(); this.resetActors(this.phase === 'ready' ? this.go : Date.now()); }
    }

    reset() {
        this.phase = 'idle';
        this.players = [];
        this.score = 0; this.reason = ''; this.level = 1; this.lives = this.s.lives ?? 3;
        this.elf = { x: 0, y: 0, dir: -1, want: -1, next: 0 };
        this.ctl = 'finger'; this.steps = new StepTurns();
        this.snow = []; this.dots = null; this.left = 0;
        this.scaredUntil = 0; this.chain = 0; this.pause = null;
        this.t0 = 0; this.go = 0; this.endsAt = 0; this.died = 0; this.until = 0;
    }

    open(x, y) {
        const m = this.maze;
        if (!m || y < 0 || y >= m.H) return false;
        x = (x + m.W) % m.W;
        return m.grid[y * m.W + x] === 1;
    }

    newMaze() {
        const d = mazeDims(this.mw, this.mh);
        const m = this.maze = makeMaze(d.W, d.H);
        this.start = [m.c, m.H - 2];
        this.dots = new Uint8Array(m.W * m.H);
        const inPlaza = (x, y) => Math.abs(x - m.c) <= 2 && Math.abs(y - m.cy) <= 1;
        this.left = 0;
        for (let y = 0; y < m.H; y++) for (let x = 1; x < m.W - 1; x++) {
            if (m.grid[y * m.W + x] && !inPlaza(x, y) && !(x === this.start[0] && y === this.start[1])) { this.dots[y * m.W + x] = 1; this.left++; }
        }
        for (const [x, y] of [[1, 1], [m.W - 2, 1], [1, m.H - 2], [m.W - 2, m.H - 2]]) {
            if (this.dots[y * m.W + x] === 1) this.dots[y * m.W + x] = 2;
        }
    }

    /** the elf at its start, the snowmen in the snow square, leaving it one after another */
    resetActors(t) {
        const m = this.maze;
        this.elf = { x: this.start[0], y: this.start[1], dir: -1, want: -1, next: t + this.elfMs() };
        const spots = [[m.c, m.cy], [m.c - 2, m.cy], [m.c + 2, m.cy], [m.c, m.cy + 1]];
        this.snow = SNOWMEN.slice(0, this.s.snowmen).map((k, i) => ({ k: i, x: spots[i][0], y: spots[i][1], dir: -1, scared: false,
            wait: t + 1000 + i * 2500, next: t + 1000 + i * 2500, corner: i % 4 }));
        this.scaredUntil = 0; this.chain = 0;
    }

    elfMs() { return Math.max(70, SPEEDS[this.s.speed] * Math.pow(0.92, this.level - 1)); }
    snowMs(sm) {
        const e = this.elfMs();
        return sm.scared ? e * 1.8 : e * Math.max(0.92, 1.15 - 0.05 * (this.level - 1));
    }
    scaredMs() { return Math.max(2000, 7000 - 600 * (this.level - 1)); }

    handle(client, d, now) {
        const mine = this.players[0]?.id === client;
        if (d.type === 'new') {
            if (this.phase === 'ready' || this.phase === 'playing') return 'A game is already on. Wait for it to end.';
            if (ctlOf(d) === 'body' && !sensor.ok()) return NO_SENSOR;
            this.reset();
            this.ctl = ctlOf(d);
            this.id += 1;
            this.players = [{ id: client, name: cleanName(d.name, 'Player') }];
            this.bestBefore = this.best;
            this.lives = this.s.lives;
            this.newMaze();
            this.phase = 'ready'; this.t0 = now; this.go = now + 3000;
            this.resetActors(this.go);
            this.endsAt = now + 3000 + this.s.maxMinutes * 60000;
            return '';
        }
        if (!mine) return d.type === 'dir' ? 'You are watching this game.' : '';
        if (d.type === 'dir') {
            if (this.phase !== 'ready' && this.phase !== 'playing') return '';
            const dd = d.d;
            if (!Number.isInteger(dd) || dd < 0 || dd > 3) return '';
            this.elf.want = dd;        // kept until the elf can turn that way
            return '';
        }
        if (d.type === 'quit' && (this.phase === 'ready' || this.phase === 'playing')) this.finish('You stopped the game.', now);
        return '';
    }

    /** how bright the game still is on the lights, 0 to 1 (player.mjs gives the lights back to the show at 0, and the phones
     * still show the result until the end): a game stopped gives the lights back at once; the end blinks 3 s and fades out. */
    lights(now) {
        if (this.phase !== 'over') return 1;
        if (/stopped|nobody was playing/i.test(this.reason)) return 0;
        const end = Math.min(this.until, this.died + 4000);
        return Math.max(0, Math.min(1, (end - now) / 1000));
    }

    finish(reason, now) {
        this.phase = 'over'; this.reason = reason; this.died = now; this.until = now + this.s.partySecs * 1000;
        this.pause = null;
        this.best = Math.max(this.best, this.score);
    }

    /** what happened, for the ending: a new best score, the time up (a win), or caught for the last time */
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

    /** a game played with the body: each step the sensor sees is a turn, kept like a tap until the elf can take it */
    useSensor(now) {
        sensor.configure(this.s);
        const body = (this.phase === 'ready' || this.phase === 'playing') && this.ctl === 'body';
        sensor.tick(now, !body);
        if (!body) return;
        const e = this.elf, cur = e.want >= 0 ? e.want : e.dir;
        const turn = this.steps.next(sensor.player(0, 1), cur >= 0 ? DIR_STEP[cur] : null);
        if (turn) e.want = STEP_DIR[turn];
    }

    step(now) {
        this.useSensor(now);
        if (this.phase === 'over') { if (now > this.until) this.reset(); return; }
        if (this.phase !== 'ready' && this.phase !== 'playing') return;
        if (now > this.endsAt) { this.finish('Time is up!', now); return; }
        if (this.phase === 'ready') { if (now < this.go) return; this.phase = 'playing'; }
        if (this.pause) {
            if (now < this.pause.until) return;
            const kind = this.pause.kind;
            this.pause = null;
            if (kind === 'level') { this.level += 1; this.newMaze(); }
            this.resetActors(now);
        }
        // every mover in the order its time comes (the elf and each snowman have their own pace)
        for (let n = 0; n < 400 && this.phase === 'playing' && !this.pause; n++) {
            let who = this.elf.next <= now ? this.elf : null;
            for (const sm of this.snow) if (sm.next <= now && (!who || sm.next < who.next)) who = sm;
            if (!who) break;
            const t = who.next;
            if (this.scaredUntil && t >= this.scaredUntil) { this.scaredUntil = 0; for (const sm of this.snow) sm.scared = false; }
            if (who === this.elf) this.moveElf(t); else this.moveSnow(who, t);
            if (now - who.next > 1000) who.next = now;   // far behind (a stalled player): no rush of moves
        }
    }

    moveElf(t) {
        const e = this.elf, m = this.maze;
        e.next = t + this.elfMs();
        if (e.want >= 0 && this.open(e.x + DIRS[e.want][0], e.y + DIRS[e.want][1])) { e.dir = e.want; e.want = -1; }
        if (e.dir < 0 || !this.open(e.x + DIRS[e.dir][0], e.y + DIRS[e.dir][1])) return;
        e.x = (e.x + DIRS[e.dir][0] + m.W) % m.W; e.y += DIRS[e.dir][1];
        const i = e.y * m.W + e.x, dot = this.dots[i];
        if (dot) {
            this.dots[i] = 0; this.left -= 1;
            this.score += dot === 2 ? 50 : 10;
            if (dot === 2) {
                this.scaredUntil = t + this.scaredMs(); this.chain = 0;
                for (const sm of this.snow) { sm.scared = true; if (sm.dir >= 0) sm.dir = (sm.dir + 2) % 4; }
            }
        }
        for (const sm of this.snow) if (sm.x === e.x && sm.y === e.y) { this.meet(sm, t); if (this.phase !== 'playing' || this.pause) return; }
        if (this.left <= 0) this.pause = { kind: 'level', until: t + 2500 };
    }

    /** the elf and a snowman on the same tile: a melted one is caught (back to the middle), else the elf is */
    meet(sm, t) {
        if (sm.wait > t) return;     // still in the snow square, waiting: harmless
        if (sm.scared) {
            this.chain += 1;
            this.score += 100 * 2 ** Math.min(4, this.chain);
            const m = this.maze;
            sm.x = m.c; sm.y = m.cy; sm.dir = -1; sm.scared = false; sm.wait = t + 2500; sm.next = sm.wait;
            return;
        }
        this.lives -= 1;
        if (this.lives <= 0) { this.lives = 0; this.finish(CAUGHT, t); return; }
        this.pause = { kind: 'caught', until: t + 2000 };
    }

    /** a snowman's tile to head for, by its way of chasing */
    target(sm) {
        const e = this.elf, m = this.maze, way = SNOWMEN[sm.k].way;
        if (way === 'cut' && e.dir >= 0) return [e.x + DIRS[e.dir][0] * 4, e.y + DIRS[e.dir][1] * 4];
        if (way === 'patrol') {
            if (Math.abs(sm.x - e.x) + Math.abs(sm.y - e.y) <= 6) return [e.x, e.y];
            const corners = [[1, 1], [m.W - 2, 1], [m.W - 2, m.H - 2], [1, m.H - 2]];
            const [cx, cy] = corners[sm.corner];
            if (Math.abs(sm.x - cx) + Math.abs(sm.y - cy) <= 2) sm.corner = (sm.corner + 1) % 4;
            return corners[sm.corner];
        }
        return [e.x, e.y];
    }

    moveSnow(sm, t) {
        if (sm.wait > t) { sm.next = sm.wait; return; }
        sm.next = t + this.snowMs(sm);
        const m = this.maze, e = this.elf;
        let opts = [0, 1, 2, 3].filter((d) => d !== (sm.dir + 2) % 4 || sm.dir < 0).filter((d) => this.open(sm.x + DIRS[d][0], sm.y + DIRS[d][1]));
        if (!opts.length && sm.dir >= 0 && this.open(sm.x + DIRS[(sm.dir + 2) % 4][0], sm.y + DIRS[(sm.dir + 2) % 4][1])) opts = [(sm.dir + 2) % 4];
        if (!opts.length) return;
        const dist = (d, [tx, ty]) => (sm.x + DIRS[d][0] - tx) ** 2 + (sm.y + DIRS[d][1] - ty) ** 2;
        let d;
        if (sm.scared) d = Math.random() < 0.4 ? opts[rnd(opts.length)] : opts.reduce((a, b) => (dist(b, [e.x, e.y]) > dist(a, [e.x, e.y]) ? b : a));
        else if (SNOWMEN[sm.k].way === 'wander') d = Math.random() < 0.2 ? opts.reduce((a, b) => (dist(b, [e.x, e.y]) < dist(a, [e.x, e.y]) ? b : a)) : opts[rnd(opts.length)];
        else { const tg = this.target(sm); d = opts.reduce((a, b) => (dist(b, tg) < dist(a, tg) ? b : a)); }
        sm.dir = d;
        sm.x = (sm.x + DIRS[d][0] + m.W) % m.W; sm.y += DIRS[d][1];
        if (sm.x === e.x && sm.y === e.y) this.meet(sm, t);
    }

    message() {
        if (this.phase === 'idle') return 'Start a game!';
        const n = this.players[0]?.name;
        if (this.phase === 'ready') return 'Get ready…';
        if (this.phase === 'playing') return `${n}: ${this.score} point${this.score === 1 ? '' : 's'}, level ${this.level}`;
        return `${this.reason} ${n} scored ${this.score}.`;
    }

    status(now = Date.now()) {
        return { game: this.id, players: this.players.map((p) => ({ id: p.id, name: p.name })), score: this.score, best: this.best,
            level: this.level, lives: this.lives, ctl: this.ctl, sensor: sensor.state(), left: this.left, snowmen: this.snow.length,
            melted: this.phase === 'playing' && this.scaredUntil > now, pause: this.pause ? this.pause.kind : '',
            startsAt: this.phase === 'ready' ? this.go : null, endsAt: this.phase === 'playing' ? this.endsAt : null };
    }

    render(out, w, h, now) {
        const m = this.maze;
        if (!m || this.phase === 'idle') return;
        const set = painter(out, w, h), t = now / 1000;
        const k = Math.floor(Math.min(w / m.W, h / m.H));
        if (k < 1) return;
        const ox = Math.floor((w - k * m.W) / 2), oy = Math.floor((h - k * m.H) / 2);
        const smooth = onScreen() && k >= 4;
        // a pixel mixed over what is there (smooth edges on a projector or a screen)
        const mix = (x, y, c, a) => {
            x = Math.floor(x); y = Math.floor(y);
            if (x < 0 || y < 0 || x >= w || y >= h || a <= 0) return;
            const o = (y * w + x) * 3;
            for (let j = 0; j < 3; j++) out[o + j] = Math.min(255, out[o + j] * (1 - a) + c[j] * a);
        };
        const sq = (x, y, c) => { for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) set(ox + x * k + dx, oy + y * k + dy, c); };
        // a disc in a tile: (fx, fy) its centre and r its radius, in tiles; `part` keeps only some of its rows (0 to 1 down)
        const disc = (x, y, fx, fy, r, c, part = null) => {
            const px0 = ox + x * k, py0 = oy + y * k, cx = fx * k, cy = fy * k, R = r * k;
            for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) {
                if (part && !part((dy + 0.5) / k)) continue;
                let a;
                if (smooth) { a = 0; for (const [sx, sy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) if ((dx + sx - cx) ** 2 + (dy + sy - cy) ** 2 <= R * R) a += 0.25; }
                else a = (dx + 0.5 - cx) ** 2 + (dy + 0.5 - cy) ** 2 <= R * R + 0.25 ? 1 : 0;
                mix(px0 + dx, py0 + dy, c, a);
            }
        };
        // the walls: dim inside, bright at the edge along the paths (when the tiles are big enough to show it)
        const wc = hexRgb(this.s.wallColor);
        const flash = this.pause?.kind === 'level' && Math.floor(now / 250) % 2 === 0;
        const wall = flash ? [255, 255, 255] : wc;
        for (let y = 0; y < m.H; y++) for (let x = 0; x < m.W; x++) {
            if (m.grid[y * m.W + x]) continue;
            if (k < 3) { const c = wall.map((v) => v * 0.55); sq(x, y, c); continue; }
            const dim = wall.map((v) => v * 0.15), lit = wall.map((v) => v * 0.8);
            const pathN = [y > 0 && !!m.grid[(y - 1) * m.W + x], x < m.W - 1 && !!m.grid[y * m.W + x + 1], y < m.H - 1 && !!m.grid[(y + 1) * m.W + x], x > 0 && !!m.grid[y * m.W + x - 1]];
            for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) {
                const edge = (pathN[0] && dy === 0) || (pathN[1] && dx === k - 1) || (pathN[2] && dy === k - 1) || (pathN[3] && dx === 0);
                set(ox + x * k + dx, oy + y * k + dy, edge ? lit : dim);
            }
        }
        // the candy and the stars
        const blink = 0.55 + 0.45 * Math.sin(t * 8);
        for (let y = 0; y < m.H; y++) for (let x = 0; x < m.W; x++) {
            const dot = this.dots?.[y * m.W + x];
            if (!dot) continue;
            if (dot === 1) {
                if (k < 3) { if (k === 1) set(ox + x * k, oy + y * k, CANDY); else set(ox + x * k, oy + y * k, CANDY_BIG.map((v) => v * 0.7)); continue; }
                disc(x, y, 0.5, 0.5, Math.max(0.12, 0.7 / k), CANDY_BIG);
                continue;
            }
            const c = STAR.map((v) => v * blink);
            if (k < 3) { sq(x, y, c); continue; }
            const mid = k / 2, r = k * 0.45;
            for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) {
                const ax = Math.abs(dx + 0.5 - mid), ay = Math.abs(dy + 0.5 - mid);
                if (STAR_SHAPE === 'heart') {       // a heart: (u² + v² - 1)³ - u² v³ <= 0
                    const u = (dx + 0.5 - mid) / r * 1.25, v = -(dy + 0.5 - mid) / r * 1.25 + 0.2;
                    if ((u * u + v * v - 1) ** 3 - u * u * v ** 3 <= 0) set(ox + x * k + dx, oy + y * k + dy, c);
                    continue;
                }
                if (STAR_SHAPE === 'egg') {         // an egg: an upright oval, a bit narrower at the top
                    const u = (dx + 0.5 - mid) / (r * 0.8), v = (dy + 0.5 - mid) / r;
                    if (u * u * (v < 0 ? 1.25 : 1) + v * v <= 1) set(ox + x * k + dx, oy + y * k + dy, c);
                    continue;
                }
                if (ax + ay <= r * 0.75 || (ax < k * 0.12 + 0.5 && ay <= r) || (ay < k * 0.12 + 0.5 && ax <= r)) set(ox + x * k + dx, oy + y * k + dy, c);
            }
        }
        // the snowmen
        const melted = this.scaredUntil > now, ending = melted && this.scaredUntil - now < 2000 && Math.floor(now / 200) % 2 === 0;
        for (const sm of this.snow) {
            const kind = SNOWMEN[sm.k];
            const dimK = sm.wait > now ? 0.5 : 1;
            let body = kind.body, scarf = kind.scarf;
            if (sm.scared && melted) { body = ending ? [255, 255, 255] : MELT; scarf = body; }
            body = body.map((v) => v * dimK); scarf = scarf.map((v) => v * dimK);
            if (k < 3) { sq(sm.x, sm.y, body); continue; }
            if (CHASER_SHAPE === 'ghost') {     // a ghost (a theme pack): a round top, a skirt with a wavy hem, two eyes
                disc(sm.x, sm.y, 0.5, 0.45, 0.38, body);
                const x0 = Math.round(k * 0.12), x1 = Math.round(k * 0.88), y0 = Math.floor(k * 0.45), y1 = Math.max(y0 + 1, Math.round(k * 0.92));
                for (let dy = y0; dy < y1; dy++) for (let dx = x0; dx < x1; dx++) {
                    if (dy === y1 - 1 && k >= 4 && Math.floor((dx - x0) / Math.max(1, Math.round(k / 5))) % 2 === 1) continue;
                    set(ox + sm.x * k + dx, oy + sm.y * k + dy, body);
                }
                if (k >= 4 && !(sm.scared && melted)) for (const fx of [0.35, 0.65]) set(ox + sm.x * k + Math.floor(k * fx), oy + sm.y * k + Math.floor(k * 0.4), scarf);
                continue;
            }
            if (CHASER_SHAPE === 'ball') {      // a round one (a theme pack): a ball with a band of its second colour
                disc(sm.x, sm.y, 0.5, 0.52, 0.42, body);
                if (k >= 4 && !(sm.scared && melted)) for (let dx = Math.round(k * 0.2); dx < Math.round(k * 0.8); dx++) set(ox + sm.x * k + dx, oy + sm.y * k + Math.floor(k * 0.45), scarf);
                continue;
            }
            if (sm.scared && melted) {      // melting: a squat puddle shape
                disc(sm.x, sm.y, 0.5, 0.75, 0.42, body);
                disc(sm.x, sm.y, 0.5, 0.42, 0.22, body);
                continue;
            }
            disc(sm.x, sm.y, 0.5, 0.68, 0.32, body);
            disc(sm.x, sm.y, 0.5, 0.3, 0.22, body);
            if (k >= 4) for (let dx = Math.round(k * 0.25); dx < Math.round(k * 0.75); dx++) set(ox + sm.x * k + dx, oy + sm.y * k + Math.floor(k * 0.48), scarf);
        }
        // the elf: green, a red hat with a white bobble; blinks while getting ready, when caught and at the end
        const e = this.elf;
        const blinkElf = (this.phase === 'ready' && Math.floor((now - this.t0) / 333) % 2) || (this.pause?.kind === 'caught' && Math.floor(now / 200) % 2)
            || (this.phase === 'over' && this.reason === CAUGHT && Math.floor((now - this.died) / 250) % 2 === 0);
        const ec = blinkElf ? [255, 255, 255] : hexRgb(this.s.elfColor);
        if (k < 3) sq(e.x, e.y, ec);
        else {
            disc(e.x, e.y, 0.5, 0.55, 0.42, ec);
            if (k >= 4 && !blinkElf) {
                disc(e.x, e.y, 0.5, 0.55, 0.42, HAT, (v) => v < 0.38);
                set(ox + e.x * k + Math.floor(k / 2), oy + e.y * k, HAT_TOP);
            }
        }
    }
}
