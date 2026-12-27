// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Hit the Lights: a reaction game on the show's props. The host picks 3 to 12 props (models or groups), each with a
 * colour; during a game one prop at a time lights up for a moment that gets shorter, and the player taps that prop's
 * button on the phone while it is lit. Faster hits score more; a wrong button, a tap with nothing lit or a target missed
 * costs a miss, and the misses allowed end the game. Optional "bad" targets (a prop strobing red: hands off), an optional
 * duel (two phones, the same targets, the first right tap scores) and an optional matrix showing the score.
 * 🧍 With the body sensor (sensor.mjs, solo only) the props are also zones: in the order the host lists them they split
 * the radar's play area left to right, and the player runs and stands in front of the lit prop's zone instead of tapping.
 * Nothing here talks to the player: props-player.mjs lights the props and the matrix from propColours() and render(), and
 * calls sense(now) every frame (it polls the sensor and follows the body player).
 */

import { cleanEnd } from './ending.mjs';
import { painter, cleanName, num, hexRgb } from './player.mjs';
import { sensor, SENSOR_DEFAULTS, cleanSensor } from './sensor.mjs';
import { THEME } from './theme.mjs';

export const minSize = { w: 8, h: 8 };
const MAX_PROPS = 12, MIN_PROPS = 3, MAX_MODELS = 64;
const COUNT_MS = 3000;     // the 3-2-1 before the first target (the props show their colours one by one)
const GRACE = 250;         // a tap this long after the target went dark still counts (the phone's message takes a moment)
const CALM_MS = 600;       // a tap this soon after a target ended is a late second tap, not a miss
const HIT_MS = 350;        // the prop flashes white after a hit
const WAIT_SECS = 60;      // a duel waits this long for the second phone
const BAD_SHARE = 0.2;     // part of the targets that are bad ones, when they are on
const DODGE_PTS = 5;
const STAND_MS = 300;      // body: standing this long in a zone is "arrived" (the reaction time is when they came in)
const LOST_MS = 600;       // body: unseen this long, the player is in no zone
const AWAY_MS = 20000;     // body: nobody seen this long ends the game (not counted)
const DOWN_MS = 5000;      // body: the sensor silent this long ends the game (not counted)
/** body: a runner needs longer than a thumb, so a target stays lit 1 s + twice the tap time (2 s gives 5 s, 0.7 s gives 2.4 s) */
const bodyDur = (ms) => Math.round(1000 + 2 * ms);
const NO_SENSOR = 'The body sensor is not answering: play with the buttons.';
/** the props' colours when the line gives none (red last: a bad target strobes red; a theme pack: its own) */
export const PROP_COLS = THEME.cols ?? ['20e040', 'ffc800', '2a6bff', 'ffffff', 'ff5cc8', '00e5ff', 'a35cff', 'ff8a1a', '9dff3a', 'ff2a2a', '8080ff', 'ffa0a0'];
const ICON = THEME.icon ?? '🎯';   // a prop's icon when its line gives none
const GREETING = THEME.greeting ?? '';   // a theme pack's greeting, after the ending's words and the result
const W = { idle: 'Start a game!', ready: 'Get ready… watch the props!', ...(THEME.words ?? {}) };
const NAMED = { red: 'ff2a2a', green: '20e040', gold: 'ffc800', yellow: 'ffe600', blue: '2a6bff', white: 'ffffff', pink: 'ff5cc8',
    cyan: '00e5ff', purple: 'a35cff', orange: 'ff8a1a', lime: '9dff3a', magenta: 'ff00c8', ice: 'a0e8ff', violet: '8080ff' };
const DUEL = THEME.duel ?? [['ffc828', 'Gold'], ['28dcff', 'Cyan']];   // the duel's two players on the matrix (colour, name)
const P_RGB = DUEL.map((d) => hexRgb(d[0]));
const WIN_RGB = hexRgb(THEME.win ?? 'ffc828'), LOSE_RGB = hexRgb(THEME.lose ?? 'ff3232'), COUNT_RGB = hexRgb(THEME.count ?? 'ffffff');
const BACK = THEME.back ?? 'none';   // what falls in the back of the matrix (Christmas: nothing)
const DEFAULTS = { target: '', props: '', startMs: 2000, minMs: 700, misses: 3, bad: false, duel: true, maxMinutes: 3, partySecs: 8, ...SENSOR_DEFAULTS };

function cleanGame(raw) {
    const s = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim().slice(0, 200);
    if (typeof raw.props === 'string') s.props = raw.props.slice(0, 6000);
    s.startMs = num(raw.startMs, 500, 5000, s.startMs);
    s.minMs = Math.min(s.startMs, num(raw.minMs, 250, 3000, s.minMs));
    s.misses = num(raw.misses, 1, 10, s.misses);
    for (const k of ['bad', 'duel']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    s.maxMinutes = num(raw.maxMinutes, 1, 20, s.maxMinutes);
    s.partySecs = num(raw.partySecs, 3, 30, s.partySecs);
    cleanSensor(raw, s);
    return s;
}

const greet = (t) => (GREETING ? `${t}${/[.!?]$/.test(t) ? '' : '.'} ${GREETING}` : t);
export const END_TEXTS = {"endWinText": greet("{winner} wins with {score} points!"), "endLoseText": greet("Game over! {score} points"), "endRecordText": greet("New record: {score}!")};
export function cleanSettings(raw) { return cleanEnd(raw, cleanGame(raw), END_TEXTS); }

/** a colour from a prop line: rrggbb, #rrggbb or a word (red, gold…); '' when it is none of them */
function colourOf(t) {
    const v = String(t ?? '').trim().toLowerCase().replace(/^#/, '');
    if (/^[0-9a-f]{6}$/.test(v)) return v;
    return Object.hasOwn(NAMED, v) ? NAMED[v] : '';
}

/** the props from the settings, one a line: "<icon> <name> | <models or groups, by commas> | <colour>" (3 to 12 used) */
export function parseProps(text, groups) {
    const g = groups && typeof groups === 'object' ? groups : {}, out = [];
    for (const line of String(text ?? '').split('\n')) {
        const parts = line.split('|').map((x) => x.trim());
        if (parts.length < 2 || !parts[0] || !parts[1]) continue;
        const m = /^(\p{Extended_Pictographic}[️‍\p{Extended_Pictographic}]*)?\s*(.*)$/u.exec(parts[0]);
        const name = m[2].slice(0, 24).trim() || 'Prop';
        const models = [];
        for (const x of parts[1].split(',').map((y) => y.trim()).filter(Boolean)) {
            const list = Object.hasOwn(g, x) && Array.isArray(g[x]) ? g[x].filter((y) => typeof y === 'string') : [x];
            for (const y of list) if (!models.includes(y) && models.length < MAX_MODELS) models.push(y);
        }
        const col = colourOf(parts[2]) || PROP_COLS[out.length % PROP_COLS.length];
        out.push({ n: name, e: m[1] || ICON, col, models });
        if (out.length >= MAX_PROPS) break;
    }
    return out;
}

const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001',
    '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'];
/** a number in the 3 x 5 digits, scaled by sc, its top left at (x, y) */
function drawNum(set, text, x, y, sc, c) {
    for (const ch of String(text)) {
        const d = DIGITS[ch.charCodeAt(0) - 48];
        if (d) for (let r = 0; r < 5; r++) for (let q = 0; q < 3; q++) if (d[r * 3 + q] === '1') for (let j = 0; j < sc; j++) for (let i = 0; i < sc; i++) set(x + q * sc + i, y + r * sc + j, c);
        x += 4 * sc;
    }
}
const numWidth = (text, sc) => String(text).length * 4 * sc - sc;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** what falls in the back of the matrix (a theme pack's: Christmas has none), a little lighter than the light under it */
function backdrop(out, w, h, t) {
    const kind = BACK, n = Math.ceil(w * h / 45);
    const glow = (x, y, c) => {
        x = Math.floor(((x % w) + w) % w); y = Math.floor(y);
        if (y < 0 || y >= h) return;
        const o = (y * w + x) * 3;
        for (let i = 0; i < 3; i++) out[o + i] = Math.min(255, out[o + i] * 0.5 + c[i] * 0.5);
    };
    const CONF = [[255, 80, 80], [255, 210, 60], [80, 200, 255], [255, 90, 220], [120, 230, 120]];
    for (let i = 0; i < n; i++) {
        const sx = i * 7.3, sy = i * 13.7;
        if (kind === 'stars') { const q = 0.5 + 0.5 * Math.sin(t * (1 + (i % 5) * 0.4) + i); glow(sx, sy % h, [255, 255, 200].map((v) => v * q)); continue; }
        if (kind === 'bubbles') { glow(sx + Math.sin(t * 0.9 + i) * 1.2, h - 1 - ((sy % h) + t * (1 + (i % 3) * 0.5)) % h, [150, 210, 255]); continue; }
        const fall = kind === 'bats' ? 0.6 : kind === 'leaves' || kind === 'petals' ? 1.1 : 1.5 + (i % 3);
        const sway = kind === 'leaves' || kind === 'petals' ? 2.5 : kind === 'bats' ? 3 : 1.5;
        const x = sx + Math.sin(t * 0.7 + i) * sway, y = kind === 'bats' ? (sy % h + Math.sin(t * 2 + i) * 1.5 + h) % h : ((sy % h) + t * fall) % h;
        const c = kind === 'snow' ? [230, 230, 255] : kind === 'confetti' ? CONF[i % CONF.length] : kind === 'petals' ? [255, 150, 200]
            : kind === 'leaves' ? (i % 2 ? [230, 110, 20] : [200, 160, 30]) : [90, 40, 140];
        glow(x, y, c);
        if (kind === 'bats' && Math.floor(t * 6 + i) % 2) { glow(x + 1, y - 1, c); glow(x - 1, y - 1, c); }
    }
}

export class Game {
    static heartbeat = true;   // a duel waiting for its second phone drops a phone that was closed (player)

    constructor(s) {
        this.s = s; this.id = 0; this.best = 0; this.statusMs = 250; this.groups = {}; this.ok = null; this.cache = null;
        this.w = 0; this.h = 0;
        this.reset();
    }

    size(w, h) { this.w = w; this.h = h; }   // the matrix (optional): everything is drawn to fit it

    /** which props have pixels in the show (props-player.mjs, after reading the models), in parseProps order */
    setAvailable(ok) { this.ok = Array.isArray(ok) ? ok.map(Boolean) : null; this.cache = null; }

    /** the props a game can use now: those of the settings whose models are in the show */
    available() {
        const key = this.s.props;
        if (this.cache && this.cache.key === key && this.cache.groups === this.groups && this.cache.ok === this.ok) return this.cache.list;
        const list = parseProps(this.s.props, this.groups).filter((p, i) => !this.ok || this.ok[i] !== false);
        this.cache = { key, groups: this.groups, ok: this.ok, list };
        return list;
    }

    reset() {
        this.phase = 'idle';
        this.players = []; this.mode = 'solo'; this.list = [];
        this.tgt = null; this.lastI = -1; this.lastBad = false; this.next = 0; this.lastEnd = -Infinity; this.lit = this.s.startMs; this.targets = 0;
        this.reason = ''; this.winner = -1; this.stopped = false; this.flash = 0;
        this.t0 = 0; this.startsAt = 0; this.endsAt = 0; this.waitEndsAt = 0; this.finishedAt = 0; this.until = 0;
        this.ctl = 'tap';                 // 'tap' (the phone's buttons) or 'body' (run to the prop, solo only)
        this.bodyU = null; this.bodyP = null; this.seenAt = 0; this.zone = -1; this.zoneSince = 0; this.sensorAt = 0;
    }

    /** the body sensor, every frame (props-player.mjs): polled fast while a body game is on, slowly otherwise (so the phones
     * know it answers); follows the body player: the person nearest the middle until the targets start, then whoever is
     * nearest (on the floor, in metres) to where the player should be now, going on at the speed they had; their zone is
     * the prop whose part of the play area they stand in. */
    sense(now) {
        sensor.configure(this.s);
        const body = this.ctl === 'body' && (this.phase === 'ready' || this.phase === 'playing');
        sensor.tick(now, !body);
        if (!body) return;
        if (sensor.ok()) this.sensorAt = now;
        const ps = sensor.people();
        if (ps.length) {
            let p;
            if (this.phase === 'ready' || !this.bodyP) p = ps.reduce((a, b) => (Math.abs(b.u - 0.5) < Math.abs(a.u - 0.5) ? b : a));
            else {
                const B = this.bodyP, dt = Math.min(500, now - this.seenAt), px = B.x + B.vx * dt, py = B.y + B.vy * dt;
                p = ps.reduce((a, b) => (Math.hypot(b.x - px, b.y - py) < Math.hypot(a.x - px, a.y - py) ? b : a));
            }
            const B = this.bodyP, dt = now - this.seenAt;
            const v = (a, b, o) => (B && dt > 0 && dt <= 500 ? o * 0.5 + 0.5 * (a - b) / dt : 0);
            this.bodyP = { x: p.x, y: p.y, vx: v(p.x, B?.x, B?.vx ?? 0), vy: v(p.y, B?.y, B?.vy ?? 0) };
            this.bodyU = p.u; this.seenAt = now;
        }
        const n = this.list.length;
        const z = this.bodyU !== null && now - this.seenAt <= LOST_MS && n ? Math.min(n - 1, Math.floor(this.bodyU * n)) : -1;
        if (z !== this.zone) { this.zone = z; this.zoneSince = now; }
    }

    player(id, name) { return { id, name, score: 0, misses: 0, hits: 0, bestMs: 0, fb: null }; }

    handle(client, d, now) {
        if (!d || typeof d !== 'object') return '';
        const me = this.players.findIndex((p) => p.id === client);
        const busy = this.phase === 'waiting' || this.phase === 'ready' || this.phase === 'playing';
        if (d.type === 'new') {
            if (busy) return 'A game is already on. Wait for it to end.';
            const list = this.available();
            if (list.length < MIN_PROPS) return 'Not set up yet: the host must pick at least 3 props in the app settings.';
            const duel = d.mode === 'duel', body = d.control === 'body';
            if (duel && !this.s.duel) return 'Duels are switched off.';
            if (body && duel) return 'Running to the props is for one player: pick Alone, or play the duel with the buttons.';
            if (body && !sensor.ok()) return NO_SENSOR;
            this.reset();
            if (body) { this.ctl = 'body'; this.seenAt = now; this.sensorAt = now; }
            this.id += 1;
            this.mode = duel ? 'duel' : 'solo';
            this.list = list.map((p) => ({ ...p, rgb: hexRgb(p.col) }));
            this.players = [this.player(client, cleanName(d.name, duel ? 'Player 1' : 'Player'))];
            this.bestBefore = this.best;
            if (duel) { this.phase = 'waiting'; this.waitEndsAt = now + WAIT_SECS * 1000; this.t0 = now; }
            else this.start(now);
            return '';
        }
        if (d.type === 'join') {
            if (this.phase !== 'waiting') return 'There is no duel waiting for a second player.';
            if (me >= 0) return 'You are already in this duel. Ask a friend to join from their phone.';
            this.players.push(this.player(client, cleanName(d.name, 'Player 2')));
            this.start(now);
            return '';
        }
        if (d.type === 'quit') {
            if (me < 0) return '';
            if (this.phase === 'waiting') this.reset();
            else if (this.phase === 'ready' || this.phase === 'playing') {
                this.stopped = true;
                this.finish(this.mode === 'duel' ? `${this.players[me].name} left the game.` : 'You stopped the game.', -1, now);
            }
            return '';
        }
        if (d.type === 'tap') {
            if (me < 0) return busy ? 'You are watching this game.' : '';
            if (this.phase !== 'playing') return '';
            if (Number.isInteger(d.game) && d.game !== this.id) return '';   // a tap meant for an older game
            if (this.ctl === 'body') return '';                               // the body plays: the buttons do nothing
            const i = d.i;
            if (!Number.isInteger(i) || i < 0 || i >= this.list.length) return '';
            this.tap(me, i, now);
            return '';
        }
        return '';
    }

    start(now) {
        this.phase = 'ready'; this.t0 = now; this.startsAt = now + COUNT_MS; this.waitEndsAt = 0;
        this.endsAt = now + COUNT_MS + this.s.maxMinutes * 60000;
        this.lit = this.s.startMs;
    }

    feedback(pi, k, pts = 0) {
        const p = this.players[pi];
        if (p) p.fb = { k, pts, n: (p.fb?.n ?? 0) + 1 };
    }

    tap(pi, i, now) {
        const T = this.tgt;
        if (T && !T.over && now <= T.off + GRACE) {
            if (T.locked.includes(pi)) return;
            if (!T.bad && i === T.i) {
                const p = this.players[pi], ms = Math.max(0, now - T.on);
                const pts = 10 + Math.round(90 * clamp01(1 - ms / T.dur));
                p.score += pts; p.hits += 1; p.bestMs = p.bestMs ? Math.min(p.bestMs, ms) : ms;
                T.hitBy = pi;
                this.feedback(pi, 'hit', pts);
                this.endTarget(now);
                return;
            }
            T.locked.push(pi);
            this.miss(pi, T.bad ? 'bad' : 'wrong', now);
            // alone, a wrong tap ends the target; in a duel the other player can still hit it
            if (this.phase === 'playing' && (this.mode === 'solo' || T.locked.length >= this.players.length)) this.endTarget(now);
            return;
        }
        if (now - this.lastEnd < CALM_MS) return;
        this.miss(pi, 'early', now);
    }

    miss(pi, k, now) {
        const p = this.players[pi];
        if (!p) return;
        p.misses += 1; this.flash = now;
        this.feedback(pi, k);
        if (p.misses < this.s.misses) return;
        if (this.mode === 'solo') this.finish('Out of misses!', -1, now);
        else this.finish(`${p.name} is out of misses.`, 1 - pi, now);
    }

    endTarget(now) {
        const T = this.tgt;
        if (!T || T.over) return;
        T.over = true; T.endAt = now; this.lastEnd = now;
        if (!T.bad) this.lit = Math.max(this.s.minMs, Math.round(this.lit * 0.93));
        const speed = Math.max(0.5, Math.min(1, this.lit / this.s.startMs));
        this.next = now + (T.hitBy >= 0 ? HIT_MS : 0) + (450 + Math.random() * 900) * speed;
    }

    newTarget(now) {
        const n = this.list.length;
        let i = Math.floor(Math.random() * n);
        if (n > 1 && i === this.lastI) i = (i + 1 + Math.floor(Math.random() * (n - 1))) % n;
        const bad = this.s.bad && this.targets >= 3 && !this.lastBad && Math.random() < BAD_SHARE;
        const body = this.ctl === 'body';
        if (body && !bad && i === this.zone) {   // a runner already standing there would score for nothing: another prop
            const free = [...Array(n).keys()].filter((k) => k !== this.zone && k !== this.lastI);
            if (free.length) i = free[Math.floor(Math.random() * free.length)];
        }
        const dur = body ? bodyDur(this.lit) : this.lit;
        this.tgt = { i, bad, on: now, off: now + dur, dur, locked: [], over: false, hitBy: -1, endAt: 0 };
        this.lastI = i; this.lastBad = bad; this.targets += 1;
    }

    /** how bright the game still is on the lights, 0 to 1 (the props and the matrix go back to the show at 0, and the phones
     * still show the result until the end): a game stopped gives them back at once; an ending shows its party and fades out. */
    lights(now) {
        if (this.phase !== 'over') return 1;
        if (this.stopped) return 0;
        const end = Math.min(this.until, this.finishedAt + 5000);
        return clamp01((end - now) / 1000);
    }

    finish(reason, winner, now) {
        this.phase = 'over'; this.reason = reason; this.winner = winner; this.finishedAt = now; this.until = now + this.s.partySecs * 1000;
        this.tgt = null;
        if (this.mode === 'solo' && this.players[0]) this.best = Math.max(this.best, this.players[0].score);
    }

    /** a solo game that ran to the end of its time is a win; out of misses a loss; a duel is won by a player */
    won() { return this.mode === 'solo' ? this.reason === 'Time is up!' : this.winner >= 0; }

    /** what happened, for the ending: a new best score, a win, or game over (null: stopped, left, a draw) */
    outcome() {
        if (this.stopped) return null;
        if (this.mode === 'duel') {
            const w = this.players[this.winner];
            return w ? { kind: 'win', vars: { winner: w.name, colour: DUEL[this.winner][1], score: w.score } } : null;
        }
        const p = this.players[0];
        if (!p) return null;
        const vars = { winner: p.name, colour: '', score: p.score };
        if (this.bestBefore > 0 && p.score > this.bestBefore) return { kind: 'record', vars };
        return { kind: this.won() ? 'win' : 'lose', vars };
    }

    /** the game for the statistics (sent when the game ends): null when it did not really end */
    statResult() {
        if (this.stopped || !this.players.length) return null;
        const w = this.mode === 'duel' ? this.players[this.winner] : this.won() ? this.players[0] : null;
        return { players: this.players.map((p) => ({ name: p.name, score: p.score })), winner: w ? w.name : '', cpuWon: false, what: this.mode };
    }

    step(now) {
        if (this.phase === 'over') { if (now > this.until) this.reset(); return; }
        if (this.phase === 'waiting') { if (now > this.waitEndsAt) this.reset(); return; }
        if (this.phase === 'ready') {
            if (now < this.startsAt) return;
            this.phase = 'playing'; this.next = now + 500;
        }
        if (this.phase !== 'playing') return;
        if (now > this.endsAt) {
            if (this.mode === 'solo') this.finish('Time is up!', -1, now);
            else {
                const [a, b] = this.players;
                this.finish(a.score === b.score ? 'Time is up: a draw!' : 'Time is up!', a.score === b.score ? -1 : a.score > b.score ? 0 : 1, now);
            }
            return;
        }
        const T = this.tgt;
        if (this.ctl === 'body') {
            if (now - this.sensorAt > DOWN_MS) { this.stopped = true; this.finish('The body sensor stopped answering.', -1, now); return; }
            if (now - this.seenAt > AWAY_MS) { this.stopped = true; this.finish('Nobody was in front of the sensor.', -1, now); return; }
            if (T && !T.over) this.bodyCheck(T, now);
            if (this.phase !== 'playing') return;
        } else if (T && !T.over && now > T.off + GRACE) {   // nobody hit it in time
            if (T.bad) this.players.forEach((p, pi) => { if (!T.locked.includes(pi)) { p.score += DODGE_PTS; this.feedback(pi, 'dodge', DODGE_PTS); } });
            else if (this.mode === 'solo') this.miss(0, 'late', now);
            else this.players.forEach((p, pi) => { if (!T.locked.includes(pi)) this.feedback(pi, 'late'); });
            if (this.phase !== 'playing') return;
            this.endTarget(now);
        }
        if ((!this.tgt || this.tgt.over) && now >= this.next) this.newTarget(now);
    }

    /** body: arriving in the lit prop's zone (standing there STAND_MS) in time is a hit, timed from when they came in;
     * when the time is up, any other zone (or nowhere) is a miss. A bad target: still in its zone at its end is a miss. */
    bodyCheck(T, now) {
        const z = this.zone, settled = z >= 0 && now - this.zoneSince >= STAND_MS;
        if (!T.bad && settled && z === T.i && this.zoneSince <= T.off) {
            const p = this.players[0], ms = Math.max(0, this.zoneSince - T.on);
            const pts = 10 + Math.round(90 * clamp01(1 - ms / T.dur));
            p.score += pts; p.hits += 1; p.bestMs = p.bestMs ? Math.min(p.bestMs, ms) : ms;
            T.hitBy = 0;
            this.feedback(0, 'hit', pts);
            this.endTarget(now);
            return;
        }
        if (T.bad ? now <= T.off : now <= T.off + STAND_MS) return;
        if (T.bad) {
            if (z === T.i) { T.locked.push(0); this.miss(0, 'bad', now); }
            else { this.players[0].score += DODGE_PTS; this.feedback(0, 'dodge', DODGE_PTS); }
        } else this.miss(0, z >= 0 ? 'wrong' : 'late', now);
        if (this.phase === 'playing') this.endTarget(now);
    }

    message() {
        const p = this.players, a = p[0]?.name ?? 'Player';
        if (this.phase === 'idle') return this.available().length < MIN_PROPS ? 'Not configured yet: the host must pick 3 to 12 props in the app settings.' : W.idle;
        if (this.phase === 'waiting') return `${a} is waiting for a second player to join the duel.`;
        if (this.phase === 'ready') return this.ctl === 'body' ? 'Get ready… stand in the middle, then run to the prop that lights up!' : W.ready;
        if (this.phase === 'playing') {
            if (this.mode === 'duel') return `${a} ${p[0].score} – ${p[1]?.score ?? 0} ${p[1]?.name ?? ''}`;
            const left = Math.max(0, this.s.misses - p[0].misses);
            return `${a}: ${p[0].score} points, ${left} miss${left === 1 ? '' : 'es'} left`;
        }
        if (this.mode === 'duel') {
            if (this.stopped) return this.reason;
            const w = p[this.winner];
            return greet(w ? `${w.name} wins the duel, ${w.score} to ${p[1 - this.winner]?.score ?? 0}! ${this.reason}` : `${this.reason} ${p[0]?.score ?? 0} each.`);
        }
        return greet(`${this.reason} ${a} scored ${p[0]?.score ?? 0}.`);
    }

    status() {
        const list = this.phase === 'idle' ? this.available() : this.list;
        return {
            game: this.id, mode: this.mode, ctl: this.ctl, sensor: sensor.state(), at: this.ctl === 'body' && this.phase !== 'idle' ? this.zone : -1, duelOn: this.s.duel, badOn: this.s.bad, maxMisses: this.s.misses, best: this.best,
            props: list.map((q) => ({ n: q.n, e: q.e, c: q.col })), ready: this.available().length >= MIN_PROPS,
            players: this.players.map((q) => ({ id: q.id, name: q.name, score: q.score, misses: q.misses, hits: q.hits, bestMs: q.bestMs, fb: q.fb })),
            winner: this.phase === 'over' ? this.winner : -1, won: this.phase === 'over' && this.won(),
            startsAt: this.phase === 'ready' ? this.startsAt : null, endsAt: this.phase === 'playing' ? this.endsAt : null,
            waitEndsAt: this.phase === 'waiting' ? this.waitEndsAt : null,
        };
        // (never which prop is lit: the players must look at the props, not at the phone)
    }

    /** the colour of every prop of the game now, for props-player.mjs: [{ models, rgb }]; [] gives the props back to the show */
    propColours(now) {
        const L = this.list, n = L.length;
        if (!n || this.phase === 'idle' || this.phase === 'waiting') return [];
        const dark = [0, 0, 0];
        if (this.phase === 'ready') {   // each prop shows its colour in turn, the others glow softly: who is who
            const k = Math.floor((now - this.t0) / Math.max(150, COUNT_MS / n)) % n;
            return L.map((p, i) => ({ models: p.models, rgb: i === k ? p.rgb : p.rgb.map((v) => v * 0.25) }));
        }
        if (this.phase === 'over') {   // a win: the props cycle through their colours; a loss: a slow red breath
            if (this.stopped) return L.map((p) => ({ models: p.models, rgb: dark }));
            const win = this.won() || this.mode === 'duel', t = (now - this.finishedAt) / 1000;
            return L.map((p, i) => ({ models: p.models, rgb: win ? L[(i + Math.floor(t * 4)) % n].rgb : [255 * (0.35 + 0.35 * Math.sin(t * 3)), 0, 0] }));
        }
        const T = this.tgt, missFlash = now - this.flash < 250;
        return L.map((p, i) => {
            let rgb = missFlash ? [70, 0, 0] : dark;
            if (T && T.i === i) {
                if (!T.over && now <= T.off) rgb = T.bad ? (Math.floor(now / 70) % 2 ? [255, 0, 0] : dark) : p.rgb;
                else if (T.hitBy >= 0 && now - T.endAt < HIT_MS) rgb = [255, 255, 255];
            }
            return { models: p.models, rgb };
        });
    }

    /** the optional matrix: the score (two in a duel), the misses, and the lit target as a block of its colour */
    render(out, w, h, now) {
        const set = painter(out, w, h), P = this.players;
        if (this.phase === 'idle' || !P.length) return;
        const fill = (x0, y0, x1, y1, c) => { for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) for (let x = Math.max(0, x0); x < Math.min(w, x1); x++) set(x, y, c); };
        const L = this.list, n = L.length || 1;
        const strip = (y0, y1, hl) => L.forEach((p, i) => fill(Math.floor(i * w / n), y0, Math.floor((i + 1) * w / n), y1, i === hl ? p.rgb : p.rgb.map((v) => v * 0.3)));
        if (BACK !== 'none' && (this.phase !== 'playing' || !this.tgt || this.tgt.over || now > this.tgt.off)) backdrop(out, w, h, now / 1000);
        if (this.phase === 'waiting') { strip(h - Math.max(1, Math.floor(h / 6)), h, Math.floor((now - this.t0) / 300) % n); this.scores(set, w, h, [255, 255, 255]); return; }
        if (this.phase === 'ready') {
            const k = Math.floor((now - this.t0) / Math.max(150, COUNT_MS / n)) % n, left = String(Math.max(1, Math.ceil((this.startsAt - now) / 1000)));
            const sb = Math.max(1, Math.floor(h / 6));
            strip(h - sb, h, k);
            const sc = Math.max(1, Math.min(Math.floor((h - sb - 2) / 5), Math.floor((w - 2) / 3)));
            drawNum(set, left, Math.floor((w - numWidth(left, sc)) / 2), Math.floor((h - sb - 5 * sc) / 2), sc, COUNT_RGB);
            return;
        }
        if (this.phase === 'over') {
            const on = Math.floor((now - this.finishedAt) / 300) % 2 === 0;
            const c = this.mode === 'duel' ? (P_RGB[this.winner] ?? [255, 255, 255]) : this.won() ? WIN_RGB : LOSE_RGB;
            this.scores(set, w, h, on ? c : c.map((v) => v * 0.35), true);
            return;
        }
        const T = this.tgt;
        if (T && !T.over && now <= T.off) {
            const p = L[T.i];
            if (T.bad) {   // a red and black strobe with a dark cross: hands off
                if (Math.floor(now / 70) % 2) fill(0, 0, w, h, [255, 0, 0]);
                for (let k = 0; k < Math.max(w, h); k++) { const x = Math.floor(k * w / Math.max(w, h)), y = Math.floor(k * h / Math.max(w, h)); set(x, y, [0, 0, 0]); set(w - 1 - x, y, [0, 0, 0]); }
            } else {
                fill(0, 0, w, h, p.rgb);
                const left = clamp01((T.off - now) / T.dur), bh = Math.max(1, Math.floor(h / 12));
                fill(0, h - bh, w, h, [0, 0, 0]);
                fill(0, h - bh, Math.round(w * left), h, [255, 255, 255]);
            }
            this.scores(set, w, h, [0, 0, 0]);
            return;
        }
        if (T && T.hitBy >= 0 && now - T.endAt < HIT_MS) fill(0, 0, w, h, [255, 255, 255].map((v) => v * (1 - (now - T.endAt) / HIT_MS)));
        else if (now - this.flash < 250) fill(0, 0, w, h, [90, 0, 0]);
        this.scores(set, w, h, null);
    }

    /** the score(s) at the top, the misses as dots under them; c: one colour for everything (null: each player's own) */
    scores(set, w, h, c, big = false) {
        const P = this.players, duel = this.mode === 'duel';
        const texts = P.map((p) => String(Math.min(99999, p.score)));
        const longest = Math.max(...texts.map((t) => t.length), 1);
        const room = duel ? Math.floor((w - 3) / 2) : w - 2;
        let sc = Math.max(1, Math.min(Math.floor(room / (longest * 4)), Math.floor(h / (big ? 7 : 10))));
        if (!big) sc = Math.min(sc, Math.max(1, Math.floor(h / 10)));
        const y = big ? Math.floor((h - 5 * sc) / 2) : 1;
        texts.forEach((t, i) => {
            const col = c ?? (duel ? P_RGB[i] : [255, 255, 255]);
            const x = duel ? (i === 0 ? 1 : w - 1 - numWidth(t, sc)) : Math.floor((w - numWidth(t, sc)) / 2);
            drawNum(set, t, x, y, sc, col);
        });
        if (big) return;
        const dy = y + 5 * sc + 1, ds = Math.max(1, Math.floor(sc / 2) || 1);
        P.forEach((p, i) => {
            for (let m = 0; m < this.s.misses; m++) {
                const used = m < p.misses, col = c ?? (used ? [255, 30, 30] : [40, 40, 60]);
                const x = duel ? (i === 0 ? 1 + m * (ds + 1) : w - 1 - (m + 1) * (ds + 1) + 1) : Math.floor((w - this.s.misses * (ds + 1) + 1) / 2) + m * (ds + 1);
                for (let j = 0; j < ds; j++) for (let k = 0; k < ds; k++) set(x + k, dy + j, col);
            }
        });
    }
}
