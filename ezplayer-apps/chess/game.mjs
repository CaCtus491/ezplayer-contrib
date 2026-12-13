// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/** Chess: the game, the computer's turns and the drawing, with nothing about the player's API (that is player.mjs).
 * The rules and the computer's thinking are in engine.mjs. */

import { performance } from 'node:perf_hooks';
import { cleanEnd, colourName } from './ending.mjs';
import { hexRgb, hsv, painter, cleanName, num, hex, pick } from './player.mjs';
import { THEME } from './theme.mjs';
import { Position, think, easyMove, quiesce, mFrom, mTo, mPromo, KING, PAWN, KNIGHT, BISHOP, ROOK, QUEEN } from './engine.mjs';

// what changes with the season (theme.mjs; Christmas when empty)
const KC = THEME.kindColours ?? {};
const LOOK = {
    colors: THEME.colors ?? ['fff2d8', 'ff2a2a', '3a2a16', '0b3d18'],   // white pieces, black pieces, light squares, dark squares
    kinds: { [KING]: KC.K ?? 'ffd21e', [QUEEN]: KC.Q ?? 'ff3cf0', [ROOK]: KC.R ?? '2a7bff', [BISHOP]: KC.B ?? '2ee6e6', [KNIGHT]: KC.N ?? '8cff2a' },
    last: THEME.lastColour ?? 'ffd23c', check: THEME.checkColour ?? 'ff1010', pickCol: THEME.pickColour ?? '50e6ff',
    white: THEME.white ?? 'White', black: THEME.black ?? 'Black',
    back: THEME.back ?? '',
    cpu: THEME.cpu ?? 'Computer', cpuThe: THEME.cpuThe ?? 'The computer', idle: THEME.idle ?? 'Start a game!',
};
const E = THEME.endings ?? {};
const ENDS = {
    checkmate: E.checkmate ?? 'Checkmate!', stalemate: E.stalemate ?? 'Stalemate: a draw.',
    repetition: E.repetition ?? 'The same position three times: a draw.', fifty: E.fifty ?? 'Fifty moves each without a capture or a pawn move: a draw.',
    material: E.material ?? 'Not enough pieces left to checkmate: a draw.', resigned: E.resigned ?? '{name} resigned.',
    time: E.time ?? '{name} ran out of time.', timeDraw: E.timeDraw ?? '{name} ran out of time, but the other side cannot checkmate: a draw.',
    agreed: E.agreed ?? 'A draw, agreed by both.', left: E.left ?? '{name} left the game.',
};
const say = (k, name = '') => ENDS[k].replace(/\{name\}/g, name);

export const LEVELS = ['easy', 'normal', 'hard'];
export const CLOCKS = [0, 5, 10, 15];
export const STYLES = ['auto', 'dots'];
export const minSize = { w: 8, h: 8 };
const DEFAULTS = { target: '', fps: 15, brightness: 100, colorWhite: LOOK.colors[0], colorBlack: LOOK.colors[1], colorLight: LOOK.colors[2], colorDark: LOOK.colors[3],
    pieces: 'auto', clockMins: 0, turnSecs: 120, waitSecs: 90, partySecs: 8, cpu: true, friend: true, levels: [...LEVELS] };

function cleanGame(raw) {
    const s = { ...DEFAULTS, levels: [...DEFAULTS.levels] };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim();
    s.fps = num(raw.fps, 5, 30, s.fps);
    s.brightness = num(raw.brightness, 10, 100, s.brightness);
    for (const k of ['colorWhite', 'colorBlack', 'colorLight', 'colorDark']) s[k] = hex(raw[k], s[k]);
    if (STYLES.includes(raw.pieces)) s.pieces = raw.pieces;
    const cm = typeof raw.clockMins === 'string' && raw.clockMins.trim() !== '' ? +raw.clockMins : raw.clockMins;
    if (CLOCKS.includes(cm)) s.clockMins = cm;
    for (const k of ['cpu', 'friend']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    if (!s.cpu && !s.friend) s.cpu = true;
    if (Array.isArray(raw.levels)) { const l = LEVELS.filter((x) => raw.levels.includes(x)); if (l.length) s.levels = l; }
    s.turnSecs = num(raw.turnSecs, 15, 600, s.turnSecs);
    s.waitSecs = num(raw.waitSecs, 15, 300, s.waitSecs);
    s.partySecs = num(raw.partySecs, 3, 30, s.partySecs);
    return s;
}

export const END_TEXTS = { endWinText: THEME.winText ?? '{winner} wins!', endLoseText: THEME.loseText ?? 'The computer wins!' };
export function cleanSettings(raw) { return cleanEnd(raw, cleanGame(raw), END_TEXTS); }

const sqOk = (v) => Number.isInteger(v) && v >= 0 && v < 64;
const PROMO = { q: QUEEN, r: ROOK, b: BISHOP, n: KNIGHT };
const LETTER = '.pnbrqk';
// the computer: how long it may think (it then plays the best move of the last depth it finished), how deep at most,
// how far from the best a softer move may be, and how long its pick shows on the lights before it moves
const THINK_MS = { normal: 1200, hard: 2000 };
const DEPTH = { normal: 3, hard: 16 };
const SLACK = { normal: 25, hard: 0 };
const SHOW_MS = 600;

export class Game {
    static heartbeat = true;   // a waiting player whose page was closed is taken out (player.mjs)
    static sliceMs = 28;       // per frame: the computer never holds the event loop longer than this
    constructor(s) { this.s = s; this.id = 0; this.reset(); }

    reset() {
        this.phase = 'idle';
        this.pos = new Position();
        this.players = [];          // in colour order once the game is on: [white, black]
        this.mode = ''; this.level = ''; this.want = 'w'; this.flip = false;
        this.turn = 0; this.n = 0;
        this.legal = [];
        this.sel = -1;
        this.last = []; this.lastAt = 0; this.checkSq = -1;
        this.sans = []; this.taken = [[], []];     // the moves written down; the pieces each side has taken
        this.keys = []; this.reps = new Map();     // the positions so far (the computer's repetitions; threefold)
        this.drawOffer = -1; this.offeredAt = [-1, -1];
        this.clockMs = 0; this.left = [0, 0]; this.turnStart = 0;
        this.winner = 0; this.reason = '';
        this.turnEndsAt = null; this.waitEndsAt = null; this.finishedAt = 0;
        this.cpu = null;            // the computer's turn: { gen, ctx, best, startAt, limit, move, playAt }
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
            this.want = ['w', 'b', 'any'].includes(d.side) ? d.side : 'w';
            this.players = [{ id: client, name: cleanName(d.name, 'Player 1') }];
            if (mode === 'cpu') {
                this.level = this.s.levels.includes(d.level) ? d.level : this.s.levels.includes('normal') ? 'normal' : this.s.levels[0];
                this.start({ id: 'cpu', name: LOOK.cpu }, now);
            } else {
                this.phase = 'waiting';
                this.waitEndsAt = now + this.s.waitSecs * 1000;
            }
            return '';
        }
        if (d.type === 'join') {
            if (this.phase !== 'waiting') return 'There is no game waiting for a friend.';
            if (me >= 0) return 'You are already in this game. Ask a friend to join from their phone.';
            this.start({ id: client, name: cleanName(d.name, 'Player 2') }, now);
            return '';
        }
        if (d.type === 'quit') {
            if (me < 0) return '';
            if (this.phase === 'waiting') this.reset();
            // not counted: no winner and no ending (the one who stays is not declared the winner, as in the other games)
            else if (this.phase === 'playing') this.finish(0, say('left', this.players[me].name), now);
            return '';
        }
        if (!['pick', 'move', 'resign', 'draw'].includes(d.type)) return '';
        if (this.phase !== 'playing' || d.game !== this.id) return 'This game is over.';
        if (me < 0) return 'You are watching this game.';
        if (d.type === 'resign') { this.finish(2 - me, say('resigned', this.players[me].name), now); return ''; }
        if (d.type === 'draw') return this.drawAct(me, d.act, now);
        if (me !== this.turn) return 'It is not your turn.';
        if (Number.isInteger(d.n) && d.n !== this.n) return 'It is not your turn.';   // made for an older board (late or sent twice)
        const side = me === 0 ? 1 : -1;
        if (d.type === 'pick') {
            if (d.sq === -1) { this.sel = -1; return ''; }
            if (!sqOk(d.sq)) return 'Pick one of your pieces.';
            const v = this.pos.b[d.sq];
            if (!v || Math.sign(v) !== side) { this.sel = -1; return 'Pick one of your pieces.'; }
            if (!this.legal.some((m) => mFrom(m) === d.sq)) { this.sel = -1; return this.checkSq >= 0 ? 'You are in check: that piece cannot help.' : 'That piece cannot move.'; }
            this.sel = d.sq;
            return '';
        }
        if (!sqOk(d.from) || !sqOk(d.to)) return 'Tap a piece, then where it goes.';
        const fits = this.legal.filter((m) => mFrom(m) === d.from && mTo(m) === d.to);
        if (!fits.length) return this.checkSq >= 0 ? 'You are in check: that move does not get out of it.' : 'That move is not allowed.';
        let m = fits[0];
        if (fits.length > 1 || mPromo(m)) {
            const p = typeof d.promo === 'string' ? PROMO[d.promo.toLowerCase()] : 0;
            m = fits.find((x) => mPromo(x) === p);
            if (!m) return 'Pick a piece for the pawn: queen, rook, bishop or knight.';
        }
        this.play(m, now);
        return '';
    }

    /** a draw offered, accepted or turned down (the computer answers at once: it takes a draw when it is behind) */
    drawAct(me, act, now) {
        const other = 1 - me;
        if (act === 'accept') {
            if (this.drawOffer !== other) return 'There is no draw offer to accept.';
            this.finish(3, say('agreed'), now);
            return '';
        }
        if (act === 'decline') { if (this.drawOffer === other) this.drawOffer = -1; return ''; }
        if (act !== 'offer') return '';
        if (this.drawOffer === other) { this.finish(3, say('agreed'), now); return ''; }   // both offered: agreed
        if (this.drawOffer === me) return 'You have offered a draw already.';
        if (this.offeredAt[me] >= 0 && this.n - this.offeredAt[me] < 2) return 'One draw offer per move: play a move first.';
        this.offeredAt[me] = this.n;
        if (this.players[other]?.id === 'cpu') {
            if (this.cpuTakesDraw()) { this.finish(3, say('agreed'), now); return ''; }
            return `${LOOK.cpuThe} wants to play on.`;
        }
        this.drawOffer = me;
        return '';
    }

    cpuTakesDraw() {
        const ci = this.players.findIndex((p) => p.id === 'cpu');
        if (ci < 0) return false;
        const p = this.pos.clone(), sign = (ci === 0 ? 1 : -1) * p.side;
        const sc = sign * quiesce(p, -1e6, 1e6, { nodes: 0 });
        return sc <= -150 || (this.sans.length >= 80 && Math.abs(sc) <= 30) || this.level === 'easy' && sc <= -60;
    }

    start(second, now) {
        const first = this.players[0];
        const white = this.want === 'b' ? false : this.want === 'w' ? true : Math.random() < 0.5;   // is the first player white?
        this.players = white ? [first, second] : [second, first];
        this.flip = this.mode === 'cpu' && !white;   // a lone player with black sees their pieces at the bottom of the lights too
        this.phase = 'playing'; this.waitEndsAt = null;
        this.pos = new Position();
        this.turn = 0; this.n = 0;
        this.legal = this.pos.legal();
        this.keys = [this.pos.key()];
        this.reps = new Map([[this.pos.repKey(), 1]]);
        this.clockMs = this.s.clockMins * 60000;
        this.left = [this.clockMs, this.clockMs];
        this.turnStart = now;
        this.setTurnTimer(now);
    }

    setTurnTimer(now) {
        this.turnEndsAt = !this.clockMs && this.players[this.turn]?.id !== 'cpu' ? now + this.s.turnSecs * 1000 : null;
    }

    play(m, now) {
        const pos = this.pos, mover = this.turn;
        this.sans.push(pos.san(m, this.legal));
        const cap = pos.captured(m);
        if (cap) this.taken[mover].push(Math.abs(cap));
        if (this.clockMs) this.left[mover] = Math.max(0, this.left[mover] - (now - this.turnStart));
        pos.make(m);
        this.last = [mFrom(m), mTo(m)]; this.lastAt = now; this.n += 1;
        this.sel = -1; this.cpu = null;
        if (this.drawOffer !== mover) this.drawOffer = -1;   // an offer lapses when the one it was made to moves instead
        this.turn = 1 - mover; this.turnStart = now;
        this.legal = pos.legal();
        this.keys.push(pos.key());
        const k = pos.repKey(), seen = (this.reps.get(k) ?? 0) + 1;
        this.reps.set(k, seen);
        this.checkSq = pos.inCheck() ? pos.kings[pos.side] : -1;
        if (!this.legal.length) {
            if (this.checkSq >= 0) this.finish(mover + 1, say('checkmate'), now);
            else this.finish(3, say('stalemate'), now);
            return;
        }
        if (pos.insufficient()) { this.finish(3, say('material'), now); return; }
        if (seen >= 3) { this.finish(3, say('repetition'), now); return; }
        if (pos.half >= 100) { this.finish(3, say('fifty'), now); return; }
        this.setTurnTimer(now);
    }

    /** the side to move ran out of time: it loses, unless the other side has nothing left to mate with (a draw) */
    flag(now) {
        const loser = this.turn, name = this.players[loser]?.name ?? '';
        if (this.clockMs) this.left[loser] = 0;
        if (!this.pos.canMate(loser === 0 ? -1 : 1)) this.finish(3, say('timeDraw', name), now);
        else this.finish(2 - loser, say('time', name), now);
    }

    /** how bright the game still is on the lights, 0 to 1 (player.mjs gives the lights back to the show at 0, and the phones
     * still show the result until the end): a player who left gives the lights back at once; an ending shows its party and fades out in its last second. */
    lights(now) {
        if (this.phase !== 'finished') return 1;
        if (!this.winner) return 0;
        const end = this.finishedAt + this.s.partySecs * 1000;
        return Math.max(0, Math.min(1, (end - now) / 1000));
    }

    finish(winner, reason, now) {
        if (this.clockMs && this.phase === 'playing' && winner !== 0) this.left[this.turn] = Math.max(0, this.left[this.turn] - (now - this.turnStart));
        this.phase = 'finished'; this.winner = winner; this.reason = reason;
        this.turnEndsAt = null; this.finishedAt = now; this.cpu = null; this.sel = -1; this.legal = []; this.drawOffer = -1;
    }

    /** what happened, for the ending (a sound, the words, a machine): null for a draw */
    outcome() {
        if (!this.winner || this.winner === 3) return null;
        const p = this.players[this.winner - 1];
        if (!p) return null;
        const colour = colourName(this.winner === 1 ? this.s.colorWhite : this.s.colorBlack);
        const moves = String(Math.ceil(this.sans.length / 2));
        return p.id === 'cpu' ? { kind: 'lose', vars: { winner: LOOK.cpuThe, colour, score: moves } } : { kind: 'win', vars: { winner: p.name, colour, score: moves } };
    }

    /** the game for the statistics (player.mjs sends it when the game ends): null when it did not really end */
    statResult() {
        if (!this.winner) return null;   // a player left: no winner, not counted
        const w = this.winner === 3 ? null : this.players[this.winner - 1];
        return { players: this.players.filter((p) => p.id !== 'cpu').map((p) => ({ name: p.name })),
            winner: w && w.id !== 'cpu' ? w.name : '', cpuWon: w?.id === 'cpu', what: this.mode };
    }

    /** the computer's turn: it thinks a slice of time per frame, shows the piece it picked, then moves it */
    cpuStep(now) {
        if (!this.cpu) {
            const ctx = {};
            let gen = null, best = 0, limit = 0;
            if (this.level === 'easy') best = easyMove(this.pos);
            else {
                gen = think(this.pos, { maxDepth: DEPTH[this.level] ?? 3, slack: SLACK[this.level] ?? 0, history: this.keys }, ctx);
                limit = THINK_MS[this.level] ?? 1200;
                if (this.clockMs) limit = Math.min(limit, Math.max(200, (this.left[this.turn] - (now - this.turnStart)) / 30));   // hurries when its clock runs low
            }
            this.cpu = { gen, ctx, best, startAt: now, limit, move: 0, playAt: 0 };
        }
        const c = this.cpu;
        if (!c.move) {
            if (c.gen) {
                const t0 = performance.now();
                while (performance.now() - t0 < Game.sliceMs) { if (c.gen.next().done) { c.gen = null; break; } }
                if (c.gen && now - c.startAt >= c.limit && c.ctx.best) c.gen = null;
            }
            if (!c.gen && now - c.startAt >= SHOW_MS) {
                c.move = c.best || c.ctx.best || pick(this.legal);
                if (!this.legal.includes(c.move)) c.move = pick(this.legal);
                this.sel = mFrom(c.move);
                c.playAt = now + SHOW_MS;
            }
            return;
        }
        if (now >= c.playAt) this.play(c.move, now);
    }

    step(now) {
        if (this.phase === 'waiting' && now > this.waitEndsAt) this.reset();
        else if (this.phase === 'playing') {
            if (this.clockMs && now - this.turnStart >= this.left[this.turn]) this.flag(now);
            else if (this.players[this.turn]?.id === 'cpu') this.cpuStep(now);
            else if (this.turnEndsAt && now > this.turnEndsAt) this.flag(now);
        } else if (this.phase === 'finished' && now - this.finishedAt > this.s.partySecs * 1000) this.reset();
    }

    sideName(i) { return i === 0 ? LOOK.white : LOOK.black; }

    message() {
        if (this.phase === 'idle') return LOOK.idle;
        if (this.phase === 'waiting') return `${this.players[0].name} is waiting for a friend to join.`;
        if (this.phase === 'playing') {
            const p = this.players[this.turn], chk = this.checkSq >= 0 ? 'Check! ' : '';
            return chk + (p?.id === 'cpu' ? `${LOOK.cpuThe} is thinking...` : `${p?.name} (${this.sideName(this.turn)}) to move.`);
        }
        if (this.winner === 3) return this.reason;
        if (!this.winner) return this.reason || 'The game is over.';   // someone left: no winner
        const w = this.players[this.winner - 1];
        return `${w?.id === 'cpu' ? LOOK.cpuThe : w?.name} (${this.sideName(this.winner - 1)}) wins!${this.reason ? ' ' + this.reason : ''}`;
    }

    /** the moves allowed now, as "from-to" ("p" after it: a pawn that is promoted, the phone asks into what) */
    steps() {
        if (this.phase !== 'playing' || this.players[this.turn]?.id === 'cpu') return '';
        const out = new Map();
        for (const m of this.legal) out.set(mFrom(m) + '-' + mTo(m), mPromo(m) ? 'p' : '');
        return [...out].map(([k, p]) => k + p).join(',');
    }

    /** the squares that blink as places to go: the picked piece's (the computer: only where it will go) */
    targets() {
        if (this.cpu?.move) return [mTo(this.cpu.move)];
        if (this.sel < 0 || this.players[this.turn]?.id === 'cpu') return [];
        return [...new Set(this.legal.filter((m) => mFrom(m) === this.sel).map(mTo))];
    }

    status() {
        const s = this.s, b = this.pos.b;
        let board = '';
        for (let i = 0; i < 64; i++) board += b[i] > 0 ? LETTER[b[i]].toUpperCase() : LETTER[-b[i]];
        const on = this.phase === 'playing';
        return { game: this.id, mode: this.mode, level: this.level, board, turn: this.turn, n: this.n, flip: this.flip,
            last: this.last, sel: this.sel, check: this.checkSq, steps: this.steps(),
            moves: this.sans.slice(-600), taken: this.taken.map((t) => t.map((x) => LETTER[x]).join('')),
            clock: s.clockMins, clocks: this.left.slice(), clockEndsAt: on && this.clockMs ? this.turnStart + this.left[this.turn] : null,
            drawOffer: this.drawOffer, reason: this.reason,
            players: this.players.map((p) => ({ id: p.id, name: p.name })), turnEndsAt: this.turnEndsAt, waitEndsAt: this.waitEndsAt,
            winner: this.winner, colors: [s.colorWhite, s.colorBlack, s.colorLight, s.colorDark], cpu: s.cpu, friend: s.friend, levels: s.levels };
    }

    /** the 8 x 8 board as big as fits, centred, with bars beside it in the colour of whose turn it is */
    render(out, w, h, now) {
        const set = painter(out, w, h);
        const s = this.s, t = now / 1000;
        const cw = hexRgb(s.colorWhite), cb = hexRgb(s.colorBlack), cl = hexRgb(s.colorLight), cd = hexRgb(s.colorDark);
        const HI = hexRgb(LOOK.pickCol), LAST = hexRgb(LOOK.last), CHECK = hexRgb(LOOK.check), WHITE = [255, 255, 255];
        if (this.phase === 'finished' && this.winner && now - this.finishedAt > 3000) {   // the party: twinkling in the winner's colour (a draw: all colours)
            const col = this.winner === 1 ? cw : this.winner === 2 ? cb : null, dim = LOOK.back && LOOK.back !== 'none' ? 0.5 : 1;
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
                const tw = 0.5 + 0.5 * Math.sin(x * 12.9898 + y * 78.233 + t * (2 + ((x * 7 + y * 13) % 5)));
                set(x, y, col ?? hsv(((x + y) / (w + h) - t * 0.4) % 1 + 1, 1, 1), (0.15 + 0.85 * tw ** 3) * dim);
            }
            backdrop(out, w, h, t);   // a theme pack: its own things falling over it
            return;
        }
        const cell = Math.max(1, Math.floor(Math.min(w, h) / 8));
        const bw = cell * 8, ox = Math.floor((w - bw) / 2), oy = Math.floor((h - bw) / 2);
        // whose turn: bars beside the board (above or below it on a tall matrix), on that side's half
        let tc = null, tk = 1, half = 0;   // half 1: the bottom (white unless turned round), 2: the top, 3: all
        const bottomOf = (i) => ((i === 0) !== this.flip ? 1 : 2);
        if (this.phase === 'waiting') { const k = Math.floor(t * 2) % 2; tc = k ? cw : cb; half = bottomOf(k ? 0 : 1); }
        else if (this.phase === 'playing') { tc = this.turn ? cb : cw; half = bottomOf(this.turn); tk = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 5)); }
        else if (this.winner === 1 || this.winner === 2) { tc = this.winner === 1 ? cw : cb; half = 3; tk = 0.5 + 0.5 * Math.sin(t * 8); }
        if (tc) {
            const bar = Math.max(1, Math.floor(cell / 2));
            if (ox >= 1) {
                const bwid = Math.min(ox, bar), y0 = half === 1 ? oy + bw / 2 : oy, y1 = half === 2 ? oy + bw / 2 : oy + bw;
                for (let y = y0; y < y1; y++) for (let k = 1; k <= bwid; k++) { set(ox - k, y, tc, tk); set(ox + bw - 1 + k, y, tc, tk); }
            } else if (oy >= 1) {
                const bh = Math.min(oy, bar);
                for (let x = ox; x < ox + bw; x++) for (let k = 1; k <= bh; k++) {
                    if (half !== 1) set(x, oy - k, tc, tk);
                    if (half !== 2) set(x, oy + bw - 1 + k, tc, tk);
                }
            }
        }
        const b = this.pos.b;
        const lastOn = this.last.length && (this.phase !== 'playing' || now - this.lastAt < 60000);
        const targets = new Set(this.targets());
        const blink = Math.floor(t * 3) % 2 === 0, fast = Math.floor(t * 4) % 2 === 0;
        const checkSq = this.checkSq;   // a king in check (at the end: a king checkmated) flashes
        const winBlink = this.phase === 'finished' && (this.winner === 1 || this.winner === 2) && fast;
        const kingFlash = (t % 2.5) < 0.35;   // on 1-pixel squares the kings show their colour now and then, to be found
        const dots = s.pieces === 'dots';
        for (let disp = 0; disp < 64; disp++) {
            const sq = this.flip ? 63 - disp : disp, v = b[sq];
            const x0 = ox + (disp & 7) * cell, y0 = oy + (disp >> 3) * cell;
            let bg = ((sq >> 3) + (sq & 7)) % 2 === 0 ? cl : cd;
            if (lastOn && this.last.includes(sq)) bg = mix(bg, LAST, 0.45);
            const inCheck = sq === checkSq && v;
            if (inCheck && fast) bg = CHECK;
            const tgt = targets.has(sq);
            if (tgt && !v) bg = blink ? HI : mix(bg, HI, 0.25);
            const kind = Math.abs(v), side = v > 0 ? cw : cb;
            let pk = 1;
            if (v && winBlink && (v > 0 ? 1 : 2) === this.winner) pk = 0.35;
            const isSel = v && sq === this.sel, ring = (isSel || (tgt && v)) && blink;
            const kc = kind && kind !== PAWN ? hexRgb(LOOK.kinds[kind]) : side;
            if (cell === 1) {
                let c = bg, k = 1;
                if (v) {
                    c = side; k = kind === PAWN ? 0.4 * pk : pk;
                    if (kind === KING && kingFlash) c = kc;
                    if (inCheck) c = fast ? CHECK : [0, 0, 0];
                    if (ring) { c = isSel ? WHITE : HI; k = 1; }
                }
                set(x0, y0, c, k);
                continue;
            }
            const paint = (dx, dy, c, k = 1) => set(x0 + dx, y0 + dy, c, k);
            for (let dy = 0; dy < cell; dy++) for (let dx = 0; dx < cell; dx++) paint(dx, dy, bg);
            if (ring && cell >= 3) for (let i = 0; i < cell; i++) { paint(i, 0, HI); paint(i, cell - 1, HI); paint(0, i, HI); paint(cell - 1, i, HI); }
            if (!v) continue;
            const body = ring && cell < 3 ? (isSel ? WHITE : HI) : inCheck && cell < 3 && fast ? CHECK : side;
            if (cell === 2) {
                if (kind === PAWN) { paint(0, 1, body, pk); paint(1, 1, body, pk); }
                else { paint(0, 0, body, pk); paint(0, 1, body, pk); paint(1, 1, body, pk); paint(1, 0, kc, pk); }
                continue;
            }
            if (cell === 3) {
                if (kind === PAWN) for (const [dx, dy] of [[1, 1], [0, 2], [1, 2], [2, 2]]) paint(dx, dy, body, pk);
                else for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) if (dy > 0 || dx === 1) paint(dx, dy, dx === 1 && dy === 1 ? kc : body, pk);
                continue;
            }
            if (cell === 4 || dots) {   // a disc of the side's colour with a dot of the kind's colour (a pawn: a small disc)
                const c0 = (cell - 1) / 2, r = kind === PAWN ? cell * 0.3 : cell * 0.46, rd = cell === 4 ? 1.1 : cell * 0.2;
                for (let dy = 0; dy < cell; dy++) for (let dx = 0; dx < cell; dx++) {
                    const e = Math.hypot(dx - c0, dy - c0);
                    if (e <= r) paint(dx, dy, kind !== PAWN && e <= rd ? kc : side, pk);
                }
                continue;
            }
            const g = cell < 8 ? GLYPH5[kind] : GLYPH7[kind], gs = g.length;   // a small picture of the piece
            const z = cell < 8 ? 1 : Math.max(1, Math.floor((cell - 1) / 7)), off = Math.floor((cell - gs * z) / 2);
            for (let gy = 0; gy < gs; gy++) for (let gx = 0; gx < gs; gx++) {
                const ch = g[gy][gx];
                if (ch === '.') continue;
                for (let yy = 0; yy < z; yy++) for (let xx = 0; xx < z; xx++) paint(off + gx * z + xx, off + gy * z + yy, ch === 'a' ? kc : side, pk);
            }
        }
    }
}

const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

// the pieces as small pictures: '#' the side's colour, 'a' the kind's colour (the same colour as its dot when small)
const G = (rows) => rows.split(' ');
const GLYPH5 = [null,
    G('..... ..#.. .###. ..#.. .###.'),          // pawn
    G('..aa. .###. ##.#. ..##. .###.'),          // knight
    G('..a.. .#.#. .###. ..#.. .###.'),          // bishop
    G('a.a.a ##### .###. .###. #####'),          // rook
    G('a.a.a .###. ..#.. .###. #####'),          // queen
    G('..a.. .aaa. ..#.. .###. #####')];         // king
const GLYPH7 = [null,
    G('....... ....... ...#... ..###.. ...#... ..###.. .#####.'),
    G('...aa.. ..####. .##.### ....### ...###. ..####. .#####.'),
    G('...a... ..###.. .##.##. ..###.. ...#... ..###.. .#####.'),
    G('.a.a.a. .#####. ..###.. ..###.. ..###.. .#####. #######'),
    G('a..a..a .#.#.#. .#####. ..###.. ..###.. .#####. #######'),
    G('...a... ..aaa.. ...a... .#####. ..###.. .#####. #######')];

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
