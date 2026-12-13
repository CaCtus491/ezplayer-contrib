// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Dominoes (double-six) for 2, 3 or 4 phones; with 4, optionally in two pairs (partners sit opposite: seats 1 and 3
 * against 2 and 4). Seven tiles each; the rest is the boneyard. On your turn lay a tile whose number matches one end of
 * the line. Two ways to play (a setting, or the opener's pick): "Draw": when no tile fits, take from the boneyard until
 * one does (pass only when it is empty); "Block": when no tile fits, pass. The first hand is opened with the double six
 * (or the highest double dealt, or else the highest tile); later hands are opened by the last hand's winner, with any
 * tile. The hand ends when someone plays their last tile (they score the pips left in the other side's hands) or when
 * nobody can play (blocked: the side with the fewest pips scores the pips of the others; a tie scores nothing). The
 * first side to the target (50, 100 or 150) wins the match.
 *
 * The computer takes the empty seats (easy, normal, hard), plays for a person who runs out of time and, by the setting,
 * takes the seat of a person who leaves (or the match ends). Nothing here talks to the player (that is player.mjs);
 * the tiles and the line are in domino.mjs, which the phone page includes too.
 */

import { randomInt } from 'node:crypto';
import { cleanEnd, colourName } from './ending.mjs';
import { num, hexRgb, painter, cleanName } from './player.mjs';
import { Text, plain, isBad } from './lights.mjs';
import { THEME } from './theme.mjs';
import { makeSet, isTile, pips, isDouble, handPips, endsOf, placesFor, lay, sortTiles, sealTiles } from './domino.mjs';

export const minSize = { w: 16, h: 16 };
export const LOOK = {
    title: THEME.title ?? 'Dominoes',
    tile: THEME.tile ?? 'f4efe0',
    pip: THEME.pip ?? '141414',
    numCols: THEME.numCols ?? ['6a6a6a', 'ff2a2a', '1fc24a', '2a6bff', 'ff8a00', '9b4dff', 'c8a000'],
    cols: THEME.cols ?? ['ff3b3b', '39d353', 'ffd23f', '2bb7ff'],
    leftCol: THEME.leftCol ?? '00e5ff',
    rightCol: THEME.rightCol ?? 'ff4fd8',
    felt: THEME.felt ?? '0b2a18',
    win: THEME.win ?? 'ffd23f',
};
export const WORDS = { domino: 'DOMINO', blocked: 'BLOCKED', win: 'WIN', to: 'TO', ...(THEME.words && typeof THEME.words === 'object' ? THEME.words : {}) };
const CPU_NAMES = Array.isArray(THEME.names) && THEME.names.length ? THEME.names : ['Holly', 'Jingle', 'Tinsel', 'Sprout', 'Cocoa', 'Frost'];

export const MODES = ['draw', 'block', 'choose'], LEVELS = ['easy', 'normal', 'hard'], GOALS = [50, 100, 150];
const DEFAULTS = {
    target: '', fps: 15, brightness: 100, seats: 4, pairs: true, mode: 'draw', goal: 100, level: 'normal', turnSecs: 30,
    lobbySecs: 60, awayAfter: 2, onLeave: 'cpu', shake: true, pipColours: true, scoreSecs: 10, partySecs: 10,
};

function cleanGame(raw) {
    const s = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim();
    s.fps = num(raw.fps, 5, 30, s.fps);
    s.brightness = num(raw.brightness, 10, 100, s.brightness);
    s.seats = num(raw.seats, 2, 4, s.seats);
    for (const k of ['pairs', 'shake', 'pipColours']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    if (MODES.includes(raw.mode)) s.mode = raw.mode;
    const g = typeof raw.goal === 'number' ? raw.goal : typeof raw.goal === 'string' && raw.goal.trim() !== '' ? +raw.goal : NaN;
    if (GOALS.includes(g)) s.goal = g;
    if (LEVELS.includes(raw.level)) s.level = raw.level;
    s.turnSecs = num(raw.turnSecs, 10, 120, s.turnSecs);
    s.lobbySecs = num(raw.lobbySecs, 15, 300, s.lobbySecs);
    s.awayAfter = num(raw.awayAfter, 1, 5, s.awayAfter);
    if (['cpu', 'end'].includes(raw.onLeave)) s.onLeave = raw.onLeave;
    s.scoreSecs = num(raw.scoreSecs, 3, 30, s.scoreSecs);
    s.partySecs = num(raw.partySecs, 3, 30, s.partySecs);
    return s;
}

export const END_TEXTS = {
    endWinText: typeof THEME.endWinText === 'string' ? THEME.endWinText : '{winner} win the dominoes! {score}',
    endLoseText: typeof THEME.endLoseText === 'string' ? THEME.endLoseText : 'The computer wins the dominoes!',
};
export function cleanSettings(raw) { return cleanEnd(raw, cleanGame(raw), END_TEXTS); }

const KEY_RE = /^[A-Za-z0-9]{8,40}$/;
export const CPU_MS = [900, 1700], AWAY_MS = 1500, PASS_MS = 2500, FRESH_MS = 900, HAND = 7;
const tileName = (t) => `${t[0]}|${t[1]}`;

export class Game {
    static heartbeat = true;   // the lobby drops a phone that stopped saying "here" (player.mjs)
    static startTypes = ['new'];

    constructor(s) {
        this.s = s; this.id = 0; this.usesBy = {}; this.w = 32; this.h = 16;
        this.rand = (n) => randomInt(n);   // the shuffle: crypto randomness (the tests put a seeded one here)
        this.jitter = null;                // the computer's thinking time, random (fixed in the tests)
        this.reset();
    }
    size(w, h) { this.w = w; this.h = h; }
    /** player.mjs reads game.players (the waiting phones, the notices): the seats (a computer's id starts with "cpu") */
    get players() { return this.seats; }

    reset() {
        this.phase = 'idle'; this.seats = []; this.want = this.s?.seats ?? 4; this.pairs = false; this.mode = 'draw';
        this.line = []; this.bone = []; this.turn = -1; this.passes = 0; this.mustOpen = ''; this.leader = -1; this.firstSeat = 0;
        this.handNo = 0; this.score = []; this.result = null; this.winner = -1; this.reason = ''; this.n = 0;
        this.lobbyEndsAt = 0; this.turnEndsAt = null; this.cpuAt = 0; this.passAt = 0; this.nextAt = 0; this.finishedAt = 0;
        this.last = null; this.log = []; this.lacks = []; this.nameText = null; this.history = [];
    }

    note(t) { this.log.push(t); if (this.log.length > 4) this.log.shift(); }
    me(client) { return typeof client === 'string' ? this.seats.findIndex((p) => !p.cpu && p.id === client) : -1; }
    humans() { return this.seats.filter((p) => !p.cpu); }
    sides() { return this.pairs ? 2 : this.seats.length; }
    sideOf(i) { return this.pairs ? i % 2 : i; }
    sideSeats(side) { return this.seats.map((_, i) => i).filter((i) => this.sideOf(i) === side); }
    seatCol(i) { return LOOK.cols[this.sideOf(i) % LOOK.cols.length]; }
    canDraw() { return this.mode === 'draw' && this.bone.length > 0; }

    newSeat(client, d, i) {
        let name = plain(cleanName(d.name, '')).trim();
        if (!name || isBad(name)) name = 'Player ' + (i + 1);
        let n = name, k = 2;
        while (this.seats.some((p, j) => j !== i && p.name === n)) n = `${name.slice(0, 13)} ${k++}`;
        return { id: client, name: n, cpu: false, away: false, misses: 0, secret: d.secret, hand: [] };
    }
    cpuSeat(i, old) {
        const used = new Set(this.seats.map((p) => p?.name));
        const name = old && !old.cpu ? old.name : CPU_NAMES.find((x) => !used.has(x)) ?? 'Computer ' + (i + 1);
        return { id: 'cpu' + i, name, cpu: true, away: false, misses: 0, secret: '', hand: old?.hand ?? [], was: old && !old.cpu ? old.name : old?.was };
    }

    // ------------------------------------------------------------------------------------------ the phones ----
    handle(client, d, now) {
        if (!d || typeof d !== 'object') return '';
        const i = this.me(client), type = d.type;
        const okKey = typeof d.secret === 'string' && KEY_RE.test(d.secret);
        if (type === 'new') {
            if (['lobby', 'playing', 'scored'].includes(this.phase)) return 'A game is on: join it, or wait for it to end.';
            if (!okKey) return 'Reload the page and try again.';
            const want = [2, 3, 4].includes(d.seats) ? d.seats : this.s.seats;
            this.reset();
            this.id += 1;
            this.want = want;
            this.pairs = want === 4 && this.s.pairs && d.pairs !== false;
            this.mode = this.s.mode === 'choose' ? (d.mode === 'block' ? 'block' : 'draw') : this.s.mode;
            this.seats.push(this.newSeat(client, d, 0));
            this.phase = 'lobby'; this.n++;
            this.lobbyEndsAt = now + this.s.lobbySecs * 1000;
            this.usesBy._ = (this.usesBy._ ?? 0) + 1;
            return '';
        }
        if (type === 'join') {
            if (i >= 0) { if (okKey) this.seats[i].secret = d.secret; this.acted(i, now); this.n++; return ''; }
            if (!okKey) return 'Reload the page and try again.';
            if (this.phase === 'lobby') {
                if (this.seats.length >= this.want) return 'The table is full.';
                this.seats.push(this.newSeat(client, d, this.seats.length));
                this.usesBy._ = (this.usesBy._ ?? 0) + 1; this.n++;
                if (this.seats.length >= this.want) this.begin(now);
                return '';
            }
            if (this.phase === 'playing' || this.phase === 'scored') {
                // a computer's seat (or the seat of someone who left), taken by a visitor: the game carries on
                const k = Number.isInteger(d.seat) && this.seats[d.seat]?.cpu ? d.seat : this.seats.findIndex((p) => p.cpu);
                if (k < 0) return 'Every seat has a player.';
                const old = this.seats[k];
                this.seats[k] = { ...this.newSeat(client, { ...d, name: typeof d.name === 'string' && d.name.trim() ? d.name : old.was }, k), hand: old.hand };
                this.usesBy._ = (this.usesBy._ ?? 0) + 1; this.n++;
                if (this.phase === 'playing' && this.turn === k) this.arm(now);
                return '';
            }
            return 'There is no table now: open one!';
        }
        if (i < 0) return type === 'quit' ? '' : 'You are watching this game.';
        if (type === 'start') { if (this.phase === 'lobby') this.begin(now); return ''; }
        if (type === 'quit') return this.quit(i, now);
        if (type === 'deal') {   // between hands: shuffle and deal the next hand now (the button, or a shake of the phone)
            if (this.phase === 'scored') { this.nextAt = Math.min(this.nextAt, now + 600); this.acted(i, now); }
            return '';
        }
        if (!['play', 'draw', 'pass'].includes(type)) return '';
        if (this.phase !== 'playing' || d.game !== this.id) return 'This hand is over.';
        if (i !== this.turn) return 'It is not your turn.';
        if (Number.isInteger(d.n) && d.n !== this.n) return 'Too late: the table moved on.';   // a tap for an older state (late or sent twice)
        this.acted(i, now);
        if (type === 'play') return this.playMove(i, d.tile, d.side, now);
        if (type === 'draw') return this.drawMove(i, now);
        return this.passMove(i, now);
    }

    /** a person did something: not away any more (their turn has its own clock again) */
    acted(i, now) {
        const p = this.seats[i];
        if (!p || p.cpu) return;
        p.misses = 0;
        if (p.away) { p.away = false; if (this.phase === 'playing' && this.turn === i) this.arm(now); }
    }

    quit(i, now) {
        if (this.phase === 'lobby') {
            this.seats.splice(i, 1);
            if (!this.humans().length) this.reset(); else this.n++;
            return '';
        }
        if (this.phase !== 'playing' && this.phase !== 'scored') return '';   // after the match: the winner and the party stay
        const p = this.seats[i];
        if (this.s.onLeave === 'end') { this.finish(-1, `${p.name} left the table: the match is over.`, now); return ''; }
        this.seats[i] = this.cpuSeat(i, p);
        this.note(`${p.name} left: the computer plays for them`);
        this.n++;
        if (!this.humans().length) { this.finish(-1, 'Everybody left the table.', now); return ''; }
        if (this.phase === 'playing' && this.turn === i) this.arm(now);
        return '';
    }

    // ------------------------------------------------------------------------------------------- the hands ----
    begin(now) {
        if (this.phase !== 'lobby') return;
        if (!this.humans().length) { this.reset(); return; }
        while (this.seats.length < this.want) this.seats.push(this.cpuSeat(this.seats.length, null));
        this.score = Array(this.sides()).fill(0);
        this.handNo = 0; this.leader = -1;
        this.deal(now);
    }

    deal(now) {
        this.handNo += 1;
        const set = makeSet();
        for (let k = set.length - 1; k > 0; k--) { const j = this.rand(k + 1); [set[k], set[j]] = [set[j], set[k]]; }   // Fisher-Yates
        for (const p of this.seats) p.hand = sortTiles(set.splice(0, HAND));
        this.bone = set;
        this.line = []; this.passes = 0; this.result = null; this.mustOpen = ''; this.last = null;
        this.lacks = this.seats.map(() => new Set());
        let first = this.leader;
        if (this.handNo === 1 || first < 0 || first >= this.seats.length) {
            // the double six opens the first hand, or the highest double dealt, or else the highest tile
            let best = -1;
            this.seats.forEach((p, i) => p.hand.forEach((t) => {
                const v = (isDouble(t) ? 1000 : 0) + pips(t) * 10 + +t[1];
                if (v > best) { best = v; first = i; this.mustOpen = t; }
            }));
        }
        this.firstSeat = first;
        this.phase = 'playing'; this.turn = first; this.n++;
        this.note(`Hand ${this.handNo}: ${this.seats[first].name} opens${this.mustOpen ? ' with the ' + tileName(this.mustOpen) : ''}`);
        this.arm(now);
    }

    /** the moves of seat i now: [{ t: tile, side: 'L' | 'R' }] */
    legalMoves(i) {
        const h = this.seats[i]?.hand ?? [], ends = endsOf(this.line);
        if (!ends) return (this.mustOpen && h.includes(this.mustOpen) ? [this.mustOpen] : h).map((t) => ({ t, side: 'R' }));
        const out = [];
        for (const t of h) for (const side of placesFor(t, ends)) out.push({ t, side });
        return out;
    }

    /** the turn's clock: a person gets turnSecs (and an automatic pass when nothing fits); the computer thinks a moment */
    arm(now) {
        const p = this.seats[this.turn];
        if (!p) return;
        if (p.cpu || p.away) {
            this.cpuAt = now + (p.cpu ? CPU_MS[0] + (this.jitter ?? Math.random()) * (CPU_MS[1] - CPU_MS[0]) : AWAY_MS);
            this.turnEndsAt = null; this.passAt = 0;
        } else {
            this.cpuAt = 0;
            this.turnEndsAt = now + this.s.turnSecs * 1000;
            this.passAt = !this.legalMoves(this.turn).length && !this.canDraw() ? now + PASS_MS : 0;
        }
    }

    nextTurn(now) { this.turn = (this.turn + 1) % this.seats.length; this.arm(now); }

    playMove(i, tile, side, now) {
        if (typeof tile !== 'string' || tile.length !== 2) return 'Pick a tile.';
        const t = tile[0] <= tile[1] ? tile : tile[1] + tile[0];
        if (!isTile(t) || !this.seats[i].hand.includes(t)) return 'That tile is not in your hand.';
        const moves = this.legalMoves(i).filter((m) => m.t === t);
        if (!moves.length) return this.line.length ? 'That tile does not fit either end.' : `Open with the ${tileName(this.mustOpen)}.`;
        const m = moves.find((x) => x.side === side) ?? (moves.length === 1 ? moves[0] : null);
        if (!m) return 'Pick an end: left or right.';
        this.place(i, m, now);
        return '';
    }

    place(i, m, now) {
        const p = this.seats[i];
        p.hand.splice(p.hand.indexOf(m.t), 1);
        const wasEmpty = !this.line.length;
        this.line = lay(this.line, m.t, m.side);
        this.mustOpen = ''; this.passes = 0; this.n++;
        this.last = { seat: i, what: 'play', tile: m.t, side: wasEmpty ? '' : m.side, at: now };
        this.note(`${p.name}: ${tileName(m.t)}${wasEmpty ? '' : m.side === 'L' ? ' on the left' : ' on the right'}`);
        if (!p.hand.length) { this.endHand(i, now); return; }
        this.nextTurn(now);
    }

    take(i, now) {
        const p = this.seats[i];
        p.hand = sortTiles([...p.hand, this.bone.pop()]);
        this.lacks[i] = new Set();   // the tile drawn may hold anything: what it lacked is not known any more
        this.last = { seat: i, what: 'draw', at: now };
        this.n++;
    }

    drawMove(i, now) {
        if (this.mode !== 'draw') return 'No boneyard in this game: pass when nothing fits.';
        if (this.legalMoves(i).length) return 'A tile of yours fits: play it.';
        if (!this.bone.length) return 'The boneyard is empty: pass.';
        this.take(i, now);
        this.turnEndsAt = now + this.s.turnSecs * 1000;
        this.passAt = !this.legalMoves(i).length && !this.canDraw() ? now + PASS_MS : 0;
        return '';
    }

    passMove(i, now) {
        if (this.legalMoves(i).length) return 'A tile of yours fits: play it.';
        if (this.canDraw()) return 'Draw from the boneyard first.';
        this.doPass(i, now);
        return '';
    }

    doPass(i, now) {
        const ends = endsOf(this.line);
        if (ends) for (const e of ends) this.lacks[i]?.add(e);   // it has neither number (until it draws)
        this.passes += 1; this.n++;
        this.last = { seat: i, what: 'pass', at: now };
        this.note(`${this.seats[i].name} passes`);
        if (this.passes >= this.seats.length) this.endHand(-1, now);   // nobody can play: blocked
        else this.nextTurn(now);
    }

    /** the hand is over: seat w went out, or (w = -1) it is blocked */
    endHand(w, now) {
        const tot = Array(this.sides()).fill(0);
        this.seats.forEach((p, j) => { tot[this.sideOf(j)] += handPips(p.hand); });
        let side = -1, seat = -1;
        if (w >= 0) { side = this.sideOf(w); seat = w; }
        else {
            const low = Math.min(...tot), at = tot.map((v, k) => (v === low ? k : -1)).filter((k) => k >= 0);
            if (at.length === 1) {
                side = at[0];
                seat = this.sideSeats(side).reduce((a, b) => (handPips(this.seats[b].hand) < handPips(this.seats[a].hand) ? b : a));
            }
        }
        const pts = side >= 0 ? tot.reduce((a, v, k) => (k === side ? a : a + v), 0) : 0;
        if (side >= 0) this.score[side] += pts;
        this.result = { how: w >= 0 ? 'domino' : 'blocked', side, seat, pts, tot, hands: this.seats.map((p) => sortTiles(p.hand)) };
        this.history.push({ ...this.result, score: this.score.slice() });
        this.leader = seat >= 0 ? seat : (this.firstSeat + 1) % this.seats.length;
        this.phase = 'scored'; this.nextAt = now + this.s.scoreSecs * 1000;
        this.turnEndsAt = null; this.cpuAt = 0; this.passAt = 0; this.n++;
        this.note(this.resultText());
        console.log(`dominoes: hand ${this.handNo}: ${this.result.how} side ${side} +${pts} score ${this.score.join('-')}`);
    }

    matchWinner() { return this.score.findIndex((v) => v >= this.s.goal); }

    finish(winner, reason, now) {
        this.phase = 'finished'; this.winner = winner; this.reason = reason; this.finishedAt = now;
        this.turnEndsAt = null; this.cpuAt = 0; this.passAt = 0; this.n++;
    }

    step(now) {
        if (this.phase === 'lobby') { if (now >= this.lobbyEndsAt) this.begin(now); return; }
        if (this.phase === 'playing') {
            const t = this.turn, p = this.seats[t];
            if (!p) return;
            if (p.cpu || p.away) {
                if (!this.cpuAt) { this.arm(now); return; }   // the computer's clock was not set yet (a seat changed hands)
                if (now >= this.cpuAt) { this.cpuAt = 0; this.cpuMove(t, now, p.cpu ? this.s.level : 'normal'); }
                return;
            }
            if (this.passAt && now >= this.passAt) {   // nothing fits and nothing to draw: the pass is made for them
                this.passAt = 0;
                if (!this.legalMoves(t).length && !this.canDraw()) { this.doPass(t, now); return; }
            }
            if (this.turnEndsAt && now > this.turnEndsAt) {
                this.turnEndsAt = null;
                p.misses += 1;
                if (p.misses >= this.s.awayAfter) {
                    p.away = true;
                    this.note(`${p.name} is away: the computer plays for them`);
                    // nobody plays any more: the match stops (the computers do not play it out on the lights for nobody)
                    if (this.seats.every((x) => x.cpu || x.away)) { this.finish(-1, 'Nobody is playing any more.', now); return; }
                } else this.note(`${p.name} ran out of time`);
                this.cpuMove(t, now, 'normal');
            }
            return;
        }
        if (this.phase === 'scored') {
            if (now >= this.nextAt) { const w = this.matchWinner(); if (w >= 0) this.finish(w, '', now); else this.deal(now); }
            return;
        }
        if (this.phase === 'finished' && now - this.finishedAt > this.s.partySecs * 1000) this.reset();
    }

    // ---------------------------------------------------------------------------------------- the computer ----
    // Easy: often any tile that fits. Normal: gets rid of heavy tiles and doubles, and keeps tiles that fit the new ends.
    // Hard: as normal, and it remembers who passed on which numbers and counts the tiles it has not seen: it leaves ends
    // the next opponents cannot follow (more so when one of them is close to going out) and does not block its partner.
    cpuMove(i, now, level) {
        const p = this.seats[i];
        let drew = 0;
        for (let guard = 0; guard < 40; guard++) {
            const moves = this.legalMoves(i);
            if (moves.length) {
                if (drew) this.note(`${p.name} drew ${drew}`);
                this.place(i, this.choose(i, moves, level), now);
                return;
            }
            if (this.canDraw()) { this.take(i, now); drew++; continue; }
            if (drew) this.note(`${p.name} drew ${drew}`);
            this.doPass(i, now);
            return;
        }
    }

    choose(i, moves, level) {
        if (moves.length === 1) return moves[0];
        if (level === 'easy' && Math.random() < 0.6) return moves[Math.floor(Math.random() * moves.length)];
        let best = moves[0], bestV = -Infinity;
        for (const m of moves) {
            const v = this.value(i, m, level) + Math.random() * 0.01;
            if (v > bestV) { bestV = v; best = m; }
        }
        return best;
    }

    value(i, m, level) {
        const rest = this.seats[i].hand.filter((x, k, a) => k !== a.indexOf(m.t));
        const line = lay(this.line, m.t, m.side), e = endsOf(line);
        let v = pips(m.t) + (isDouble(m.t) ? 2.5 : 0);
        v += 0.8 * rest.filter((x) => placesFor(x, e).length).length;   // tiles left that still fit
        if (level !== 'hard') return v;
        // the tiles it has not seen (not on the table, not in its hand), and how likely each other player can follow the
        // new ends with the tiles they hold (none of the numbers they passed on)
        const seen = new Set([...line.map((t) => (t[0] <= t[1] ? t : t[1] + t[0])), ...rest]);
        const unseen = makeSet().filter((t) => !seen.has(t));
        const nx = (i + 1) % this.seats.length;
        this.seats.forEach((q, j) => {
            if (j === i) return;
            const lacks = this.lacks[j] ?? new Set(), open = e.filter((x) => !lacks.has(x));
            const pool = unseen.filter((t) => !lacks.has(+t[0]) && !lacks.has(+t[1]));
            const fit = pool.filter((t) => open.some((x) => +t[0] === x || +t[1] === x)).length;
            let miss = 1;
            for (let k = 0; k < Math.min(q.hand.length, pool.length); k++) miss *= Math.max(0, pool.length - fit - k) / (pool.length - k);
            const can = pool.length ? 1 - miss : 0;   // the chance that j holds a tile for one of the ends
            const friend = this.pairs && this.sideOf(j) === this.sideOf(i);
            const wgt = (j === nx ? 1.5 : 1) * (q.hand.length <= 2 ? 2 : 1);
            v += friend ? 2 * can * wgt : -4 * can * wgt;
        });
        return v;
    }

    // -------------------------------------------------------------------------------------- the end, words ----
    lights(now) {
        if (this.phase !== 'finished') return 1;
        if (this.winner < 0) return 0;
        return Math.max(0, Math.min(1, (this.finishedAt + this.s.partySecs * 1000 - now) / 1000));
    }

    sideName(side) {
        const seats = this.sideSeats(side), people = seats.filter((i) => !this.seats[i].cpu).map((i) => this.seats[i].name);
        if (people.length) return people.join(' & ');
        return seats.length > 1 ? 'The computers' : this.seats[seats[0]]?.name ?? 'The computer';
    }
    plural(side) { const s = this.sideName(side); return s.includes(' & ') || s === 'The computers'; }
    scoreText() { return this.score.join('-'); }

    outcome() {
        if (this.winner < 0 || !this.seats.length) return null;
        const human = this.sideSeats(this.winner).some((i) => !this.seats[i].cpu);
        if (!human && !this.humans().length && !this.seats.some((p) => p.was)) return null;
        return human ? { kind: 'win', vars: { winner: this.sideName(this.winner), colour: colourName(LOOK.cols[this.winner % LOOK.cols.length]), score: this.scoreText() } }
            : { kind: 'lose', vars: { winner: 'The computer', colour: '', score: this.scoreText() } };
    }

    statResult() {
        if (this.winner < 0) return null;
        const people = this.seats.map((p, i) => ({ p, i })).filter(({ p }) => !p.cpu);
        if (!people.length) return null;
        const human = this.sideSeats(this.winner).some((i) => !this.seats[i].cpu);
        return { players: people.map(({ p, i }) => ({ name: p.name, score: this.score[this.sideOf(i)] })), winner: human ? this.sideName(this.winner) : '',
            cpuWon: !human, what: 'dominoes ' + (this.pairs ? 'pairs' : this.seats.length) + ' ' + this.mode };
    }

    resultText() {
        const r = this.result;
        if (!r) return '';
        if (r.how === 'domino') return `${this.seats[r.seat]?.name ?? '?'} went out: ${this.pairs ? this.sideName(r.side) + ' ' : ''}+${r.pts}`;
        if (r.side < 0) return 'Blocked, and a tie for the fewest pips: nobody scores.';
        return `Blocked: ${this.sideName(r.side)} ${this.plural(r.side) ? 'have' : 'has'} the fewest pips: +${r.pts}`;
    }

    message() {
        if (this.phase === 'idle') return 'Open a table!';
        if (this.phase === 'lobby') return `${this.seats.length} of ${this.want} at the table. Join!`;
        if (this.phase === 'playing') {
            const p = this.seats[this.turn];
            return p ? `${p.name}'s turn` + (p.cpu || p.away ? ' (the computer plays)' : '') : '';
        }
        if (this.phase === 'scored') return this.resultText();
        if (this.winner < 0) return this.reason || 'The game is over.';
        return `${this.sideName(this.winner)} win${this.plural(this.winner) ? '' : 's'}! ${this.scoreText()}`;
    }

    status() {
        const salt = this.id + '.' + this.handNo, hands = {};
        if (['playing', 'scored', 'finished'].includes(this.phase))
            this.seats.forEach((p, i) => { if (!p.cpu && p.secret) hands[i] = sealTiles(p.hand, p.secret, salt); });
        return {
            game: this.id, n: this.n, handNo: this.handNo, want: this.want, pairs: this.pairs, mode: this.mode, goal: this.s.goal, title: LOOK.title,
            seats: this.seats.map((p, i) => ({ id: p.cpu ? '' : p.id, name: p.name, cpu: p.cpu, away: !!p.away, tiles: p.hand.length, side: this.sideOf(i) })),
            players: this.humans().map((p) => ({ id: p.id, name: p.name })),
            turn: this.phase === 'playing' ? this.turn : -1, turnEndsAt: this.phase === 'playing' ? this.turnEndsAt : null,
            lobbyEndsAt: this.phase === 'lobby' ? this.lobbyEndsAt : null, nextAt: this.phase === 'scored' ? this.nextAt : null,
            line: this.line, ends: endsOf(this.line), bone: this.bone.length, mustOpen: this.mustOpen, hands, salt,
            score: this.score, result: this.result, winner: this.winner, log: this.log, last: this.last,
            cols: LOOK.cols, leftCol: LOOK.leftCol, rightCol: LOOK.rightCol, numCols: this.s.pipColours ? LOOK.numCols : null,
            choose: { mode: this.s.mode === 'choose', pairs: this.s.pairs }, seatsDefault: this.s.seats, shake: this.s.shake, leaveEnds: this.s.onLeave === 'end',
        };
    }

    // ---------------------------------------------------------------------------------------- the lights ----
    render(out, w, h, now) {
        const set = painter(out, w, h), t = now / 1000;
        const felt = hexRgb(LOOK.felt);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) set(x, y, felt, 0.8 + 0.2 * Math.sin((x + y) * 0.3));
        if (this.phase === 'idle') return;
        if (this.phase === 'lobby') return this.renderLobby(set, w, h, now);
        if (this.phase === 'finished') return this.renderParty(set, w, h, now);
        const panel = w >= 2 * h && w >= 48 ? Math.max(22, Math.min(64, Math.floor(w * 0.28))) : 0;
        const strip = panel ? 0 : 5;
        const P = { x: 1, y: 1, w: w - 2 - panel, h: h - 2 - strip };
        // whose turn: a frame round the line in their colour, pulsing (between hands: the hand's winners' colour)
        const fc = this.phase === 'playing' ? hexRgb(this.seatCol(this.turn))
            : this.result && this.result.side >= 0 ? hexRgb(LOOK.cols[this.result.side % LOOK.cols.length]) : [150, 150, 150];
        const pulse = this.phase === 'playing' ? 0.55 + 0.45 * Math.sin(t * 5) : 0.6;
        for (let x = P.x - 1; x <= P.x + P.w; x++) { set(x, P.y - 1, fc, pulse); set(x, P.y + P.h, fc, pulse); }
        for (let y = P.y - 1; y <= P.y + P.h; y++) { set(P.x - 1, y, fc, pulse); set(P.x + P.w, y, fc, pulse); }
        if (this.phase === 'scored') this.renderScored(set, P, now);
        else this.renderLine(set, P, now);
        if (panel) this.renderPanel(set, P.x + P.w + 2, 0, w - (P.x + P.w + 2), h, now);
        else this.renderStrip(set, 0, h - 5, w, now);
    }

    /** the line of play, laid out to fit P (it snakes at the edges and gets smaller as it grows); both ends blink */
    renderLine(set, P, now) {
        const t = now / 1000, line = this.line;
        if (!line.length) {
            // nothing laid yet: the tile that opens (when it must be that one), faded, in a pulsing outline
            const c = Math.max(1, Math.min(8, Math.floor(P.w / 4), Math.floor(P.h / 3)));
            const x = P.x + Math.floor((P.w - 2 * c) / 2), y = P.y + Math.floor((P.h - c) / 2);
            if (this.mustOpen) this.drawTile(set, { x, y, w: 2 * c, h: c, c, vertical: false, rev: false }, this.mustOpen, 0.35);
            const col = hexRgb(this.seatCol(this.turn)), k = 0.4 + 0.4 * Math.sin(t * 5);
            for (let xx = -1; xx <= 2 * c; xx++) { set(x + xx, y - 1, col, k); set(x + xx, y + c, col, k); }
            for (let yy = 0; yy < c; yy++) { set(x - 1, y + yy, col, k); set(x + 2 * c, y + yy, col, k); }
            return;
        }
        const L = chainLayout(line.map(isDouble), P.w, P.h);
        const ox = P.x + L.ox, oy = P.y + L.oy;
        const fresh = this.last && this.last.what === 'play' && now - this.last.at < FRESH_MS ? this.last.side : null;
        const blink = Math.floor(t * 2.5) % 2 === 0;
        const leftCol = hexRgb(LOOK.leftCol), rightCol = hexRgb(LOOK.rightCol);
        L.boxes.forEach((b, k) => {
            const box = { ...b, x: b.x + ox, y: b.y + oy };
            const glow = fresh !== null && ((fresh === 'L' && k === 0) || (fresh !== 'L' && k === line.length - 1)) ? [255, 255, 255] : null;
            const marks = {};
            if (k === 0) marks.a = leftCol;
            if (k === line.length - 1) marks.b = rightCol;
            this.drawTile(set, box, line[k], 1, glow, blink ? marks : null, k);
            // a bar on the open side of each end, in its colour
            if (k === 0) this.endBar(set, box, 'a', leftCol, t);
            if (k === line.length - 1) this.endBar(set, box, 'b', rightCol, t);
        });
    }

    /** the bar beside an end tile's open side (half 'a': the line's left end, 'b': its right end) */
    endBar(set, box, half, col, t) {
        const k = 0.5 + 0.5 * Math.sin(t * 6);
        // the open side is to the west when the half is drawn on the left of the tile, else to the east
        const west = box.vertical ? (half === 'a' ? !box.rev : box.rev) : (half === 'a') !== box.rev;
        const x = west ? box.x - 1 : box.x + box.w;
        if (box.c < 2) return;
        for (let y = 0; y < box.h; y++) set(x, box.y + y, col, k);
    }

    /**
     * one tile: box { x, y, w, h, c, vertical, rev } (rev: drawn right to left, its second number on the left);
     * marks { a: colour, b: colour } fills an end half with its colour (the blink)
     */
    drawTile(set, box, tile, k = 1, glow = null, marks = null, idx = 0) {
        const { x, y, c } = box, a = +tile[0], b = +tile[1];
        const face = hexRgb(LOOK.tile), pipCol = hexRgb(LOOK.pip), nums = LOOK.numCols.map(hexRgb);
        // the halves: where each of the tile's two numbers is drawn
        const ha = box.vertical ? { x, y: box.rev ? y + c : y } : { x: box.rev ? x + c : x, y };
        const hb = box.vertical ? { x, y: box.rev ? y : y + c } : { x: box.rev ? x : x + c, y };
        if (c <= 2) {   // too small for pips: each half in its number's colour
            const kk = k * (c === 1 && idx % 2 ? 0.7 : 1);
            for (const [hh, v, m] of [[ha, a, marks?.a], [hb, b, marks?.b]])
                for (let yy = 0; yy < c; yy++) for (let xx = 0; xx < c; xx++) set(hh.x + xx, hh.y + yy, m ?? nums[v], m ? 1 : kk);
            return;
        }
        if (glow) for (let xx = -1; xx <= box.w; xx++) { set(x + xx, y - 1, glow); set(x + xx, y + box.h, glow); }
        if (glow) for (let yy = 0; yy < box.h; yy++) { set(x - 1, y + yy, glow); set(x + box.w, y + yy, glow); }
        const round = c >= 4;
        for (let yy = 0; yy < box.h; yy++) for (let xx = 0; xx < box.w; xx++) {
            if (round && (xx === 0 || xx === box.w - 1) && (yy === 0 || yy === box.h - 1)) continue;
            set(x + xx, y + yy, face, 0.85 * k);
        }
        for (const [hh, m] of [[ha, marks?.a], [hb, marks?.b]]) if (m)
            for (let yy = 0; yy < c; yy++) for (let xx = 0; xx < c; xx++) {
                if (round && ((xx === 0 || xx === c - 1) && (yy === 0 || yy === c - 1))) continue;
                set(hh.x + xx, hh.y + yy, m, 0.9);
            }
        if (c >= 5) {   // the line between the halves
            const dk = [face[0] * 0.55, face[1] * 0.55, face[2] * 0.55];
            if (box.vertical) for (let xx = 1; xx < c - 1; xx++) set(x + xx, y + c, dk, k);
            else for (let yy = 1; yy < c - 1; yy++) set(x + c, y + yy, dk, k);
        }
        const S = pipSpots(c), ink = (v, m) => (m ? [20, 20, 20] : this.s.pipColours ? nums[v] : pipCol);
        for (const [hh, v, m] of [[ha, a, marks?.a], [hb, b, marks?.b]]) {
            for (const p of pipsOf(v, box.vertical)) {
                const px = hh.x + S.at[p % 3], py = hh.y + S.at[Math.floor(p / 3)];
                for (let dy = 0; dy < S.ps; dy++) for (let dx = 0; dx < S.ps; dx++) set(px + dx, py + dy, ink(v, m), k);
            }
        }
    }

    /** under the line (small and square matrices): each seat's tiles in its colour (the turn's cell lit), the boneyard */
    renderStrip(set, x0, y0, w, now) {
        const n = this.seats.length, bone = this.mode === 'draw' && n < 4 && w >= 24;   // with four, every tile is dealt
        const cells = n + (bone ? 1 : 0), cw = Math.floor(w / cells), white = [255, 255, 255];
        this.seats.forEach((p, i) => {
            const x = x0 + i * cw, col = hexRgb(this.seatCol(i)), on = this.phase === 'playing' && i === this.turn;
            if (on) for (let yy = 0; yy < 5; yy++) for (let xx = 0; xx < cw - 1; xx++) set(x + xx, y0 + yy, col, 0.35 + 0.15 * Math.sin(now / 150));
            let s = String(p.hand.length);
            if (textWidth(s) > cw - 1) s = '+';
            const nameRoom = Math.floor((cw - 1 - textWidth(s) - 2) / 4);
            if (nameRoom >= 1) drawText(set, plain(p.name).toUpperCase().slice(0, nameRoom), x + 1, y0, col, 1, on ? 1 : 0.7);
            drawText(set, s, x + cw - 1 - textWidth(s), y0, on ? white : col);
        });
        if (bone) {
            const x = x0 + n * cw, s = String(this.bone.length);
            const label = cw - 1 >= textWidth('B' + s) + 1 ? 'B' + s : s;
            drawText(set, label, x + cw - textWidth(label), y0, [170, 170, 170]);
        }
    }

    /** beside the line (wide matrices): the seats, their tiles, the boneyard and the score */
    renderPanel(set, x0, y0, w, h, now) {
        const white = [255, 255, 255], grey = [170, 170, 170];
        const lh = 7;
        this.seats.forEach((p, i) => {
            const y = y0 + 1 + i * lh, col = hexRgb(this.seatCol(i)), on = this.phase === 'playing' && i === this.turn;
            if (y + 5 > h) return;
            if (on) for (let yy = -1; yy < 6; yy++) for (let xx = 0; xx < w - 1; xx++) set(x0 + xx, y + yy, col, 0.25 + 0.15 * Math.sin(now / 150));
            for (let yy = 0; yy < 5; yy++) { set(x0 + 1, y + yy, col); set(x0 + 2, y + yy, col); }
            const cnt = String(p.hand.length);
            const room = Math.max(0, Math.floor((w - 6 - textWidth(cnt) - 2) / 4));
            drawText(set, plain(p.name).toUpperCase().slice(0, room), x0 + 4, y, on ? white : col);
            drawText(set, cnt, x0 + w - textWidth(cnt) - 1, y, on ? white : grey);
        });
        let y = y0 + 1 + this.seats.length * lh;
        if (this.mode === 'draw' && this.seats.length < 4 && y + 5 <= h) {   // with four, every tile is dealt: no boneyard
            const s = String(this.bone.length), label = textWidth('BONE ' + s) <= w - 2 ? 'BONE ' + s : 'B' + s;
            drawText(set, label, x0 + 1, y, grey);
            y += lh;
        }
        // the score: one number per side in its colour, and what the match is played to
        const parts = this.score.map((v, i) => [String(v), hexRgb(LOOK.cols[i % LOOK.cols.length])]);
        const sw = textWidth(parts.map((p) => p[0]).join(':'));
        const sy = h - (h >= y + 12 ? 12 : 6);
        if (sw <= w - 1 && sy >= y) {
            let x = x0 + w - 1 - sw;
            parts.forEach(([v, c], i) => { drawText(set, v, x, sy, c); x += textWidth(v) + 1; if (i < parts.length - 1) { drawText(set, ':', x, sy, grey); x += 4; } });
            const tg = WORDS.to + ' ' + this.s.goal;
            if (h >= y + 12 && textWidth(tg) <= w - 1) drawText(set, tg, x0 + w - 1 - textWidth(tg), h - 6, [120, 120, 120]);
        }
    }

    /** between hands: who scored what, and the score of the match */
    renderScored(set, P, now) {
        const r = this.result;
        if (!r) return;
        const col = r.side >= 0 ? hexRgb(LOOK.cols[r.side % LOOK.cols.length]) : [200, 200, 200], grey = [200, 200, 200];
        const lines = [];
        const word = r.how === 'domino' ? WORDS.domino : WORDS.blocked;
        lines.push([[word, col]]);
        lines.push([[r.side >= 0 ? '+' + r.pts : '=', Math.floor(now / 300) % 2 ? hexRgb(LOOK.win) : col]]);
        const sc = [];
        this.score.forEach((v, i) => { if (i) sc.push([':', grey]); sc.push([String(v), hexRgb(LOOK.cols[i % LOOK.cols.length])]); });
        lines.push(sc);
        const lw = (parts) => textWidth(parts.map((p) => p[0]).join(''));
        const scaleOf = (parts, hh) => Math.max(0, Math.min(Math.floor(P.w / Math.max(1, lw(parts))), Math.floor(hh / 5), 6));
        // all the lines when they fit, else one at a time
        const fitAll = lines.every((l) => scaleOf(l, P.h / 3 - 1) >= 1);
        const show = fitAll ? lines : [lines[Math.floor(now / 1600) % lines.length]];
        const hh = Math.floor(P.h / show.length);
        show.forEach((parts, k) => {
            let s = scaleOf(parts, hh - (show.length > 1 ? 1 : 0));
            if (s < 1) { if (parts.length > 1) return; s = 1; }
            let x = P.x + Math.floor((P.w - lw(parts) * s) / 2);
            const y = P.y + k * hh + Math.floor((hh - 5 * s) / 2);
            for (const [txt, c] of parts) { drawText(set, txt, x, y, c, s); x += (textWidth(txt) + 1) * s; }
        });
    }

    renderLobby(set, w, h, now) {
        const t = now / 1000, title = plain(LOOK.title).toUpperCase();
        const word = textWidth(title) <= w - 2 ? title : textWidth(title.slice(0, 4)) <= w - 2 ? title.slice(0, 4) : title.slice(0, 3);
        const sc = Math.max(1, Math.min(Math.floor((w - 2) / textWidth(word)), Math.floor(h / 4 / 5)));
        drawText(set, word, Math.floor((w - textWidth(word, sc)) / 2), 1, hexRgb(LOOK.win), sc);
        // a tile for each seat: lit in its colour when taken, an outline breathing when free
        const n = this.want, c = Math.max(1, Math.min(Math.floor((w - 2) / (n * 2 + n + 1)), Math.floor(h / 5)));
        const tw = 2 * c, gap = Math.max(1, Math.floor((w - n * tw) / (n + 1)));
        const y = Math.max(5 * sc + 2, Math.floor((h - c) / 2));
        for (let i = 0; i < n; i++) {
            const x = gap + i * (tw + gap), col = hexRgb(LOOK.cols[(this.pairs ? i % 2 : i) % LOOK.cols.length]);
            const taken = i < this.seats.length;
            for (let yy = 0; yy < c; yy++) for (let xx = 0; xx < tw; xx++) {
                const edge = xx === 0 || yy === 0 || xx === tw - 1 || yy === c - 1;
                if (taken) set(x + xx, y + yy, col, edge ? 1 : 0.6);
                else if (edge) set(x + xx, y + yy, col, 0.25 + 0.25 * Math.sin(t * 3 + i));
            }
        }
        const left = String(Math.max(0, Math.ceil((this.lobbyEndsAt - now) / 1000)));
        if (y + c + 7 <= h) drawText(set, left, Math.floor((w - textWidth(left)) / 2), h - 6, [255, 255, 255]);
    }

    renderParty(set, w, h, now) {
        const t = now / 1000, win = hexRgb(LOOK.win);
        const col = this.winner >= 0 ? hexRgb(LOOK.cols[this.winner % LOOK.cols.length]) : [80, 80, 80];
        const nums = LOOK.numCols.map(hexRgb);
        for (let i = 0; i < w * h / 20; i++) {   // little tiles falling
            const x = Math.floor((Math.sin(i * 91.7) * 0.5 + 0.5) * w), y = Math.floor(((Math.sin(i * 37.3) * 0.5 + 0.5) * h + t * (3 + (i % 5))) % h);
            set(x, y, i % 3 ? col : nums[i % 7], 0.5 + 0.5 * Math.sin(t * 6 + i)); set(x + 1, y, i % 3 ? col : win, 0.4);
        }
        if (this.winner < 0) return;
        const name = plain(this.sideName(this.winner)).toUpperCase();
        const key = name + w + h;
        if (!this.nameText || this.nameText.key !== key) this.nameText = { key, anim: new Text(w, Math.min(h, h >= 16 ? 16 : 8), name + ' ' + WORDS.win + (this.plural(this.winner) ? '' : 'S') + '!', win) };
        const a = this.nameText.anim, f = a.frame(((now - this.finishedAt) / 1000) % a.seconds()), oy = Math.floor((h - a.h) / 2);
        for (let y = 0; y < a.h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 3; if (f[i] || f[i + 1] || f[i + 2]) set(x, oy + y, [f[i], f[i + 1], f[i + 2]]); }
    }
}

// ------------------------------------------------------------------------------------- laying out the line ----
/**
 * Where the tiles of a line go in an area W x H: the biggest half-size c (pixels of one half, 1 to 12) at which the
 * whole line fits, rows of tiles snaking (left to right, then right to left under it, ...). From c = 3 doubles stand
 * across the line, as at a real table. dbl: for each tile, whether it is a double.
 * Returns { c, ox, oy, boxes: [{ x, y, w, h, c, vertical, rev }] } (x, y from the area's corner).
 */
export function chainLayout(dbl, W, H) {
    const n = dbl.length;
    const top = Math.max(1, Math.min(12, Math.floor(W / 4), Math.floor(H / 3)));
    let out = null;
    for (let c = top; c >= 1; c--) {
        const cross = c >= 3, gap = c >= 2 ? 1 : 0, rowH = cross ? 2 * c : c, pitch = rowH + 1;
        const rows = [];
        let cur = [], x = 0;
        for (let k = 0; k < n; k++) {
            const fw = cross && dbl[k] ? c : 2 * c;
            if (cur.length && x + gap + fw > W) { rows.push({ items: cur, w: x }); cur = []; x = 0; }
            x += (cur.length ? gap : 0) + fw;
            cur.push({ k, fw, vertical: cross && dbl[k] });
        }
        if (cur.length) rows.push({ items: cur, w: x });
        const totalH = rows.length * pitch - 1;
        if (totalH > H && c > 1) continue;
        const Wb = Math.max(0, ...rows.map((r) => r.w));
        const boxes = Array(n);
        rows.forEach((r, ri) => {
            const rev = ri % 2 === 1;
            let cx = 0;
            for (const it of r.items) {
                const bx = rev ? Wb - cx - it.fw : cx;
                const by = ri * pitch + (it.vertical ? 0 : Math.floor((rowH - c) / 2));
                boxes[it.k] = { x: bx, y: by, w: it.fw, h: it.vertical ? 2 * c : c, c, vertical: it.vertical, rev };
                cx += it.fw + gap;
            }
        });
        out = { c, ox: Math.max(0, Math.floor((W - Wb) / 2)), oy: Math.max(0, Math.floor((H - totalH) / 2)), boxes, fits: totalH <= H };
        break;
    }
    return out;
}

/** the spots of a 3 x 3 grid of pips in a half c pixels square, and the size of a pip */
function pipSpots(c) {
    const ps = Math.max(1, Math.floor(c / 5)), m = c >= 7 ? Math.round(c * 0.16) : c >= 5 ? 1 : 0;
    return { ps, at: [m, Math.floor((c - ps) / 2), c - m - ps] };
}
/** the pips of a number on the 3 x 3 grid (0 to 8, row by row); a six lies along the tile */
function pipsOf(v, vertical) {
    return [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], vertical ? [0, 3, 6, 2, 5, 8] : [0, 1, 2, 6, 7, 8]][v] ?? [];
}

// ---- the 3 x 5 font of the ShowPlay games: 5 rows of 3 bits (4 left, 2 middle, 1 right)
const F3 = {
    0: '75557', 1: '26227', 2: '71747', 3: '71317', 4: '55711', 5: '74717', 6: '74757', 7: '71122', 8: '75757', 9: '75717',
    A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227', J: '11152',
    K: '55655', L: '44447', M: '57755', N: '65555', O: '25552', P: '65644', Q: '25563', R: '65655', S: '34216', T: '72222',
    U: '55557', V: '55552', W: '55775', X: '55255', Y: '55222', Z: '71247', ' ': '00000', '!': '22202', '+': '02720',
    '-': '00700', '?': '61202', '.': '00002', ':': '02020', '/': '11244', '=': '07070', "'": '22000', '&': '25253',
};
export function textWidth(text, scale = 1) { const s = String(text); return s.length ? (s.length * 4 - 1) * scale : 0; }
export function drawText(set, text, x, y, col, scale = 1, k = 1) {
    const s = String(text).toUpperCase();
    for (let n = 0; n < s.length; n++) {
        const g = F3[s[n]] ?? F3['?'];
        for (let r = 0; r < 5; r++) {
            const bits = +g[r];
            for (let c = 0; c < 3; c++) if (bits & (4 >> c))
                for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) set(x + (n * 4 + c) * scale + dx, y + r * scale + dy, col, k);
        }
    }
}
