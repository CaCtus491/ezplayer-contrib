// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Reindeer Runner: a reindeer runs from left to right over the snowy roofs of a matrix of the show, seen from the side;
 * the world scrolls towards it and speeds up slowly. Low things (presents, snowmen, chimneys) are jumped over, things
 * hanging low (icicles, fir branches, garlands) are ducked under, and long things (a row of presents, a fence) need a
 * double jump (a second jump in the air). Golden bells in the air are picked up for points. Score = the distance run
 * (10 points a lane height) + 20 a bell. One bump or three (a setting) end the run; the best of the night and the
 * record (kept across nights) are kept.
 *
 * One runner at a time, with a waiting line: a phone that taps New game while someone runs gets in line and its turn
 * comes by itself. Or two runners race side by side on two lanes (the top and the bottom half, a setting), on the same
 * course; a bump stops a runner for a moment, so the one with fewer bumps gets ahead.
 *
 * The world is measured in lane heights (a lane is 1 high: the ground is its bottom tenth), so the game plays the same
 * on any matrix; a lane is at most half as high as the matrix is wide, so there is always room to see what comes.
 * The physics runs in virtual time: step(now) advances it in fixed 10 ms steps; a jump is applied when it arrives.
 *
 * Ways to play (the phone sends `control` with `new` / `join`): 👆 tap (always offered: JUMP, twice for a double jump;
 * DUCK held, or a swipe down), 📱 motion (the phone sends the same `jump` for a flick up or a shake and `duck` while
 * it is tilted forward) and 🧍 body, with the body sensor (sensor.mjs), in one of two ways (`body`): `step` (a quick
 * step towards the lights is a jump, standing a step back is ducking) or `hop` (a jump on the spot, seen as a quick
 * wobble of the radar's distance; ducking is still a step back, as the radar sees no height).
 */

import { cleanEnd, colourName } from './ending.mjs';
import { onScreen } from './lights.mjs';
import { painter, cleanName, num, hex, hexRgb } from './player.mjs';
import { sensor, SENSOR_DEFAULTS, cleanSensor } from './sensor.mjs';
import { THEME } from './theme.mjs';

export const minSize = { w: 20, h: 10 };
// v0, top: running speed at the start and at most (lane heights a second), reached after ramp ms; jumpH, jumpT: the
// height and the time in the air of one jump; gap: seconds of running between two things in the way (from, to);
// mix: how often a low, a long and a high thing comes; lowH, lowW: the low things' height and width
const LEVELS = {
    little: { v0: 0.6, top: 1.0, ramp: 180000, jumpH: 0.32, jumpT: 1.15, gap: [1.9, 3.2], mix: [0.78, 0, 0.22], lowH: [0.06, 0.1], lowW: [0.08, 0.12], bells: 0.6 },
    normal: { v0: 0.8, top: 1.6, ramp: 150000, jumpH: 0.32, jumpT: 1.0, gap: [1.5, 2.6], mix: [0.55, 0.15, 0.3], lowH: [0.08, 0.12], lowW: [0.1, 0.15], bells: 0.5 },
    hard: { v0: 1.0, top: 2.0, ramp: 120000, jumpH: 0.32, jumpT: 0.85, gap: [1.3, 2.2], mix: [0.45, 0.2, 0.35], lowH: [0.1, 0.15], lowW: [0.12, 0.18], bells: 0.45 },
};
export { LEVELS };
const GROUND = 0.1;            // the ground: the bottom tenth of a lane
const HANG = 0.24;             // the bottom of what hangs, above the ground: standing (0.3) bumps it, ducking (0.2) passes
const CELL = 0.1;              // one cell of the runner's small picture (its shape)
const SHRINK = 0.025;          // a graze is forgiven: the shape is this much smaller on each side
const DOUBLE = 0.9;            // the second jump's push, as a part of the first's
const DT = 10;                 // ms per physics step
const READY_MS = 30000;        // alone: no first jump for this long and the turn goes
const COUNT_MS = 3000;         // two runners: the countdown
const STUN_MS = 500, SAFE_MS = 1800;   // after a bump: stopped, then safe (blinking)
const BUF_MS = 150;            // a jump just before landing is done on landing
const JUMP_GAP_MS = 80;        // jumps closer than this from one phone are one
const DUCK_MS = 1500;          // a held duck lasts this long unless the phone says it again (or lets go)
const LINE_MAX = 12, LINE_AWAY_MS = 20000;   // the waiting line; a phone not heard for this long loses its turn
const BELL = 20, PER_LANE = 10;
// the body sensor (metres, ms): a step is the distance getting STEP_M smaller within STEP_MS; ducking is standing at
// least DUCK_M farther than where the person usually stands (followed slowly); a hop is the distance wobbling HOP_M
// within HOP_MS and coming back
const STEP_M = 0.2, STEP_MS = 450, REFRACT_MS = 300, DUCK_M = 0.25, HOME_MS = 2500, HOP_M = 0.1, HOP_MS = 450;
const CTLS = ['tap', 'motion', 'body'];
const ctlOf = (d) => (d && typeof d.control === 'string' && CTLS.includes(d.control) ? d.control : 'tap');
const bodyOf = (d) => (d && d.body === 'hop' ? 'hop' : 'step');
const NO_SENSOR = 'The body sensor is not answering: play with a tap or the phone.';
const WHITE = [255, 255, 255], GOLD = [255, 200, 60];
const tc = (k, def) => (typeof THEME[k] === 'string' && /^[0-9a-f]{6}$/i.test(THEME[k]) ? hexRgb(THEME[k]) : def);
const TC = THEME.colors ?? {};
const RUNNER = typeof THEME.runner === 'string' ? THEME.runner : 'reindeer';
const DEFAULTS = { ...SENSOR_DEFAULTS, target: '', fps: 30, brightness: 100, difficulty: 'normal', lives: 3, twoLanes: true, waitSecs: 30,
    useLine: true, wayMotion: true, wayBody: true, maxMinutes: 5, partySecs: 8, snow: true, roofs: true,
    colorDeer: TC.colorDeer ?? '9c5a28', colorDeer2: TC.colorDeer2 ?? 'd9a066', colorNose: TC.colorNose ?? 'ff1e1e',
    colorLow: TC.colorLow ?? 'c0392b', colorHigh: TC.colorHigh ?? '9fe6ff', colorBell: TC.colorBell ?? 'ffc83c' };
const DECO = tc('deco', [235, 190, 100]), HEAD = tc('head', null);
const GROUND_C = tc('ground', [235, 240, 255]);
const ROOFS = THEME.roofs === 'none' ? null : tc('roofs', [26, 32, 70]);
const BACK = typeof THEME.back === 'string' ? THEME.back : 'snow';
const CONFETTI = [[255, 80, 80], [255, 210, 60], [80, 200, 255], [255, 90, 220], [120, 230, 120]];

// ---- the pictures (rows of cells; a theme pack: its own runner). B body, H head, N nose, A deco, L legs
const rowsOk = (r, w, h) => Array.isArray(r) && r.length === h && r.every((x) => typeof x === 'string' && x.length === w);
const RUN = {
    small: rowsOk(THEME.small, 4, 3) ? THEME.small : ['..HN', 'BBBH', 'L..L'],
    smallDuck: rowsOk(THEME.smallDuck, 5, 2) ? THEME.smallDuck : ['BBBHN', 'L..L.'],
    big: rowsOk(THEME.big, 8, 6) ? THEME.big : ['.....A.A', '.....HHN', 'BBBBBHH.', 'BBBBBB..', '.L...L..', '.L...L..'],
    bigDuck: rowsOk(THEME.bigDuck, 10, 4) ? THEME.bigDuck : ['.......HHN', 'BBBBBBBHH.', '.L....L...', 'L....L....'],
};
const cellsOf = (rows) => { const out = []; rows.forEach((r, y) => [...r].forEach((c, x) => { if (c !== '.') out.push([x, y, c]); })); return out; };
// the shape for bumps: the small picture's cells but the decoration (antlers), as boxes in lane heights from the
// runner's bottom left (y up)
const shapeOf = (rows) => cellsOf(rows).filter(([, , c]) => c !== 'A').map(([x, y, c]) => [x * CELL, (rows.length - 1 - y) * CELL, c]);
const SHAPE = { stand: shapeOf(RUN.small), duck: shapeOf(RUN.smallDuck) };
const SIZE = { stand: [RUN.small[0].length * CELL, RUN.small.length * CELL], duck: [RUN.smallDuck[0].length * CELL, RUN.smallDuck.length * CELL] };

// what is in the way: P its colour (low: colorLow, high: colorHigh), D darker, R ribbon, W snow, O orange, K dark,
// G green, T wood, S stone, U pumpkin, Y the prize's colour, X darker prize
const PICS = {
    present: ['..R..', 'PPRPP', 'RRRRR', 'PPRPP'],
    snowman: ['.K.', '.WO', 'WWW', 'WWW'],
    chimney: ['WWWW', 'PDPP', 'PPPD', 'DPPP'],
    pumpkin: ['..G..', 'UUUUU', 'UKUKU', 'UUUUU'],
    rock: ['.SS.', 'SSSS', 'SSSS'],
    presents: ['.R...', 'PRPP.', 'RRRR.', 'PRPP.'],
    fence: ['W.W.', 'TTTT', 'T.T.', 'TTTT'],
    logs: ['WWWWW', 'TOTTO', 'TTTTT'],
};
const PRIZES = { bell: ['.Y.', 'YYY', '.X.'], star: ['.Y.', 'YYY', 'Y.Y'], heart: ['Y.Y', 'YYY', '.Y.'], coin: ['.Y.', 'YXY', '.Y.'], candy: ['YW.', 'WYW', '.WY'] };
const LOW_KINDS = ['present', 'snowman', 'chimney', 'pumpkin', 'rock'], LONG_KINDS = ['presents', 'fence', 'logs'], HIGH_KINDS = ['icicles', 'branch', 'garland', 'web'];
const kinds = (v, all, d) => (Array.isArray(v) && v.length && v.every((k) => all.includes(k)) ? v : d);
const LOW = kinds(THEME.low, LOW_KINDS, ['present', 'snowman', 'chimney']);
const LONG = kinds(THEME.long, LONG_KINDS, ['presents', 'fence']);
const HIGH = kinds(THEME.high, HIGH_KINDS, ['icicles', 'branch', 'garland']);
const PRIZE = Object.hasOwn(PRIZES, THEME.prize ?? '') ? THEME.prize : 'bell';

// the local date (not UTC); the night: a night from the evening to after midnight is one (the date 12 hours ago)
const day = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const night = (now) => day(now - 12 * 3600000);
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const rnd = (a, b) => a + Math.random() * (b - a);
const pickOf = (l) => l[Math.floor(Math.random() * l.length)];

function cleanGame(raw) {
    const s = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim();
    s.fps = num(raw.fps, 5, 30, s.fps);
    s.brightness = num(raw.brightness, 10, 100, s.brightness);
    if (typeof raw.difficulty === 'string' && Object.hasOwn(LEVELS, raw.difficulty)) s.difficulty = raw.difficulty;
    const l = typeof raw.lives === 'number' || typeof raw.lives === 'string' ? Number(raw.lives) : NaN;
    if (l === 1 || l === 3) s.lives = l;
    for (const k of ['twoLanes', 'useLine', 'wayMotion', 'wayBody', 'snow', 'roofs']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    s.waitSecs = num(raw.waitSecs, 10, 120, s.waitSecs);
    s.maxMinutes = num(raw.maxMinutes, 1, 20, s.maxMinutes);
    s.partySecs = num(raw.partySecs, 3, 30, s.partySecs);
    for (const k of ['colorDeer', 'colorDeer2', 'colorNose', 'colorLow', 'colorHigh', 'colorBell']) s[k] = hex(raw[k], s[k]);
    cleanSensor(raw, s);
    return s;
}

export const END_TEXTS = {"endWinText": THEME.endWinText ?? "{winner} wins the race: {score} points!", "endLoseText": THEME.endLoseText ?? "Bump! {score} points", "endRecordText": THEME.endRecordText ?? "New record: {score}!"};
export function cleanSettings(raw) { return cleanEnd(raw, cleanGame(raw), END_TEXTS); }

/** the lanes on a w x h matrix: one, or two (the top and the bottom half); each as high as fits but at most half as
 * high as the matrix is wide, standing on the bottom of its half: { y0 (its top pixel), P (pixels a lane height), view
 * (lane heights across) } */
export function lanesOf(w, h, n) {
    w = Math.max(1, Math.floor(w)); h = Math.max(1, Math.floor(h));
    const areas = n === 2 ? [[0, Math.floor(h / 2)], [Math.floor(h / 2), h - Math.floor(h / 2)]] : [[0, h]];
    return areas.map(([y, ah]) => { const P = Math.max(1, Math.min(ah, Math.floor(w / 2))); return { top: y, y0: y + ah - P, P, view: w / P, w }; });
}

export class Game {
    static heartbeat = true;   // a phone waiting for a friend whose page was closed is taken out (player.mjs)
    constructor(s) {
        this.s = s; this.id = 0; this.statusMs = 250; this.w = 32; this.h = 16;
        this.best = { name: '', score: 0 }; this.bestNight = ''; this.record = { name: '', score: 0 };
        this.line = [];
        this.reset();
    }

    size(w, h) { if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) { this.w = Math.floor(w); this.h = Math.floor(h); } }

    reset() {
        this.phase = 'idle';
        this.mode = 'one';
        this.players = [];
        this.obs = []; this.bells = []; this.sparks = [];
        this.reason = ''; this.winner = -1;
        this.t0 = 0; this.startsAt = 0; this.playAt = 0; this.endsAt = 0; this.waitEndsAt = 0; this.died = 0; this.until = 0; this.sim = 0;
        this.courseEnd = 0; this.bestBefore = 0; this.recordBefore = 0; this.newBest = false; this.newRecord = false;
    }

    L() { return LEVELS[this.s.difficulty] ?? LEVELS.normal; }
    G() { const L = this.L(); return 8 * L.jumpH / (L.jumpT * L.jumpT); }
    J() { const L = this.L(); return 4 * L.jumpH / L.jumpT; }
    /** two lanes only when the setting allows it and the matrix is high enough for two */
    twoOk() { return !!this.s.twoLanes && Math.max(minSize.h, this.h) >= 2 * minSize.h; }
    lanes() { return lanesOf(Math.max(minSize.w, this.w), Math.max(minSize.h, this.h), this.players.length === 2 ? 2 : 1); }
    /** where the runner stands on its lane, from the left (lane heights) */
    rx(view) { return Math.max(0.2, Math.min(0.7, 0.12 * view)); }
    speed(now) {
        const L = this.L();
        if (this.phase !== 'playing' || !this.playAt) return L.v0;
        const k = Math.max(0, Math.min(1, (now - this.playAt) / L.ramp));
        return L.v0 + (L.top - L.v0) * k;
    }
    ways() { return { motion: !!this.s.wayMotion, body: !!this.s.wayBody && sensor.on() }; }
    ctlOk(c) { return c === 'tap' || (c === 'motion' && this.s.wayMotion) || (c === 'body' && this.s.wayBody); }

    newRunner(id, name, slot, ctl, body) {
        return { id, name, slot, ctl, body, y: 0, vy: 0, air: 0, duckUntil: 0, jumpBuf: 0, lastJump: -1e9, dist: 0, bells: 0, score: 0,
            lives: this.s.lives === 1 ? 1 : 3, out: false, left: false, stunUntil: 0, safeUntil: 0, hitAt: -1e9, jumps: 0,
            trail: [], home: null, homeAt: 0, bodyAt: 0, wasDucking: false };
    }

    /** a turn for one phone (or a race waiting for a friend) */
    begin(e, now) {
        this.reset();
        this.id += 1;
        let ctl = this.ctlOk(e.ctl) ? e.ctl : 'tap';
        if (ctl === 'body' && !sensor.ok()) ctl = 'tap';
        this.players = [this.newRunner(e.id, e.name, 0, ctl, e.body)];
        if (night(now) !== this.bestNight) { this.best = { name: '', score: 0 }; this.bestNight = night(now); }
        this.bestBefore = this.best.score; this.recordBefore = this.record.score;
        if (e.mode === 'two' && this.twoOk()) { this.mode = 'two'; this.phase = 'waiting'; this.waitEndsAt = now + this.s.waitSecs * 1000; return; }
        this.start(now);
    }

    start(now) {
        this.mode = this.players.length === 2 ? 'two' : 'one';
        this.phase = 'ready'; this.t0 = now; this.sim = now; this.waitEndsAt = 0;
        this.startsAt = this.mode === 'two' ? now + COUNT_MS : 0;
        this.endsAt = now + (this.mode === 'two' ? COUNT_MS : 0) + this.s.maxMinutes * 60000;
        this.obs = []; this.bells = []; this.courseEnd = 0;
        for (const p of this.players) { p.y = 0; p.vy = 0; p.air = 0; p.dist = 0; }
        this.course(now);
    }

    go(now) { this.phase = 'playing'; this.playAt = now; this.sim = now; if (this.mode === 'one') this.endsAt = now + this.s.maxMinutes * 60000; }

    lineAdd(client, d, now) {
        if (!this.s.useLine) return 'Someone is running. Wait for the run to end.';
        const at = this.line.findIndex((e) => e.id === client);
        if (at >= 0) { this.line[at].seen = now; return `You are already in the line: number ${at + 1}.`; }
        if (this.line.length >= LINE_MAX) return 'The line is full. Try again in a moment.';
        let ctl = ctlOf(d);
        if (!this.ctlOk(ctl)) ctl = 'tap';
        this.line.push({ id: client, name: cleanName(d.name, 'Player'), ctl, body: bodyOf(d), mode: d.mode === 'two' ? 'two' : 'one', seen: now });
        return '';
    }

    handle(client, d, now) {
        const t = d && typeof d === 'object' && typeof d.type === 'string' ? d.type : '';
        const me = this.players.findIndex((p) => p.id === client);
        const on = this.phase === 'ready' || this.phase === 'playing';
        if (t === 'new') {
            if (me >= 0 && (on || this.phase === 'waiting')) return 'You are already in this run.';
            if (d.mode === 'two' && !this.twoOk()) return 'Racing a friend is switched off.';
            if (ctlOf(d) === 'body' && this.ctlOk('body') && !sensor.ok()) return NO_SENSOR;
            const first = !this.line.length || this.line[0].id === client;
            if (on || this.phase === 'waiting' || !first) return this.lineAdd(client, d, now);
            this.line = this.line.filter((e) => e.id !== client);
            let ctl = ctlOf(d);
            if (!this.ctlOk(ctl)) ctl = 'tap';
            this.begin({ id: client, name: cleanName(d.name, 'Player'), ctl, body: bodyOf(d), mode: d.mode === 'two' ? 'two' : 'one' }, now);
            return '';
        }
        if (t === 'still') { const e = this.line.find((x) => x.id === client); if (e) e.seen = now; return ''; }
        if (t === 'leave') { this.line = this.line.filter((e) => e.id !== client); return ''; }
        if (t === 'join') {
            if (this.phase !== 'waiting') return 'There is no race waiting for a second runner.';
            if (me >= 0) return 'You are already in this race. Ask a friend to join from their phone.';
            let ctl = ctlOf(d);
            if (!this.ctlOk(ctl)) ctl = 'tap';
            if (ctl === 'body' && !sensor.ok()) return NO_SENSOR;
            this.line = this.line.filter((e) => e.id !== client);
            this.players.push(this.newRunner(client, cleanName(d.name, 'Player 2'), 1, ctl, bodyOf(d)));
            this.start(now);
            return '';
        }
        if (t === 'start') {
            if (this.phase !== 'waiting' || me !== 0) return '';
            this.start(now);
            return '';
        }
        if (t === 'quit') {
            this.line = this.line.filter((e) => e.id !== client);
            if (me < 0) return '';
            if (this.phase === 'waiting') { this.reset(); return ''; }
            if (!on) return '';
            const p = this.players[me];
            p.out = true; p.left = true;
            if (this.players.every((q) => q.out)) this.end(now);
            return '';
        }
        if (t === 'jump' || t === 'duck') {
            if (me < 0) return on ? 'You are watching this run.' : '';
            if (!on) return '';
            const p = this.players[me];
            if (p.out) return '';
            if (t === 'jump') { if (now - p.lastJump >= JUMP_GAP_MS) this.jump(p, now); return ''; }
            if (d.on === false) p.duckUntil = 0;
            else p.duckUntil = now + (typeof d.ms === 'number' && Number.isFinite(d.ms) ? Math.max(100, Math.min(DUCK_MS, d.ms)) : DUCK_MS);
            return '';
        }
        return '';
    }

    /** a jump: from the ground, or a second one in the air; else kept for the landing */
    jump(p, now) {
        p.lastJump = now; p.jumps += 1;
        if (this.phase === 'ready') { if (this.mode === 'one') this.go(now); else return; }
        if (p.out) return;
        if (now < p.stunUntil) { p.jumpBuf = p.stunUntil + BUF_MS; return; }
        if (p.air === 0) { p.vy = this.J(); p.air = 1; p.duckUntil = Math.min(p.duckUntil, now); }
        else if (p.air === 1) { p.vy = this.J() * DOUBLE; p.air = 2; }
        else p.jumpBuf = now + BUF_MS;
    }

    /** the body sensor: read slowly between games (so the phones know it answers), quickly while someone plays with it */
    useSensor(now) {
        sensor.configure(this.s);
        const on = this.phase === 'ready' || this.phase === 'playing';
        const body = on ? this.players.filter((p) => p.ctl === 'body' && !p.out) : [];
        sensor.tick(now, !body.length);
        for (const p of body) {
            const pos = body.length === 1 ? sensor.player(0, 1) : sensor.player(p.slot, 2);
            this.bodyMove(p, pos, now);
        }
    }

    /** one person's distance to the radar into jumps and ducking */
    bodyMove(p, pos, now) {
        if (!pos || !Number.isFinite(pos.w)) { p.trail = []; return; }
        const m = pos.w * (this.s.sensorFar - this.s.sensorNear);
        if (p.home === null) { p.home = m; p.homeAt = now; }
        const dt = Math.max(0, Math.min(500, now - p.homeAt)); p.homeAt = now;
        const ducking = m - p.home >= DUCK_M;
        if (!ducking && p.wasDucking) p.trail = [];   // back in place after ducking: no jump from that
        p.wasDucking = ducking;
        p.home += (m - p.home) * Math.min(1, dt / (ducking ? HOME_MS * 3 : HOME_MS));
        if (ducking) p.duckUntil = now + 200;
        p.trail.push([now, m]);
        const keep = p.body === 'hop' ? HOP_MS : STEP_MS;
        while (p.trail.length && now - p.trail[0][0] > keep) p.trail.shift();
        if (now - p.bodyAt < REFRACT_MS || ducking) return;
        const ms = p.trail.map((q) => q[1]), far = Math.max(...ms), near = Math.min(...ms);
        const jumped = p.body === 'hop' ? far - near >= HOP_M && Math.abs(m - p.trail[0][1]) < HOP_M / 2 && p.trail.length >= 3
            : far - m >= STEP_M && m <= p.home - STEP_M / 2;   // coming back from a step back is no jump
        if (jumped) { p.bodyAt = now; p.trail = [[now, m]]; this.jump(p, now); }
    }

    /** the course ahead of the runner in front: things in the way with room between them, and bells */
    course(now) {
        const L = this.L();
        const lead = this.players.reduce((a, p) => Math.max(a, p.dist), 0);
        const view = Math.max(...this.lanes().map((l) => l.view));
        if (!this.courseEnd) this.courseEnd = this.rx(view) + Math.max(1.2, view * 0.6);
        let guard = 0;
        while (this.courseEnd < lead + view + 1 && guard++ < 50) {
            const v = this.speed(now), T = L.jumpT;
            const r = Math.random(), x = this.courseEnd;
            let o;
            if (r < L.mix[0]) o = { kind: pickOf(LOW), lvl: 'low', x, w: rnd(L.lowW[0], L.lowW[1]), h: rnd(L.lowH[0], L.lowH[1]) };
            else if (r < L.mix[0] + L.mix[1]) o = { kind: pickOf(LONG), lvl: 'long', x, w: 0.75 * T * v, h: 0.09 };
            else o = { kind: pickOf(HIGH), lvl: 'high', x, w: rnd(0.25, 0.5), h: HANG };
            o.hit = [false, false]; o.seed = Math.floor(Math.random() * 1000);
            this.obs.push(o);
            const gap = rnd(L.gap[0], L.gap[1]) * v + (o.lvl === 'long' ? 0.3 : 0);
            if (Math.random() < L.bells) {   // a bell in the gap: low (one jump), or high (a double jump) now and then
                const high = this.s.difficulty !== 'little' && Math.random() < 0.25;
                this.bells.push({ x: x + o.w + gap * rnd(0.4, 0.6), y: high ? 0.5 : rnd(0.12, 0.3), got: [false, false] });
            }
            this.courseEnd = x + o.w + gap;
        }
        const back = this.players.reduce((a, p) => Math.min(a, p.dist), Infinity) - 1;
        this.obs = this.obs.filter((o) => o.x + o.w > back);
        this.bells = this.bells.filter((b) => b.x > back);
        this.sparks = this.sparks.filter((s) => now - s.at < 600);
    }

    /** the runner's shape (boxes in world lane heights) */
    boxes(p, now) {
        const duck = now < p.duckUntil, x0 = p.dist + this.rx(this.laneOf(p).view);
        return (duck ? SHAPE.duck : SHAPE.stand).map(([x, y]) => [x0 + x + SHRINK, p.y + y + SHRINK, x0 + x + CELL - SHRINK, p.y + y + CELL - SHRINK]);
    }
    laneOf(p) { const ls = this.lanes(); return ls[Math.min(ls.length - 1, p.slot)]; }

    /** one bump: a life gone; out with none left, else stopped a moment and then safe for a while */
    bump(p, o, now) {
        o.hit[p.slot] = true;
        p.hitAt = now; p.lives -= 1;
        if (p.lives <= 0) { p.lives = 0; p.out = true; return; }
        p.stunUntil = now + STUN_MS; p.safeUntil = now + SAFE_MS; p.duckUntil = 0;
    }

    physics(p, now, dt, v) {
        if (p.out) return;
        if (now >= p.stunUntil) p.dist += v * dt;
        const duck = now < p.duckUntil;
        if (p.air || p.y > 0 || p.vy > 0) {
            p.vy -= this.G() * (duck ? 2.2 : 1) * dt;
            p.y += p.vy * dt;
            if (p.y <= 0) {
                p.y = 0; p.vy = 0; p.air = 0;
                if (p.jumpBuf > now) { p.jumpBuf = 0; this.jump(p, now); }
            }
        } else if (p.jumpBuf > now && now >= p.stunUntil) { p.jumpBuf = 0; this.jump(p, now); }
        const bx = this.boxes(p, now), x0 = p.dist + this.rx(this.laneOf(p).view);
        if (now >= p.safeUntil) {
            for (const o of this.obs) {
                if (o.hit[p.slot] || o.x > x0 + 0.6 || o.x + o.w < x0 - 0.1) continue;
                const hitIt = bx.some(([ax, ay, bx2, by]) => bx2 > o.x && ax < o.x + o.w && (o.lvl === 'high' ? by > o.h : ay < o.h));
                if (hitIt) { this.bump(p, o, now); break; }
            }
        }
        // a bell: anywhere on the whole picture (antlers and legs too)
        const [sw, sh] = duck ? SIZE.duck : SIZE.stand;
        for (const b of this.bells) {
            if (b.got[p.slot]) continue;
            if (b.x + 0.05 > x0 && b.x - 0.05 < x0 + sw && b.y + 0.05 > p.y && b.y - 0.05 < p.y + sh) { b.got[p.slot] = true; p.bells += 1; this.sparks.push({ slot: p.slot, x: b.x, y: b.y, at: now }); }
        }
        p.score = Math.floor(p.dist * PER_LANE) + p.bells * BELL;
    }

    end(now, timeUp = false) {
        const ps = this.players, stayed = ps.filter((p) => !p.left);
        if (!stayed.length) return this.finish('You stopped the game.', -1, now);
        if (this.mode === 'two' && ps.length === 2) {
            let w;
            if (stayed.length === 1) w = stayed[0].slot;
            else if (ps[0].score !== ps[1].score) w = ps[0].score > ps[1].score ? 0 : 1;
            else w = 2;
            return this.finish(timeUp ? 'Time is up!' : 'Both runners are out!', w, now);
        }
        return this.finish(timeUp ? 'Time is up!' : 'Bump!', timeUp ? 0 : -1, now);
    }

    finish(reason, winner, now) {
        this.phase = 'over'; this.reason = reason; this.winner = winner; this.died = now; this.until = now + this.s.partySecs * 1000;
        if (/stopped|nobody was playing/i.test(reason)) return;
        if (night(now) !== this.bestNight) { this.best = { name: '', score: 0 }; this.bestNight = night(now); this.bestBefore = 0; }
        const top = this.top();
        if (!top) return;
        if (top.score > this.best.score) { this.best = { name: top.name, score: top.score }; this.newBest = this.bestBefore > 0; }
        if (top.score > this.record.score) { this.record = { name: top.name, score: top.score }; this.newRecord = this.recordBefore > 0; }
    }

    top() { return this.players.filter((p) => !p.left).reduce((a, p) => (!a || p.score > a.score ? p : a), null); }

    /** how bright the game still is on the lights, 0 to 1: a game stopped gives the lights back at once; the end blinks
     * 3 s and fades out */
    lights(now) {
        if (this.phase !== 'over') return 1;
        if (/stopped|nobody was playing/i.test(this.reason)) return 0;
        const end = Math.min(this.until, this.died + 4000);
        return Math.max(0, Math.min(1, (end - now) / 1000));
    }

    /** what happened, for the ending: a new record or best of the night, a race won, running till the time was up, a bump */
    outcome() {
        if (this.phase !== 'over' || /stopped|nobody was playing/i.test(this.reason)) return null;
        const best = this.top();
        if (!best) return null;
        const col = (p) => colourName(p.slot === 1 ? this.s.colorDeer2 : this.s.colorDeer);
        const vars = { winner: best.name, colour: col(best), score: best.score };
        if (this.newRecord || this.newBest) return { kind: 'record', vars };
        if (this.mode === 'two' && this.players.length === 2) {
            const w = this.players[this.winner];
            return w ? { kind: 'win', vars: { winner: w.name, colour: col(w), score: w.score } } : null;
        }
        return { kind: this.reason === 'Time is up!' ? 'win' : 'lose', vars };
    }

    /** the run for the statistics (player.mjs sends it when it ends): null when it did not really end */
    statResult() {
        if (!this.players.length || /stopped|nobody was playing/i.test(this.reason)) return null;
        const w = this.winner === 0 || this.winner === 1 ? this.players[this.winner] : null;
        return { players: this.players.map((p) => ({ name: p.name, score: p.score })), winner: w ? w.name : '', cpuWon: false, what: this.s.difficulty };
    }

    /** the next phone in line, when nothing is on (phones not heard for a while lose their turn) */
    nextInLine(now) {
        while (this.line.length) {
            const e = this.line.shift();
            if (now - e.seen > LINE_AWAY_MS) continue;
            if (e.ctl === 'body' && !sensor.ok()) e.ctl = 'tap';
            this.begin(e, now);
            return;
        }
    }

    step(now) {
        this.useSensor(now);
        if (this.phase === 'over') { if (now > this.until) this.reset(); else return; }
        if (this.phase === 'idle') { if (this.line.length) this.nextInLine(now); return; }
        if (this.phase === 'waiting') {
            if (now > this.waitEndsAt) this.start(now);   // nobody joined: alone
            return;
        }
        if (now > this.endsAt) { this.end(now, true); return; }
        if (this.phase === 'ready') {
            if (this.mode === 'two' && now >= this.startsAt) this.go(now);
            else if (this.mode === 'one' && now - this.t0 > READY_MS) { this.finish('Nobody was playing.', -1, now); return; }
            if (this.phase === 'ready') { this.sim = now; return; }
        }
        if (now - this.sim > 250) this.sim = now - 250;   // a stall is not caught up all at once
        while (this.sim + DT <= now && this.phase === 'playing') {
            this.sim += DT;
            const v = this.speed(this.sim);
            for (const p of this.players) this.physics(p, this.sim, DT / 1000, v);
            this.course(this.sim);
            if (this.players.every((p) => p.out)) { this.end(this.sim); return; }
        }
    }

    saveState() { return { best: this.best, night: this.bestNight, record: this.record }; }
    restore(st) {
        if (!st || typeof st !== 'object') return;
        const ok = (b) => b && typeof b === 'object' && Number.isInteger(b.score) && b.score >= 0 && b.score < 1e7;
        if (ok(st.record)) this.record = { name: cleanName(st.record.name, 'Player'), score: st.record.score };
        if (typeof st.night === 'string' && /^\d{4}-\d\d-\d\d$/.test(st.night) && ok(st.best)) { this.best = { name: cleanName(st.best.name, 'Player'), score: st.best.score }; this.bestNight = st.night; }
    }

    message() {
        const ps = this.players, n = ps[0]?.name ?? 'Player';
        if (this.phase === 'idle') return THEME.idle ?? 'Run, reindeer, run!';
        if (this.phase === 'waiting') return `${n} is waiting for a friend to race.`;
        if (this.phase === 'ready') return this.mode === 'two' ? 'Get ready…' : `${n}: jump to start running!`;
        if (this.phase === 'playing') return ps.map((p) => `${p.name}: ${p.score}`).join(' – ');
        if (/stopped|nobody was playing/i.test(this.reason)) return this.reason;
        const rec = this.newRecord ? ' New record! 🏆' : this.newBest ? ' Best of the night! 🏆' : '';
        if (this.mode === 'two' && ps.length === 2) {
            const w = ps[this.winner];
            return `${this.reason} ${w ? w.name + ' wins' : 'A draw'}: ${ps[0].score} – ${ps[1].score}.${rec}`;
        }
        return `${this.reason} ${n} scored ${ps[0]?.score ?? 0}.${rec}`;
    }

    status(now = Date.now()) {
        const tonight = this.bestNight === night(now);
        return { game: this.id, mode: this.mode, two: this.twoOk(), ways: this.ways(),
            players: this.players.map((p) => ({ id: p.id, name: p.name, score: p.score, bells: p.bells, lives: p.lives, out: p.out, ctl: p.ctl, body: p.body, ducking: now < p.duckUntil })),
            line: this.line.map((e) => ({ id: e.id, name: e.name })), useLine: !!this.s.useLine,
            livesMax: this.s.lives === 1 ? 1 : 3, level: this.s.difficulty, winner: this.winner,
            best: tonight ? this.best.score : 0, bestName: tonight ? this.best.name : '', record: this.record.score, recordName: this.record.name,
            newBest: this.newBest, newRecord: this.newRecord,
            startsAt: this.phase === 'ready' && this.startsAt ? this.startsAt : null, waitEndsAt: this.phase === 'waiting' ? this.waitEndsAt : null,
            endsAt: this.phase === 'playing' ? this.endsAt : null, sensor: sensor.state() };
    }

    render(out, w, h, now) {
        const set = painter(out, w, h), t = now / 1000;
        this.size(w, h);
        const lanes = this.lanes();
        const over = this.phase === 'over';
        const runners = this.players.length ? this.players : [null];
        lanes.forEach((ln, i) => this.drawLane(set, ln, runners[i] ?? null, now, t, over));
        // the end: gold sparkles for a win, a record or the best of the night
        if (over && (this.newBest || this.newRecord || this.reason === 'Time is up!' || (this.mode === 'two' && this.winner >= 0 && this.winner < 2))) {
            for (let i = 0; i < 24; i++) {
                const k = Math.sin(t * 6 + i * 1.7);
                if (k > 0.3) set(hash(i + Math.floor(t * 2)) * w, hash(i + 50 + Math.floor(t * 2)) * h, GOLD, k);
            }
        }
    }

    drawLane(set, ln, p, now, t, over) {
        const P = ln.P, W = ln.w, top = ln.top, laneBot = ln.y0 + P;
        const RX = this.rx(ln.view), cam = p ? p.dist : 0;
        const px = (x) => (x - cam) * P;                          // world x -> pixels (the runner is at its dist + RX)
        const py = (y) => ln.y0 + P - (GROUND + y) * P;           // height above the ground -> pixels
        const box = (x1, y1, x2, y2, c, k = 1, min = false) => {  // a box in pixels, cut to the lane's area
            let a = Math.max(0, Math.round(x1)), b = Math.min(W, Math.round(x2));
            let c1 = Math.max(top, Math.round(y1)), d = Math.min(laneBot, Math.round(y2));
            if (min) { if (b <= a && a < W) b = a + 1; if (d <= c1 && c1 < laneBot) d = c1 + 1; }
            for (let y = c1; y < d; y++) for (let x = a; x < b; x++) set(x, y, c, k);
        };
        // a picture of cells in a box of pixels (stretched; tile: cells kept square, repeated across)
        const pic = (rows, x1, y1, x2, y2, pal, tile = false, k = 1) => {
            const R = rows.length, C = rows[0].length, ch = (y2 - y1) / R, cw = tile ? ch : (x2 - x1) / C;
            if (y2 - y1 < 2.5 || x2 - x1 < 1.5) { box(x1, y1, x2, y2, pal.P ?? pal.Y ?? WHITE, k, true); return; }
            const n = tile ? Math.ceil((x2 - x1) / cw) : C;
            for (let cy = 0; cy < R; cy++) for (let cx = 0; cx < n; cx++) {
                const c = rows[cy][cx % C];
                if (c === '.' || !pal[c]) continue;
                box(x1 + cx * cw, y1 + cy * ch, Math.min(x2, x1 + (cx + 1) * cw), y1 + (cy + 1) * ch, pal[c], k);
            }
        };
        // the back: far rooftops drifting slowly, then snow (a theme pack: its own drift)
        if (this.s.roofs && ROOFS && P >= 8) {
            const sc = cam * 0.3, seg = 0.35;
            for (let i = Math.floor(sc / seg) - 1; i < (sc + ln.view) / seg + 1; i++) {
                const hh = 0.1 + 0.25 * hash(i * 3.1), x1 = (i * seg - sc) * P, x2 = x1 + seg * P * (0.7 + 0.3 * hash(i + 9));
                box(x1, py(hh), x2, py(0), ROOFS, 0.45);
                // a dim window now and then (orange, never as bright as a bell)
                if (hash(i * 7.7) > 0.5 && P >= 12) box(x1 + (x2 - x1) * 0.4, py(hh * 0.55), x1 + (x2 - x1) * 0.4 + Math.max(1, P / 25), py(hh * 0.55) + Math.max(1, P / 25), [255, 140, 40], 0.25);
            }
        }
        if (this.s.snow && BACK !== 'none') {
            const n = Math.max(5, Math.round(ln.view * 6)), fs = Math.max(1, Math.round(P / 30)), V = ln.view;
            for (let i = 0; i < n; i++) {
                const fx = ((((hash(i) * V - cam * (0.25 + 0.2 * hash(i + 7)) + Math.sin(t * 0.8 + i) * 0.02) % V) + V) % V);
                let fy = (hash(i + 3) + t * (0.05 + 0.05 * hash(i + 11))) % 1, col = WHITE, k = 0.16 + 0.14 * hash(i + 5);
                if (BACK === 'bubbles') { fy = 1 - fy; col = [150, 210, 255]; }
                else if (BACK === 'stars') { fy = hash(i + 3) * 0.85; col = [255, 245, 190]; k *= 0.4 + 0.9 * (0.5 + 0.5 * Math.sin(t * (1.5 + hash(i + 9) * 2) + i)); }
                else if (BACK === 'bats') { fy = (hash(i + 3) * 0.8 + Math.sin(t * 2 + i) * 0.03 + 1) % 1; col = [150, 90, 230]; }
                else if (BACK === 'confetti') col = CONFETTI[i % CONFETTI.length];
                else if (BACK === 'petals') col = [255, 150, 200];
                else if (BACK === 'hearts') col = i % 2 ? [255, 70, 110] : [255, 150, 200];
                else if (BACK === 'leaves') col = i % 2 ? [230, 110, 20] : [200, 160, 30];
                const X = fx * P, Y = ln.y0 + fy * (1 - GROUND) * P;
                box(X, Y, X + fs, Y + fs, col, k);
            }
        }
        // the ground: snow on a roof, with a darker edge now and then
        box(0, py(0), W, laneBot, GROUND_C, 0.55, true);
        for (let x = Math.floor(cam * 3) - 1; x < (cam + ln.view) * 3 + 1; x++) if (hash(x) > 0.75) box(px(x / 3), py(0) + Math.max(1, P * 0.05), px(x / 3) + Math.max(1, P * 0.08), laneBot, GROUND_C, 0.3);
        // what is in the way
        const low = hexRgb(this.s.colorLow), lowD = low.map((v) => v * 0.55), ice = hexRgb(this.s.colorHigh), bell = hexRgb(this.s.colorBell);
        const PAL = { P: low, D: lowD, R: [255, 205, 70], W: [235, 240, 255], O: [255, 130, 20], K: [40, 40, 50], G: [30, 150, 60], T: [120, 72, 30], S: [130, 130, 140], U: [255, 120, 10] };
        for (const o of this.obs) {
            const x1 = px(o.x), x2 = px(o.x + o.w);
            if (x2 < 0 || x1 > W) continue;
            const dim = p && o.hit[p.slot] ? 0.4 : 1;
            if (o.lvl !== 'high') { pic(PICS[o.kind] ?? PICS.present, x1, py(o.h), x2, py(0), PAL, o.lvl === 'long', dim); continue; }
            const y2 = py(o.h), y1 = ln.y0;
            if (o.kind === 'icicles' || o.kind === 'web') {
                const col = o.kind === 'web' ? [200, 200, 210] : ice;
                const cols = Math.max(1, Math.round((x2 - x1) / Math.max(1, P / 20)));
                const cw = (x2 - x1) / cols;
                for (let i = 0; i < cols; i++) {
                    const short = (i + o.seed) % 2 ? Math.min(P * 0.06, (y2 - y1) * 0.3) : 0;
                    const a = x1 + i * cw, b = x1 + (i + 1) * cw;
                    if (o.kind === 'web' && i % 2) { box(a, y1, b, y1 + (y2 - y1) * (0.3 + 0.4 * hash(o.seed + i)), col, 0.35 * dim); continue; }
                    box(a, y1, b, y2 - short, col, 0.75 * dim, true);
                    box(a, y2 - short - Math.max(1, P / 25), b, y2 - short, WHITE, 0.9 * dim, true);
                }
                if (o.kind === 'web') box(x1, y2 - Math.max(1, P / 15), x2, y2, [40, 40, 40], dim, true);   // a spider at the bottom
            } else if (o.kind === 'branch') {
                box(x1, y1, x2, y2, [20, 120, 50], 0.85 * dim, true);
                const bar = y1 + (y2 - y1) * 0.55;
                box(x1, bar, x2, bar + Math.max(1, P / 18), [110, 70, 30], dim, true);
                for (let i = 0; i < 5; i++) { const sx = x1 + (x2 - x1) * hash(o.seed + i); box(sx, y1 + (y2 - y1) * hash(o.seed + i + 9) * 0.5, sx + Math.max(1, P / 25), y1 + (y2 - y1) * hash(o.seed + i + 9) * 0.5 + Math.max(1, P / 25), WHITE, 0.8 * dim); }
                box(x1, y2 - Math.max(1, P / 25), x2, y2, [10, 90, 35], dim, true);
            } else {   // a garland: strands of tinsel with little lights blinking
                const cols = Math.max(1, Math.round((x2 - x1) / Math.max(1, P / 20)));
                const cw = (x2 - x1) / cols;
                for (let i = 0; i < cols; i++) {
                    const a = x1 + i * cw;
                    box(a, y1, a + cw, y2, i % 2 ? ice : [255, 205, 70], 0.55 * dim, true);
                    const on = Math.floor(t * 3 + i) % 3;
                    const ly = y1 + (y2 - y1) * (0.35 + 0.15 * (i % 3));
                    box(a, ly, a + cw, ly + Math.max(1, P / 20), CONFETTI[(i + on) % CONFETTI.length], dim, true);
                }
                box(x1, y2 - Math.max(1, P / 25), x2, y2, [255, 205, 70], dim, true);
            }
        }
        // the bells (gone once picked up on this lane), and their sparkles
        const BP = { Y: bell, X: bell.map((v) => v * 0.55), W: WHITE };
        for (const b of this.bells) {
            if (p && b.got[p.slot]) continue;
            const s = 0.12 * P, cx = px(b.x), cy = py(b.y) + Math.sin(t * 4 + b.x * 7) * P * 0.015;
            if (cx < -s || cx > W + s) continue;
            pic(PRIZES[PRIZE], cx - s / 2, cy - s / 2, cx + s / 2, cy + s / 2, BP, false, 0.85 + 0.15 * Math.sin(t * 8 + b.x));
        }
        for (const s of this.sparks) {
            if (!p || s.slot !== p.slot) continue;
            const a = (now - s.at) / 600, r = a * 0.15;
            for (let i = 0; i < 6; i++) { const ang = i * Math.PI / 3; box(px(s.x + Math.cos(ang) * r), py(s.y + Math.sin(ang) * r), px(s.x + Math.cos(ang) * r) + 1, py(s.y + Math.sin(ang) * r) + 1, GOLD, 1 - a, true); }
        }
        if (!p) return;
        // the runner: legs running on the ground, blinking just after a bump, white flashes when it is out
        const flash = p.out && !p.left && now - p.hitAt < 3000 && Math.floor((now - p.hitAt) / 200) % 2 === 0;
        const blink = !p.out && now < p.safeUntil && Math.floor(now / 120) % 2 === 0;
        if (!blink && !p.left) {
            const duck = now < p.duckUntil, big = P >= 30;
            const rows = duck ? (big ? RUN.bigDuck : RUN.smallDuck) : (big ? RUN.big : RUN.small);
            const [sw, sh] = duck ? SIZE.duck : SIZE.stand;
            const bob = this.phase === 'ready' ? Math.abs(Math.sin(t * 3)) * 0.03 : 0;
            const x1 = px(p.dist + RX), y1 = py(p.y + sh + bob), cw = sw * P / rows[0].length, ch = sh * P / rows.length;
            const body = hexRgb(p.slot === 1 ? this.s.colorDeer2 : this.s.colorDeer), nose = hexRgb(this.s.colorNose);
            const glow = 0.75 + 0.25 * Math.sin(t * 6);
            const frame = p.y === 0 && this.phase === 'playing' && now >= p.stunUntil ? Math.floor(p.dist * 9) % 2 : 0;
            const dimOut = p.out ? 0.45 : 1;
            rows.forEach((r, cy) => [...r].forEach((c, cx) => {
                if (c === '.') return;
                const col = flash ? WHITE : c === 'N' ? nose : c === 'A' ? DECO : c === 'L' ? body.map((v) => v * 0.6) : c === 'H' ? (HEAD ?? body.map((v) => Math.min(255, v * 1.15))) : body;
                const dx = c === 'L' && frame ? 1 : 0;
                box(x1 + (cx + dx) * cw, y1 + cy * ch, x1 + (cx + dx + 1) * cw, y1 + (cy + 1) * ch, col, (c === 'N' && !flash ? glow : 1) * dimOut, true);
            }));
            if (!big && !duck && P >= 16 && !flash) {   // little antlers over the head when there is room
                const hx = x1 + 2 * cw, a = Math.max(1, Math.round(ch / 2));
                box(hx, y1 - a, hx + 1, y1, DECO, dimOut); box(hx + cw - 1, y1 - a, hx + cw, y1, DECO, dimOut);
            }
            if (big && !flash) {   // an eye
                const [ex, ey] = duck ? [8, 0] : [6, 1], e = Math.max(1, Math.round(cw / 3));
                box(x1 + ex * cw + cw * 0.2, y1 + ey * ch + ch * 0.2, x1 + ex * cw + cw * 0.2 + e, y1 + ey * ch + ch * 0.2 + e, [10, 10, 10]);
            }
        }
        // the lives left (little red dots, top right of the lane), and the countdown of a race (dots that go)
        if (this.s.lives !== 1 && !p.out) for (let i = 0; i < p.lives; i++) {
            const d = Math.max(1, Math.round(P / 12)), x = W - (i + 1) * (d + 1) - 1;
            box(x, ln.y0 + 1, x + d, ln.y0 + 1 + d, [255, 40, 60]);
        }
        if (this.phase === 'ready' && this.mode === 'two') {
            const left = Math.max(0, Math.ceil((this.startsAt - now) / 1000)), d = Math.max(1, Math.round(P / 8));
            for (let i = 0; i < left; i++) { const x = W / 2 + (i - left / 2) * (d * 2); box(x, ln.y0 + P * 0.3, x + d, ln.y0 + P * 0.3 + d, GOLD); }
        }
    }
}
