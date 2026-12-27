// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Draw & Guess for 2 to 8 phones. The players take turns to draw: the drawer picks one of three words (easy, medium,
 * hard: worth more when harder) and draws it with a finger; the drawing shows live on the matrix and on every phone, and
 * the others type guesses. The first right guess scores most, later ones less, and the drawer scores for each player
 * who gets it. Letters of the word show slowly as hints. A turn ends when everyone has it or the time is up; then the
 * word is shown.
 *
 * The status is public (every phone gets it), so nothing in it may tell the word while a turn is on: the word, the
 * three choices and the answer to a guess go only sealed for one phone (seal.mjs, box() below), never through player.mjs'
 * notices; a wrong guess is shown to the others only when it passes the word filter and says nothing about the word.
 * Every event of a player carries the key of their phone, so nobody plays (or draws) as another.
 *
 * Nothing here talks to the player (that is player.mjs); a drawing lives only in memory and is wiped after its turn.
 */

import { randomInt, randomBytes } from 'node:crypto';
import { cleanEnd, colourName } from './ending.mjs';
import { num, hexRgb, painter, cleanName } from './player.mjs';
import { Text, plain, isBad, setBadExtra } from './lights.mjs';
import { THEME } from './theme.mjs';
import { Board, layInk, goodPoints, packInk } from './ink.mjs';
import { LEVELS, norm, judge, pieceOf, ownWords, hintPlaces, mask } from './words.mjs';
import { sealBox } from './seal.mjs';

export const minSize = { w: 16, h: 8 };
const str = (v, d, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : d);
const hex6 = (v) => (typeof v === 'string' && /^#?[0-9a-fA-F]{6}$/.test(v.trim()) ? v.trim().replace('#', '').toLowerCase() : null);
const hexes = (l) => [...new Set((Array.isArray(l) ? l : []).map(hex6).filter(Boolean))].slice(0, 12);
const themeWords = (l) => (Array.isArray(THEME.words?.[l]) ? THEME.words[l].filter((w) => typeof w === 'string' && norm(w)) : []);
const PLAIN_COLS = ['ffffff', 'ff2020', 'ff7a00', 'ffd400', '20d040', '00c8ff', '3050ff', 'a040ff', 'ff50b0'];
export const LOOK = {
    title: str(THEME.title, 'Draw & Guess', 40), emoji: str(THEME.emoji, '', 8), greeting: str(THEME.greeting, '', 60),
    invite: str(THEME.invite, 'Draw on the lights, and let your friends guess!', 90),
    lights: (Array.isArray(THEME.lights) ? THEME.lights : ['DRAW', 'GUESS']).slice(0, 2).map((w) => plain(w).toUpperCase()),
    draws: plain(str(THEME.draws, 'DRAWS', 12)).toUpperCase(),
    cols: hexes(THEME.colors).length >= 4 ? hexes(THEME.colors) : PLAIN_COLS, glow: hex6(THEME.glow) ?? '2850a0',
    words: { easy: themeWords('easy'), medium: themeWords('medium'), hard: themeWords('hard') },
    pictures: (Array.isArray(THEME.pictures) ? THEME.pictures : []).filter((p) => Array.isArray(p) && p.length),
};
if (!LEVELS.some((l) => LOOK.words[l].length >= 3)) LOOK.words = { easy: ['sun', 'house', 'fish', 'tree'], medium: ['castle', 'robot', 'guitar'], hard: ['shadow', 'echo', 'traffic jam'] };
if (!LOOK.pictures.length) LOOK.pictures = [[['ffd400', [20, 20, 80, 20, 80, 80, 20, 80, 20, 20]]]];

const DEFAULTS = {
    target: '', turnSecs: 60, rounds: 1, maxPlayers: 8, difficulty: 'mix', hints: true, ownWords: '', onlyOwn: false, showWrong: true,
    badWords: '', reports: true, shake: true, palette: 'theme', ownColors: '', lobbySecs: 45, partySecs: 10,
};
function cleanGame(raw) {
    const s = { ...DEFAULTS };
    if (raw && typeof raw === 'object') {
        if (typeof raw.target === 'string') s.target = raw.target.trim();
        for (const [k, lo, hi] of [['turnSecs', 30, 180], ['rounds', 1, 5], ['maxPlayers', 2, 8], ['lobbySecs', 15, 300], ['partySecs', 3, 30]]) {
            const v = typeof raw[k] === 'string' && raw[k].trim() !== '' ? Number(raw[k]) : raw[k];
            s[k] = num(v, lo, hi, s[k]);
        }
        for (const k of ['hints', 'onlyOwn', 'showWrong', 'reports', 'shake']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
        if (['mix', ...LEVELS].includes(raw.difficulty)) s.difficulty = raw.difficulty;
        if (['theme', 'own'].includes(raw.palette)) s.palette = raw.palette;
        for (const [k, n] of [['ownWords', 20000], ['badWords', 3000], ['ownColors', 300]]) if (typeof raw[k] === 'string') s[k] = raw[k].slice(0, n);
    }
    setBadExtra(s.badWords);
    return s;
}
export const END_TEXTS = { endWinText: 'The winner: {winner} with {score} points! {greeting}', endLoseText: 'Game over! {greeting}' };
export function cleanSettings(raw) {
    const s = cleanEnd(raw, cleanGame(raw), END_TEXTS);
    for (const k of Object.keys(END_TEXTS)) s[k] = String(s[k]).replace(/\{greeting\}/g, LOOK.greeting).replace(/\s+/g, ' ').trim();
    return s;
}
export function coloursOf(s) {
    const own = s.palette === 'own' ? hexes(String(s.ownColors).split(/[\s,;]+/)) : [];
    return own.length >= 2 ? own : LOOK.cols;
}

const KEY_RE = /^[A-Za-z0-9]{16,40}$/;
export const CHOOSE_MS = 15000, REVEAL_MS = 7000, NUDGE_MS = 20000, NOTHING_MS = 35000, GONE_MS = 8000, OUT_MS = 45000, ALONE_MS = 15000;
const SPARK_MS = 900, GUESS_GAP = 600, INK_PER_S = 8;
const GUESS_PTS = [10, 8, 7, 6, 5, 4, 3], DRAW_PTS = [5, 3, 2, 2, 2, 2, 2], TIMES = { easy: 1, medium: 1.5, hard: 2 };
export const guessPoints = (n, level) => Math.round(GUESS_PTS[Math.min(n, 6)] * TIMES[level]);
export const drawPoints = (n, level) => Math.round(DRAW_PTS[Math.min(n, 6)] * TIMES[level]);
// the local date (not UTC, which turns the day in the evening in the Americas)
const day = (now) => { const d = new Date(now); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export class Game {
    static startTypes = ['new'];
    static current = null;   // the game running, for the host's document (main.mjs)

    constructor(s) {
        this.s = s; this.w = 32; this.h = 16; this.statusMs = 250; this.usesBy = {}; this.id = 0;
        this.rand = (n) => randomInt(n);   // the tests put a seeded one here
        this.best = []; this.bestDay = '';
        this.used = [];                    // the last words drawn, not offered again soon (in memory only)
        this.closed = '';                  // why the last lobby closed, said for a few seconds
        this.t0 = Date.now();
        Game.current = this;
        this.reset();
    }
    size(w, h) { this.w = w; this.h = h; }

    reset() {
        this.phase = 'idle'; this.gid = ''; this.players = []; this.kicked = new Set(); this.joins = 0;
        this.turn = 0; this.drawer = ''; this.lobbyEndsAt = null; this.aloneAt = 0;
        this.finishedAt = 0; this.until = 0; this.counted = false; this.reason = ''; this.newBest = false; this.nameText = null;
        this.boxes = {}; this.boxKey = ''; this.boxN = 0; this.done = new Set(); this.pool = null;
        this.wipeTurn();
    }
    /** everything of a turn forgotten, the drawing too */
    wipeTurn() {
        this.word = ''; this.level = 'easy'; this.choices = []; this.board = null; this.pic = ''; this.ack = 0; this.inked = false;
        this.turnAt = 0; this.turnEndsAt = null; this.chooseEndsAt = null; this.nextAt = null; this.nudged = false;
        this.places = []; this.shown = []; this.order = []; this.gains = new Map(); this.reporters = new Set(); this.why = ''; this.log = []; this.sparks = [];
        this.inkLeft = INK_PER_S; this.inkAt = 0;
    }

    // ------------------------------------------------------------------------------------------ who plays ----
    byId(id) { return this.players.find((p) => p.id === id) ?? null; }
    drawing() { return this.byId(this.drawer); }
    guessers() { return this.players.filter((p) => p.id !== this.drawer); }
    here() { return this.players.filter((p) => !p.goneAt); }
    /** a word only for one phone: shown on it, never in the public part of the status */
    tell(p, text) { p.noteN++; p.note = text; }

    newPlayer(client, d) {
        let name = cleanName(d.name, '');
        if (!name || isBad(name)) name = 'Player ' + (this.joins + 1);
        let n = name, k = 2;
        while (this.players.some((p) => p.name === n)) n = `${name.slice(0, 13)} ${k++}`;
        // someone who joins during the game draws after the others in this round
        const drawn = this.phase === 'lobby' || !this.players.length ? 0 : Math.min(...this.players.map((p) => p.drawn));
        this.usesBy._ = (this.usesBy._ ?? 0) + 1;
        return { id: client, key: d.secret, name: n, col: this.joins++, score: 0, drawn, goneAt: 0, note: '', noteN: 0, guessAt: 0 };
    }

    handle(client, d, now) {
        if (!d || typeof d !== 'object' || typeof client !== 'string') return '';
        const on = ['lobby', 'choose', 'draw', 'reveal'].includes(this.phase), p = this.byId(client);
        if (d.type === 'new' || d.type === 'join') {
            if (p && on) { if (d.secret === p.key) p.goneAt = 0; return ''; }
            if (typeof d.secret !== 'string' || !KEY_RE.test(d.secret)) return 'Reload the page and try again.';
            if (!on) {
                if (d.type === 'join') return 'There is no game now: start one!';
                this.reset();
                this.id++; this.gid = randomBytes(6).toString('hex'); this.phase = 'lobby'; this.t0 = now; this.closed = '';
                this.lobbyEndsAt = now + this.s.lobbySecs * 1000;
                this.players.push(this.newPlayer(client, d));
                return '';
            }
            if (d.type === 'new') return 'A game is on: tap Join the game.';
            if (this.kicked.has(client)) return 'The host took you out of this game.';
            if (this.players.length >= this.s.maxPlayers) return 'The game is full.';
            this.players.push(this.newPlayer(client, d));
            if (this.phase === 'lobby' && this.players.length >= this.s.maxPlayers) this.begin(now);
            return '';
        }
        if (!p || !on || d.k !== p.key) return '';   // a spectator, or a phone that says it is another
        p.goneAt = 0;
        if (d.type === 'start') {
            if (this.phase !== 'lobby') return '';
            if (this.players.length < 2) this.tell(p, 'Wait for a friend: it takes 2 to play.'); else this.begin(now);
        } else if (d.type === 'quit') this.leave(p, now);
        else if (d.t !== this.turn) return '';   // of another turn: too late
        else if (d.type === 'pick') { if (this.phase === 'choose' && client === this.drawer && [0, 1, 2].includes(d.i) && this.choices[d.i]) this.choose(d.i, now); }
        else if (d.type === 'ink' || d.type === 'undo' || d.type === 'clear') this.ink(p, d, now);
        else if (d.type === 'guess') this.guess(p, d.g, now);
        else if (d.type === 'report') this.report(p, now);
        return '';
    }

    /** the player tells who comes and goes (player.mjs) */
    presence(client, state, now) {
        const p = this.byId(client);
        if (!p) return;
        if (state === 'here') p.goneAt = 0;
        else if (this.phase === 'lobby') this.leave(p, now);
        else if (!p.goneAt) p.goneAt = now;
    }

    leave(p, now) {
        this.players = this.players.filter((x) => x !== p);
        this.reporters.delete(p.id);
        if (this.phase === 'lobby') { if (!this.players.length) this.reset(); return; }
        if (!['choose', 'draw', 'reveal'].includes(this.phase)) return;
        if (this.players.length < 2) return this.finish(now, `${p.name} left: it takes 2 to play.`);
        if (this.phase !== 'reveal' && p.id === this.drawer) this.endTurn('left', now, p.name);
    }

    /** what the host did on the settings page (the private "host" document): each op once, only for this game and turn */
    hostOps(doc, now) {
        const ops = doc && Array.isArray(doc.ops) ? doc.ops.slice(-30) : [];
        for (const o of ops) {
            if (!o || typeof o !== 'object' || typeof o.id !== 'string' || !this.gid || o.gid !== this.gid || this.done.has(o.id)) continue;
            this.done.add(o.id);
            const turnOn = ['choose', 'draw'].includes(this.phase) && o.turn === this.turn;
            if (o.op === 'stop' && this.phase !== 'finished') this.finish(now, 'The host stopped the game.', true);
            else if (o.op === 'skip' && turnOn) { this.cancelPoints(); this.wipeInk(); this.endTurn('host', now); }
            else if (o.op === 'clear' && this.board && o.turn === this.turn) {
                this.wipeInk();
                const p = this.drawing();
                if (p && this.phase === 'draw') this.tell(p, 'The host cleared the drawing.');
            } else if (o.op === 'kick') {
                const p = this.byId(o.player);
                if (!p || this.phase === 'finished') continue;
                this.kicked.add(p.id);
                if (p.id === this.drawer) this.wipeInk();
                this.leave(p, now);
            }
        }
    }

    // ------------------------------------------------------------------------------------------- the turns ----
    begin(now) {
        if (this.phase !== 'lobby' || this.players.length < 2) return;
        const own = ownWords(this.s.ownWords), ownN = LEVELS.reduce((n, l) => n + own[l].length, 0);
        this.pool = {};
        for (const l of LEVELS) this.pool[l] = this.s.onlyOwn && ownN >= 3 ? own[l] : [...own[l], ...LOOK.words[l]];
        this.lobbyEndsAt = null;
        this.nextTurn(now);
    }

    /** three words not drawn lately, no two alike, none with a player's name in it: [{ w, level }] */
    threeWords() {
        const d = this.s.difficulty, want = d === 'mix' ? LEVELS : [d, d, d], out = [];
        const names = this.players.map((p) => norm(p.name)).filter((n) => n.length >= 2);
        const all = LEVELS.flatMap((level) => this.pool[level].map((w) => ({ w, level })));
        const free = (x) => !out.some((o) => norm(o.w) === norm(x.w));
        const fresh = (x) => free(x) && !this.used.includes(norm(x.w)) && !names.some((n) => n.includes(norm(x.w)) || norm(x.w).includes(n));
        for (const level of want) {
            let l = all.filter((x) => x.level === level && fresh(x));
            for (const more of [() => all.filter(fresh), () => all.filter(free)]) if (!l.length) l = more();
            if (l.length) out.push(l[this.rand(l.length)]);
        }
        return out.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level));
    }

    nextTurn(now) {
        this.wipeTurn();
        const can = this.here().filter((p) => p.drawn < this.s.rounds);
        if (!can.length) return this.finish(now, '');
        const p = can.reduce((a, b) => (b.drawn < a.drawn || (b.drawn === a.drawn && b.col < a.col) ? b : a));
        p.drawn++;
        this.drawer = p.id; this.turn++;
        for (const x of this.players) x.note = '';
        this.choices = this.threeWords();
        this.phase = 'choose'; this.turnAt = now; this.chooseEndsAt = now + CHOOSE_MS;
    }

    choose(i, now) {
        const c = this.choices[i];
        this.word = c.w; this.level = c.level; this.choices = [];
        this.used.push(norm(c.w)); if (this.used.length > 60) this.used.shift();
        const L = layInk(this.w, this.h);
        this.board = new Board(L.gw, L.gh); this.pic = packInk(this.board.cells);
        this.places = this.s.hints ? hintPlaces(this.word, this.rand) : [];
        this.phase = 'draw'; this.chooseEndsAt = null; this.turnAt = now; this.turnEndsAt = now + this.s.turnSecs * 1000;
    }

    wipeInk() { if (this.board) { this.board = new Board(this.board.w, this.board.h); this.pic = packInk(this.board.cells); } }

    /** something the drawer did: a batch of a stroke, an undo or a clear, each with its number q (the phone sends one again when it got lost) */
    ink(p, d, now) {
        if (this.phase !== 'draw' || p.id !== this.drawer || !this.board) return;
        this.inkLeft = Math.min(INK_PER_S * 2, this.inkLeft + (now - this.inkAt) / 1000 * INK_PER_S); this.inkAt = now;
        if (this.inkLeft < 1) return;
        this.inkLeft--;
        if (!Number.isInteger(d.q) || d.q <= this.ack || d.q > this.ack + 1000) return;
        const b = this.board;
        if (d.type === 'ink') {
            if (!Number.isInteger(d.id) || !Number.isInteger(d.c) || d.c < 0 || d.c > coloursOf(this.s).length || ![0, 1, 2].includes(d.b) || !goodPoints(d.p, b.w, b.h)) return;
            b.ink(d.id, d.c, d.b, d.p);
            if (d.c > 0) this.inked = true;
        } else if (d.type === 'undo') b.undo(); else b.clear();
        this.ack = d.q; this.pic = packInk(b.cells);
    }

    guess(p, text, now) {
        if (this.phase !== 'draw') return;
        if (p.id === this.drawer) return this.tell(p, 'You are drawing: no guessing (or telling)!');
        if (this.order.includes(p.id)) return this.tell(p, 'You already have it. Keep it secret!');
        const g = typeof text === 'string' && text.length <= 200 ? [...text.replace(/[^\p{L}\p{M}\p{N} '’-]/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, 30).join('') : '';
        if (!norm(g)) return;
        if (now - p.guessAt < GUESS_GAP) return this.tell(p, 'Not so fast: one guess at a time.');
        p.guessAt = now;
        const v = judge(g, this.word);
        if (v === 'yes') {
            const pts = guessPoints(this.order.length, this.level), a = drawPoints(this.order.length, this.level), artist = this.drawing();
            this.order.push(p.id); p.score += pts; this.gains.set(p.id, pts);
            if (artist) { artist.score += a; this.gains.set(artist.id, (this.gains.get(artist.id) ?? 0) + a); }
            this.tell(p, `You got it! +${pts}`);
            this.addLog({ n: p.name, ok: 1 });
            this.sparks.push({ at: now, col: p.col });
            return this.checkAll(now);
        }
        this.tell(p, { close: `So close! "${g}" is one letter off.`, part: `Part of "${g}" is right!`, inside: 'You are warm: write only the word.', no: `"${g}" is not it.` }[v]);
        // the others see it only when it is clean and says nothing about the word
        if (v === 'no' && this.s.showWrong && !isBad(g) && !pieceOf(g, this.word)) this.addLog({ n: p.name, t: g });
    }
    addLog(o) { this.log.push(o); if (this.log.length > 6) this.log.shift(); }
    /** everyone (who is here) has it: the turn is over */
    checkAll(now) {
        const g = this.guessers().filter((p) => !p.goneAt || this.order.includes(p.id));
        if (this.phase === 'draw' && g.length && g.every((p) => this.order.includes(p.id))) this.endTurn('all', now);
    }

    /** how many reports wipe the drawing: 2, or half the players when that is more (never more than there are guessers) */
    needReports() { return Math.max(1, Math.min(this.guessers().length, Math.max(2, Math.ceil(this.players.length / 2)))); }
    report(p, now) {
        if (!this.s.reports || this.phase !== 'draw' || p.id === this.drawer || !this.inked || this.reporters.has(p.id)) return;
        this.reporters.add(p.id);
        this.tell(p, 'Reported. Thank you.');
        this.checkReports(now);
    }
    checkReports(now) {
        if (this.phase !== 'draw' || !this.reporters.size || this.reporters.size < this.needReports()) return;
        this.cancelPoints(); this.wipeInk(); this.endTurn('report', now);
    }
    /** a turn that was stopped counts for nobody */
    cancelPoints() { for (const [id, n] of this.gains) { const p = this.byId(id); if (p) p.score -= n; } this.gains.clear(); }

    endTurn(why, now, name) {
        const p = this.drawing(), n = this.order.length;
        this.phase = 'reveal'; this.why = why; this.nextAt = now + REVEAL_MS; this.turnEndsAt = this.chooseEndsAt = null; this.choices = [];
        name ??= p?.name ?? 'The drawer';
        this.reason = { all: 'Everyone got it!', time: n ? `Time is up: ${n} got it.` : 'Time is up: nobody got it.', left: `${name} left: next turn!`,
            away: `${name} is away: next turn!`, nothing: `${name} drew nothing: next turn!`, report: 'The drawing was taken off: next turn!', host: 'The host skipped this turn.' }[why];
    }

    step(now) {
        if (this.phase === 'idle') { if (this.closed && now > this.closedUntil) this.closed = ''; return; }
        if (this.phase === 'lobby') {
            if (now < this.lobbyEndsAt) return;
            if (this.players.length >= 2) return this.begin(now);
            this.reset(); this.closed = 'Nobody else joined. Call your friends and try again!'; this.closedUntil = now + 10000;
            return;
        }
        if (this.phase === 'finished') { if (now >= this.until) this.reset(); return; }
        for (const p of [...this.players]) if (p.goneAt && now - p.goneAt > OUT_MS) { this.leave(p, now); if (this.phase === 'finished') return; }
        if (this.here().length >= 2) this.aloneAt = 0;
        else if (!this.aloneAt) this.aloneAt = now;
        else if (now - this.aloneAt > ALONE_MS) return this.finish(now, 'The others are away.');
        const p = this.drawing();
        if ((this.phase === 'choose' || this.phase === 'draw') && p?.goneAt && now - p.goneAt > GONE_MS) return this.endTurn('away', now);
        if (this.phase === 'choose') { if (now >= this.chooseEndsAt) this.choose(0, now); return; }
        if (this.phase === 'reveal') { if (now >= this.nextAt) this.nextTurn(now); return; }
        if (now >= this.turnEndsAt) return this.endTurn('time', now);
        this.checkAll(now); this.checkReports(now);   // someone who left may have been the one waited for
        if (this.phase !== 'draw') return;
        if (!this.inked) {
            if (now - this.turnAt >= NOTHING_MS) return this.endTurn('nothing', now);
            if (!this.nudged && now - this.turnAt >= NUDGE_MS && p) { this.nudged = true; this.tell(p, 'Draw something! Your turn is skipped soon.'); }
        }
        const k = (now - this.turnAt) / (this.turnEndsAt - this.turnAt);
        this.shown = this.places.filter((_, i) => k >= 0.4 + 0.2 * i);
        this.sparks = this.sparks.filter((s) => now - s.at < SPARK_MS);
    }

    finish(now, reason, stopped = false) {
        const top = Math.max(0, ...this.players.map((p) => p.score));
        this.wipeTurn();
        this.phase = 'finished'; this.reason = reason; this.counted = !stopped && top > 0; this.finishedAt = now; this.t0 = now;
        this.until = now + (this.counted ? this.s.partySecs + 6 : 8) * 1000;
        if (this.bestDay !== day(now)) { this.best = []; this.bestDay = day(now); }
        if (!this.counted) return;
        this.newBest = top > (this.best[0]?.score ?? 0) && this.best.length > 0;
        for (const p of this.players) if (p.score > 0) this.best.push({ name: p.name, score: p.score });
        this.best = this.best.sort((a, b) => b.score - a.score).slice(0, 5);
    }
    winners() { const top = Math.max(0, ...this.players.map((p) => p.score)); return this.counted ? this.players.filter((p) => p.score === top) : []; }
    ranking() { return [...this.players].sort((a, b) => b.score - a.score || a.col - b.col); }

    // ------------------------------------------------------------------------------ the end, words, status ----
    /** the lights stay for the party, fade in its last second, then go back to the show (the phones keep the result 6 s more) */
    lights(now) {
        if (this.phase !== 'finished') return 1;
        return this.counted ? Math.max(0, Math.min(1, (this.finishedAt + this.s.partySecs * 1000 - now) / 1000)) : 0;
    }
    colOf(p) { const c = coloursOf(this.s); return c[p.col % c.length]; }
    outcome() {
        const w = this.winners();
        return w.length ? { kind: 'win', vars: { winner: w.map((p) => p.name).join(' & '), colour: w.length === 1 ? colourName(this.colOf(w[0])) : '', score: w[0].score } } : null;
    }
    statResult() {
        return this.counted ? { players: this.players.map((p) => ({ name: p.name, score: p.score })), winner: this.winners().map((p) => p.name).join(' & '), cpuWon: false } : null;
    }
    saveState() { return { best: this.best, day: this.bestDay }; }
    restore(st) {
        if (!st || !Array.isArray(st.best) || typeof st.day !== 'string') return;
        this.best = st.best.filter((b) => b && typeof b.name === 'string' && Number.isFinite(b.score)).slice(0, 5).map((b) => ({ name: cleanName(b.name, 'Player'), score: b.score }));
        this.bestDay = st.day;
    }

    message() {
        const p = this.drawing()?.name ?? 'The drawer';
        if (this.phase === 'idle') return this.closed || LOOK.invite;
        if (this.phase === 'lobby') return this.players.length < 2 ? `${this.players[0]?.name ?? 'Someone'} is waiting for friends. Join!` : `${this.players.length} players are in. Join!`;
        if (this.phase === 'choose') return `${p} is choosing a word…`;
        if (this.phase === 'draw') return `${p} is drawing. What is it?`;
        if (this.phase === 'reveal') return this.reason;
        const w = this.winners();
        return w.length ? `${w.map((x) => x.name).join(' & ')} win${w.length > 1 ? '' : 's'} with ${w[0].score} points!${this.newBest ? ' Best of the day! 🏆' : ''}` : this.reason || 'The game is over.';
    }

    /**
     * What only each phone may read, sealed for it: { i, m } its last note, the drawer's c (choices: [word, level, first
     * points]) or w (the word), w too for a player who has it. All the texts are the same length, and each change
     * is sealed with a salt never used before.
     */
    sealed() {
        const plainBoxes = this.players.map((p) => {
            const o = { i: p.noteN, m: p.note };
            if (this.phase === 'choose' && p.id === this.drawer) o.c = this.choices.map((c) => [c.w, c.level, guessPoints(0, c.level)]);
            if (this.phase === 'draw' && (p.id === this.drawer || this.order.includes(p.id))) o.w = this.word;
            if (this.reporters.has(p.id)) o.r = 1;
            return o;
        });
        const key = JSON.stringify([this.gid, this.phase, this.players.map((p) => p.id), plainBoxes]);
        if (key !== this.boxKey) {
            this.boxKey = key;
            const salt = this.gid + '.' + (++this.boxN), size = this.phase === 'choose' ? 320 : 160;
            this.boxes = { salt, box: this.players.map((p, i) => sealBox(plainBoxes[i], p.key, salt, size)) };
        }
        return this.boxes;
    }

    status() {
        const ph = this.phase, on = ph === 'draw' || ph === 'reveal', s = this.s, p = this.drawing();
        return {
            game: this.id, gid: this.gid, title: LOOK.title, emoji: LOOK.emoji, max: s.maxPlayers, rounds: s.rounds, turnSecs: s.turnSecs,
            players: this.players.map((x) => ({ id: x.id, name: x.name, score: x.score, col: this.colOf(x), got: this.order.includes(x.id), away: !!x.goneAt })),
            turn: this.turn, drawer: ph === 'choose' || on ? this.players.indexOf(p) : -1, round: p?.drawn ?? 0,
            lobbyEndsAt: this.lobbyEndsAt, chooseEndsAt: this.chooseEndsAt, turnEndsAt: this.turnEndsAt, nextAt: this.nextAt,
            hint: ph === 'draw' ? mask(this.word, this.shown) : [], level: on && this.word ? this.level : '',
            word: ph === 'reveal' ? this.word : '', why: this.why, gains: ph === 'reveal' ? this.players.map((x) => this.gains.get(x.id) ?? 0) : [],
            grid: on && this.board ? { w: this.board.w, h: this.board.h } : null, pic: on ? this.pic : '', ack: this.ack, inked: this.inked,
            cols: coloursOf(s), log: this.log, reports: s.reports ? { n: this.reporters.size, need: ph === 'draw' ? this.needReports() : 0 } : null, shake: s.shake,
            best: this.best, winners: ph === 'finished' ? this.winners().map((x) => x.id) : [], ...(this.players.length ? this.sealed() : { salt: '', box: [] }),
        };
    }

    // ---------------------------------------------------------------------------------------- the lights ----
    render(out, w, h, now) {
        const set = painter(out, w, h), t = (now - this.t0) / 1000;
        if (this.phase === 'idle') return;
        if (this.phase === 'finished') return this.renderParty(set, w, h, now);
        if (this.phase === 'lobby') return this.renderLobby(set, w, h, t, now);
        if (this.phase === 'choose' || !this.board) return this.renderChoose(set, w, h, t);
        const L = layInk(w, h), b = this.board, cols = coloursOf(this.s).map(hexRgb), W = L.gw * L.k, H = L.gh * L.k;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const c = b.cells[Math.floor(y * b.h / H) * b.w + Math.floor(x * b.w / W)];
            if (c) set(L.ox + x, L.oy + y, cols[c - 1] ?? [255, 255, 255]);
        }
        if (this.phase === 'reveal') return this.renderWord(set, w, h, t);
        if (!this.inked) border(set, w, h - L.bar, () => hexRgb(LOOK.glow), 0.35 + 0.25 * Math.sin(t * 3));   // nothing drawn yet: not dark
        if (L.bar) {
            const k = Math.max(0, (this.turnEndsAt - now) / (this.turnEndsAt - this.turnAt)), n = Math.ceil(w * k), col = k > 0.5 ? [30, 200, 60] : k > 0.2 ? [255, 180, 0] : [255, 40, 30];
            for (let y = h - L.bar; y < h; y++) for (let x = 0; x < w; x++) set(x, y, x < n ? col : [16, 16, 16], 0.8);
        }
        for (const s of this.sparks) {   // someone got it: a sparkle round the edge, in white and their colour
            const a = 1 - (now - s.at) / SPARK_MS, c = cols[s.col % cols.length];
            if (a > 0 && a <= 1) border(set, w, h, (i) => ((i + Math.floor(now / 90)) % 3 ? null : (i + Math.floor(now / 90)) % 2 ? c : [255, 255, 255]), a);
        }
    }

    /** the soft glow behind everything that waits (never dark) */
    glow(set, w, h, t, k = 1) {
        const g = hexRgb(LOOK.glow);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) set(x, y, g, k * (0.18 + 0.05 * Math.sin(x * 0.21 + t * 0.7) + 0.05 * Math.sin(y * 0.33 - t * 0.5 + x * 0.08)));
    }
    /** a pencil that slowly draws one picture of the theme after another, in a box of the matrix */
    pencil(set, bx, by, bw, bh, t) {
        const DRAW_S = 14, HOLD_S = 4, FADE_S = 1.5, all = DRAW_S + HOLD_S + FADE_S, side = Math.min(bw, bh) - 1;
        const pic = LOOK.pictures[Math.floor(t / all) % LOOK.pictures.length], at = t % all, k = 0.62 * Math.min(1, (all - at) / FADE_S);
        const X = (v) => Math.round(bx + (bw - 1 - side) / 2 + v / 100 * side), Y = (v) => Math.round(by + (bh - 1 - side) / 2 + v / 100 * side);
        const len = (p) => { let s = 0; for (let i = 2; i < p.length; i += 2) s += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return s + 4; };
        let left = pic.reduce((s, [, p]) => s + len(p), 0) * Math.min(1, 0.002 + at / DRAW_S), tip = null;
        const thick = Math.max(1, Math.round(side / 48));
        for (const [c, p] of pic) {
            if (left <= 0) break;
            const col = hexRgb(hex6(c) ?? 'ffffff'), full = len(p);
            tip = [p[0], p[1]];
            for (let i = 2, l = left; i < p.length && l > 0; i += 2) {
                const d = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]), f = Math.min(1, d ? l / d : 1);
                tip = [p[i - 2] + (p[i] - p[i - 2]) * f, p[i - 1] + (p[i + 1] - p[i - 1]) * f];
                line(X(p[i - 2]), Y(p[i - 1]), X(tip[0]), Y(tip[1]), (x, y) => { for (let a = 0; a < thick; a++) for (let b = 0; b < thick; b++) set(x + a, y + b, col, k); });
                l -= d;
            }
            left -= full;
        }
        if (tip && at < DRAW_S) {   // the pencil: a bright point and a short body
            const x = X(tip[0]), y = Y(tip[1]), n = Math.max(2, Math.round(side / 8));
            for (let i = n; i > 0; i--) for (let a = 0; a < thick; a++) set(x + i + a, y - i, i > n - 1 ? [255, 90, 120] : [255, 190, 60], 0.7);
            for (let a = 0; a < thick; a++) set(x + a, y, [255, 255, 255], 0.9);
        }
    }
    renderLobby(set, w, h, t, now) {
        this.glow(set, w, h, t);
        const n = this.s.maxPlayers, left = String(Math.max(0, Math.ceil((this.lobbyEndsAt - now) / 1000))), ph = h >= 12 ? h - 2 : h;
        const dots = (x0, ww, y) => {   // a light for each player in, a faint one for each free place
            const step = Math.max(2, Math.min(4, Math.floor(ww / n))), x = x0 + ((ww - (step * n - 1)) >> 1);
            for (let i = 0; i < n; i++) set(x + i * step, y, this.players[i] ? hexRgb(this.colOf(this.players[i])) : [90, 90, 90], this.players[i] ? 1 : 0.35 + 0.2 * Math.sin(t * 3 + i));
        };
        const tw = Math.max(...LOOK.lights.map((x) => textWidth(x)), 1);
        if (w >= h * 1.8 && w - h >= tw + 2 && h >= 14) {   // room beside the picture: the title and the seconds left
            this.pencil(set, 0, 0, h, ph, t);
            const x0 = h, ww = w - h, sc = Math.max(1, Math.min(Math.floor((ww - 2) / tw), Math.floor((h - 9) / 13))), cols = [LOOK.cols[3 % LOOK.cols.length], LOOK.cols[4 % LOOK.cols.length]];
            LOOK.lights.forEach((x, i) => drawText(set, x, x0 + ((ww - textWidth(x, sc)) >> 1), 1 + i * 6 * sc, hexRgb(cols[i]), sc, 0.9));
            if (h >= 12 * sc + 9) drawText(set, left, x0 + ((ww - textWidth(left)) >> 1), h - 8, [255, 255, 255], 1, 0.8);
            dots(x0, ww, h - 1);
        } else { this.pencil(set, 0, 0, w, ph, t); if (h >= 12) dots(0, w, h - 1); }
    }
    renderChoose(set, w, h, t) {
        this.glow(set, w, h, t);
        const p = this.drawing();
        if (!p) return;
        const max = Math.max(1, Math.floor((w + 1) / 4)), name = (plain(p.name).toUpperCase().trim() || 'PLAYER').slice(0, max), two = h >= 12;
        const sc = Math.max(1, Math.min(Math.floor(w / Math.max(textWidth(name), textWidth(LOOK.draws))), Math.floor((h - 1) / (two ? 12 : 6))));
        const y = Math.max(0, (h - (two ? 11 : 5) * sc) >> 1), k = 0.8 + 0.2 * Math.sin(t * 4);
        drawText(set, name, (w - textWidth(name, sc)) >> 1, y, hexRgb(this.colOf(p)), sc);
        if (two && textWidth(LOOK.draws, sc) <= w) drawText(set, LOOK.draws, (w - textWidth(LOOK.draws, sc)) >> 1, y + 6 * sc, [255, 255, 255], sc, k);
    }
    /** the turn is over: the word across the drawing, when it fits */
    renderWord(set, w, h, t) {
        const word = plain(this.word).toUpperCase().trim();
        if (this.why === 'report' || !word) { this.glow(set, w, h, t); return; }
        const two = word.split(/ (?=[^ ]*$)/), lines = textWidth(word) <= w - 2 ? [word] : two.length > 1 && h >= 13 && two.every((x) => textWidth(x) <= w - 2) ? two : null;
        if (!lines) { border(set, w, h, () => hexRgb(LOOK.glow), 0.6); return; }
        const tw = Math.max(...lines.map((x) => textWidth(x))), sc = Math.max(1, Math.min(Math.floor((w - 2) / tw), Math.floor(h / 2 / (lines.length * 6)))), H = lines.length * 6 * sc + 1, y0 = h - H;
        for (let y = y0; y < h; y++) for (let x = 0; x < w; x++) set(x, y, hexRgb(LOOK.glow), 0.25);
        lines.forEach((x, i) => drawText(set, x, (w - textWidth(x, sc)) >> 1, y0 + 1 + i * 6 * sc, [255, 255, 255], sc));
    }
    /** the party: confetti, three steps in the colours of the first three, the winner's name */
    renderParty(set, w, h, now) {
        const t = (now - this.finishedAt) / 1000, cols = coloursOf(this.s).map(hexRgb);
        this.glow(set, w, h, t);
        for (let i = 0; i < Math.max(6, w * h / 24); i++) {
            const x = Math.floor((Math.sin(i * 91.7) * 0.5 + 0.5) * w), y = Math.floor(((Math.sin(i * 37.3) * 0.5 + 0.5) * h + t * (3 + (i % 5))) % h);
            set(x, y, cols[i % cols.length], 0.5 + 0.4 * Math.sin(t * 6 + i));
        }
        const r = this.ranking().filter((p) => p.score > 0).slice(0, 3), sw = Math.max(3, Math.floor(w / 6)), x0 = (w - sw * 3) >> 1, th = h >= 24 ? 16 : 8, room = h - (h >= 16 ? th : 0);
        [[1, 0, 0.6], [0, 1, 0.85], [2, 2, 0.4]].forEach(([k, at, tall]) => {
            const p = r[k];
            if (!p) return;
            const c = hexRgb(this.colOf(p)), ph = Math.max(2, Math.round(room * tall * Math.min(1, t / 1.2)));
            for (let y = 0; y < ph; y++) for (let x = 0; x < sw - 1; x++) set(x0 + at * sw + x, h - 1 - y, c, y === ph - 1 ? 1 : 0.55);
            if (sw >= 6 && ph >= 7) drawText(set, String(k + 1), x0 + at * sw + ((sw - 4) >> 1), h - ph + 1, [255, 255, 255]);
        });
        if (h < 16) return;
        const names = this.winners().map((p) => plain(p.name).toUpperCase().trim()).filter(Boolean).join(' & ') || 'WINNER', key = names + w + h;
        if (!this.nameText || this.nameText.key !== key) this.nameText = { key, anim: new Text(w, th, names + '!', [255, 210, 60]) };
        const a = this.nameText.anim, f = a.frame(t % a.seconds());
        for (let y = 0; y < a.h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 3; if (f[i] || f[i + 1] || f[i + 2]) set(x, y, [f[i], f[i + 1], f[i + 2]]); }
    }
}

// ---- small drawing helpers ----
function border(set, w, h, col, k) {
    const put = (x, y, i) => { const c = col(i); if (c) set(x, y, c, k); };
    let i = 0;
    for (let x = 0; x < w; x++) put(x, 0, i++);
    for (let y = 1; y < h; y++) put(w - 1, y, i++);
    for (let x = w - 2; x >= 0; x--) put(x, h - 1, i++);
    for (let y = h - 2; y > 0; y--) put(0, y, i++);
}
function line(x0, y0, x1, y1, put) {
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let e = dx + dy;
    for (;;) {
        put(x0, y0);
        if (x0 === x1 && y0 === y1) return;
        const e2 = 2 * e;
        if (e2 >= dy) { e += dy; x0 += sx; }
        if (e2 <= dx) { e += dx; y0 += sy; }
    }
}

// ---- the 3 x 5 font of the ShowPlay games: 5 rows of 3 bits (4 left, 2 middle, 1 right)
const F3 = {
    0: '75557', 1: '26227', 2: '71747', 3: '71317', 4: '55711', 5: '74717', 6: '74757', 7: '71122', 8: '75757', 9: '75717',
    A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227', J: '11152',
    K: '55655', L: '44447', M: '57755', N: '65555', O: '25552', P: '65644', Q: '25563', R: '65655', S: '34216', T: '72222',
    U: '55557', V: '55552', W: '55775', X: '55255', Y: '55222', Z: '71247', ' ': '00000', '!': '22202', '-': '00700', '.': '00002', "'": '22000', '&': '25253',
};
export function textWidth(text, scale = 1) { const s = String(text); return s.length ? (s.length * 4 - 1) * scale : 0; }
function drawText(set, text, x, y, col, scale = 1, k = 1) {
    [...String(text)].forEach((ch, n) => {
        const g = F3[ch] ?? F3[' '];
        for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if (+g[r] & (4 >> c))
            for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) set(x + (n * 4 + c) * scale + dx, y + r * scale + dy, col, k);
    });
}
