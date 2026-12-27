// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/** Sea Battle: the rules, the computer and the drawing, with nothing about the player's API (that is player.mjs).
 * The fleets stay secret: a phone places its fleet and sends it with "new" or "join"; the app keeps it here and the
 * status (seen by every phone) carries only the shots: misses, hits and sunk ships, never where a ship still floats. */

import { cleanEnd, colourName } from './ending.mjs';
import { hexRgb, painter, cleanName, num, hex, pick } from './player.mjs';
import { FLEETS, SHIP_NAMES, shipCells, checkFleet, randomFleet } from './fleet.mjs';
import { THEME } from './theme.mjs';

export const LEVELS = ['easy', 'normal', 'hard'];
export const minSize = { w: 8, h: 8 };   // one 8 x 8 sea, a pixel a square (a 10 x 10 game is played 8 x 8 on a smaller matrix)
const GRIDS = ['10', '8'];
const DEFAULTS = { target: '', grid: '10', fleet: 'classic', touch: false, extraShot: true,
    color1: 'ff2a2a', color2: '2bd36b', colorSea: '0050c8', colorMiss: 'ffffff', colorHit: 'ff3000', colorSunk: 'ffaa00', ...(THEME.colors ?? {}),
    cpu: true, friend: true, levels: [...LEVELS], turnSecs: 30, waitSecs: 90, partySecs: 8 };
// a square's state on a sea, as in the status: 0 not shot, 1 a miss, 2 a hit, 3 a sunk ship, 4 water next to a sunk ship
const MISS = 1, HIT = 2, SUNK = 3, CLEAR = 4;
// the splash of a miss, the blast of a hit and what falls in the party (a theme pack: its own)
const SPLASH = hexRgb(THEME.splash ?? '8cd2ff'), BLAST = (THEME.blast ?? ['ffffa0', 'ffaa00']).map(hexRgb), BACK = THEME.back ?? 'snow';
const CONF = [[255, 80, 80], [255, 210, 60], [80, 200, 255], [255, 90, 220], [120, 230, 120]];
const MAX_LATE = 3;   // a player whose time runs out this many turns in a row loses (each time a shot is fired for them)

function cleanGame(raw) {
    const s = { ...DEFAULTS, levels: [...DEFAULTS.levels] };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim();
    const g = typeof raw.grid === 'number' ? String(raw.grid) : raw.grid;
    if (GRIDS.includes(g)) s.grid = g;
    if (typeof raw.fleet === 'string' && Object.hasOwn(FLEETS, raw.fleet)) s.fleet = raw.fleet;
    for (const k of ['color1', 'color2', 'colorSea', 'colorMiss', 'colorHit', 'colorSunk']) s[k] = hex(raw[k], s[k]);
    for (const k of ['cpu', 'friend', 'touch', 'extraShot']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    if (!s.cpu && !s.friend) s.cpu = true;
    if (Array.isArray(raw.levels)) { const l = LEVELS.filter((x) => raw.levels.includes(x)); if (l.length) s.levels = l; }
    s.turnSecs = num(raw.turnSecs, 10, 120, s.turnSecs);
    s.waitSecs = num(raw.waitSecs, 15, 300, s.waitSecs);
    s.partySecs = num(raw.partySecs, 3, 30, s.partySecs);
    return s;
}

// ---- the computer: it sees only what a player sees (the shots on the other sea and which ships are sunk)

const unknown = (shots) => [...shots.keys()].filter((i) => shots[i] === 0);

/** hunt and target: a hit's neighbours first (along the line when two hits are in a row), else a chequerboard square */
function huntTarget(shots, n, left) {
    const at = (r, c) => (r >= 0 && c >= 0 && r < n && c < n ? shots[r * n + c] : -1);
    const hits = [...shots.keys()].filter((i) => shots[i] === HIT);
    if (hits.length) {
        const ends = [], near = [];
        for (const i of hits) {
            const r = Math.floor(i / n), c = i % n;
            for (const [dr, dc] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
                if (at(r + dr, c + dc) === 0) near.push((r + dr) * n + c + dc);
                if (at(r - dr, c - dc) === HIT) {   // a line of hits: its open end
                    let k = 1;
                    while (at(r + dr * k, c + dc * k) === HIT) k++;
                    if (at(r + dr * k, c + dc * k) === 0) ends.push((r + dr * k) * n + c + dc * k);
                }
            }
        }
        if (ends.length) return pick(ends);
        if (near.length) return pick(near);
    }
    const free = unknown(shots), step = Math.min(...left, 99);
    const parity = step >= 2 ? free.filter((i) => (Math.floor(i / n) + (i % n)) % 2 === 0) : [];
    return pick(parity.length ? parity : free);
}

/** probability density: every way each ship still afloat could lie, counted on each square; around a hit only the ways through it */
function density(shots, n, left) {
    const heat = new Array(n * n).fill(0);
    const hitsAfloat = shots.some((v) => v === HIT);
    for (const len of left)
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) for (const v of [0, 1]) {
            const cells = shipCells(n, len, r, c, v);
            if (!cells || cells.some((i) => shots[i] === MISS || shots[i] === SUNK || shots[i] === CLEAR)) continue;
            const covered = cells.filter((i) => shots[i] === HIT).length;
            const w = hitsAfloat ? (covered ? 20 ** covered : 0) : 1;
            if (w) for (const i of cells) if (shots[i] === 0) heat[i] += w;
        }
    const free = unknown(shots);
    const top = Math.max(0, ...free.map((i) => heat[i]));
    if (top <= 0) return huntTarget(shots, n, left);
    return pick(free.filter((i) => heat[i] === top));
}

/** the square the computer shoots: easy at random, normal hunts then targets, hard counts where ships can be */
export function cpuShot(shots, n, left, level) {
    const free = unknown(shots);
    if (!free.length) return -1;
    if (level === 'easy') return pick(free);
    if (level === 'hard') return density(shots, n, left.length ? left : [2]);
    return huntTarget(shots, n, left.length ? left : [2]);
}

export const END_TEXTS = {"endWinText": THEME.endWinText ?? "{winner} sank the whole fleet!", "endLoseText": THEME.endLoseText ?? "The computer sank your fleet!"};
export function cleanSettings(raw) { return cleanEnd(raw, cleanGame(raw), END_TEXTS); }

/** a sea with its fleet (cells of each ship) and the shots fired at it */
function makeSea(n, lens, names, cellsList) {
    const owner = new Array(n * n).fill(-1);
    const ships = cellsList.map((cells, k) => { for (const i of cells) owner[i] = k; return { cells, len: lens[k], name: names[k] ?? 'ship', hits: 0 }; });
    return { ships, owner, shots: new Array(n * n).fill(0), sunk: [] };
}

export class Game {
    static heartbeat = true;   // a waiting player whose page was closed is taken out (player.mjs)
    constructor(s) { this.s = s; this.id = 0; this.gw = 0; this.gh = 0; this.reset(); }

    /** the sea's size: the setting, or 8 x 8 when the matrix is smaller than 10 x 10 */
    gridN() {
        const n = this.s.grid === '8' ? 8 : 10;
        return this.gw && (this.gw < n || this.gh < n) ? 8 : n;
    }
    lensNow() { return FLEETS[this.s.fleet] ?? FLEETS.classic; }

    size(w, h) {
        this.gw = w; this.gh = h;
        if (this.phase === 'idle') { this.N = this.gridN(); this.lens = this.lensNow(); }
    }

    reset() {
        this.phase = 'idle';
        this.N = this.gridN(); this.lens = this.lensNow();
        this.names = SHIP_NAMES[this.s.fleet] ?? SHIP_NAMES.classic;
        this.seas = [];
        this.players = [];
        this.mode = ''; this.level = '';
        this.turn = 0; this.n = 0;
        this.last = null; this.lastAt = 0; this.lastText = '';
        this.winner = 0; this.reason = '';
        this.turnEndsAt = null; this.waitEndsAt = null; this.finishedAt = 0; this.cpuAt = 0;
    }

    /** a phone's fleet for a game of this size: its ships' cells, or null */
    fleetOf(d, n, lens) { return checkFleet(n, lens, d.fleet, !!this.s.touch); }

    handle(client, d, now) {
        const me = this.players.findIndex((p) => p.id === client);
        if (d.type === 'new') {
            if (this.phase === 'waiting' || this.phase === 'playing') return 'A game is already on. Wait for it to end.';
            const mode = d.mode === 'friend' ? 'friend' : 'cpu';
            if (mode === 'cpu' && !this.s.cpu) return 'Playing the computer is switched off.';
            if (mode === 'friend' && !this.s.friend) return 'Playing a friend is switched off.';
            const n = this.gridN(), lens = this.lensNow();
            const fleet = this.fleetOf(d, n, lens);
            if (!fleet) return 'Your fleet does not fit the rules: tap Random and try again.';
            this.reset();
            this.id += 1;
            this.mode = mode;
            this.players = [{ id: client, name: cleanName(d.name, 'Player 1'), shots: 0, late: 0 }];
            this.seas = [makeSea(n, lens, this.names, fleet)];
            if (mode === 'cpu') {
                this.level = this.s.levels.includes(d.level) ? d.level : this.s.levels.includes('normal') ? 'normal' : this.s.levels[0];
                this.players.push({ id: 'cpu', name: 'Computer', shots: 0, late: 0 });
                this.seas.push(makeSea(n, lens, this.names, randomFleet(n, lens, !!this.s.touch).map(([r, c, v], k) => shipCells(n, lens[k], r, c, v))));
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
            const fleet = this.fleetOf(d, this.N, this.lens);
            if (!fleet) return 'Your fleet does not fit the rules: tap Random and try again.';
            this.players.push({ id: client, name: cleanName(d.name, 'Player 2'), shots: 0, late: 0 });
            this.seas.push(makeSea(this.N, this.lens, this.names, fleet));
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
        if (d.type === 'shoot') {
            if (this.phase !== 'playing' || d.game !== this.id) return 'This game is over.';
            if (me < 0) return 'You are watching this game.';
            if (me !== this.turn) return 'It is not your turn.';
            if (Number.isInteger(d.n) && d.n !== this.n) return 'It is not your turn.';   // a shot made for an older sea (late or sent twice)
            if (!Number.isInteger(d.i) || d.i < 0 || d.i >= this.N * this.N) return 'Tap a square of the enemy sea.';
            if (this.seas[1 - me].shots[d.i]) return 'You already know that square: pick another.';
            this.players[me].late = 0;
            this.fire(d.i, now);
            return '';
        }
        return '';
    }

    start(now) {
        this.phase = 'playing'; this.turn = 0; this.waitEndsAt = null; this.turnEndsAt = now + this.s.turnSecs * 1000;
        this.lastText = 'Fleets ready!';
    }

    /** the player whose turn it is fires at square i of the other sea */
    fire(i, now) {
        const p = this.turn, sea = this.seas[1 - p], who = this.players[p];
        const n = this.N, o = sea.owner[i];
        who.shots += 1; this.n += 1;
        let r = 'miss';
        if (o < 0) sea.shots[i] = MISS;
        else {
            const ship = sea.ships[o];
            ship.hits += 1; sea.shots[i] = HIT; r = 'hit';
            if (ship.hits >= ship.len) {
                r = 'sunk'; sea.sunk.push(o);
                for (const c of ship.cells) sea.shots[c] = SUNK;
                if (!this.s.touch) for (const c of ship.cells) {   // ships never touch: the water around a wreck is known
                    const rr = Math.floor(c / n), cc = c % n;
                    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
                        const y = rr + dr, x = cc + dc;
                        if (y >= 0 && x >= 0 && y < n && x < n && sea.shots[y * n + x] === 0) sea.shots[y * n + x] = CLEAR;
                    }
                }
            }
        }
        this.last = { sea: 1 - p, i, r }; this.lastAt = now;
        const ship = o >= 0 ? sea.ships[o] : null;
        this.lastText = r === 'miss' ? `${who.name}: splash, a miss.` : r === 'hit' ? `${who.name}: a hit!` : `${who.name} sank the ${ship.name}!`;
        if (sea.sunk.length >= sea.ships.length) { this.finish(p + 1, '', now); return; }
        if (r === 'miss' || !this.s.extraShot) this.turn = 1 - p;
        this.turnEndsAt = now + this.s.turnSecs * 1000;
        this.cpuAt = this.players[this.turn]?.id === 'cpu' ? now + 1100 + Math.random() * 800 : 0;
    }

    /** how bright the game still is on the lights, 0 to 1 (player.mjs gives the lights back to the show at 0, and the phones
     * still show the result until the end): a player who left gives the lights back at once; a win shows its party and fades out in its last second. */
    lights(now) {
        if (this.phase !== 'finished') return 1;
        if (!this.winner) return 0;
        const end = this.finishedAt + this.s.partySecs * 1000;
        return Math.max(0, Math.min(1, (end - now) / 1000));
    }

    finish(winner, reason, now) {
        this.phase = 'finished'; this.winner = winner; this.reason = reason;
        this.turnEndsAt = null; this.finishedAt = now; this.cpuAt = 0;
    }

    /** what happened, for the ending (a sound, the words, a machine) */
    outcome() {
        if (!this.winner) return null;
        const p = this.players[this.winner - 1];
        if (!p) return null;
        const colour = colourName(this.winner === 1 ? this.s.color1 : this.s.color2);
        const score = `${p.shots} shot${p.shots === 1 ? '' : 's'}`;
        return p.id === 'cpu' ? { kind: 'lose', vars: { winner: 'The computer', colour, score } } : { kind: 'win', vars: { winner: p.name, colour, score } };
    }

    /** the game for the statistics (player.mjs sends it when the game ends): null when it did not really end */
    statResult() {
        if (!this.winner || / left the game\.$/.test(this.reason)) return null;   // a player left: not counted
        const w = this.players[this.winner - 1];
        return { players: this.players.filter((p) => p.id !== 'cpu').map((p) => ({ name: p.name, score: p.shots })),
            winner: w && w.id !== 'cpu' ? w.name : '', cpuWon: w?.id === 'cpu', what: this.mode };
    }

    step(now) {
        if (this.phase === 'waiting' && now > this.waitEndsAt) this.reset();
        else if (this.phase === 'playing') {
            const p = this.players[this.turn];
            if (this.cpuAt && now >= this.cpuAt) {
                this.cpuAt = 0;
                const sea = this.seas[1 - this.turn];
                const left = sea.ships.filter((_, k) => !sea.sunk.includes(k)).map((s) => s.len);
                const i = cpuShot(sea.shots, this.N, left, this.level);
                if (i >= 0) this.fire(i, now);
            } else if (now > this.turnEndsAt && p) {
                p.late += 1;
                if (p.late >= MAX_LATE) { this.finish(2 - this.turn, `${p.name} ran out of time.`, now); return; }
                const free = unknown(this.seas[1 - this.turn].shots);   // time is up: a shot at random for them
                if (free.length) this.fire(pick(free), now);
            }
        } else if (this.phase === 'finished' && now - this.finishedAt > this.s.partySecs * 1000) this.reset();
    }

    message() {
        if (this.phase === 'idle') return 'Place your fleet and start a game!';
        if (this.phase === 'waiting') return `${this.players[0].name} is waiting for a friend to join.`;
        if (this.phase === 'playing') {
            const p = this.players[this.turn];
            return `${this.lastText} ${p?.id === 'cpu' ? 'The computer is aiming...' : `${p?.name}'s turn.`}`;
        }
        if (!this.winner) return this.reason || 'The game is over.';   // someone left: no winner
        const w = this.players[this.winner - 1];
        return `${w?.name} wins in ${w?.shots} shot${w?.shots === 1 ? '' : 's'}!${this.reason ? ' ' + this.reason : ''}`;
    }

    status() {
        const s = this.s;
        return { game: this.id, mode: this.mode, level: this.level, size: this.N, fleet: this.lens, touch: !!s.touch, extra: !!s.extraShot,
            shots: this.seas.map((x) => x.shots.join('')), sunk: this.seas.map((x) => x.sunk.map((k) => x.ships[k].len)),
            turn: this.turn, n: this.n, last: this.last,
            players: this.players.map((p) => ({ id: p.id, name: p.name, shots: p.shots })), turnEndsAt: this.turnEndsAt, waitEndsAt: this.waitEndsAt,
            winner: this.winner, colors: [s.color1, s.color2, s.colorSea, s.colorMiss, s.colorHit, s.colorSunk], cpu: s.cpu, friend: s.friend, levels: s.levels };
    }

    /** where the seas go: both side by side (or one above the other) when they fit, else only the one being shot at */
    layout(w, h) {
        const n = this.N, gap = 1;
        const fit = (gx, gy) => {
            for (const f of [1, 0]) {
                const cell = Math.min(Math.floor((w - (gx - 1) * gap - gx * 2 * f) / (gx * n)), Math.floor((h - (gy - 1) * gap - gy * 2 * f) / (gy * n)));
                if (cell >= 1) return { gx, gy, f, cell };
            }
            return null;
        };
        const side = fit(2, 1), stack = fit(1, 2);
        const two = side && stack ? (stack.cell > side.cell ? stack : side) : side || stack;
        return two || fit(1, 1) || { gx: 1, gy: 1, f: 0, cell: 1 };
    }

    /** the sea being shot at now (shown alone on a small matrix) */
    focusSea() {
        if (this.phase === 'playing') return 1 - this.turn;
        if (this.phase === 'finished' && this.last) return this.last.sea;
        return 1;
    }

    /** a theme pack's party: its confetti, petals, bubbles, bats, leaves or stars over the winner's colour */
    party(set, w, h, t) {
        const n = Math.max(3, Math.ceil(w * h / 40));
        for (let i = 0; i < n; i++) {
            const sx = i * 7.3, sy = i * 13.7, wrap = (x) => ((Math.floor(x) % w) + w) % w;
            if (BACK === 'stars') { const q = 0.5 + 0.5 * Math.sin(t * (1 + (i % 5) * 0.4) + i); set(wrap(sx), Math.floor(sy % h), [255, 255, 200], q); continue; }
            if (BACK === 'bubbles') { set(wrap(sx + Math.sin(t * 0.9 + i) * 1.2), Math.floor(h - 1 - ((sy % h) + t * (2 + (i % 3))) % h), [190, 230, 255]); continue; }
            const fall = BACK === 'bats' ? 0 : BACK === 'leaves' || BACK === 'petals' ? 2.5 : 4 + (i % 3);
            const sway = BACK === 'leaves' || BACK === 'petals' ? 2.5 : BACK === 'bats' ? 3 : 1.5;
            const x = wrap(sx + Math.sin(t * 0.7 + i) * sway), y = Math.floor(BACK === 'bats' ? (sy % h + Math.sin(t * 2 + i) * 1.5 + h) % h : ((sy % h) + t * fall) % h);
            const c = BACK === 'confetti' ? CONF[i % CONF.length] : BACK === 'petals' ? [255, 160, 205] : BACK === 'leaves' ? (i % 2 ? [230, 110, 20] : [200, 160, 30]) : [20, 0, 30];
            set(x, y, c);
            if (BACK === 'bats' && Math.floor(t * 6 + i) % 2) { set(wrap(x + 1), y - 1, c); set(wrap(x - 1), y - 1, c); }
        }
    }

    /** the two enemy seas as the players see them: player 1's shots on the left (framed in player 1's colour), player 2's on
     * the right; only misses, hits and sunk ships, with a splash or a blast where the last shot fell */
    render(out, w, h, now) {
        const set = painter(out, w, h);
        const s = this.s, t = now / 1000;
        const pc = [hexRgb(s.color1), hexRgb(s.color2)];
        const sea = hexRgb(s.colorSea), miss = hexRgb(s.colorMiss), hit = hexRgb(s.colorHit), sunk = hexRgb(s.colorSunk);
        const add = (x, y, c, a) => {   // light added on top (the splash and the blast)
            x = Math.floor(x); y = Math.floor(y);
            if (x < 0 || y < 0 || x >= w || y >= h || a <= 0) return;
            const o = (y * w + x) * 3;
            for (let k = 0; k < 3; k++) out[o + k] = Math.min(255, out[o + k] + c[k] * a);
        };
        if (this.phase === 'finished' && this.winner && now - this.finishedAt > 3000) {   // the party: the winner's colour in waves, and snow (a theme pack: its own)
            const col = pc[this.winner - 1];
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
                set(x, y, col, 0.2 + 0.6 * (0.5 + 0.5 * Math.sin((x + y) * 0.45 - t * 7)));
                if (BACK === 'snow') { const fl = ((x * 73 + Math.floor(y - t * 6) * 151) % 97 + 97) % 97; if (fl === 0) set(x, y, [255, 255, 255]); }
            }
            if (BACK !== 'snow' && BACK !== 'none') this.party(set, w, h, t);
            return;
        }
        const n = this.N, L = this.layout(w, h), cell = L.cell, f = L.f;
        const gwid = n * cell + 2 * f, ghei = n * cell + 2 * f;
        const totW = L.gx * gwid + (L.gx - 1), totH = L.gy * ghei + (L.gy - 1);
        const ox = Math.floor((w - totW) / 2), oy = Math.floor((h - totH) / 2);
        const seasShown = L.gx * L.gy === 2 ? [1, 0] : [this.focusSea()];   // sea 1 is player 1's target, on the left / on top
        const focus = this.focusSea();
        seasShown.forEach((si, k) => {
            const x0 = ox + (L.gx === 2 ? k * (gwid + 1) : 0), y0 = oy + (L.gy === 2 ? k * (ghei + 1) : 0);
            const shooter = 1 - si;
            const shots = this.seas[si]?.shots;
            if (f) {   // the frame: the shooter's colour, pulsing on the sea being shot at
                const on = this.phase === 'playing' && si === focus;
                const kf = this.phase === 'waiting' ? 0.3 + 0.3 * (Math.floor(t * 2) % 2) : on ? 0.55 + 0.45 * Math.sin(t * 6) : this.phase === 'playing' ? 0.25 : 0.6;
                for (let x = 0; x < gwid; x++) { set(x0 + x, y0, pc[shooter], kf); set(x0 + x, y0 + ghei - 1, pc[shooter], kf); }
                for (let y = 0; y < ghei; y++) { set(x0, y0 + y, pc[shooter], kf); set(x0 + gwid - 1, y0 + y, pc[shooter], kf); }
            }
            const bx = x0 + f, by = y0 + f, lines = cell >= 5;
            const rad = cell * 0.32;
            for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
                const v = shots ? shots[r * n + c] : 0;
                const cx = bx + c * cell, cy = by + r * cell;
                for (let dy = 0; dy < cell; dy++) for (let dx = 0; dx < cell; dx++) {
                    const edge = lines && (dx === 0 || dy === 0);
                    const px = cx + dx, py = cy + dy;
                    const inDot = cell < 3 || (dx + 0.5 - cell / 2) ** 2 + (dy + 0.5 - cell / 2) ** 2 <= rad * rad * (v === HIT ? 2.2 : 1);
                    const wave = 0.2 + 0.07 * Math.sin(t * 1.8 + (px + py) * 0.5);
                    let col = sea, kk = edge ? 0.06 : wave;
                    if (v === CLEAR) kk = edge ? 0.03 : 0.07;
                    else if (v === MISS && inDot) { col = miss; kk = cell < 3 ? 0.55 : 0.9; }
                    else if (v === HIT && !edge && inDot) { col = hit; kk = 0.65 + 0.35 * Math.sin(t * 13 + r * 3 + c * 7); }
                    else if (v === SUNK && !edge) { col = sunk; kk = 0.9; }
                    set(px, py, col, kk);
                }
            }
            // the last shot: the square blinks, then a splash (a ring) for a miss or a blast for a hit
            const L2 = this.last;
            if (L2 && L2.sea === si && now - this.lastAt < 1400) {
                const age = now - this.lastAt, r0 = Math.floor(L2.i / n), c0 = L2.i % n;
                const mx = bx + c0 * cell + cell / 2, my = by + r0 * cell + cell / 2;
                if (age < 300) {
                    if (Math.floor(age / 75) % 2 === 0) for (let dy = 0; dy < cell; dy++) for (let dx = 0; dx < cell; dx++) set(bx + c0 * cell + dx, by + r0 * cell + dy, [255, 255, 255]);
                } else {
                    const p = (age - 300) / 1100, fade = 1 - p;
                    const big = L2.r === 'sunk' ? 2.6 : L2.r === 'hit' ? 1.7 : 1.5;
                    const R = Math.max(1, cell * (0.4 + big * p)), R2 = R + Math.max(1.2, cell * 0.5);
                    for (let y = Math.floor(my - R2 - 1); y <= my + R2 + 1; y++) for (let x = Math.floor(mx - R2 - 1); x <= mx + R2 + 1; x++) {
                        const d = Math.hypot(x + 0.5 - mx, y + 0.5 - my);
                        if (L2.r === 'miss') { if (d >= R - 0.7 && d <= R + 0.7) add(x, y, SPLASH, fade); }
                        else if (d <= R) add(x, y, d < R * 0.4 ? BLAST[0] : d < R * 0.75 ? BLAST[1] : hit, fade);
                    }
                }
            }
        });
    }
}
