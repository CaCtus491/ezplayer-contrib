// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Slide the Picture: a sliding-tile puzzle on a matrix of the show. A picture (drawn in pictures.mjs) is cut into
 * 3 x 3, 4 x 4 or 5 x 5 tiles, the bottom right one is taken out, and the rest are shuffled by legal moves from the
 * solved picture (puzzle.mjs: always solvable, never already solved, a least distance from solved). A visitor slides a
 * tile next to the gap into it, from the phone: a tap on the phone's own board (a tile in line with the gap slides the
 * row up to it), a swipe, 📱 tilting the phone, or 🧍 a step with the body sensor (sensor.mjs). When the picture is
 * whole, the missing tile drops in, the picture shines, the lights celebrate, and the time and the moves are shown;
 * the best of the night and the record (kept across nights) are kept for each size.
 *
 * Ways to play (the phone's `new` has `mode`):
 *   solo   one phone plays; other phones get in the waiting line, and a turn has a time limit
 *   race   2 to 4 phones, the same shuffle, each on its own part of the matrix (side by side, one over the other or
 *          a 2 x 2 grid, whichever gives the biggest boards); first to finish wins. When the matrix is too small for
 *          that many boards, they take turns on the whole matrix with the same shuffle instead: the fastest wins.
 *   team   up to 4 phones on one board, all moving any tile, each phone waiting a short moment (a setting) after its
 *          own move, so nobody plays alone and taps from two phones do not trip over each other; every phone sees the
 *          board as it is, and a tile somebody else just moved is refused if it is no longer next to the gap.
 *          (The other way, each phone owning a row or a colour of tiles, stalls whenever the tile that must move is
 *          somebody else's: one shared board with a cooldown is easier to understand and keeps everybody busy.)
 * Help: a limited number of hints (the computer's next best move: puzzle.mjs) and peeks (the finished picture for 3 s)
 * a game, numbers on the tiles (a setting for the lights; on the phone always a switch), thin borders between tiles.
 */

import { cleanEnd, colourName } from './ending.mjs';
import { onScreen, bigGlyph } from './lights.mjs';
import { cleanName, num, hex, hexRgb } from './player.mjs';
import { sensor, SENSOR_DEFAULTS, cleanSensor, StepTurns } from './sensor.mjs';
import { THEME } from './theme.mjs';
import { SIZES, MIXES, shuffle, isSolved, inPlace, neighbours, tileForDir, History, hintMove, planKey } from './puzzle.mjs';
import { LIBRARY, picSet, picName, paintPicture } from './pictures.mjs';

export const minSize = { w: 12, h: 9 };
const MIN_TILE = 3;            // a tile is at least 3 x 3 pixels: smaller boards are not offered
const MAX_ASPECT = 2;          // a board is at most twice as wide as high (or high as wide)
const MAX_PLAYERS = 4;
const READY_MS = 2600;         // the picture whole, the missing tile going, the tiles flying to their places
const SLIDE_MS = 140;          // a tile sliding
const DROP_MS = 700, SHINE_MS = 1100;   // solved: the missing tile drops in, then a shine goes over the picture
const BETWEEN_MS = 3500;       // taking turns: the solved picture of one player before the next one's turn
const HINT_MS = 3000, PEEK_MS = 3000;
const AWAY_MS = 90000;         // a player who has not moved for this long is taken out of the game
const LINE_MAX = 12, LINE_AWAY_MS = 20000;
const MODES = ['solo', 'race', 'team'];
const DIRS = ['up', 'down', 'left', 'right'];
const CTLS = ['tap', 'motion', 'body'];
const NO_SENSOR = 'The body sensor is not answering: play with a tap or the phone.';
const WHITE = [255, 255, 255];
const tcol = (v, d) => (typeof v === 'string' && /^[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d);
const COLS = Array.isArray(THEME.cols) && THEME.cols.length >= 4 && THEME.cols.every((c) => /^[0-9a-f]{6}$/i.test(c)) ? THEME.cols.slice(0, 4) : ['ff3b3b', '39d353', 'ffd23f', '2bb7ff'];
const SPARKS = Array.isArray(THEME.sparkle) && THEME.sparkle.length && THEME.sparkle.every((c) => /^[0-9a-f]{6}$/i.test(c)) ? THEME.sparkle.map(hexRgb) : [[255, 215, 80], [255, 255, 255], [255, 80, 80], [80, 220, 120]];
const SET = picSet(THEME);
const IDLE_WORDS = typeof THEME.idle === 'string' ? THEME.idle : 'Slide the tiles and make the picture whole!';
const DEFAULTS = { ...SENSOR_DEFAULTS, target: '', fps: 30, brightness: 100, size: 'phone', pickWay: 'phone', fixedPicture: SET[0], pictures: SET.slice(),
    mix: 'normal', hints: 3, peeks: 2, numbers: false, borders: true, allowRace: true, allowTeam: true, waitSecs: 30, cooldown: 1,
    useLine: true, turnMinutes: 5, wayMotion: true, wayBody: true, partySecs: 10,
    colorHint: tcol(THEME.hint, 'ffffff'), colorShine: tcol(THEME.shine, 'ffd23f') };
const ctlOf = (d) => (d && typeof d.control === 'string' && CTLS.includes(d.control) ? d.control : 'tap');
const bodyOf = (d) => (d && d.body === 'walk' ? 'walk' : 'step');

// the local date (not UTC); the night: a night from the evening to after midnight is one (the date 12 hours ago)
const day = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const night = (now) => day(now - 12 * 3600000);
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));
/** a time as m:ss (seconds) */
export const clock = (secs) => { const s = Math.max(0, Math.floor(Number.isFinite(secs) ? secs : 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function cleanGame(raw) {
    const s = { ...DEFAULTS, pictures: DEFAULTS.pictures.slice() };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim();
    s.fps = num(raw.fps, 5, 30, s.fps);
    s.brightness = num(raw.brightness, 10, 100, s.brightness);
    const sz = typeof raw.size === 'number' || typeof raw.size === 'string' ? String(raw.size) : '';
    if (['3', '4', '5', 'phone'].includes(sz)) s.size = sz;
    if (['random', 'turn', 'fixed', 'phone'].includes(raw.pickWay)) s.pickWay = raw.pickWay;
    if (typeof raw.fixedPicture === 'string' && SET.includes(raw.fixedPicture)) s.fixedPicture = raw.fixedPicture;
    if (Array.isArray(raw.pictures)) s.pictures = SET.filter((k) => raw.pictures.includes(k));   // nothing ticked: all of them
    if (typeof raw.mix === 'string' && MIXES.includes(raw.mix)) s.mix = raw.mix;
    s.hints = num(raw.hints, 0, 10, s.hints);
    s.peeks = num(raw.peeks, 0, 5, s.peeks);
    for (const k of ['numbers', 'borders', 'allowRace', 'allowTeam', 'useLine', 'wayMotion', 'wayBody']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    s.waitSecs = num(raw.waitSecs, 10, 120, s.waitSecs);
    s.cooldown = num(raw.cooldown, 0, 5, s.cooldown);
    s.turnMinutes = num(raw.turnMinutes, 1, 15, s.turnMinutes);
    s.partySecs = num(raw.partySecs, 3, 30, s.partySecs);
    for (const k of ['colorHint', 'colorShine']) s[k] = hex(raw[k], s[k]);
    cleanSensor(raw, s);
    return s;
}

export const END_TEXTS = { endWinText: THEME.endWinText ?? '{winner} solved the picture in {score}!', endLoseText: THEME.endLoseText ?? 'Time is up!',
    endRecordText: THEME.endRecordText ?? 'Best of the night: {score}!' };
export function cleanSettings(raw) { return cleanEnd(raw, cleanGame(raw), END_TEXTS); }

/** where boards go on a w x h matrix for k players: { boards: [{x, y, w, h}], spare: [...] } (the biggest boards) */
export function layoutOf(w, h, k) {
    w = Math.max(1, Math.floor(w) || 1); h = Math.max(1, Math.floor(h) || 1); k = Math.max(1, Math.min(MAX_PLAYERS, Math.floor(k) || 1));
    const grids = k === 1 ? [[1, 1]] : k === 2 ? [[2, 1], [1, 2]] : [[k, 1], [1, k], [2, 2]];
    let best = null;
    for (const [cols, rows] of grids) {
        const gap = (cols > 1 && w >= 2 * cols * MIN_TILE + cols) || (rows > 1 && h >= 2 * rows * MIN_TILE + rows) ? 1 : 0;
        const cw = Math.max(1, Math.floor((w - gap * (cols - 1)) / cols)), ch = Math.max(1, Math.floor((h - gap * (rows - 1)) / rows));
        const bw = Math.max(1, Math.min(cw, Math.floor(ch * MAX_ASPECT))), bh = Math.max(1, Math.min(ch, Math.floor(cw * MAX_ASPECT)));
        const cells = [];
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
            const x0 = c * (cw + gap) + Math.floor((w - (cols * cw + (cols - 1) * gap)) / 2), y0 = r * (ch + gap) + Math.floor((h - (rows * ch + (rows - 1) * gap)) / 2);
            cells.push({ x: Math.max(0, Math.min(w - bw, x0 + Math.floor((cw - bw) / 2))), y: Math.max(0, Math.min(h - bh, y0 + Math.floor((ch - bh) / 2))), w: Math.min(bw, w), h: Math.min(bh, h) });
        }
        const score = Math.min(bw, bh) * 10 + Math.max(bw, bh) / 1000;
        if (!best || score > best.score) best = { score, boards: cells.slice(0, k), spare: cells.slice(k) };
    }
    return { boards: best.boards, spare: best.spare };
}
/** the biggest size that fits a board w x h (0: none) */
export const fitN = (b) => Math.min(5, Math.floor(Math.min(b.w, b.h) / MIN_TILE));

// ---- the small letters for the lights (3 x 5) ----
const FONT = {
    '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001111001111', '4': '101101111001001', '5': '111100111001111',
    '6': '111100111101111', '7': '111001010010010', '8': '111101111101111', '9': '111101111001111', ':': '000010000010000', ' ': '000000000000000',
    B: '110101110101110', E: '111100110100111', S: '111100111001111', T: '111010010010010', M: '101111111101101', O: '111101101101111',
    V: '101101101101010', W: '101101111111101', I: '111010010010111', N: '110101101101101', '!': '010010010000010', '.': '000000000000010',
};

export class Game {
    static heartbeat = true;   // a phone waiting in the lobby whose page was closed is taken out (player.mjs)
    static startTypes = ['new'];
    constructor(s) {
        this.s = s; this.id = 0; this.statusMs = 100; this.w = 32; this.h = 16;
        this.best = {}; this.bestNight = ''; this.record = {};
        this.line = []; this.turnIdx = 0; this.lastPic = ''; this.pics = new Map(); this.usesBy = {};
        this.reset();
    }

    size(w, h) { if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) { this.w = Math.floor(w); this.h = Math.floor(h); } }

    reset() {
        this.phase = 'idle'; this.mode = 'solo';
        this.players = []; this.boards = []; this.shuffled = null;
        this.n = 3; this.pic = SET[0];
        this.reason = ''; this.winner = -1; this.turn = -1;
        this.lobbyEndsAt = 0; this.readyAt = 0; this.playAt = 0; this.endsAt = 0; this.overAt = 0; this.until = 0; this.betweenUntil = 0;
        this.newBest = false; this.newRecord = false; this.result = null;
    }

    // ---- settings as the game uses them
    allowed() { const a = Array.isArray(this.s.pictures) ? this.s.pictures.filter((k) => SET.includes(k)) : []; return a.length ? a : SET.slice(); }
    oneBoard() { return layoutOf(Math.max(minSize.w, this.w), Math.max(minSize.h, this.h), 1).boards[0]; }
    /** the sizes a phone may pick (the ones that fit the matrix) */
    sizes() {
        const max = fitN(this.oneBoard());
        const want = this.s.size === 'phone' ? SIZES : [Number(this.s.size)];
        const l = want.filter((n) => n <= max);
        return l.length ? l : [Math.max(3, Math.min(max, want[0]))].filter((n) => n >= 3 && n <= Math.max(3, max));
    }
    pickSize(want) {
        const l = this.sizes();
        if (this.s.size !== 'phone') return l[l.length - 1] ?? 3;
        const n = Number(want);
        return l.includes(n) ? n : (l[0] ?? 3);
    }
    pickPicture(want) {
        const a = this.allowed();
        let k;
        if (this.s.pickWay === 'fixed') k = SET.includes(this.s.fixedPicture) ? this.s.fixedPicture : a[0];
        else if (this.s.pickWay === 'turn') { k = a[this.turnIdx % a.length]; this.turnIdx = (this.turnIdx + 1) % 1e6; }
        else if (this.s.pickWay === 'phone' && typeof want === 'string' && a.includes(want)) k = want;
        else { const pool = a.length > 1 ? a.filter((x) => x !== this.lastPic) : a; k = pool[Math.floor(Math.random() * pool.length)] ?? a[0]; }
        this.lastPic = k;
        return k;
    }
    modeOk(m) { return m === 'solo' || (m === 'race' && this.s.allowRace) || (m === 'team' && this.s.allowTeam); }
    ctlOk(c) { return c === 'tap' || (c === 'motion' && this.s.wayMotion) || (c === 'body' && this.s.wayBody); }
    ways() { return { motion: !!this.s.wayMotion, body: !!this.s.wayBody && sensor.on() }; }

    newPlayer(id, name, ctl, body) {
        const slot = [0, 1, 2, 3].find((k) => !this.players.some((p) => p.slot === k)) ?? 0;
        return { id, name, slot, ctl, body, board: 0, moves: 0, out: false, left: false, done: false, secs: 0, lastMoveAt: 0, coolUntil: 0, steps: new StepTurns() };
    }

    /** a new game for one phone: solo starts, a race or a team waits for friends in the lobby */
    begin(e, now) {
        this.reset();
        this.id += 1;
        this.mode = this.modeOk(e.mode) ? e.mode : 'solo';
        this.n = this.pickSize(e.size);
        this.pic = this.pickPicture(e.pic);
        let ctl = this.ctlOk(e.ctl) ? e.ctl : 'tap';
        if (ctl === 'body' && !sensor.ok()) ctl = 'tap';
        this.players = [this.newPlayer(e.id, e.name, ctl, e.body)];
        if (night(now) !== this.bestNight) { this.best = {}; this.bestNight = night(now); }
        this.usesBy[this.mode] = (this.usesBy[this.mode] ?? 0) + 1;
        if (this.mode !== 'solo') { this.phase = 'lobby'; this.lobbyEndsAt = now + this.s.waitSecs * 1000; return; }
        this.start(now);
    }

    /** the boards are made and the picture shown, then shuffled (phase ready) */
    start(now) {
        const live = this.players.filter((p) => !p.left);
        if (!live.length) { this.reset(); return; }
        this.players = live;
        if (this.players.length === 1) this.mode = 'solo';
        if (this.mode === 'race') {
            const b = layoutOf(Math.max(minSize.w, this.w), Math.max(minSize.h, this.h), this.players.length).boards[0];
            if (fitN(b) < this.n) this.mode = 'turns';   // too small for that many boards: they take turns
        }
        this.shuffled = shuffle(this.n, this.s.mix);
        const count = this.mode === 'race' ? this.players.length : 1;
        this.boards = Array.from({ length: count }, () => this.newBoard());
        this.players.forEach((p, i) => { p.board = this.mode === 'race' ? i : 0; p.moves = 0; p.done = false; p.secs = 0; p.out = false; });
        this.turn = this.mode === 'turns' || this.mode === 'solo' ? 0 : -1;
        this.phase = 'ready'; this.readyAt = now; this.lobbyEndsAt = 0;
    }

    newBoard() {
        const sh = this.shuffled;
        return { tiles: sh.tiles.slice(), moves: 0, history: new History(this.n, sh.path), plan: null, anims: [], hint: null, peekUntil: 0,
            solvedAt: 0, hints: this.s.hints, peeks: this.s.peeks, lastBy: -1, lastAt: 0 };
    }

    go(now) {
        this.phase = 'playing'; this.playAt = now; this.endsAt = now + this.s.turnMinutes * 60000;
        for (const p of this.players) { p.lastMoveAt = now; p.steps = new StepTurns(); }
    }

    lineAdd(client, d, now) {
        if (!this.s.useLine) return 'Someone is playing. Wait for the game to end.';
        const at = this.line.findIndex((e) => e.id === client);
        if (at >= 0) { this.line[at].seen = now; return `You are already in the line: number ${at + 1}.`; }
        if (this.line.length >= LINE_MAX) return 'The line is full. Try again in a moment.';
        this.line.push(this.entry(client, d, now));
        return '';
    }
    entry(client, d, now) {
        let ctl = ctlOf(d);
        if (!this.ctlOk(ctl)) ctl = 'tap';
        return { id: client, name: cleanName(d.name, 'Player'), ctl, body: bodyOf(d), mode: MODES.includes(d.mode) ? d.mode : 'solo',
            size: [3, 4, 5].includes(Number(d.size)) ? Number(d.size) : 0, pic: typeof d.pic === 'string' && Object.hasOwn(LIBRARY, d.pic) ? d.pic : '', seen: now };
    }

    handle(client, d, now) {
        const t = d && typeof d === 'object' && typeof d.type === 'string' ? d.type : '';
        const me = this.players.findIndex((p) => p.id === client);
        const on = ['ready', 'playing', 'solved'].includes(this.phase);
        if (t === 'new') {
            if (me >= 0 && (on || this.phase === 'lobby')) return 'You are already in this game.';
            if (MODES.includes(d.mode) && !this.modeOk(d.mode)) return d.mode === 'race' ? 'Racing is switched off.' : 'Playing as a team is switched off.';
            if (ctlOf(d) === 'body' && this.ctlOk('body') && !sensor.ok()) return NO_SENSOR;
            const first = !this.line.length || this.line[0].id === client;
            if (on || this.phase === 'lobby' || !first) return this.lineAdd(client, d, now);
            this.line = this.line.filter((e) => e.id !== client);
            this.begin(this.entry(client, d, now), now);
            return '';
        }
        if (t === 'still') { const e = this.line.find((x) => x.id === client); if (e) e.seen = now; return ''; }
        if (t === 'leave') { this.line = this.line.filter((e) => e.id !== client); return ''; }
        if (t === 'join') {
            if (this.phase !== 'lobby') return 'There is no game waiting for players.';
            if (me >= 0) return 'You are already in this game. Ask a friend to join from their phone.';
            if (this.players.length >= MAX_PLAYERS) return `The game is full (${MAX_PLAYERS} players).`;
            let ctl = ctlOf(d);
            if (!this.ctlOk(ctl)) ctl = 'tap';
            if (ctl === 'body' && !sensor.ok()) return NO_SENSOR;
            this.line = this.line.filter((e) => e.id !== client);
            this.players.push(this.newPlayer(client, cleanName(d.name, `Player ${this.players.length + 1}`), ctl, bodyOf(d)));
            if (this.players.length >= MAX_PLAYERS) this.start(now);
            return '';
        }
        if (t === 'start') {
            if (this.phase !== 'lobby' || me !== 0) return '';
            this.start(now);
            return '';
        }
        if (t === 'quit') {
            this.line = this.line.filter((e) => e.id !== client);
            if (me < 0) return '';
            this.leave(me, now, true);
            return '';
        }
        if (['move', 'dir', 'hint', 'peek'].includes(t)) {
            if (me < 0) return on ? 'You are watching this game.' : '';
            if (this.phase !== 'playing') return '';
            const p = this.players[me];
            if (p.out || p.done) return '';
            if (this.mode === 'turns' && this.turn !== me) return 'Wait for your turn.';
            if (t === 'hint') return this.hint(p, now);
            if (t === 'peek') return this.peek(p, now);
            const b = this.boards[p.board];
            if (!b) return '';
            let tile = -1;
            if (t === 'dir') {
                if (!DIRS.includes(d.dir)) return '';
                tile = tileForDir(b.tiles, this.n, d.dir);
                if (tile < 0) return '';
            } else {
                tile = Number.isInteger(d.tile) ? d.tile : -1;
                if (tile < 0 || tile >= this.n * this.n - 1) return '';
            }
            return this.move(p, tile, now);
        }
        return '';
    }

    /** a player leaves (quit: by the phone; else away) */
    leave(i, now, quit) {
        const p = this.players[i];
        if (!p) return;
        if (this.phase === 'lobby') {
            this.players.splice(i, 1);
            if (!this.players.length) this.reset();
            return;
        }
        if (!['ready', 'playing', 'solved'].includes(this.phase)) return;
        p.out = true; p.left = p.left || quit;
        const stillIn = this.players.filter((q) => !q.out && !q.done);
        if (this.mode === 'turns') { if (this.turn === i) this.nextTurn(now); return; }
        if (!stillIn.length) this.finish(quit && this.players.length === 1 ? 'You stopped the game.' : 'Nobody was playing.', -1, now);
    }

    /** a tile slides into the gap: next to it, or a row (column) in line with it slides up to it */
    move(p, tile, now) {
        const b = this.boards[p.board], n = this.n, g = n * n - 1;
        if (this.mode === 'team' && now < p.coolUntil) return '';
        const at = b.tiles.indexOf(tile);
        if (at < 0) return '';
        let gap = b.tiles.indexOf(g);
        const sameRow = Math.floor(at / n) === Math.floor(gap / n), sameCol = at % n === gap % n;
        if (!sameRow && !sameCol) return this.mode === 'team' ? 'That tile is not next to the gap any more.' : '';
        const step = sameRow ? (at > gap ? 1 : -1) : (at > gap ? n : -n);
        b.anims = [];
        let guard = 0;
        while (gap !== at && guard++ < n) {
            const p2 = gap + step, v = b.tiles[p2];
            b.tiles[gap] = v; b.tiles[p2] = g;
            b.anims.push({ tile: v, from: p2, to: gap, at: now });
            b.history.add(p2, b.tiles);
            b.moves++; p.moves++;
            gap = p2;
        }
        b.lastBy = p.slot; b.lastAt = now; b.hint = null;
        p.lastMoveAt = now;
        if (this.mode === 'team') p.coolUntil = now + this.s.cooldown * 1000;
        if (isSolved(b.tiles)) this.solved(p, b, now);
        return '';
    }

    hint(p, now) {
        const b = this.boards[p.board];
        if (!b || b.hints <= 0) return this.s.hints ? 'No hints left in this game.' : 'Hints are switched off.';
        if (b.hint && now < b.hint.until) return '';
        const h = hintMove(b.tiles, this.n, b.history, b.plan);
        if (!h) return '';
        b.plan = h.next ? { key: planKey(b.tiles, this.n, h.tile), steps: h.next } : null;
        b.hint = { tile: h.tile, until: now + HINT_MS };
        b.hints--;
        p.lastMoveAt = now;
        return '';
    }

    peek(p, now) {
        const b = this.boards[p.board];
        if (!b || b.peeks <= 0) return this.s.peeks ? 'No peeks left in this game.' : 'Peeking is switched off.';
        if (now < b.peekUntil) return '';
        b.peekUntil = now + PEEK_MS; b.peeks--;
        p.lastMoveAt = now;
        return '';
    }

    secsOf(now) { return Math.round((now - this.playAt) / 100) / 10; }

    /** a board is whole */
    solved(p, b, now) {
        b.solvedAt = now; b.hint = null; b.peekUntil = 0;
        const secs = this.secsOf(now);
        const who = this.mode === 'race' || this.mode === 'turns' ? [p] : this.players.filter((q) => !q.out);
        for (const q of who) { q.done = true; q.secs = secs; }
        if (this.mode === 'turns') {
            this.phase = 'solved'; this.betweenUntil = now + BETWEEN_MS;
            return;
        }
        this.finish(this.mode === 'race' ? `${p.name} finished first!` : 'Solved!', this.players.indexOf(p), now, { secs, moves: b.moves, name: this.mode === 'team' ? 'The team' : p.name, team: this.mode === 'team' });
    }

    /** taking turns: the next player's turn (the same shuffle), or the end */
    nextTurn(now) {
        let k = this.turn + 1;
        while (k < this.players.length && this.players[k].out) k++;
        if (k >= this.players.length) {
            const done = this.players.filter((q) => q.done && !q.left);
            if (!done.length) return this.finish(this.players.some((q) => !q.left) ? 'Time is up!' : 'Nobody was playing.', -1, now);
            const w = done.reduce((a, q) => (!a || q.secs < a.secs || (q.secs === a.secs && q.moves < a.moves) ? q : a), null);
            return this.finish(`${w.name} was the fastest!`, this.players.indexOf(w), now, { secs: w.secs, moves: w.moves, name: w.name });
        }
        this.turn = k;
        this.boards = [this.newBoard()];
        this.phase = 'ready'; this.readyAt = now;
    }

    /** the game ends: res = the winning time, for the best of the night */
    finish(reason, winner, now, res = null) {
        this.phase = 'over'; this.reason = reason; this.winner = winner; this.overAt = now; this.until = now + this.s.partySecs * 1000;
        this.result = res;
        if (!res || res.team) return;
        if (night(now) !== this.bestNight) { this.best = {}; this.bestNight = night(now); }
        const n = this.n, better = (a) => !a || res.secs < a.secs || (res.secs === a.secs && res.moves < a.moves);
        const entry = { name: cleanName(res.name, 'Player'), secs: res.secs, moves: res.moves };
        if (better(this.best[n])) { this.newBest = true; this.best[n] = entry; }
        if (better(this.record[n])) { this.newRecord = !!this.record[n] || false; this.record[n] = entry; }
    }

    stopped() { return /stopped|nobody was playing/i.test(this.reason); }

    /** how bright the game still is on the lights, 0 to 1: a game stopped gives the lights back at once; the end fades */
    lights(now) {
        if (this.phase !== 'over') return 1;
        if (this.stopped()) return 0;
        return Math.max(0, Math.min(1, (this.until - now) / 1000));
    }

    /** what happened, for the ending (ending.mjs) */
    outcome() {
        if (this.phase !== 'over' || this.stopped()) return null;
        const r = this.result;
        if (!r) {
            const p = this.players[0];
            return { kind: 'lose', vars: { winner: p ? p.name : '', colour: colourName(COLS[0]), score: clock(this.secsOf(this.overAt)) } };
        }
        const w = this.players[this.winner];
        const vars = { winner: r.name, colour: colourName(COLS[w ? w.slot : 0]), score: clock(r.secs) };
        return { kind: this.newBest ? 'record' : 'win', vars };
    }

    /** the game for the statistics: null when it did not really end */
    statResult() {
        if (!this.players.length || this.stopped()) return null;
        const w = this.players[this.winner];
        const b = (p) => this.boards[this.mode === 'race' ? p.board : 0];
        return { players: this.players.map((p) => ({ name: p.name, score: p.done ? this.n * this.n - 1 : (this.mode === 'turns' ? 0 : inPlace(b(p)?.tiles ?? [])) })),
            winner: this.mode === 'team' && this.result ? 'The team' : w && this.result ? w.name : '', cpuWon: false, what: `${this.n} x ${this.n}` };
    }

    nextInLine(now) {
        while (this.line.length) {
            const e = this.line.shift();
            if (now - e.seen > LINE_AWAY_MS) continue;
            if (e.ctl === 'body' && !sensor.ok()) e.ctl = 'tap';
            if (!this.modeOk(e.mode)) e.mode = 'solo';
            this.begin(e, now);
            return;
        }
    }

    /** the body sensor: a step left, right, towards the lights or back slides a tile that way */
    useSensor(now) {
        sensor.configure(this.s);
        const body = this.phase === 'playing' ? this.players.filter((p) => p.ctl === 'body' && !p.out && !p.done && (this.mode !== 'turns' || this.players[this.turn] === p)) : [];
        sensor.tick(now, !body.length);
        body.forEach((p, k) => {
            const pos = body.length === 1 ? sensor.player(0, 1) : sensor.player(k, body.length);
            const d = p.steps.next(pos && Number.isFinite(pos.u) && Number.isFinite(pos.w) ? pos : null, null);
            if (!d) return;
            const dir = d === 'down' ? 'up' : d === 'up' ? 'down' : d;   // a step towards the lights pushes the tile up
            const b = this.boards[p.board], tile = b ? tileForDir(b.tiles, this.n, dir) : -1;
            if (tile >= 0) this.move(p, tile, now);
        });
    }

    step(now) {
        this.useSensor(now);
        if (this.phase === 'over') { if (now > this.until) this.reset(); else return; }
        if (this.phase === 'idle') { if (this.line.length) this.nextInLine(now); return; }
        if (this.phase === 'lobby') { if (now >= this.lobbyEndsAt) this.start(now); return; }
        if (this.phase === 'ready') { if (now - this.readyAt >= READY_MS) this.go(now); return; }
        if (this.phase === 'solved') { if (now >= this.betweenUntil) this.nextTurn(now); return; }
        if (this.phase !== 'playing') return;
        if (now > this.endsAt) {
            if (this.mode === 'turns') { const p = this.players[this.turn]; if (p) p.out = true; this.nextTurn(now); return; }
            if (this.mode === 'race') {
                const b = (p) => this.boards[p.board];
                const live = this.players.filter((p) => !p.out);
                const w = live.reduce((a, p) => (!a || inPlace(b(p).tiles) > inPlace(b(a).tiles) || (inPlace(b(p).tiles) === inPlace(b(a).tiles) && p.moves < a.moves) ? p : a), null);
                return this.finish(w ? `Time is up! ${w.name} was nearest.` : 'Time is up!', w ? this.players.indexOf(w) : -1, now);
            }
            return this.finish('Time is up!', -1, now);
        }
        // a player who stopped moving (the page closed) is taken out
        this.players.forEach((p, i) => {
            if (p.out || p.done || now - p.lastMoveAt <= AWAY_MS) return;
            if (this.mode === 'turns' && this.turn !== i) return;
            this.leave(i, now, false);
        });
    }

    saveState() { return { night: this.bestNight, best: this.best, record: this.record }; }
    restore(st) {
        if (!st || typeof st !== 'object') return;
        const one = (e) => (e && typeof e === 'object' && Number.isFinite(e.secs) && e.secs > 0 && e.secs < 1e6 && Number.isInteger(e.moves) && e.moves > 0 && e.moves < 1e6
            ? { name: cleanName(e.name, 'Player'), secs: Math.round(e.secs * 10) / 10, moves: e.moves } : null);
        const table = (o) => { const out = {}; if (o && typeof o === 'object') for (const n of SIZES) { const e = one(o[n]); if (e) out[n] = e; } return out; };
        this.record = table(st.record);
        if (typeof st.night === 'string' && /^\d{4}-\d\d-\d\d$/.test(st.night)) { this.bestNight = st.night; this.best = table(st.best); }
    }

    message() {
        const ps = this.players, n0 = ps[0]?.name ?? 'Player';
        const title = picName(this.pic);
        if (this.phase === 'idle') return IDLE_WORDS;
        if (this.phase === 'lobby') return `${n0} wants to ${this.mode === 'team' ? 'play as a team' : 'race'}: tap Join! (${ps.length} of ${MAX_PLAYERS})`;
        if (this.phase === 'ready') return this.mode === 'turns' ? `${ps[this.turn]?.name ?? n0}'s turn: ${title}. Get ready…` : `${title}: get ready…`;
        if (this.phase === 'playing') {
            if (this.mode === 'race') return ps.map((p) => `${p.name}: ${inPlace(this.boards[p.board]?.tiles ?? [])} in place`).join(' – ');
            if (this.mode === 'turns') return `${ps[this.turn]?.name ?? n0}'s turn: ${this.boards[0]?.moves ?? 0} moves`;
            return `${title}: ${this.boards[0]?.moves ?? 0} moves`;
        }
        if (this.phase === 'solved') { const p = ps[this.turn]; return `${p?.name ?? n0} solved it in ${clock(p?.secs ?? 0)} with ${p?.moves ?? 0} moves!`; }
        if (this.stopped()) return this.reason;
        const r = this.result, rec = this.newRecord ? ' New record! 🏆' : this.newBest ? ' Best of the night! 🏆' : '';
        if (!r) return this.reason;
        return `${this.reason} ${r.name === 'The team' ? 'The team' : r.name}: ${clock(r.secs)}, ${r.moves} moves.${rec}`;
    }

    boardAspect() {
        const k = this.mode === 'race' ? Math.max(1, this.players.length) : 1;
        const b = layoutOf(Math.max(minSize.w, this.w), Math.max(minSize.h, this.h), k).boards[0];
        return Math.round(b.w / b.h * 1000) / 1000;
    }

    status(now = Date.now()) {
        const tonight = this.bestNight === night(now), n = this.n;
        const bestN = tonight ? this.best[n] : null, recN = this.record[n];
        const a = this.allowed();
        const b = (p) => this.boards[this.mode === 'race' ? p.board : 0];
        return { game: this.id, mode: this.mode, title: this.phase === 'idle' ? '' : picName(this.pic), pic: this.pic, n, aspect: this.boardAspect(),
            turn: this.mode === 'turns' || this.mode === 'solo' ? Math.max(0, this.turn) : null,
            players: this.players.map((p) => ({ id: p.id, name: p.name, score: b(p) ? inPlace(b(p).tiles) : 0, taps: p.moves, secs: p.secs, done: p.done, out: p.out, left: p.left,
                ctl: p.ctl, body: p.body, board: p.board, colour: COLS[p.slot] })),
            boards: this.boards.map((x) => ({ tiles: x.tiles.slice(), moves: x.moves, hints: x.hints, peeks: x.peeks, solved: !!x.solvedAt,
                hint: x.hint && now < x.hint.until ? { tile: x.hint.tile, until: x.hint.until } : null, peekUntil: now < x.peekUntil ? x.peekUntil : null, lastBy: x.lastBy })),
            line: this.line.map((e) => ({ id: e.id, name: e.name })), useLine: !!this.s.useLine,
            modes: { race: !!this.s.allowRace, team: !!this.s.allowTeam }, sizes: this.sizes(), pickSize: this.s.size === 'phone',
            pickPic: this.s.pickWay === 'phone', gallery: this.s.pickWay === 'phone' ? a.map((k) => ({ key: k, name: picName(k), emoji: LIBRARY[k].emoji })) : [],
            hintsMax: this.s.hints, peeksMax: this.s.peeks, cooldownMs: this.s.cooldown * 1000, numbers: !!this.s.numbers,
            winner: this.phase === 'over' && this.result ? (this.mode === 'team' ? 'The team' : this.result.name) : '',
            winners: this.phase === 'over' && this.result && this.winner >= 0 && this.mode !== 'team' ? [this.winner] : [],
            best: bestN ? bestN.secs : 0, bestName: bestN ? bestN.name : '', bestMoves: bestN ? bestN.moves : 0,
            record: recN ? recN.secs : 0, recordName: recN ? recN.name : '', recordMoves: recN ? recN.moves : 0,
            newBest: this.newBest, newRecord: this.newRecord,
            lobbyEndsAt: this.phase === 'lobby' ? this.lobbyEndsAt : null, playAt: this.phase === 'playing' || this.phase === 'solved' ? this.playAt : null,
            startsAt: this.phase === 'ready' ? this.readyAt + READY_MS : null, endsAt: this.phase === 'playing' ? this.endsAt : null,
            ways: this.ways(), sensor: sensor.state() };
    }

    // ---- drawing ----
    /** the picture at w x h, drawn once (more samples on a projector or a screen) */
    picture(w, h) {
        const scr = onScreen(), key = `${this.pic}|${w}x${h}|${scr ? 1 : 0}`;
        let p = this.pics.get(key);
        if (!p) {
            if (this.pics.size > 6) this.pics.clear();
            p = paintPicture(this.pic, w, h, scr ? 3 : 2);
            this.pics.set(key, p);
        }
        return p;
    }

    render(out, w, h, now) {
        w = Math.max(1, Math.floor(w) || 1); h = Math.max(1, Math.floor(h) || 1);
        if (out.length < w * h * 3) return;
        this.size(w, h);
        if (this.phase === 'idle') return;
        const k = this.mode === 'race' && this.phase !== 'lobby' ? Math.max(1, this.boards.length) : 1;
        const lay = layoutOf(w, h, k);
        const P = this.picture(lay.boards[0].w, lay.boards[0].h);
        const ctx = { out, w, h, now, P };
        if (this.phase === 'lobby') {
            const r = lay.boards[0], k2 = 0.55 + 0.25 * Math.sin(now / 400);
            this.blitWhole(ctx, r, k2);
            const d = Math.max(1, Math.round(Math.min(r.w, r.h) / 12));
            this.players.forEach((p, i) => this.box(ctx, r.x + 1 + i * (d + 1), r.y + r.h - d - 1, d, d, hexRgb(COLS[p.slot]), 1));
            const left = Math.max(0, Math.min(1, (this.lobbyEndsAt - now) / (this.s.waitSecs * 1000)));
            this.box(ctx, r.x, r.y, Math.round(r.w * left), 1, hexRgb(this.s.colorShine), 0.8);
            return;
        }
        for (const sp of lay.spare) this.blitWhole(ctx, sp, 0.3);   // an empty place of a 2 x 2 race: the picture to make, dim
        lay.boards.forEach((r, i) => this.drawBoard(ctx, r, this.boards[i], i, now));
    }

    // a filled box in the frame (cut to it); k: how much of c over what is there
    box(ctx, x, y, bw, bh, c, k = 1) {
        const { out, w, h } = ctx;
        const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y)), x1 = Math.min(w, Math.round(x + bw)), y1 = Math.min(h, Math.round(y + bh));
        for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
            const o = (yy * w + xx) * 3;
            out[o] += (c[0] - out[o]) * k; out[o + 1] += (c[1] - out[o + 1]) * k; out[o + 2] += (c[2] - out[o + 2]) * k;
        }
    }

    /** the whole picture (drawn for boards of this size) over a board */
    blitWhole(ctx, r, k = 1) {
        const { out, w, h, P } = ctx, pw = r.w, ph = Math.max(1, Math.floor(P.length / 3 / pw));
        for (let y = 0; y < r.h; y++) {
            const Y = r.y + y;
            if (Y < 0 || Y >= h) continue;
            const sy = Math.min(ph - 1, y);
            for (let x = 0; x < r.w; x++) {
                const X = r.x + x;
                if (X < 0 || X >= w) continue;
                const s = (sy * pw + x) * 3, o = (Y * w + X) * 3;
                out[o] = P[s] * k; out[o + 1] = P[s + 1] * k; out[o + 2] = P[s + 2] * k;
            }
        }
    }

    /** one tile of the picture (by its place v) drawn at x, y (pixels, may be between cells) of a cell size cw x ch */
    blitTile(ctx, r, v, x, y, cw, ch, k = 1, tint = null) {
        const { out, w, h, P } = ctx, n = this.n, pw = r.w;
        const sx0 = Math.floor((v % n) * r.w / n), sx1 = Math.floor(((v % n) + 1) * r.w / n);
        const sy0 = Math.floor(Math.floor(v / n) * r.h / n), sy1 = Math.floor((Math.floor(v / n) + 1) * r.h / n);
        const tw = Math.max(1, sx1 - sx0), th = Math.max(1, sy1 - sy0);
        const X0 = Math.round(x), Y0 = Math.round(y);
        for (let yy = 0; yy < ch; yy++) {
            const Y = Y0 + yy;
            if (Y < r.y || Y >= r.y + r.h || Y < 0 || Y >= h) continue;
            const sy = Math.min(P.length / 3 / pw - 1, sy0 + Math.floor(yy * th / ch));
            for (let xx = 0; xx < cw; xx++) {
                const X = X0 + xx;
                if (X < r.x || X >= r.x + r.w || X < 0 || X >= w) continue;
                const s = (sy * pw + Math.min(pw - 1, sx0 + Math.floor(xx * tw / cw))) * 3, o = (Y * w + X) * 3;
                let R = P[s] * k, G = P[s + 1] * k, B = P[s + 2] * k;
                if (tint) { R += (tint[0] - R) * tint[3]; G += (tint[1] - G) * tint[3]; B += (tint[2] - B) * tint[3]; }
                out[o] = Math.min(255, R); out[o + 1] = Math.min(255, G); out[o + 2] = Math.min(255, B);
            }
        }
    }

    drawBoard(ctx, r, b, bi, now) {
        if (!b) return;
        const n = this.n, g = n * n - 1;
        const xs = Array.from({ length: n + 1 }, (_, i) => r.x + Math.floor(i * r.w / n)), ys = Array.from({ length: n + 1 }, (_, i) => r.y + Math.floor(i * r.h / n));
        const cell = (p) => [xs[p % n], ys[Math.floor(p / n)], xs[(p % n) + 1] - xs[p % n], ys[Math.floor(p / n) + 1] - ys[Math.floor(p / n)]];
        const owner = this.mode === 'race' ? this.players.find((p) => p.board === bi) : this.players[Math.max(0, this.turn)];
        const over = this.phase === 'over';
        let dim = 1;
        if (owner && owner.out && !owner.done) dim = 0.3;
        if (over && this.mode === 'race' && this.result && this.players[this.winner] !== owner) dim = Math.min(dim, 0.35);
        const scr = onScreen(), tmin = Math.min(r.w / n, r.h / n);
        const peek = now < b.peekUntil;
        // the intro: the picture whole, the missing tile fading away, the tiles flying to their shuffled places
        if (this.phase === 'ready') {
            const t = now - this.readyAt;
            if (t < 1300) {
                this.blitWhole(ctx, r, Math.min(1, t / 400));
                if (t > 1000) { const [x, y, cw, ch] = cell(g); this.box(ctx, x, y, cw, ch, [0, 0, 0], Math.min(1, (t - 1000) / 300)); }
                return;
            }
            const f = ease((t - 1300) / 1000), from = new Map();
            b.tiles.forEach((v, p) => from.set(v, p));
            for (let v = 0; v < g; v++) {
                const [x0, y0, cw, ch] = cell(v), [x1, y1] = cell(from.get(v));
                this.blitTile(ctx, r, v, x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, cw, ch);
            }
            this.borders(ctx, r, xs, ys, b, f, scr, tmin);
            return;
        }
        // solved: the missing tile drops in, then the picture shines and sparkles
        if (b.solvedAt) {
            const t = now - b.solvedAt;
            if (t < DROP_MS) {
                b.tiles.forEach((v, p) => { if (v !== g) { const [x, y, cw, ch] = cell(p); this.blitTile(ctx, r, v, x, y, cw, ch, dim); } });
                const [x, y, cw, ch] = cell(g), f = ease(t / DROP_MS);
                this.blitTile(ctx, r, g, x, y - (1 - f) * (ch + 2) * 1.2, cw, ch, dim);
                return;
            }
            this.blitWhole(ctx, r, dim);
            const st = t - DROP_MS;
            if (st < SHINE_MS) {   // a band of light going over the picture
                const pos = (st / SHINE_MS) * (r.w + r.h + 20) - 10, band = Math.max(2, (r.w + r.h) / 10);
                for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
                    const d = Math.abs(x + y - pos);
                    if (d < band) this.box(ctx, r.x + x, r.y + y, 1, 1, WHITE, 0.75 * (1 - d / band) * dim);
                }
            } else if (dim > 0.5) this.celebrate(ctx, r, now);
            if (st > 600 && dim > 0.5 && (over || this.phase === 'solved')) this.words(ctx, r, now, b);
            return;
        }
        // playing: the tiles where they are; a tile moving slides from its cell to the gap
        const moving = new Map();
        for (const a of b.anims) if (now - a.at < SLIDE_MS) moving.set(a.tile, a);
        b.tiles.forEach((v, p) => {
            if (v === g || moving.has(v)) return;
            const [x, y, cw, ch] = cell(p);
            const hinted = b.hint && b.hint.tile === v && now < b.hint.until;
            const blink = hinted ? 0.25 + 0.3 * (0.5 + 0.5 * Math.sin(now / 90)) : 0;
            const tint = hinted ? [...hexRgb(this.s.colorHint), blink] : null;
            this.blitTile(ctx, r, v, x, y, cw, ch, dim, tint);
        });
        for (const [v, a] of moving) {
            const f = ease((now - a.at) / SLIDE_MS), [x0, y0, cw, ch] = cell(a.from), [x1, y1] = cell(a.to);
            this.blitTile(ctx, r, v, x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, cw, ch, dim);
        }
        this.borders(ctx, r, xs, ys, b, 1, scr, tmin);
        // the hint: its tile outlined; a team's last move: its tile outlined in the colour of who moved it
        if (b.hint && now < b.hint.until) {
            const p = b.tiles.indexOf(b.hint.tile);
            if (p >= 0) { const [x, y, cw, ch] = cell(p); this.frame(ctx, x, y, cw, ch, hexRgb(this.s.colorHint), Math.floor(now / 250) % 2 ? 1 : 0.5, scr ? Math.max(1, Math.round(tmin / 20)) : 1); }
        }
        if (this.mode === 'team' && b.lastBy >= 0 && now - b.lastAt < 600 && b.anims.length) {
            const p = b.tiles.indexOf(b.anims[b.anims.length - 1].tile);
            if (p >= 0) { const [x, y, cw, ch] = cell(p); this.frame(ctx, x, y, cw, ch, hexRgb(COLS[b.lastBy] ?? COLS[0]), 1 - (now - b.lastAt) / 600, 1); }
        }
        if (this.s.numbers && !peek) this.numbers(ctx, b, cell, scr);
        if (peek) {   // the finished picture for a moment, with its corners lit
            this.blitWhole(ctx, r, dim);
            const c = hexRgb(this.s.colorHint), L = Math.max(1, Math.round(Math.min(r.w, r.h) / 6));
            for (const [x, y, dx, dy] of [[r.x, r.y, 1, 1], [r.x + r.w - 1, r.y, -1, 1], [r.x, r.y + r.h - 1, 1, -1], [r.x + r.w - 1, r.y + r.h - 1, -1, -1]]) {
                for (let i = 0; i < L; i++) { this.box(ctx, x + i * dx, y, 1, 1, c, 0.9); this.box(ctx, x, y + i * dy, 1, 1, c, 0.9); }
            }
        }
        // whose board (a race): a little mark of the player's colour in its top left corner
        if (this.mode === 'race' && owner) { const d = Math.max(1, Math.round(tmin / 6)); this.box(ctx, r.x, r.y, d, d, hexRgb(COLS[owner.slot]), dim); }
    }

    /** thin lines between the tiles (darker; on a screen a little bevel) and the gap dark */
    borders(ctx, r, xs, ys, b, k, scr, tmin) {
        const n = this.n;
        if (!this.s.borders || tmin < 4) return;
        const bw = scr ? Math.max(1, Math.round(tmin / 28)) : 1;
        for (let i = 1; i < n; i++) {
            this.box(ctx, xs[i] - bw, r.y, bw, r.h, [0, 0, 0], 0.65 * k);
            this.box(ctx, r.x, ys[i] - bw, r.w, bw, [0, 0, 0], 0.65 * k);
        }
        if (scr && tmin >= 24) for (let i = 0; i < n; i++) {   // a bevel: light on the top and left of each tile
            this.box(ctx, xs[i], r.y, bw, r.h, WHITE, 0.18 * k);
            this.box(ctx, r.x, ys[i], r.w, bw, WHITE, 0.18 * k);
        }
    }

    frame(ctx, x, y, cw, ch, c, k, t = 1) {
        this.box(ctx, x, y, cw, t, c, k); this.box(ctx, x, y + ch - t, cw, t, c, k);
        this.box(ctx, x, y, t, ch, c, k); this.box(ctx, x + cw - t, y, t, ch, c, k);
    }

    /** each tile's number (its place, from 1) in its top left corner, when there is room */
    numbers(ctx, b, cell, scr) {
        const g = this.n * this.n - 1;
        b.tiles.forEach((v, p) => {
            if (v === g) return;
            const [x, y, cw, ch] = cell(p), s = String(v + 1);
            const sc = scr ? Math.max(1, Math.floor(Math.min(ch / 3, cw / 3) / 5)) : 1;
            const tw = s.length * 4 * sc - sc, th = 5 * sc;
            if (cw < tw + 2 || ch < th + 2) return;
            this.box(ctx, x + 1, y + 1, tw + 2 * sc, th + 2 * sc, [0, 0, 0], 0.7);
            this.text3(ctx, s, x + 1 + sc, y + 1 + sc, sc, [255, 255, 255]);
        });
    }

    text3(ctx, s, x, y, sc, c) {
        [...s].forEach((ch, i) => {
            const f = FONT[ch] ?? FONT[' '];
            for (let k = 0; k < 15; k++) if (f[k] === '1') this.box(ctx, x + (i * 4 + (k % 3)) * sc, y + Math.floor(k / 3) * sc, sc, sc, c, 1);
        });
    }

    /** words in the middle of a board on a dark band: the 3 x 5 letters on LEDs, smooth big letters on a screen */
    say(ctx, r, s, c) {
        const big = onScreen() && r.h >= 40;
        if (big) {
            const sc = Math.max(1, Math.min(Math.floor(r.h / 4 / 16), Math.floor((r.w - 4) / (8 * s.length))));
            if (sc >= 2) {
                const tw = 8 * sc * s.length, th = 16 * sc, x0 = r.x + Math.floor((r.w - tw) / 2), y0 = r.y + Math.floor((r.h - th) / 2);
                this.box(ctx, x0 - sc * 3, y0 - sc * 2, tw + sc * 6, th + sc * 4, [0, 0, 0], 0.6);
                const anim = { w: ctx.w, h: ctx.h, buf: ctx.out, px: (x, y, col) => this.box(ctx, x, y, 1, 1, col, 1) };
                [...s].forEach((ch, i) => bigGlyph(anim, ch, x0 + i * 8 * sc + 4 * sc, y0 + 8 * sc, sc, c));
                return;
            }
        }
        const sc = Math.max(1, Math.min(Math.floor(r.h / 3 / 5), Math.floor((r.w - 2) / (4 * s.length - 1))));
        const tw = (4 * s.length - 1) * sc, th = 5 * sc;
        if (tw > r.w || th > r.h) return;
        const x0 = r.x + Math.floor((r.w - tw) / 2), y0 = r.y + Math.floor((r.h - th) / 2);
        this.box(ctx, r.x, y0 - sc, r.w, th + 2 * sc, [0, 0, 0], 0.65);
        this.text3(ctx, s, x0, y0, sc, c);
    }

    /** the result on a solved board: the time, then the moves (and BEST for a best of the night), in turn */
    words(ctx, r, now, b) {
        const p = this.mode === 'race' ? this.players.find((q) => q.board === this.boards.indexOf(b)) : this.mode === 'turns' ? this.players[this.turn] : this.players[0];
        const secs = this.result && this.phase === 'over' ? this.result.secs : p?.secs ?? 0;
        const moves = this.result && this.phase === 'over' ? this.result.moves : b.moves;
        const list = [clock(secs), r.w >= 4 * 8 ? `${moves} MOVES` : `${moves}M`];
        if (this.phase === 'over' && this.newBest) list.push('BEST!');
        const s = list[Math.floor(now / 1800) % list.length];
        this.say(ctx, r, s.length * 4 - 1 > r.w ? `${moves}` : s, hexRgb(this.s.colorShine));
    }

    /** the celebration: sparkles over the picture, a running chase of light round its edge, a slow glow */
    celebrate(ctx, r, now) {
        const shine = hexRgb(this.s.colorShine);
        const n = Math.max(4, Math.round(r.w * r.h / 40)), tick = Math.floor(now / 120);
        for (let i = 0; i < n; i++) {
            const k = Math.sin(now / 150 + i * 2.3);
            if (k < 0.55) continue;
            const x = r.x + Math.floor(hash(i * 3.1 + Math.floor(i / 7 + tick / 9)) * r.w), y = r.y + Math.floor(hash(i * 7.7 + Math.floor(i / 5 + tick / 11)) * r.h);
            this.box(ctx, x, y, 1, 1, SPARKS[i % SPARKS.length], Math.min(1, (k - 0.55) * 3));
            if (r.w >= 40 && k > 0.9) { this.box(ctx, x - 1, y, 3, 1, WHITE, 0.5); this.box(ctx, x, y - 1, 1, 3, WHITE, 0.5); }
        }
        const per = 2 * (r.w + r.h), run = Math.floor(now / 40);
        for (let i = 0; i < per; i++) {
            if ((i + run) % 6 > 2) continue;
            let x, y;
            if (i < r.w) { x = r.x + i; y = r.y; } else if (i < r.w + r.h) { x = r.x + r.w - 1; y = r.y + i - r.w; }
            else if (i < 2 * r.w + r.h) { x = r.x + r.w - 1 - (i - r.w - r.h); y = r.y + r.h - 1; } else { x = r.x; y = r.y + r.h - 1 - (i - 2 * r.w - r.h); }
            this.box(ctx, x, y, 1, 1, shine, 0.9);
        }
    }
}
