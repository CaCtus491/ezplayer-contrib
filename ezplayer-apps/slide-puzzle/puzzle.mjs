// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * The sliding puzzle itself, with nothing about drawing or the player: an n x n board is a list of n*n tiles by
 * position, top row first; a tile is the number of the place it belongs in (0 .. n*n-1), and the missing tile (the gap)
 * is the last one, n*n-1, whose place is the bottom right corner. A move slides a tile next to the gap into it.
 *
 * Shuffles are made only by legal moves from the solved board (so every shuffle can be solved), never undoing the move
 * just made, and kept only when the tiles are at least a minimum distance (the sum of how far each tile is from its
 * place) from solved.
 *
 * Hints: on a 3 x 3 board the best next move, from IDA* (the shortest solution; Manhattan distance plus linear
 * conflicts as its guide); on 4 x 4 and 5 x 5 a weighted A* with the same guide and a limit on the work (the guide
 * counted 3 or 8 times: quick, not the shortest), its path kept
 * while the player follows it; when that finds nothing in time, the way back along the board's own history (every
 * board since solved, loops cut out), which always reaches the solved board.
 */

export const SIZES = [3, 4, 5];
export const solvedTiles = (n) => Array.from({ length: n * n }, (_, i) => i);
export const gapOf = (n) => n * n - 1;

export function neighbours(p, n) {
    const r = Math.floor(p / n), c = p % n, out = [];
    if (r > 0) out.push(p - n);
    if (r < n - 1) out.push(p + n);
    if (c > 0) out.push(p - 1);
    if (c < n - 1) out.push(p + 1);
    return out;
}

export function isSolved(t) {
    for (let i = 0; i < t.length; i++) if (t[i] !== i) return false;
    return true;
}

/** how many tiles (the gap not counted) are in their place */
export function inPlace(t) {
    let k = 0;
    const g = t.length - 1;
    for (let i = 0; i < t.length; i++) if (t[i] === i && t[i] !== g) k++;
    return k;
}

export function manhattan(t, n) {
    let d = 0;
    const g = n * n - 1;
    for (let p = 0; p < t.length; p++) {
        const v = t[p];
        if (v === g) continue;
        d += Math.abs(Math.floor(p / n) - Math.floor(v / n)) + Math.abs((p % n) - (v % n));
    }
    return d;
}

// the length of the longest increasing run (not necessarily together) of a short list
function lis(a) {
    const best = [];
    for (const x of a) {
        let lo = 0, hi = best.length;
        while (lo < hi) { const m = (lo + hi) >> 1; if (best[m] < x) lo = m + 1; else hi = m; }
        best[lo] = x;
    }
    return best.length;
}

/** linear conflicts: in each row (column), tiles already in their own row (column) but in the wrong order must leave it
 * and come back, 2 more moves each; the tiles that need not move are the longest ordered run (never too many: the
 * guide stays a lower bound) */
export function linearConflict(t, n) {
    const g = n * n - 1;
    let extra = 0;
    for (let r = 0; r < n; r++) {
        const row = [], col = [];
        for (let c = 0; c < n; c++) {
            const v = t[r * n + c];
            if (v !== g && Math.floor(v / n) === r) row.push(v % n);
            const w = t[c * n + r];
            if (w !== g && w % n === r) col.push(Math.floor(w / n));
        }
        extra += 2 * (row.length - lis(row)) + 2 * (col.length - lis(col));
    }
    return extra;
}

export const guide = (t, n) => manhattan(t, n) + linearConflict(t, n);

/** can this board be solved? (counting the pairs of tiles out of order, and on an even board the gap's row) */
export function solvable(t, n) {
    if (!Array.isArray(t) && !ArrayBuffer.isView(t)) return false;
    if (t.length !== n * n) return false;
    const seen = new Set(t);
    if (seen.size !== n * n || [...seen].some((v) => !Number.isInteger(v) || v < 0 || v >= n * n)) return false;
    const g = n * n - 1;
    const vals = [...t].filter((v) => v !== g);
    let inv = 0;
    for (let i = 0; i < vals.length; i++) for (let j = i + 1; j < vals.length; j++) if (vals[i] > vals[j]) inv++;
    if (n % 2 === 1) return inv % 2 === 0;
    const rowFromBottom = n - Math.floor(t.indexOf(g) / n);
    return (inv + rowFromBottom) % 2 === 1;
}

// how hard a shuffle is: the length of the random walk and the least distance from solved, for 3, 4 and 5
const WALK = { light: [24, 50, 80], normal: [50, 130, 220], full: [100, 280, 480] };
const MIN_DIST = { light: [6, 10, 14], normal: [10, 20, 30], full: [14, 30, 46] };
export const MIXES = Object.keys(WALK);
export const minDistance = (n, mix = 'normal') => (MIN_DIST[mix] ?? MIN_DIST.normal)[Math.max(0, Math.min(2, n - 3))];

/** a shuffled board: { tiles, gap, path } where path is the gap's way from the solved board (its first place too) */
export function shuffle(n, mix = 'normal', rand = Math.random) {
    const k = Math.max(0, Math.min(2, n - 3));
    const len = (WALK[mix] ?? WALK.normal)[k], least = minDistance(n, mix);
    let last = null;
    for (let tries = 0; tries < 40; tries++) {
        const t = solvedTiles(n);
        let gap = n * n - 1, prev = -1;
        const path = [gap];
        for (let i = 0; i < len || i < 2; i++) {
            const opts = neighbours(gap, n).filter((p) => p !== prev);
            const p = opts[Math.min(opts.length - 1, Math.floor(rand() * opts.length))];
            t[gap] = t[p]; t[p] = n * n - 1;
            prev = gap; gap = p; path.push(gap);
        }
        last = { tiles: t, gap, path };
        if (!isSolved(t) && manhattan(t, n) >= least) return last;
    }
    // (practically never) the farthest tries were all too near: walk on until it is far enough
    const { tiles: t, path } = last;
    let gap = last.gap, prev = path.length > 1 ? path[path.length - 2] : -1, guard = 0;
    while ((isSolved(t) || manhattan(t, n) < least) && guard++ < 5000) {
        const opts = neighbours(gap, n).filter((p) => p !== prev);
        const p = opts[Math.floor(rand() * opts.length) % opts.length];
        t[gap] = t[p]; t[p] = n * n - 1;
        prev = gap; gap = p; path.push(gap);
    }
    return { tiles: t, gap, path };
}

/** the tiles that can move now: next to the gap */
export const movable = (t, n) => neighbours(t.indexOf(n * n - 1), n).map((p) => t[p]);

/** the tile that moves for a slide in direction dir ('up', 'down', 'left', 'right': the way the tile goes), or -1 */
export function tileForDir(t, n, dir) {
    const gap = t.indexOf(n * n - 1), r = Math.floor(gap / n), c = gap % n;
    let p = -1;
    if (dir === 'left' && c < n - 1) p = gap + 1;      // the tile right of the gap slides left
    else if (dir === 'right' && c > 0) p = gap - 1;
    else if (dir === 'up' && r < n - 1) p = gap + n;   // the tile under the gap slides up
    else if (dir === 'down' && r > 0) p = gap - n;
    return p < 0 ? -1 : t[p];
}

/** the way a tile at p slides into the gap at g (next to it) */
export function dirOf(p, g, n) {
    if (p === g + 1) return 'left';
    if (p === g - 1) return 'right';
    if (p === g + n) return 'up';
    if (p === g - n) return 'down';
    return '';
}

// ---- IDA*: the shortest solution (3 x 3; also used on bigger boards in the tests with a limit) ----
/** the gap's moves of a shortest solution (a list of positions the gap goes to), or null past the work limit */
export function idaStar(tiles, n, limit = 3_000_000) {
    const t = Array.from(tiles), g = n * n - 1;
    let gap = t.indexOf(g), nodes = 0;
    const path = [];
    let bound = guide(t, n);
    const FOUND = -1;
    const search = (cost, prev) => {
        const h = guide(t, n);
        const f = cost + h;
        if (f > bound) return f;
        if (h === 0) return FOUND;
        if (++nodes > limit) return Infinity;
        let min = Infinity;
        for (const p of neighbours(gap, n)) {
            if (p === prev) continue;
            const was = gap;
            t[gap] = t[p]; t[p] = g; gap = p; path.push(p);
            const r = search(cost + 1, was);
            if (r === FOUND) return FOUND;
            path.pop(); t[p] = t[was]; t[was] = g; gap = was;
            if (r < min) min = r;
        }
        return min;
    };
    if (guide(t, n) === 0) return [];
    for (let i = 0; i < 80; i++) {
        const r = search(0, -1);
        if (r === FOUND) return path.slice();
        if (r === Infinity || nodes > limit) return null;
        bound = r;
    }
    return null;
}

// ---- weighted A* (4 x 4, 5 x 5): a good, not always shortest, solution within a work limit ----
class Heap {
    constructor() { this.a = []; }
    push(x) { const a = this.a; a.push(x); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p].f <= a[i].f) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
    pop() {
        const a = this.a, top = a[0], last = a.pop();
        if (a.length) {
            a[0] = last; let i = 0;
            for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l].f < a[m].f) m = l; if (r < a.length && a[r].f < a[m].f) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; }
        }
        return top;
    }
    get size() { return this.a.length; }
}
const keyOf = (t) => String.fromCharCode(...t);

/** the gap's moves of a solution, or null past the work limit */
export function weightedAStar(tiles, n, limit = 30000, w = 2.5) {
    const g = n * n - 1, start = Array.from(tiles);
    if (isSolved(start)) return [];
    const open = new Heap(), seen = new Map();
    const node0 = { t: start, gap: start.indexOf(g), cost: 0, prev: null, f: w * guide(start, n) };
    seen.set(keyOf(start), 0);
    open.push(node0);
    let expanded = 0;
    while (open.size && expanded < limit) {
        const nd = open.pop();
        expanded++;
        for (const p of neighbours(nd.gap, n)) {
            if (nd.prev && nd.prev.gap === p) continue;
            const t = nd.t.slice();
            t[nd.gap] = t[p]; t[p] = g;
            const k = keyOf(t), cost = nd.cost + 1;
            if (seen.has(k) && seen.get(k) <= cost) continue;
            seen.set(k, cost);
            const h = guide(t, n);
            const child = { t, gap: p, cost, prev: nd, f: cost + w * h };
            if (h === 0) {
                const out = [];
                for (let x = child; x.prev; x = x.prev) out.push(x.gap);
                return out.reverse();
            }
            open.push(child);
        }
    }
    return null;
}

/**
 * A board's history: every board since solved, as the gap's places (path) and each board's first place in it (first),
 * so the way back never goes round a loop. add(gap, tiles) after each move.
 */
export class History {
    constructor(n, path) {
        this.n = n; this.path = []; this.first = new Map(); this.full = false;
        const t = solvedTiles(n);
        let gap = n * n - 1;
        for (let i = 0; i < path.length; i++) {
            const p = path[i];
            if (i > 0) { t[gap] = t[p]; t[p] = n * n - 1; gap = p; }
            this.add(gap, t);
        }
    }
    add(gap, tiles) {
        if (this.full) return;
        if (this.path.length >= 20000) { this.full = true; return; }
        const k = keyOf(tiles);
        this.path.push(gap);
        if (!this.first.has(k)) this.first.set(k, this.path.length - 1);
    }
    /** the tile to move to go one step back towards solved, or -1 */
    back(tiles) {
        if (this.full) return -1;
        const i = this.first.get(keyOf(tiles));
        if (i === undefined || i <= 0) return -1;
        return tiles[this.path[i - 1]];
    }
}

/**
 * the best next move for a board: { tile, how } ('best' the shortest way, 'plan' a found way, 'back' the way back,
 * 'near' only nearer by the guide), or null on a solved board. plan: an object kept between hints ({ key, steps })
 */
export function hintMove(tiles, n, history = null, plan = null) {
    const t = Array.from(tiles), g = n * n - 1;
    if (isSolved(t)) return null;
    const gap = t.indexOf(g);
    const k = keyOf(t);
    if (n === 3) {
        const path = idaStar(t, 3);
        if (path && path.length) return { tile: t[path[0]], how: 'best' };
    }
    if (plan && plan.key === k && plan.steps && plan.steps.length && neighbours(gap, n).includes(plan.steps[0])) {
        return { tile: t[plan.steps[0]], how: 'plan', next: plan.steps.slice(1) };
    }
    const path = n <= 4 ? weightedAStar(t, n, 15000, 3) : weightedAStar(t, n, 8000, 8);   // about 0.1 s at most
    if (path && path.length) return { tile: t[path[0]], how: 'plan', next: path.slice(1) };
    const b = history ? history.back(t) : -1;
    if (b >= 0) return { tile: b, how: 'back' };
    // nothing else: the neighbour that brings the board nearest by the guide
    let best = null, bd = Infinity;
    for (const p of neighbours(gap, n)) { const u = t.slice(); u[gap] = u[p]; u[p] = g; const d = guide(u, n); if (d < bd) { bd = d; best = t[p]; } }
    return best === null ? null : { tile: best, how: 'near' };
}

/** the board after the plan's first step, to keep the plan: its key */
export function planKey(tiles, n, tile) {
    const t = Array.from(tiles), g = n * n - 1, gap = t.indexOf(g), p = t.indexOf(tile);
    t[gap] = t[p]; t[p] = g;
    return keyOf(t);
}
