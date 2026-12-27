// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Ladders and Slides: a race over a winding board of squares (row by row, left to right then right to left), with
 * candy-cane ladders that lift a token up and icy slides that drop it down. 2 to 4 phones, the computer fills empty
 * seats. The rules, the computer and the drawing, with nothing about the player's API (that is player.mjs).
 */

import { cleanEnd, colourName } from './ending.mjs';
import { hexRgb, hsv, painter, cleanName, num, hex } from './player.mjs';
import { onScreen } from './lights.mjs';
import { THEME } from './theme.mjs';

export const SIZES = [6, 8, 10];               // squares on a side: 36, 64 or 100 squares
export const BOARDS = ['auto', '10', '8', '6'];
export const minSize = { w: 10, h: 10 };       // 10 x 10 squares at one pixel each; 6 x 6 at 2 pixels needs 12 x 12
const STEP_MS = 260, JUMP_MS = 850, AFTER_MS = 650;
const CPU_NAMES = (THEME.cpu ?? ['Elf', 'Robin', 'Frost']).map((n) => n + ' (CPU)');
const TOKENS = THEME.tokens ?? ['ffd23f', 'ff4fd8', 'ff7a1a', 'ffffff'];
const DEFAULTS = { target: '', board: 'auto', maxPlayers: 4, cpuFill: true, exact: true, sixAgain: true,
    turnSecs: 20, waitSecs: 45, partySecs: 8, color1: TOKENS[0], color2: TOKENS[1], color3: TOKENS[2], color4: TOKENS[3] };

function cleanGame(raw) {
    const s = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim();
    if (BOARDS.includes(raw.board)) s.board = raw.board;
    s.maxPlayers = num(raw.maxPlayers, 2, 4, s.maxPlayers);
    for (const k of ['cpuFill', 'exact', 'sixAgain']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    s.turnSecs = num(raw.turnSecs, 10, 120, s.turnSecs);
    s.waitSecs = num(raw.waitSecs, 15, 300, s.waitSecs);
    s.partySecs = num(raw.partySecs, 3, 30, s.partySecs);
    for (const k of ['color1', 'color2', 'color3', 'color4']) s[k] = hex(raw[k], s[k]);
    return s;
}

/** the boards: original layouts, one fixed set of ladders (up) and slides (down) per size; square 1 is the start */
export const LAYOUTS = {
    6: { ladders: [[2, 15], [7, 18], [17, 29], [22, 33]], slides: [[14, 4], [24, 11], [31, 19], [35, 23]] },
    8: { ladders: [[3, 21], [11, 28], [19, 38], [27, 46], [36, 55], [43, 60]], slides: [[17, 6], [31, 13], [42, 24], [50, 33], [58, 40], [63, 45]] },
    10: { ladders: [[4, 23], [9, 31], [20, 42], [28, 47], [36, 57], [51, 72], [63, 84], [71, 92]],
        slides: [[25, 6], [39, 18], [45, 26], [56, 34], [67, 49], [78, 59], [88, 66], [97, 76], [99, 81]] },
};
const JUMPS = Object.fromEntries(SIZES.map((n) => [n, new Map([...LAYOUTS[n].ladders, ...LAYOUTS[n].slides])]));

/** the board that suits a w x h matrix: the biggest with squares of 2 pixels or more, else 100 squares of 1 pixel */
export function autoBoard(w, h) {
    const cell = (n) => Math.min(Math.floor(w / n), Math.floor(h / n));
    for (const n of [10, 8, 6]) if (cell(n) >= 2) return n;
    return 10;
}

/** the squares a token passes, from square `from` with a roll of d (bouncing back off the last square when exact) */
export function walk(from, d, n, exact) {
    const last = n * n, path = [from];
    let p = from, dir = 1;
    for (let i = 0; i < d; i++) {
        if (p === last) { if (!exact) break; dir = -1; }
        p += dir;
        path.push(p);
    }
    const jump = JUMPS[n].get(p) ?? 0;
    return { path, jump, end: jump || p };
}

export const END_TEXTS = {"endWinText": THEME.endWinText ?? "{winner} reached the top first!", "endLoseText": THEME.endLoseText ?? "The computer wins the race!"};
export function cleanSettings(raw) { return cleanEnd(raw, cleanGame(raw), END_TEXTS); }

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const rgb = (v, d) => (typeof v === 'string' ? hexRgb(v) : d);
const SQ_A = rgb(THEME.squares?.[0], [12, 16, 62]), SQ_B = rgb(THEME.squares?.[1], [38, 8, 46]);
const RED = rgb(THEME.ladder?.[0], [255, 30, 30]), GREEN = rgb(THEME.ladder?.[1], [40, 220, 60]), RUNG = rgb(THEME.ladder?.[2], [255, 255, 255]);
const ICE = rgb(THEME.slide?.[0], [140, 225, 255]), ICE_LO = rgb(THEME.slide?.[1], [30, 110, 230]), ICE_HI = rgb(THEME.slide?.[2], [215, 245, 255]);
const GOAL = { hue: 0.12, sat: 0.85, ...THEME.goal }, GOAL_MID = rgb(GOAL.mid, [255, 255, 230]), SPARKLE = rgb(THEME.sparkle, [255, 255, 255]);
const UP = THEME.up ?? 'a candy cane', DOWN = THEME.down ?? 'an icy slide';
/** the mark on the last square (c >= 5): x, y a pixel of a c x c square */
function goalMark(x, y, c) {
    const u = (x + 0.5 - c / 2) / (c / 2), v = (y + 0.5 - c / 2) / (c / 2);
    switch (GOAL.shape) {
        case 'heart': { const X = u * 1.25, Y = -v * 1.25 + 0.25, q = X * X + Y * Y - 0.5; return q * q * q - X * X * Y * Y * Y < 0; }
        case 'diamond': return Math.abs(u) + Math.abs(v) < 0.62;
        case 'ring': { const r = Math.hypot(u, v); return r > 0.3 && r < 0.7; }
        case 'x': return Math.abs(u - v) < 0.3 || Math.abs(u + v) < 0.3;
        default: return Math.abs(x + 0.5 - c / 2) < 0.7 || Math.abs(y + 0.5 - c / 2) < 0.7;
    }
}

export class Game {
    static heartbeat = true;   // a waiting player whose page was closed is taken out (player.mjs)
    static startTypes = ['new'];
    constructor(s) { this.s = s; this.id = 0; this.w = 32; this.h = 32; this.base = null; this.baseKey = ''; this.reset(); }

    size(w, h) { if (Number.isInteger(w) && Number.isInteger(h) && w > 0 && h > 0) { this.w = w; this.h = h; } }

    reset() {
        this.phase = 'idle';            // idle, waiting, playing, finished
        this.players = [];              // { id, name, cpu, pos, miss, rolls }; the seat number gives the colour
        this.want = 4; this.N = 10;
        this.turn = 0; this.n = 0; this.sixes = 0;
        this.roll = null;               // { who, d, id, at }: the last roll, for the phones' dice
        this.rollId = 0;
        this.anim = null;               // { who, path, jump, start }: the token on its way
        this.busyUntil = 0; this.won = false;
        this.news = '';
        this.winner = 0; this.reason = '';
        this.turnEndsAt = null; this.waitEndsAt = null; this.finishedAt = 0; this.cpuAt = 0;
    }

    me(client) { return this.players.findIndex((p) => !p.cpu && p.id === client); }   // never a computer's seat (a client called "cpu1")
    humans() { return this.players.filter((p) => !p.cpu); }
    unique(name) { let x = name, k = 2; while (this.players.some((p) => p.name === x)) x = `${name.slice(0, 13)} ${k++}`; return x; }
    colour(i) { return this.s['color' + (i + 1)] ?? 'ffffff'; }

    handle(client, d, now) {
        const me = this.me(client);
        if (d.type === 'new') {
            if (this.phase === 'waiting' || this.phase === 'playing') return 'A game is already on. Join it, or wait for it to end.';
            this.reset();
            this.id += 1;
            this.want = num(d.seats, 1, this.s.maxPlayers, this.s.maxPlayers);
            if (this.want < 2 && !this.s.cpuFill) this.want = 2;
            const b = String(d.board ?? '');
            this.N = SIZES.includes(+b) && BOARDS.includes(b) ? +b : this.s.board !== 'auto' ? +this.s.board : autoBoard(this.w, this.h);
            this.players = [{ id: client, name: cleanName(d.name, 'Player 1'), cpu: false, pos: 1, miss: 0, rolls: 0 }];
            this.phase = 'waiting'; this.n++;
            this.waitEndsAt = now + this.s.waitSecs * 1000;
            if (this.want === 1) this.start(now);   // alone against the computer
            return '';
        }
        if (d.type === 'join') {
            if (me >= 0) return '';
            if (this.phase !== 'waiting') return this.phase === 'playing' ? 'The game has started: wait for the next one.' : 'There is no game to join: open one.';
            if (this.players.length >= this.want) return 'The game is full.';
            this.players.push({ id: client, name: this.unique(cleanName(d.name, 'Player ' + (this.players.length + 1))), cpu: false, pos: 1, miss: 0, rolls: 0 });
            this.n++;
            if (this.players.length >= this.want) this.start(now);
            return '';
        }
        if (d.type === 'quit') {
            if (me < 0) return '';
            if (this.phase === 'waiting') {
                this.players.splice(me, 1);
                if (!this.players.length) this.reset(); else this.n++;
            } else if (this.phase === 'playing') {
                this.toCpu(me, 'left: the computer plays for them');
                this.n++;
                if (!this.humans().length) this.finish(0, 'Everyone left.', now);
            }
            return '';
        }
        if (me < 0) return d.type === 'start' || d.type === 'roll' ? 'You are watching this game.' : '';
        if (d.type === 'start') {
            if (this.phase !== 'waiting') return '';
            if (me !== 0) return 'The one who opened the game starts it.';
            return this.start(now);
        }
        if (d.type === 'roll') {
            if (this.phase !== 'playing' || d.game !== this.id) return 'This game is over.';
            if (me !== this.turn) return 'It is not your turn.';
            if (this.busyUntil) return 'Wait for the token to stop.';
            if (Number.isInteger(d.n) && d.n !== this.n) return 'It is not your turn.';   // a tap for an older turn (late or sent twice)
            this.players[me].miss = 0;
            this.doRoll(now);
            return '';
        }
        return '';
    }

    /** a seat the computer plays from now on (its phone left or was away): the phone only watches */
    toCpu(i, why) {
        const p = this.players[i];
        if (!p || p.cpu) return;
        p.cpu = true; p.id = 'cpu-' + i + '-' + this.id;
        this.news = `${p.name} ${why}.`;
    }

    /** the game starts with whoever is in; the computer fills the empty seats (if allowed) */
    start(now) {
        if (this.phase !== 'waiting') return '';
        if (this.s.cpuFill) {
            let k = 0;
            while (this.players.length < Math.max(2, this.want)) this.players.push({ id: 'cpu' + (++k), name: this.unique(CPU_NAMES[k - 1] ?? 'CPU'), cpu: true, pos: 1, miss: 0, rolls: 0 });
        }
        if (this.players.length < 2) return 'Nobody has joined yet, and computer players are switched off.';
        this.phase = 'playing'; this.n++;
        this.waitEndsAt = null;
        this.turn = 0; this.sixes = 0;
        this.news = THEME.go ?? 'Everyone is on square 1. Go!';
        this.beginTurn(now);
        return '';
    }

    beginTurn(now) {
        const p = this.players[this.turn];
        this.busyUntil = 0;
        if (p?.cpu) { this.turnEndsAt = null; this.cpuAt = now + 900 + Math.random() * 700; }
        else { this.turnEndsAt = now + this.s.turnSecs * 1000; this.cpuAt = 0; }
    }

    doRoll(now) {
        const i = this.turn, p = this.players[i];
        if (!p) return;
        const d = 1 + Math.floor(Math.random() * 6);
        const w = walk(p.pos, d, this.N, this.s.exact);
        p.pos = w.end; p.rolls += 1;
        this.roll = { who: i, d, id: ++this.rollId, at: now };
        this.anim = { who: i, path: w.path, jump: w.jump, start: now };
        const moveMs = (w.path.length - 1) * STEP_MS + (w.jump ? JUMP_MS : 0);
        this.busyUntil = now + moveMs + AFTER_MS;
        this.turnEndsAt = null; this.cpuAt = 0; this.n++;
        const landed = w.path[w.path.length - 1], last = this.N * this.N;
        this.won = p.pos === last;
        const bounced = w.path.includes(last) && landed !== last;
        this.news = `${p.name} rolled a ${d}` + (w.jump > landed ? `: ${UP} up from ${landed} to ${w.jump}!` : w.jump ? `: ${DOWN} down from ${landed} to ${w.jump}!`
            : bounced ? `, bounced off ${last} back to ${landed}.` : this.won ? ` and reached ${last}!` : `: square ${landed}.`);
    }

    /** how bright the game still is on the lights, 0 to 1 (player.mjs gives the lights back to the show at 0, and the phones
     * still show the result until the end): everyone leaving gives the lights back at once; a win shows its party and fades out in its last second. */
    lights(now) {
        if (this.phase !== 'finished') return 1;
        if (!this.winner) return 0;
        const end = this.finishedAt + this.s.partySecs * 1000;
        return Math.max(0, Math.min(1, (end - now) / 1000));
    }

    finish(winner, reason, now) {
        this.phase = 'finished'; this.winner = winner; this.reason = reason;
        this.turnEndsAt = null; this.waitEndsAt = null; this.finishedAt = now; this.cpuAt = 0; this.busyUntil = 0;
    }

    /** what happened, for the ending (a sound, the words, a machine) */
    outcome() {
        const p = this.winner ? this.players[this.winner - 1] : null;
        if (!p) return null;
        const vars = { winner: p.cpu ? 'The computer' : p.name, colour: colourName(this.colour(this.winner - 1)), score: String(p.rolls) };
        // a seat the computer took over from a phone still counts as that person's win
        return p.cpu && /^cpu\d/.test(p.id) ? { kind: 'lose', vars } : { kind: 'win', vars: { ...vars, winner: p.name } };
    }

    /** the game for the statistics (player.mjs sends it when the game ends): null when it did not really end */
    statResult() {
        if (!this.winner) return null;
        const w = this.players[this.winner - 1], cpuWon = !!w && /^cpu\d/.test(w.id);
        return { players: this.players.filter((p) => !/^cpu\d/.test(p.id)).map((p) => ({ name: p.name, score: p.rolls })),
            winner: w && !cpuWon ? w.name : '', cpuWon, what: this.N * this.N + ' squares' };
    }

    step(now) {
        if (this.phase === 'waiting' && now > this.waitEndsAt) { if (this.start(now)) this.reset(); }
        else if (this.phase === 'playing') {
            if (this.busyUntil) {
                if (now < this.busyUntil) return;
                this.anim = null; this.busyUntil = 0;
                if (this.won) { this.finish(this.turn + 1, '', now); return; }
                if (this.s.sixAgain && this.roll?.d === 6 && this.sixes < 2) { this.sixes++; this.news = `${this.players[this.turn].name} rolled a 6: roll again!`; }
                else { this.sixes = 0; this.turn = (this.turn + 1) % this.players.length; }
                this.n++;
                this.beginTurn(now);
            } else if (this.cpuAt && now >= this.cpuAt) this.doRoll(now);
            else if (this.turnEndsAt && now > this.turnEndsAt) {
                // an absent player's dice roll by themselves; missing two turns in a row hands the seat to the computer
                const i = this.turn, p = this.players[i];
                if (p) p.miss = (p.miss ?? 0) + 1;
                this.doRoll(now);
                if (p && p.miss >= 2) {
                    const news = this.news;
                    this.toCpu(i, 'is away: the computer plays for them');
                    this.news = news + ' ' + this.news;
                    if (!this.humans().length) this.finish(0, 'Everyone left.', now);
                }
            }
        } else if (this.phase === 'finished' && now - this.finishedAt > this.s.partySecs * 1000) this.reset();
    }

    message() {
        const p = this.players[this.turn];
        if (this.phase === 'idle') return 'Start a game!';
        if (this.phase === 'waiting') return `${this.players[0]?.name} opened a game: ${this.players.length} of ${this.want} in. Join now!`;
        if (this.phase === 'playing') {
            if (this.busyUntil) return this.news;
            return p?.cpu ? `${p.name} is rolling...` : `${p?.name}'s turn: roll the dice!`;
        }
        if (!this.winner) return this.reason || 'The game is over.';
        return `${this.players[this.winner - 1]?.name} wins!`;
    }

    status() {
        const s = this.s;
        return { game: this.id, N: this.N, layout: LAYOUTS[this.N], want: this.want, turn: this.turn, n: this.n, busy: !!this.busyUntil, roll: this.roll, news: this.news,
            players: this.players.map((p) => ({ id: p.id, name: p.name, cpu: p.cpu, pos: p.pos })),
            turnEndsAt: this.turnEndsAt, waitEndsAt: this.waitEndsAt, winner: this.winner,
            colors: [s.color1, s.color2, s.color3, s.color4], maxPlayers: s.maxPlayers, cpuFill: s.cpuFill, board: s.board,
            exact: s.exact, sixAgain: s.sixAgain };
    }

    // ---- drawing ----
    geo(w, h) {
        const N = this.N, c = Math.max(1, Math.min(Math.floor(w / N), Math.floor(h / N)));
        const strip = h - N * c >= 1 ? Math.min(Math.max(1, Math.floor(c / 2)), h - N * c) : 0;
        return { N, c, strip, ox: Math.floor((w - N * c) / 2), oy: Math.floor((h - N * c - strip) / 2) + strip };
    }

    /** the centre of square k (1 = bottom left, the path winds row by row) */
    centre(g, k) {
        const i = Math.max(0, Math.min(g.N * g.N - 1, k - 1)), row = Math.floor(i / g.N);
        const col = row % 2 ? g.N - 1 - (i % g.N) : i % g.N;
        return [g.ox + col * g.c + g.c / 2, g.oy + (g.N - 1 - row) * g.c + g.c / 2];
    }

    /** the board with its ladders and slides, drawn once for a size (it does not move) */
    baseFor(w, h, g, soft) {
        const key = `${w}x${h}x${g.N}x${soft}`;
        if (this.baseKey === key && this.base) return this.base;
        const buf = new Uint8Array(w * h * 3), set = painter(buf, w, h), { N, c } = g;
        const gap = c >= 4 ? 1 : 0;
        for (let k = 1; k <= N * N; k++) {
            const [cx, cy] = this.centre(g, k), x0 = Math.round(cx - c / 2), y0 = Math.round(cy - c / 2);
            const col = (Math.floor((k - 1) / N) + (k - 1)) % 2 ? SQ_A : SQ_B;
            for (let y = 0; y < c - gap; y++) for (let x = 0; x < c - gap; x++) set(x0 + x, y0 + y, col);
        }
        const blend = (x, y, col, a) => {
            if (!soft) { if (a >= 0.5) set(x, y, col); return; }
            if (a <= 0.02 || x < 0 || y < 0 || x >= w || y >= h) return;
            const o = (y * w + x) * 3;
            for (let j = 0; j < 3; j++) buf[o + j] = buf[o + j] + (col[j] - buf[o + j]) * a;
        };
        const L = LAYOUTS[N];
        for (const [a, b] of L.slides) {                      // icy slides: a wide band, pale at the top, deeper blue at the bottom
            const p = this.centre(g, a), q = this.centre(g, b), len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
            capsule(blend, w, h, p, q, Math.max(0.5, c * 0.22), (d) => ICE.map((v, j) => v + (ICE_LO[j] - v) * Math.min(1, d / len)));
            if (c >= 4) capsule(blend, w, h, p, q, Math.max(0.5, c * 0.08), () => ICE_HI);
        }
        for (const [a, b] of L.ladders) {                     // candy-cane ladders: rails striped red and green, white rungs
            const p = this.centre(g, a), q = this.centre(g, b), stripe = Math.max(1, c * 0.45);
            const striped = (d) => (Math.floor(d / stripe) % 2 ? GREEN : RED);
            if (c < 3) { capsule(blend, w, h, p, q, 0.5, striped); continue; }
            const dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1, off = Math.max(1, c * 0.24);
            const nx = -dy / len * off, ny = dx / len * off, r = Math.max(0.5, c * 0.07);
            for (let t = c * 0.5; t < len - c * 0.3; t += Math.max(2, c * 0.55)) {
                const m = [p[0] + dx / len * t, p[1] + dy / len * t];
                capsule(blend, w, h, [m[0] - nx, m[1] - ny], [m[0] + nx, m[1] + ny], r * 0.8, () => RUNG);
            }
            capsule(blend, w, h, [p[0] - nx, p[1] - ny], [q[0] - nx, q[1] - ny], r, striped);
            capsule(blend, w, h, [p[0] + nx, p[1] + ny], [q[0] + nx, q[1] + ny], r, striped);
        }
        this.base = buf; this.baseKey = key;
        return buf;
    }

    /** where the moving token is now, or null when it has stopped */
    moverAt(g, now) {
        const a = this.anim;
        if (!a) return null;
        const steps = a.path.length - 1, e = now - a.start;
        if (e < steps * STEP_MS) {
            const k = Math.floor(e / STEP_MS), f = Math.min(1, (e - k * STEP_MS) / (STEP_MS * 0.7));
            const p = this.centre(g, a.path[k]), q = this.centre(g, a.path[k + 1]), hop = g.c >= 4 ? Math.sin(Math.PI * f) * g.c * 0.3 : 0;
            return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f - hop];
        }
        const landed = a.path[steps];
        if (a.jump && e < steps * STEP_MS + JUMP_MS) {
            const f = (e - steps * STEP_MS) / JUMP_MS, ff = f * f * (3 - 2 * f), p = this.centre(g, landed), q = this.centre(g, a.jump);
            return [p[0] + (q[0] - p[0]) * ff, p[1] + (q[1] - p[1]) * ff];
        }
        return this.centre(g, a.jump || landed);
    }

    /** the board, the tokens (side by side when they share a square, or taking turns on tiny squares), a strip on top in
     * the colour of whose turn it is; a party in the winner's colour at the end */
    render(out, w, h, now) {
        const set = painter(out, w, h), t = now / 1000, soft = onScreen();
        const cols = [0, 1, 2, 3].map((i) => hexRgb(this.colour(i)));
        if (this.phase === 'finished' && this.winner && now - this.finishedAt > 3000) {      // the party
            const col = cols[this.winner - 1];
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
                const sparkle = ((x * 73 + y * 151 + Math.floor(t * 6) * 37) % 97) === 0;
                set(x, y, sparkle ? SPARKLE : col, sparkle ? 1 : 0.2 + 0.8 * (0.5 + 0.5 * Math.sin((x - y) * 0.45 - t * 7)));
            }
            return;
        }
        const g = this.geo(w, h), { N, c } = g;
        out.set(this.baseFor(w, h, g, soft));
        // the last square twinkles: the star at the top
        const [sx, sy] = this.centre(g, N * N), tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 6));
        const star = hsv(GOAL.hue + 0.04 * Math.sin(t * 2), GOAL.sat, 1);
        for (let y = 0; y < c - (c >= 4 ? 1 : 0); y++) for (let x = 0; x < c - (c >= 4 ? 1 : 0); x++) {
            const mid = c >= 5 && goalMark(x, y, c);
            set(Math.round(sx - c / 2) + x, Math.round(sy - c / 2) + y, mid ? GOAL_MID : star, mid ? tw : tw * 0.8);
        }
        // the strip on top: whose turn it is
        if (g.strip) {
            let sc = null, k = 1;
            if (this.phase === 'waiting') sc = cols[Math.floor(t * 2) % Math.max(1, this.players.length)];
            else if (this.phase === 'playing') { sc = cols[this.turn]; k = this.busyUntil ? 1 : 0.55 + 0.45 * Math.sin(t * 5); }
            else if (this.winner) sc = cols[this.winner - 1];
            if (sc) for (let y = g.oy - g.strip; y < g.oy; y++) for (let x = g.ox; x < g.ox + N * c; x++) set(x, y, sc, k);
        }
        // the tokens
        const disc = (cx, cy, rad, col, k = 1) => {
            const x0 = Math.floor(cx - rad - 1), x1 = Math.ceil(cx + rad + 1), y0 = Math.floor(cy - rad - 1), y1 = Math.ceil(cy + rad + 1);
            for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
                const a = clamp01(rad + 0.5 - Math.hypot(x + 0.5 - cx, y + 0.5 - cy));
                if (soft ? a > 0.02 : a >= 0.5) blendOut(out, w, h, x, y, col, soft ? a * k : k);
            }
        };
        const moving = this.anim && this.busyUntil ? this.anim.who : -1;
        const bySquare = new Map();
        this.players.forEach((p, i) => { if (i !== moving) { const l = bySquare.get(p.pos) ?? []; l.push(i); bySquare.set(p.pos, l); } });
        const pulse = (i) => (this.phase === 'playing' && !this.busyUntil && i === this.turn ? 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 8)) : 1);
        const winBlink = (i) => (this.phase === 'finished' && this.winner === i + 1 && Math.floor(t * 4) % 2 ? 0.25 : 1);
        for (const [sq, list] of bySquare) {
            const [cx, cy] = this.centre(g, sq);
            if (list.length === 1 || c < 4) {
                const i = list.length === 1 ? list[0] : list[Math.floor(t * 2.5) % list.length];   // tiny squares: they take turns
                disc(cx, cy, Math.max(0.5, c * 0.36), cols[i], pulse(i) * winBlink(i));
            } else {
                const offs = list.length === 2 ? [[-1, 0], [1, 0]] : [[-1, -1], [1, -1], [-1, 1], [1, 1]];
                list.slice(0, 4).forEach((i, k) => disc(cx + offs[k][0] * c / 4, cy + offs[k][1] * c / 4, Math.max(0.5, c * 0.2), cols[i], pulse(i) * winBlink(i)));
            }
        }
        if (moving >= 0) {
            const at = this.moverAt(g, now);
            if (at) {
                if (c >= 4) disc(at[0], at[1], c * 0.42, [255, 255, 255], 0.5);   // a glow around the moving token
                disc(at[0], at[1], Math.max(0.5, c * 0.36), cols[moving]);
            }
        }
    }
}

/** a pixel of colour col over the frame, a = 0..1 */
function blendOut(out, w, h, x, y, col, a) {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const o = (y * w + x) * 3;
    for (let j = 0; j < 3; j++) out[o + j] = Math.min(255, out[o + j] + (col[j] - out[o + j]) * Math.min(1, a));
}

/** a thick line with round ends from p to q, radius r; colour(d) gives the colour d pixels along it */
function capsule(blend, w, h, p, q, r, colour) {
    const dx = q[0] - p[0], dy = q[1] - p[1], len2 = dx * dx + dy * dy || 1, len = Math.sqrt(len2);
    const x0 = Math.max(0, Math.floor(Math.min(p[0], q[0]) - r - 1)), x1 = Math.min(w - 1, Math.ceil(Math.max(p[0], q[0]) + r + 1));
    const y0 = Math.max(0, Math.floor(Math.min(p[1], q[1]) - r - 1)), y1 = Math.min(h - 1, Math.ceil(Math.max(p[1], q[1]) + r + 1));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5 - p[0], py = y + 0.5 - p[1], tt = Math.max(0, Math.min(1, (px * dx + py * dy) / len2));
        const dist = Math.hypot(px - tt * dx, py - tt * dy), a = clamp01(r + 0.5 - dist);
        if (a > 0) blend(x, y, colour(tt * len), a);
    }
}
