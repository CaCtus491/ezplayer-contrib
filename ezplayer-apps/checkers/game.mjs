// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/** Checkers: the rules, the computer and the drawing, with nothing about the player's API (that is player.mjs). */

import { performance } from 'node:perf_hooks';
import { cleanEnd, colourName } from './ending.mjs';
import { hexRgb, hsv, painter, cleanName, num, hex, pick } from './player.mjs';
import { THEME } from './theme.mjs';

// what changes with the season (theme.mjs; Christmas when empty)
const LOOK = {
    colors: THEME.colors ?? ['ff2a2a', 'f4f4f4', '0b5a1e', '4a0c0c'],   // player 1, player 2, dark squares, light squares
    king: THEME.king ?? 'crown', kingColour: THEME.kingColour ?? 'ffc81e',
    back: THEME.back ?? '',                                            // what falls in the party ('': the twinkle only)
    cpu: THEME.cpu ?? 'Computer', cpuThe: THEME.cpuThe ?? 'The computer', idle: THEME.idle ?? 'Start a game!',
};

export const N = 8;   // the board of the 8 x 8 rules (the 10 x 10 game: sizeOf('intl10'))
export const LEVELS = ['easy', 'normal', 'hard'];
export const RULES = ['intl', 'simple', 'intl10'];
export const minSize = { w: 8, h: 8 };
const DEFAULTS = { target: '', fps: 15, brightness: 100, rules: 'intl', color1: LOOK.colors[0], color2: LOOK.colors[1], colorDark: LOOK.colors[2], colorLight: LOOK.colors[3],
    cpu: true, friend: true, levels: [...LEVELS], turnSecs: 60, waitSecs: 90, partySecs: 8, drawMoves: 50, pickRules: false };

function cleanGame(raw) {
    const s = { ...DEFAULTS, levels: [...DEFAULTS.levels] };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim();
    s.fps = num(raw.fps, 5, 30, s.fps);
    s.brightness = num(raw.brightness, 10, 100, s.brightness);
    if (RULES.includes(raw.rules)) s.rules = raw.rules;
    for (const k of ['color1', 'color2', 'colorDark', 'colorLight']) s[k] = hex(raw[k], s[k]);
    for (const k of ['cpu', 'friend', 'pickRules']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    if (!s.cpu && !s.friend) s.cpu = true;
    if (Array.isArray(raw.levels)) { const l = LEVELS.filter((x) => raw.levels.includes(x)); if (l.length) s.levels = l; }
    s.turnSecs = num(raw.turnSecs, 10, 180, s.turnSecs);
    s.waitSecs = num(raw.waitSecs, 15, 300, s.waitSecs);
    s.partySecs = num(raw.partySecs, 3, 30, s.partySecs);
    s.drawMoves = num(raw.drawMoves, 10, 200, s.drawMoves);
    return s;
}

// ---- the rules. A square is r * n + c on an n x n board (8, or 10 for the international 10 x 10 game), row 0 on top.
// Pieces: 0 empty, 1 / 2 a man of player 1 / 2, 3 / 4 a king. Player 1 starts at the bottom and moves up (and moves
// first); player 2 starts at the top. The board's size is its length (64 or 100 squares).
export const owner = (v) => (v & 1 ? 1 : 2);
/** the size of the board a rule set is played on */
export const sizeOf = (rules) => (rules === 'intl10' ? 10 : 8);
const sideOf = (b) => (b.length === 100 ? 10 : 8);
export const isDark = (sq, n = N) => ((Math.floor(sq / n) + (sq % n)) & 1) === 1;
const DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const FWD = { 1: [0, 1], 2: [2, 3] };
// each board size: the rays from every square in the four directions, and each square's row
const GEO = {};
for (const n of [8, 10]) GEO[n] = {
    ray: [...Array(n * n)].map((_, sq) => DIRS.map(([dr, dc]) => {
        const out = [];
        for (let r = Math.floor(sq / n) + dr, c = (sq % n) + dc; r >= 0 && r < n && c >= 0 && c < n; r += dr, c += dc) out.push(r * n + c);
        return out;
    })),
    row: [...Array(n * n)].map((_, sq) => Math.floor(sq / n)),
};
const promoRow = (side, n) => (side === 1 ? 0 : n - 1);

/** the board at the start: the men on the dark squares of the first 3 rows on each side (4 on the 10 x 10 board) */
export function startBoard(rules) {
    const n = sizeOf(rules), rows = n / 2 - 1;
    const b = new Int8Array(n * n);
    for (let sq = 0; sq < n * n; sq++) if (isDark(sq, n)) { const r = GEO[n].row[sq]; if (r < rows) b[sq] = 2; else if (r >= n - rows) b[sq] = 1; }
    return b;
}

function jumps(b, side, sq, king, simple, path, caps, out, G, n) {
    let more = false;
    const go = (s, t) => {
        more = true;
        path.push(t); caps.push(s);
        // English rules: a man that reaches the far row while capturing is crowned and his move ends there
        if (simple && !king && G.row[t] === promoRow(side, n)) out.push({ path: path.slice(), caps: caps.slice() });
        else jumps(b, side, t, king, simple, path, caps, out, G, n);
        path.pop(); caps.pop();
    };
    for (const d of king || !simple ? [0, 1, 2, 3] : FWD[side]) {
        const ray = G.ray[sq][d];
        if (king && !simple) {   // a flying king: any distance up to the piece, and lands anywhere free beyond it
            let i = 0;
            while (i < ray.length && b[ray[i]] === 0) i++;
            if (i >= ray.length - 1) continue;
            const s = ray[i];
            if (owner(b[s]) === side || caps.includes(s)) continue;   // a piece already jumped stays on the board and blocks
            for (let j = i + 1; j < ray.length && b[ray[j]] === 0; j++) go(s, ray[j]);
        } else {
            if (ray.length < 2) continue;
            const s = ray[0], t = ray[1];
            if (b[s] === 0 || owner(b[s]) === side || caps.includes(s) || b[t] !== 0) continue;
            go(s, t);
        }
    }
    if (!more && caps.length) out.push({ path: path.slice(), caps: caps.slice() });
}

/** every legal move of a side: { path: [from, landing, landing...], caps: [captured squares] } (captures are mandatory;
 * international rules, 8 x 8 and 10 x 10: only the ones that capture the most pieces) */
export function legalMoves(b, side, rules) {
    const simple = rules === 'simple';
    const n = sideOf(b), G = GEO[n];
    const caps = [], quiet = [];
    for (let sq = 0; sq < n * n; sq++) {
        const v = b[sq];
        if (!v || owner(v) !== side) continue;
        const king = v > 2;
        b[sq] = 0;
        jumps(b, side, sq, king, simple, [sq], [], caps, G, n);
        b[sq] = v;
        if (caps.length) continue;
        for (const d of king ? [0, 1, 2, 3] : FWD[side]) {
            const ray = G.ray[sq][d];
            for (let i = 0; i < ray.length && b[ray[i]] === 0; i++) {
                quiet.push({ path: [sq, ray[i]], caps: [] });
                if (!king || simple) break;
            }
        }
    }
    if (!caps.length) return quiet;
    if (simple) return caps;
    const most = Math.max(...caps.map((m) => m.caps.length));
    return caps.filter((m) => m.caps.length === most);
}

/** the board after a move (a new board); a man that ends his move on the far row becomes a king (one that only passes
 * it in the middle of a capture stays a man) */
export function applyMove(b, m) {
    const nb = b.slice(), n = sideOf(b);
    const from = m.path[0], to = m.path[m.path.length - 1];
    let v = nb[from];
    nb[from] = 0;
    for (const c of m.caps) nb[c] = 0;
    if (v <= 2 && GEO[n].row[to] === promoRow(owner(v), n)) v += 2;
    nb[to] = v;
    return nb;
}

// ---- the computer: negamax with alpha-beta, run as a generator so it thinks a few milliseconds per frame
function evaluate(b, side, rules) {
    const kv = rules === 'simple' ? 170 : 330;
    const n = sideOf(b), G = GEO[n], top = n - 1;
    let s = 0;
    for (let sq = 0; sq < b.length; sq++) {
        const v = b[sq];
        if (!v) continue;
        const r = G.row[sq], c = sq - r * n, o = owner(v);
        let x = v > 2 ? kv : 100 + (o === 1 ? top - r : r) * 4 + ((o === 1 ? r === top : r === 0) ? 6 : 0);
        if (r >= 2 && r <= n - 3 && c >= 2 && c <= n - 3) x += 4;
        s += o === side ? x : -x;
    }
    return s;
}

const WIN = 100000;
function* negamax(b, side, depth, alpha, beta, ply, ctx) {
    if ((++ctx.nodes & 127) === 0) yield;
    const moves = legalMoves(b, side, ctx.rules);
    if (!moves.length) return -(WIN - ply);
    // captures are played out a little further, so the computer does not stop looking in the middle of an exchange
    if (depth <= 0 && (!moves[0].caps.length || depth <= -4)) return evaluate(b, side, ctx.rules);
    let best = -Infinity;
    for (const m of moves) {
        const v = -(yield* negamax(applyMove(b, m), 3 - side, depth - 1, -beta, -alpha, ply + 1, ctx));
        if (v > best) best = v;
        if (v > alpha) alpha = v;
        if (alpha >= beta) break;
    }
    return best;
}

/** iterative deepening: ctx.best is the best move of the last depth searched to the end */
function* think(b, side, rules, maxDepth, ctx) {
    const moves = legalMoves(b, side, rules);
    ctx.moves = moves;
    if (moves.length <= 1) { ctx.best = moves[0] ?? null; return; }
    for (let d = 1; d <= maxDepth; d++) {
        const scores = [];
        for (const m of moves) scores.push(-(yield* negamax(applyMove(b, m), 3 - side, d - 1, -Infinity, Infinity, 1, ctx)));
        const top = Math.max(...scores), slack = ctx.level === 'hard' ? 0 : ctx.level === 'normal' ? 12 : 40;
        ctx.best = pick(moves.filter((_, i) => scores[i] >= top - slack));
        ctx.depth = d;
        if (Math.abs(top) > WIN / 2) return;   // a sure win or loss found: no need to look deeper
    }
}
const DEPTH = { easy: 2, normal: 4, hard: 7 };
const KING_MOVES10 = 50;   // 10 x 10: a draw after 25 moves each with only kings, no capture (FMJD)
const THINK_MS = 2500;   // the most the computer thinks (it then plays the best move of the last full depth)
const SLICE_MS = 25;     // per frame: the game never holds the event loop longer than this

export const END_TEXTS = { endWinText: THEME.winText ?? '{winner} wins!', endLoseText: THEME.loseText ?? 'The computer wins!' };
export function cleanSettings(raw) { return cleanEnd(raw, cleanGame(raw), END_TEXTS); }

const sqOk = (v, len) => Number.isInteger(v) && v >= 0 && v < len;
const prefix = (path, p) => p.every((x, i) => path[i] === x);

export class Game {
    static heartbeat = true;   // a waiting player whose page was closed is taken out (player.mjs)
    constructor(s) { this.s = s; this.id = 0; this.reset(); }

    reset() {
        this.phase = 'idle';
        this.players = [];
        this.mode = ''; this.level = ''; this.rules = this.fit(this.s.rules); this.picked = false;   // picked: the rules chosen on the phone
        this.b = startBoard(this.rules);
        this.reps = new Map(); this.endKey = ''; this.endCount = 0;   // the 10 x 10 game's draw rules (see draw10)
        this.turn = 0; this.n = 0; this.quiet = 0;
        this.legal = [];
        this.part = null;      // a capture made step by step: { path, caps } so far
        this.sel = -1;         // the piece the player picked (shown on the lights)
        this.last = []; this.lastAt = 0;
        this.winner = 0; this.reason = '';
        this.turnEndsAt = null; this.waitEndsAt = null; this.finishedAt = 0;
        this.cpu = null;       // the computer's turn: { gen, ctx, startAt, playAt, move, k, nextAt }
    }

    handle(client, d, now) {
        if (!d || typeof d !== 'object') return '';
        const me = this.players.findIndex((p) => p.id === client);
        if (d.type === 'new') {
            if (this.phase === 'waiting' || this.phase === 'playing') return 'A game is already on. Wait for it to end.';
            const mode = d.mode === 'friend' ? 'friend' : 'cpu';
            if (mode === 'cpu' && !this.s.cpu) return 'Playing the computer is switched off.';
            if (mode === 'friend' && !this.s.friend) return 'Playing a friend is switched off.';
            this.reset();
            this.id += 1;
            this.mode = mode;
            if (this.s.pickRules && RULES.includes(d.rules)) { this.rules = this.fit(d.rules); this.picked = true; this.b = startBoard(this.rules); }   // the rules picked on the phone
            this.players = [{ id: client, name: cleanName(d.name, 'Player 1') }];
            if (mode === 'cpu') {
                this.level = this.s.levels.includes(d.level) ? d.level : this.s.levels.includes('normal') ? 'normal' : this.s.levels[0];
                this.players.push({ id: 'cpu', name: LOOK.cpu });
                this.start(now);
            } else {
                this.phase = 'waiting';
                this.waitEndsAt = now + this.s.waitSecs * 1000;
            }
            return '';
        }
        if (d.type === 'join') {
            if (this.phase !== 'waiting') return 'There is no game waiting for a friend.';
            if (me >= 0) return 'You are already in this game. Ask a friend to join from their phone.';
            this.players.push({ id: client, name: cleanName(d.name, 'Player 2') });
            this.start(now);
            return '';
        }
        if (d.type === 'quit') {
            if (me < 0) return '';
            if (this.phase === 'waiting') this.reset();
            // not counted: no winner and no ending (the one who stays is not declared the winner, as in the other games)
            else if (this.phase === 'playing') this.finish(0, `${this.players[me].name} left the game.`, now);
            return '';
        }
        if (d.type === 'pick' || d.type === 'move') {
            if (this.phase !== 'playing' || d.game !== this.id) return 'This game is over.';
            if (me < 0) return 'You are watching this game.';
            if (me !== this.turn) return 'It is not your turn.';
            if (Number.isInteger(d.n) && d.n !== this.n) return 'It is not your turn.';   // made for an older board (late or sent twice)
            if (d.type === 'pick') {
                if (this.part) return '';
                if (d.sq === -1) { this.sel = -1; return ''; }
                if (!sqOk(d.sq, this.b.length)) return 'Pick one of your pieces.';
                const v = this.b[d.sq];
                if (!v || owner(v) !== this.turn + 1) { this.sel = -1; return 'Pick one of your pieces.'; }
                if (!this.legal.some((m) => m.path[0] === d.sq)) { this.sel = -1; return this.legal[0]?.caps.length ? 'You must capture with another piece.' : 'That piece cannot move.'; }
                this.sel = d.sq;
                return '';
            }
            if (!sqOk(d.from, this.b.length) || !sqOk(d.to, this.b.length)) return 'Tap a piece, then where it goes.';
            let path;
            if (this.part) {
                const at = this.part.path[this.part.path.length - 1];
                if (d.from !== at) return 'Keep jumping with the same piece.';
                path = [...this.part.path, d.to];
            } else path = [d.from, d.to];
            const fits = this.legal.filter((m) => prefix(m.path, path));
            if (!fits.length) {
                if (!this.part && this.legal[0]?.caps.length) return this.legal.some((m) => m.path[0] === d.from) ? 'You must capture: jump over a piece.' : 'You must capture with another piece.';
                return 'That move is not allowed.';
            }
            this.step1(path, fits, now);
            return '';
        }
        return '';
    }

    /** one landing of a move: the whole move when it ends there, else a capture that goes on */
    step1(path, fits, now) {
        const done = fits.find((m) => m.path.length === path.length);
        if (done) { this.play(done, now); return; }
        this.part = { path, caps: fits[0].caps.slice(0, path.length - 1) };
        this.sel = path[path.length - 1];
        this.last = path.slice(); this.lastAt = now;
        this.n += 1;
    }

    /** the matrix's size (player.mjs): a 10 x 10 game needs at least 10 x 10 pixels */
    size(w, h) {
        this.w = w; this.h = h;
        if (this.phase === 'idle') { this.rules = this.fit(this.s.rules); this.b = startBoard(this.rules); }   // the settings were read again
    }
    /** the rules a game can be played with on this matrix: on one under 10 pixels either way, the 10 x 10 game becomes the
     * 8 x 8 international game */
    fit(rules) { return rules === 'intl10' && (this.w < 10 || this.h < 10) ? 'intl' : rules; }

    start(now) {
        this.phase = 'playing'; this.turn = 0; this.waitEndsAt = null; this.turnEndsAt = now + this.s.turnSecs * 1000;
        if (!this.picked) this.rules = this.fit(this.s.rules);
        this.b = startBoard(this.rules);
        this.reps = new Map([[this.b.join('') + 1, 1]]); this.endKey = ''; this.endCount = 0;
        this.legal = legalMoves(this.b, 1, this.rules);
    }

    play(m, now) {
        const v = this.b[m.path[0]];   // the piece that moves (a man or a king)
        this.b = applyMove(this.b, m);
        this.last = m.path.slice(); this.lastAt = now; this.n += 1;
        this.part = null; this.sel = -1; this.cpu = null;
        // 10 x 10: the moves in a row with only kings and no capture (a man's move counts as a capture would)
        this.quiet = m.caps.length || (this.rules === 'intl10' && v <= 2) ? 0 : this.quiet + 1;
        this.turn = 1 - this.turn;
        this.legal = legalMoves(this.b, this.turn + 1, this.rules);
        if (!this.legal.length) {
            const left = this.b.some((v) => v && owner(v) === this.turn + 1);
            this.finish(2 - this.turn, left ? `${this.players[this.turn]?.name} cannot move.` : '', now);
            return;
        }
        if (this.rules === 'intl10') { const why = this.draw10(m, v); if (why) { this.finish(3, why, now); return; } }
        else if (this.quiet >= this.s.drawMoves) { this.finish(3, `${this.s.drawMoves} moves without a capture: a draw!`, now); return; }
        this.turnEndsAt = now + this.s.turnSecs * 1000;
    }

    /** the international 10 x 10 game's draws, after a move (the side to move now has a move): '' or why it is a draw.
     * The same position three times with the same side to move; 25 moves each with only kings, no capture and no man moved;
     * a lone king against 3 pieces with a king among them: 16 moves each, against 1 or 2 pieces with a king: 5 moves each. */
    draw10(m, v) {
        if (m.caps.length || v <= 2) this.reps.clear();   // a capture or a man's move: no earlier position can come back
        const key = this.b.join('') + (this.turn + 1), seen = (this.reps.get(key) ?? 0) + 1;
        this.reps.set(key, seen);
        if (seen >= 3) return 'The same position three times: a draw!';
        if (this.quiet >= KING_MOVES10) return `${KING_MOVES10 / 2} moves each with only kings and no capture: a draw!`;
        const men = [0, 0, 0], kings = [0, 0, 0];
        for (const x of this.b) if (x) (x > 2 ? kings : men)[owner(x)] += 1;
        let limit = 0;
        for (const [a, o] of [[1, 2], [2, 1]]) {
            if (kings[a] !== 1 || men[a] !== 0 || !kings[o]) continue;   // a lone king, against pieces with a king among them
            const all = kings[o] + men[o];
            limit = all === 3 ? 32 : all <= 2 ? 10 : 0;
        }
        const key2 = limit ? limit + ':' + men.join() + ':' + kings.join() : '';
        if (key2 !== this.endKey) { this.endKey = key2; this.endCount = 0; } else if (limit) this.endCount += 1;
        if (limit && this.endCount >= limit) return `${limit / 2} moves each in this ending: a draw!`;
        return '';
    }

    /** how bright the game still is on the lights, 0 to 1 (player.mjs gives the lights back to the show at 0, and the phones
     * still show the result until the end): a player who left gives the lights back at once; a win or a draw shows its party and fades out in its last second. */
    lights(now) {
        if (this.phase !== 'finished') return 1;
        if (!this.winner) return 0;
        const end = this.finishedAt + this.s.partySecs * 1000;
        return Math.max(0, Math.min(1, (end - now) / 1000));
    }

    finish(winner, reason, now) {
        this.phase = 'finished'; this.winner = winner; this.reason = reason;
        this.turnEndsAt = null; this.finishedAt = now; this.cpu = null; this.part = null; this.sel = -1; this.legal = [];
    }

    /** what happened, for the ending (a sound, the words, a machine): null for a draw */
    outcome() {
        if (!this.winner || this.winner === 3) return null;
        const p = this.players[this.winner - 1];
        if (!p) return null;
        const colour = colourName(this.winner === 1 ? this.s.color1 : this.s.color2);
        const left = this.b.filter((v) => v && owner(v) === this.winner).length;
        return p.id === 'cpu' ? { kind: 'lose', vars: { winner: LOOK.cpuThe, colour, score: String(left) } } : { kind: 'win', vars: { winner: p.name, colour, score: String(left) } };
    }

    /** the game for the statistics (player.mjs sends it when the game ends): null when it did not really end */
    statResult() {
        if (!this.winner || / left the game\.$/.test(this.reason)) return null;   // a player left: not counted
        const w = this.winner === 3 ? null : this.players[this.winner - 1];
        return { players: this.players.filter((p) => p.id !== 'cpu').map((p) => ({ name: p.name })),
            winner: w && w.id !== 'cpu' ? w.name : '', cpuWon: w?.id === 'cpu', what: this.mode };
    }

    /** the computer's turn: it thinks a slice of time per frame, shows the piece it picked, then plays each jump in turn */
    cpuStep(now) {
        if (!this.cpu) {
            const ctx = { nodes: 0, rules: this.rules, level: this.level, best: null, depth: 0 };
            if (this.level === 'easy' && Math.random() < 0.3) ctx.best = pick(this.legal);
            this.cpu = { ctx, gen: ctx.best ? null : think(this.b, this.turn + 1, this.rules, DEPTH[this.level] ?? 4, ctx), startAt: now, move: null, k: 0, nextAt: 0 };
        }
        const c = this.cpu;
        if (!c.move) {
            if (c.gen) {
                const t0 = performance.now();
                while (performance.now() - t0 < SLICE_MS) { if (c.gen.next().done) { c.gen = null; break; } }
                if (c.gen && now - c.startAt > THINK_MS && c.ctx.best) c.gen = null;
            }
            if (!c.gen && now - c.startAt > 700) {
                c.move = c.ctx.best ?? pick(this.legal);
                this.sel = c.move.path[0];
                c.nextAt = now + 700;
            }
            return;
        }
        if (now < c.nextAt) return;
        const path = c.move.path.slice(0, c.k + 2);
        c.k += 1;
        c.nextAt = now + 550;
        this.step1(path, [c.move], now);
    }

    step(now) {
        if (this.phase === 'waiting' && now > this.waitEndsAt) this.reset();
        else if (this.phase === 'playing') {
            if (this.players[this.turn]?.id === 'cpu') this.cpuStep(now);
            else if (now > this.turnEndsAt) this.finish(2 - this.turn, `${this.players[this.turn]?.name} ran out of time.`, now);
        } else if (this.phase === 'finished' && now - this.finishedAt > this.s.partySecs * 1000) this.reset();
    }

    message() {
        if (this.phase === 'idle') return LOOK.idle;
        if (this.phase === 'waiting') return `${this.players[0].name} is waiting for a friend to join.`;
        if (this.phase === 'playing') return this.players[this.turn]?.id === 'cpu' ? `${LOOK.cpuThe} is thinking...` : `${this.players[this.turn]?.name}'s turn.`;
        if (this.winner === 3) return this.reason;
        if (!this.winner) return this.reason || 'The game is over.';   // someone left: no winner
        return `${this.players[this.winner - 1]?.name} wins!${this.reason ? ' ' + this.reason : ''}`;
    }

    /** the board as shown: during a capture made step by step the piece is where it has got to (the captured pieces go at the end) */
    shown() {
        if (!this.part) return this.b;
        const b = this.b.slice(), p = this.part.path;
        const v = b[p[0]];
        b[p[0]] = 0; b[p[p.length - 1]] = v;
        return b;
    }

    /** the next landings allowed now, as [from, to] */
    steps() {
        if (this.phase !== 'playing') return [];
        const out = new Set();
        if (this.part) {
            const p = this.part.path, at = p[p.length - 1];
            for (const m of this.legal) if (prefix(m.path, p)) out.add(at * 128 + m.path[p.length]);
        } else for (const m of this.legal) out.add(m.path[0] * 128 + m.path[1]);
        return [...out].map((k) => [Math.floor(k / 128), k % 128]);
    }

    /** the squares that blink as places to go: the picked piece's landings (the computer: only the one it will play) */
    targets() {
        if (this.cpu?.move) return [this.cpu.move.path[this.cpu.k + 1]].filter((x) => x !== undefined);
        if (this.sel < 0 || this.players[this.turn]?.id === 'cpu') return [];
        return this.steps().filter(([f]) => f === this.sel).map(([, t]) => t);
    }

    status() {
        const s = this.s, human = this.players[this.turn]?.id !== 'cpu';
        return { game: this.id, mode: this.mode, level: this.level, rules: this.rules || s.rules, board: Array.from(this.shown()).join(''), turn: this.turn, n: this.n,
            last: this.last, sel: this.sel, part: !!this.part, caps: this.part ? this.part.caps : [],
            steps: human ? this.steps().map(([f, t]) => f + '-' + t).join(',') : '',
            quiet: this.quiet, drawMoves: (this.rules || s.rules) === 'intl10' ? KING_MOVES10 : s.drawMoves, pickRules: s.pickRules,
            players: this.players.map((p) => ({ id: p.id, name: p.name })), turnEndsAt: this.turnEndsAt, waitEndsAt: this.waitEndsAt,
            winner: this.winner, colors: [s.color1, s.color2, s.colorDark, s.colorLight], cpu: s.cpu, friend: s.friend, levels: s.levels };
    }

    /** the board (8 x 8 or 10 x 10) as big as fits, centred, with bars beside it in the colour of whose turn it is */
    render(out, w, h, now) {
        const set = painter(out, w, h);
        const s = this.s, t = now / 1000;
        const c1 = hexRgb(s.color1), c2 = hexRgb(s.color2), cd = hexRgb(s.colorDark), cl = hexRgb(s.colorLight);
        const GOLD = hexRgb(LOOK.kingColour), HI = [80, 230, 255], LAST = [255, 210, 60];
        if (this.phase === 'finished' && this.winner && now - this.finishedAt > 3000) {   // the party: twinkling snow in the winner's colour
            const col = this.winner === 1 ? c1 : this.winner === 2 ? c2 : null, dim = LOOK.back && LOOK.back !== 'none' ? 0.5 : 1;
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
                const tw = 0.5 + 0.5 * Math.sin(x * 12.9898 + y * 78.233 + t * (2 + ((x * 7 + y * 13) % 5)));
                set(x, y, col ?? hsv(((x + y) / (w + h) - t * 0.4) % 1 + 1, 1, 1), (0.15 + 0.85 * tw ** 3) * dim);
            }
            backdrop(out, w, h, t);   // a theme pack: its own things falling over it
            return;
        }
        const n = sideOf(this.b);   // 8 x 8, or 10 x 10 (then a matrix needs 10 x 10 pixels for one per square)
        const cell = Math.max(1, Math.floor(Math.min(w, h) / n));
        const bw = cell * n, ox = Math.floor((w - bw) / 2), oy = Math.floor((h - bw) / 2);
        // whose turn: bars beside the board (above or below it on a tall matrix), on that player's half
        let tc = null, tk = 1, half = 0;
        if (this.phase === 'waiting') { tc = Math.floor(t * 2) % 2 ? c1 : c2; half = Math.floor(t * 2) % 2 ? 1 : 2; }
        else if (this.phase === 'playing') { tc = this.turn ? c2 : c1; half = this.turn ? 2 : 1; tk = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 5)); }
        else if (this.winner === 1 || this.winner === 2) { tc = this.winner === 1 ? c1 : c2; half = 3; tk = 0.5 + 0.5 * Math.sin(t * 8); }
        if (tc) {
            const bar = Math.max(1, Math.floor(cell / 2));
            if (ox >= 1) {
                const bwid = Math.min(ox, bar), y0 = half === 2 ? oy : half === 1 ? oy + bw / 2 : oy, y1 = half === 2 ? oy + bw / 2 : oy + bw;
                for (let y = y0; y < y1; y++) for (let k = 1; k <= bwid; k++) { set(ox - k, y, tc, tk); set(ox + bw - 1 + k, y, tc, tk); }
            } else if (oy >= 1) {
                const bh = Math.min(oy, bar);
                for (let x = ox; x < ox + bw; x++) for (let k = 1; k <= bh; k++) {
                    if (half !== 1) set(x, oy - k, tc, tk);
                    if (half !== 2) set(x, oy + bw - 1 + k, tc, tk);
                }
            }
        }
        const b = this.shown();
        const lastOn = this.last.length && now - this.lastAt < 4000;
        const targets = new Set(this.targets());
        const caps = new Set(this.part ? this.part.caps : []);
        const blink = Math.floor(t * 3) % 2 === 0;
        const sel = this.sel >= 0 && b[this.sel] ? this.sel : this.part ? this.part.path[this.part.path.length - 1] : -1;
        const winBlink = this.phase === 'finished' && (this.winner === 1 || this.winner === 2) && Math.floor(t * 4) % 2 === 0;
        const r2 = (cell * 0.42) ** 2, rim = (cell * 0.32) ** 2, dot = (cell * (cell >= 6 ? 0.17 : 0.2)) ** 2, ring = (cell * 0.5) ** 2;
        for (let sq = 0; sq < n * n; sq++) {
            const x0 = ox + (sq % n) * cell, y0 = oy + Math.floor(sq / n) * cell, v = b[sq];
            let bg = isDark(sq, n) ? cd : cl, bk = 1;
            if (lastOn && this.last.includes(sq) && !v) { bg = LAST; bk = 0.35; }
            if (targets.has(sq)) { bg = HI; bk = blink ? 0.9 : 0.25; }
            let pc = v ? (owner(v) === 1 ? c1 : c2) : null, pk = 1;
            if (v && caps.has(sq)) pk = blink ? 0.25 : 0.6;   // being captured
            if (v && winBlink && owner(v) === this.winner) pk = 0.35;
            const king = v > 2, isSel = sq === sel;
            if (cell === 1) {
                if (!pc) set(x0, y0, bg, bk);
                else if (isSel && blink) set(x0, y0, [255, 255, 255]);
                else set(x0, y0, king && Math.floor(t * 1.5) % 3 === 0 ? GOLD : pc, pk);
                continue;
            }
            for (let dy = 0; dy < cell; dy++) for (let dx = 0; dx < cell; dx++) {
                const px = x0 + dx, py = y0 + dy;
                const e2 = (dx + 0.5 - cell / 2) ** 2 + (dy + 0.5 - cell / 2) ** 2;
                if (!pc) { set(px, py, bg, bk); continue; }
                if (cell === 2) {   // 2 x 2: the piece fills it, a king shows one gold pixel
                    set(px, py, king && dx === 1 && dy === 0 ? GOLD : isSel && blink ? [255, 255, 255] : pc, pk);
                    continue;
                }
                const inside = cell === 3 ? !((dx === 0 || dx === 2) && (dy === 0 || dy === 2)) : e2 <= r2;
                if (!inside) {
                    if (isSel && e2 <= ring && cell >= 4) set(px, py, HI, blink ? 1 : 0.5);   // a halo round the picked piece
                    else set(px, py, isSel && cell === 3 ? HI : bg, isSel && cell === 3 ? (blink ? 1 : 0.5) : bk);
                    continue;
                }
                let col = pc, k = pk;
                if (cell >= 6 && e2 > rim) k *= 0.6;                           // a darker rim, like a real piece
                if (king && (cell === 3 ? dx === 1 && dy === 1 : cell < 9 && e2 <= dot)) col = GOLD;
                if (king && cell >= 9 && kingMark(dx, dy, cell)) col = GOLD;
                if (isSel && cell <= 3 && blink) col = [255, 255, 255];
                set(px, py, col, k);
            }
        }
    }
}

/** the mark on a king (big squares): the season's picture (theme.mjs), a crown for Christmas */
function kingMark(dx, dy, cell) {
    const u = (dx + 0.5) / cell, v = (dy + 0.5) / cell, x = u - 0.5, y = v - 0.5, r = Math.hypot(x, y);
    const a = Math.atan2(x, -y);   // 0 straight up, clockwise
    switch (LOOK.king) {
        case 'star': { const f = (((a / (2 * Math.PI / 5)) % 1) + 1) % 1; return r <= 0.13 + 0.17 * Math.abs(1 - 2 * f) ** 1.5; }
        case 'heart': { const ax = Math.abs(x); return Math.hypot(ax - 0.12, y + 0.08) <= 0.125 || (y >= -0.06 && y <= 0.25 && ax <= 0.24 * (1 - (y + 0.06) / 0.31)); }
        case 'egg': return (x / 0.19) ** 2 + ((y - 0.03) / (y < 0.03 ? 0.27 : 0.21)) ** 2 <= 1;
        case 'halo': return r >= 0.17 && r <= 0.29;
        case 'flower': return r <= 0.08 || (r <= 0.17 + 0.13 * Math.abs(Math.cos(2.5 * a)) && r > 0.11);
        case 'moon': return r <= 0.29 && Math.hypot(x - 0.12, y + 0.08) > 0.23;
        case 'leaf': return (Math.abs(x) / 0.22 + Math.abs(y + 0.05) / 0.25 <= 1) || (Math.abs(x) <= 0.03 && y > 0.18 && y <= 0.3);
        default: return crown(u, v);
    }
}

/** a small crown: three points over a band */
function crown(u, v) {
    if (u < 0.27 || u > 0.73) return false;
    if (v >= 0.55 && v <= 0.68) return true;   // the band
    if (v < 0.28 || v >= 0.55) return false;
    return [0.31, 0.5, 0.69].some((p) => Math.abs(u - p) <= (v - 0.28) * 0.4 + 0.02);   // points, wider at the foot
}

/** what falls in the party at the end (a theme pack: its own; nothing for Christmas), a little lighter than the light under it */
function backdrop(out, w, h, t) {
    const kind = LOOK.back;
    if (!kind || kind === 'none') return;
    const z = Math.max(1, Math.round(Math.min(w, h) / 20));   // on a big matrix the things are bigger, and fewer
    const n = Math.ceil(w * h / (40 * z * z)), W = w, H = h;
    const glow = (x, y, c) => {
        x = Math.floor(x * z); y = Math.floor(y * z);
        for (let dy = 0; dy < z; dy++) for (let dx = 0; dx < z; dx++) {
            const px = (((x + dx) % W) + W) % W, py = y + dy;
            if (py < 0 || py >= H) continue;
            const o = (py * W + px) * 3;
            for (let i = 0; i < 3; i++) out[o + i] = Math.min(255, out[o + i] * 0.3 + c[i] * 0.8);
        }
    };
    w = Math.ceil(w / z); h = Math.ceil(h / z);   // the things move on a coarser grid
    const CONF = [[255, 80, 80], [255, 210, 60], [80, 200, 255], [255, 90, 220], [120, 230, 120]];
    for (let i = 0; i < n; i++) {
        const sx = i * 7.3, sy = i * 13.7;
        if (kind === 'stars') { const q = 0.4 + 0.6 * Math.abs(Math.sin(t * (1 + (i % 5) * 0.4) + i)); glow(sx, sy % h, [255, 255, 210].map((v) => v * q)); continue; }
        if (kind === 'bubbles') { glow(sx + Math.sin(t * 0.9 + i) * 1.2, h - 1 - ((sy % h) + t * (1 + (i % 3) * 0.5)) % h, [150, 210, 255]); continue; }
        const fall = kind === 'bats' ? 0.6 : kind === 'leaves' || kind === 'petals' ? 1.1 : 1.5 + (i % 3);
        const sway = kind === 'leaves' || kind === 'petals' ? 2.5 : kind === 'bats' ? 3 : 1.5;
        const x = sx + Math.sin(t * 0.7 + i) * sway, y = kind === 'bats' ? (sy % h + Math.sin(t * 2 + i) * 1.5 + h) % h : ((sy % h) + t * fall) % h;
        const c = kind === 'snow' ? [230, 230, 255] : kind === 'confetti' ? CONF[i % CONF.length] : kind === 'petals' ? [255, 150, 200]
            : kind === 'leaves' ? (i % 2 ? [230, 110, 20] : [200, 160, 30]) : [120, 40, 170];
        glow(x, y, c);
        if (kind === 'bats' && Math.floor(t * 6 + i) % 2) { glow(x + 1, y - 1, c); glow(x - 1, y - 1, c); }
    }
}
