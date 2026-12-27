// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Sleigh Dash: a snowy road scrolls down the matrix and one sleigh (or two, from two phones) at the bottom changes lane
 * to dodge trees, snowmen and rocks and to grab presents. The road is cut into lanes from the matrix's size (3 to 7), and
 * everything is kept in lanes and fractions of the road's height, so the game plays the same on 9 x 12 or 400 x 300.
 */

import { cleanEnd, colourName } from './ending.mjs';
import { hexRgb, hsv, painter, cleanName, num, hex, pick } from './player.mjs';
import { onScreen } from './lights.mjs';
import { sensor, SENSOR_DEFAULTS, cleanSensor } from './sensor.mjs';
import { THEME } from './theme.mjs';
import { OBSTACLES, PRIZES, VEHICLES, COLOURS } from './pictures.mjs';

// the season (theme.mjs: empty for Christmas): what races, what is in the way, what is picked up, the scenery's colours
const VEHICLE = THEME.vehicle ?? 'sleigh', VEHICLES_WORD = THEME.vehicles ?? 'sleighs';
const PICTURE = Object.hasOwn(VEHICLES, THEME.picture ?? '') ? THEME.picture : 'sleigh';
const ACCENT = typeof THEME.accent === 'string' ? hexRgb(THEME.accent) : undefined;
const PRIZE = Object.hasOwn(PRIZES, THEME.prize ?? '') ? THEME.prize : 'present';
const tint = (v, d) => (typeof v === 'string' && /^[0-9a-fA-F]{6}$/.test(v) ? hexRgb(v) : d);

export const minSize = { w: 9, h: 12 };
// seconds an obstacle takes to cross the road: at the start, at the fastest (reached after RAMP_MS)
const SPEEDS = { slow: [3.4, 1.7], normal: [2.7, 1.25], fast: [2.1, 0.95] };
const RAMP_MS = 150000;
const GIFT_POINTS = 25, SCREEN_POINTS = 10;   // a present; one road's height of distance
const HIT_MS = 1600;                          // blinking, and safe, after a crash
// 📱 tilt and 🧍 body: a position across the road (0 = left, 1 = right) picks a lane; it must go this part of a lane
// past the lane's edge to change it (so a hand or a body on an edge does not flicker), and the sleigh slides there one
// lane at a time (MOVE_MS each), stopped by the other sleigh like the buttons
const HYST = 0.3, MOVE_MS = 60;
const DEFAULTS = { ...SENSOR_DEFAULTS, target: '', speed: 'normal', lives: 3, twoPlayer: true, waitSecs: 30,
    maxMinutes: 4, partySecs: 8, color1: THEME.color1 ?? 'ff2020', color2: THEME.color2 ?? '2bb7ff', colorTree: THEME.colorTree ?? '20d040', colorGift: THEME.colorGift ?? 'ff4fd8' };

function cleanGame(raw) {
    const s = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim();
    if (typeof raw.speed === 'string' && Object.hasOwn(SPEEDS, raw.speed)) s.speed = raw.speed;
    s.lives = num(raw.lives, 1, 9, s.lives);
    if (typeof raw.twoPlayer === 'boolean') s.twoPlayer = raw.twoPlayer;
    s.waitSecs = num(raw.waitSecs, 10, 120, s.waitSecs);
    s.maxMinutes = num(raw.maxMinutes, 1, 20, s.maxMinutes);
    s.partySecs = num(raw.partySecs, 3, 30, s.partySecs);
    for (const k of ['color1', 'color2', 'colorTree', 'colorGift']) s[k] = hex(raw[k], s[k]);
    cleanSensor(raw, s);
    return s;
}

export const END_TEXTS = {"endWinText": THEME.endWinText ?? `{winner} wins the ${THEME.race ?? 'sleigh race'}!`, "endLoseText": THEME.endLoseText ?? "Crashed out! {score} points", "endRecordText": THEME.endRecordText ?? "New record: {score}!"};
export function cleanSettings(raw) { return cleanEnd(raw, cleanGame(raw), END_TEXTS); }

/** the road on a w x h matrix: lanes, their width, the sprites' size and where the sleighs ride */
export function geometry(w, h) {
    const lwT = Math.max(3, Math.ceil(h / 5));                   // a lane about a fifth of the height
    const road = Math.min(w, Math.max(9, Math.round(h * 1.25)));  // a wide matrix keeps snowy fields at the sides
    const L = Math.max(3, Math.min(7, Math.floor(road / lwT)));
    const lw = Math.max(3, Math.floor(road / L));
    const m = lw >= 8 ? Math.round(lw * 0.1) : 0;
    const sw = Math.max(1, lw - 1 - 2 * m);
    const sh = Math.max(2, Math.min(sw, Math.floor(h / 5)));
    const ox = Math.floor((w - (L * lw + 1)) / 2);
    const bm = h >= 16 ? Math.round(h * 0.05) : 1;
    return { w, h, L, lw, m, sw, sh, ox, sy: h - sh - bm };
}

const KINDS = Array.isArray(THEME.obstacles) && THEME.obstacles.length && THEME.obstacles.every((k) => Object.hasOwn(OBSTACLES, k)) ? THEME.obstacles : ['tree', 'snowman', 'rock'];
const ctlOf = (d) => (d && (d.control === 'tilt' || d.control === 'body') ? d.control : 'finger');
const NO_SENSOR = 'The body sensor is not answering: play with the finger or tilt.';
const BANK = tint(THEME.bank, [150, 165, 200]), LANE = tint(THEME.lane, [40, 50, 90]);
const FIELD = [tint(THEME.field?.[0], [10, 110, 30]), tint(THEME.field?.[1], [40, 45, 60])];   // pines and drifts

export class Game {
    static heartbeat = true;   // a waiting player whose page was closed is taken out (player.mjs)
    constructor(s) { this.s = s; this.id = 0; this.best = 0; this.statusMs = 250; this.g = geometry(minSize.w, minSize.h); this.reset(); }

    size(w, h) {
        if (!(w >= minSize.w && h >= minSize.h)) return;
        const L0 = this.g.L;
        this.g = geometry(Math.floor(w), Math.floor(h));
        if (this.g.L === L0) return;
        if (this.phase === 'ready' || this.phase === 'waiting') this.place();
        else { for (const p of this.players) p.lane = Math.min(p.lane, this.g.L - 1); this.unclash(); }
        for (const o of this.obs) o.lane = Math.min(o.lane, this.g.L - 1);
        this.safes = this.safes.map((v, i) => Math.min(v, this.g.L - this.safes.length + i));
    }

    reset() {
        this.phase = 'idle';
        this.mode = '';
        this.players = [];
        this.obs = []; this.bursts = [];
        this.scroll = 0; this.nextRow = 0; this.safes = [1];
        this.winner = -1; this.reason = '';
        this.t0 = 0; this.startsAt = 0; this.endsAt = 0; this.waitEndsAt = 0; this.died = 0; this.until = 0; this.last = 0; this.bestBefore = 0;
    }

    alive() { return this.players.filter((p) => !p.out); }

    /** the sleighs at their starting lanes, in the middle of the road */
    place() {
        const L = this.g.L;
        if (this.players.length === 1) this.players[0].lane = Math.floor((L - 1) / 2);
        else this.players.forEach((p, i) => { p.lane = Math.floor(L / 2) - 1 + i; });
        this.safes = this.players.length === 2 ? this.players.map((p) => p.lane) : [Math.floor((L - 1) / 2)];
    }
    /** two sleighs never share a lane (after the road got narrower) */
    unclash() {
        const a = this.players[0], b = this.players[1];
        if (a && b && !a.out && !b.out && a.lane === b.lane) { if (b.lane < this.g.L - 1) b.lane += 1; else a.lane -= 1; }
    }

    newPlayer(id, name, slot, ctl = 'finger') { return { id, name, slot, ctl, goal: -1, movedAt: 0, lane: 0, lives: this.s.lives, dist: 0, gifts: 0, score: 0, out: false, left: false, hitAt: -1e9 }; }

    handle(client, d, now) {
        const type = typeof d?.type === 'string' ? d.type : '';
        const me = this.players.findIndex((p) => p.id === client);
        const on = this.phase === 'ready' || this.phase === 'playing';
        if (type === 'new') {
            if (on || this.phase === 'waiting') return 'A race is already on. Wait for it to end.';
            const two = d.mode === 'two';
            if (two && !this.s.twoPlayer) return 'Racing a friend is switched off.';
            if (ctlOf(d) === 'body' && !sensor.ok()) return NO_SENSOR;
            this.reset();
            this.id += 1;
            this.mode = two ? 'two' : 'one';
            this.players = [this.newPlayer(client, cleanName(d.name, 'Player 1'), 0, ctlOf(d))];
            if (two) { this.phase = 'waiting'; this.waitEndsAt = now + this.s.waitSecs * 1000; this.place(); }
            else this.start(now);
            return '';
        }
        if (type === 'join') {
            if (this.phase !== 'waiting') return `There is no race waiting for a second ${VEHICLE}.`;
            if (me >= 0) return 'You are already in this race. Ask a friend to join from their phone.';
            if (ctlOf(d) === 'body' && !sensor.ok()) return NO_SENSOR;
            this.players.push(this.newPlayer(client, cleanName(d.name, 'Player 2'), 1, ctlOf(d)));
            this.start(now);
            return '';
        }
        if (type === 'start') {
            if (this.phase !== 'waiting' || me !== 0) return '';
            this.mode = 'one';
            this.start(now);
            return '';
        }
        if (type === 'move') {
            if (!on) return '';
            if (me < 0) return 'You are watching this race.';
            const p = this.players[me];
            if (p.out) return '';
            const dd = d.d;
            if (dd !== 1 && dd !== -1) return '';
            const to = p.lane + dd;
            if (to < 0 || to >= this.g.L) return '';
            if (this.players.some((q) => q !== p && !q.out && q.lane === to)) return '';   // the other sleigh is there
            p.lane = to; p.goal = -1;   // a tap or a key wins over the tilt until the phone moves again
            if (this.phase === 'playing') this.collide(now);
            return '';
        }
        if (type === 'go') {   // 📱 tilt: where the phone points across the road, 0 to 1
            if (!on) return '';
            if (me < 0) return 'You are watching this race.';
            const p = this.players[me];
            if (p.out || p.ctl === 'body' || typeof d.x !== 'number' || !Number.isFinite(d.x)) return '';
            this.aim(p, d.x);
            return '';
        }
        if (type === 'quit') {
            if (me < 0) return '';
            if (this.phase === 'waiting') { this.reset(); return ''; }
            if (!on) return '';
            const p = this.players[me];
            p.out = true; p.left = true; p.lives = 0;
            if (!this.alive().length) this.end(now);
            return '';
        }
        return '';
    }

    /** a position across the road (0 to 1) -> the lane the sleigh heads for, kept until the position is clearly past
     * the lane's edge (HYST of a lane) */
    aim(p, x) {
        const L = this.g.L, u = Math.max(0, Math.min(1, x));
        const k = p.goal >= 0 && p.goal < L ? p.goal : p.lane;
        if (u < (k - HYST) / L || u > (k + 1 + HYST) / L) p.goal = Math.max(0, Math.min(L - 1, Math.floor(u * L)));
        else if (p.goal < 0 || p.goal >= L) p.goal = k;
    }

    /** sleighs heading for a lane (tilt, body) slide there one lane at a time; the other sleigh blocks the way */
    slide(now) {
        for (const p of this.players) {
            if (p.out || p.goal < 0 || p.goal === p.lane || now - p.movedAt < MOVE_MS) continue;
            const to = p.lane + Math.sign(p.goal - p.lane);
            if (to < 0 || to >= this.g.L || this.players.some((q) => q !== p && !q.out && q.lane === to)) continue;
            p.lane = to; p.movedAt = now;
        }
    }

    /** 🧍 the body sensor: where each body player stands across the play area picks their lane. Two body players: the
     * person on the left drives the left sleigh (player 1 starts on the left), the one on the right the right sleigh;
     * one person seen goes to the body player whose sleigh is nearest. Alone, the person nearest the middle plays. */
    useSensor(now) {
        sensor.configure(this.s);
        const on = this.phase === 'ready' || this.phase === 'playing';
        const body = on ? this.players.filter((p) => p.ctl === 'body' && !p.out) : [];
        sensor.tick(now, !body.length);
        if (!body.length) return;
        if (body.length === 1) { const pos = sensor.player(0, 1); if (pos) this.aim(body[0], pos.u); return; }
        const ps = sensor.people();
        if (ps.length >= 2) {
            const a = ps[0], b = ps[ps.length - 1];
            const [l, r] = body[0].slot <= body[1].slot ? body : [body[1], body[0]];
            this.aim(l, a.u); this.aim(r, b.u);
        } else if (ps.length === 1) {
            const u = ps[0].u, at = (p) => Math.abs((p.lane + 0.5) / this.g.L - u);
            this.aim(at(body[0]) <= at(body[1]) ? body[0] : body[1], u);
        }
    }

    start(now) {
        this.place();
        for (const p of this.players) { p.goal = -1; p.movedAt = 0; }
        this.phase = 'ready'; this.t0 = now; this.startsAt = now + 3000; this.waitEndsAt = 0;
        this.endsAt = now + 3000 + this.s.maxMinutes * 60000;
        this.bestBefore = this.best;
        this.obs = []; this.bursts = []; this.scroll = 0; this.nextRow = 0.35; this.last = now;
    }

    /** the race is over when every sleigh is out (or the time is up) */
    end(now, timeUp = false) {
        const ps = this.players, stayed = ps.filter((p) => !p.left);
        if (!stayed.length) return this.finish('You stopped the game.', -1, now);
        if (this.mode === 'two' && ps.length === 2) {
            let w = -1;
            if (stayed.length === 1) w = stayed[0].slot;   // the other left
            else if (ps[0].score !== ps[1].score) w = ps[0].score > ps[1].score ? 0 : 1;
            else w = 2;   // a draw
            return this.finish(timeUp ? 'Time is up!' : `Both ${VEHICLES_WORD} are out!`, w, now);
        }
        return this.finish(timeUp ? 'Time is up!' : 'Crashed out!', timeUp ? 0 : -1, now);
    }

    finish(reason, winner, now) {
        this.phase = 'over'; this.reason = reason; this.winner = winner; this.died = now; this.until = now + this.s.partySecs * 1000;
        for (const p of this.players) this.best = Math.max(this.best, p.score);
    }

    /** how bright the game still is on the lights, 0 to 1 (player.mjs gives the lights back to the show at 0, and the phones
     * still show the result until the end): a race stopped gives the lights back at once; the end blinks 3 s and fades out. */
    lights(now) {
        if (this.phase !== 'over') return 1;
        if (this.reason === 'You stopped the game.') return 0;
        const end = Math.min(this.until, this.died + 4000);
        return Math.max(0, Math.min(1, (end - now) / 1000));
    }

    top() { return this.players.filter((p) => !p.left).reduce((a, p) => (!a || p.score > a.score ? p : a), null); }

    /** what happened, for the ending: a new best score, a win (the time up alone, or the better of two), or a crash */
    outcome() {
        if (this.reason === 'You stopped the game.' || this.phase !== 'over') return null;
        const s = this.s, best = this.top();
        if (!best) return null;
        const colour = colourName(best.slot === 1 ? s.color2 : s.color1);
        const vars = { winner: best.name, colour, score: best.score };
        if (this.bestBefore > 0 && best.score > this.bestBefore) return { kind: 'record', vars };
        if (this.mode === 'two' && this.players.length === 2) {
            if (this.winner === 2) return null;   // a draw
            const w = this.players[this.winner];
            return w ? { kind: 'win', vars: { winner: w.name, colour: colourName(w.slot === 1 ? s.color2 : s.color1), score: w.score } } : null;
        }
        return { kind: this.reason === 'Time is up!' ? 'win' : 'lose', vars };
    }

    /** the race for the statistics (player.mjs sends it when it ends): null when it did not really end */
    statResult() {
        if (this.reason === 'You stopped the game.' || !this.players.length) return null;
        const w = this.winner === 0 || this.winner === 1 ? this.players[this.winner] : null;
        return { players: this.players.map((p) => ({ name: p.name, score: p.score })), winner: w ? w.name : '', cpuWon: false, what: this.mode };
    }

    speed(now) {   // road heights a second
        const [a, b] = SPEEDS[this.s.speed] ?? SPEEDS.normal;
        const k = Math.max(0, Math.min(1, (now - this.startsAt) / RAMP_MS));
        return 1 / (a - (a - b) * k);
    }

    /** a new row of obstacles above the road: never in the safe lanes (one for each sleigh, in their order), which
     * drift by one lane at most from row to row, so there is always a way through */
    spawnRow(now) {
        const L = this.g.L, sf = this.safes, n = sf.length;
        for (let i = 0; i < n; i++) {
            if (Math.random() >= 0.6) continue;
            const v = sf[i] + (Math.random() < 0.5 ? -1 : 1);
            if (v >= i && v <= L - n + i && (i === 0 || v > sf[i - 1]) && (i === n - 1 || v < sf[i + 1])) sf[i] = v;
        }
        const free = [];
        for (let i = 0; i < L; i++) if (!sf.includes(i)) free.push(i);
        const hard = Math.max(0, Math.min(1, (now - this.startsAt) / RAMP_MS));
        let k = Math.min(free.length, 1 + Math.floor(Math.random() * (1 + hard * free.length * 0.8)));
        if (L - n >= 3 && k === free.length && hard < 0.5) k -= 1;   // never a wall but one gap early on
        const top = -this.g.sh / this.g.h - 0.02;
        for (let j = 0; j < k; j++) {
            const lane = free.splice(Math.floor(Math.random() * free.length), 1)[0];
            this.obs.push({ lane, f: top, kind: pick(KINDS) });
        }
        if (Math.random() < 0.4) this.obs.push({ lane: pick(sf), f: top, kind: 'gift' });
    }

    /** sleighs meeting what is in their lane */
    collide(now) {
        const g = this.g, tol = g.sh * 0.2;
        for (const p of this.players) {
            if (p.out) continue;
            for (const o of this.obs) {
                if (o.gone || o.lane !== p.lane) continue;
                const oy = o.f * g.h;
                if (!(oy < g.sy + g.sh - tol && oy + g.sh - tol > g.sy)) continue;
                if (o.kind === 'gift') { o.gone = true; p.gifts += 1; this.bursts.push({ lane: o.lane, f: o.f, at: now, gift: true }); continue; }
                if (now - p.hitAt < HIT_MS) continue;
                o.gone = true; p.hitAt = now; p.lives -= 1;
                this.bursts.push({ lane: o.lane, f: o.f, at: now, gift: false });
                if (p.lives <= 0) { p.lives = 0; p.out = true; }
            }
            p.score = Math.floor(p.dist) + p.gifts * GIFT_POINTS;
        }
        this.obs = this.obs.filter((o) => !o.gone);
        if (!this.alive().length) this.end(now);
    }

    step(now) {
        this.useSensor(now);
        if (this.phase === 'ready' || this.phase === 'playing') this.slide(now);
        if (this.phase === 'over') { if (now > this.until) this.reset(); return; }
        if (this.phase === 'waiting') { if (now > this.waitEndsAt) { this.mode = 'one'; this.start(now); } return; }
        if (this.phase === 'ready') { if (now < this.startsAt) return; this.phase = 'playing'; this.last = now; }
        if (this.phase !== 'playing') return;
        if (now > this.endsAt) { this.end(now, true); return; }
        let left = Math.max(0, Math.min(1000, now - this.last));
        this.last = now;
        while (left > 0 && this.phase === 'playing') {
            const dt = Math.min(25, left); left -= dt;
            const t = now - left;
            const df = this.speed(t) * dt / 1000;
            this.scroll += df;
            for (const o of this.obs) o.f += df;
            for (const p of this.players) if (!p.out) p.dist += df * SCREEN_POINTS;
            this.obs = this.obs.filter((o) => o.f < 1.05);
            if (this.scroll >= this.nextRow) {
                this.spawnRow(t);
                this.nextRow = this.scroll + Math.max(2.6 * this.g.sh / this.g.h, 0.3) * (0.9 + Math.random() * 0.4);
            }
            this.collide(t);
        }
        if (this.bursts.length) this.bursts = this.bursts.filter((b) => now - b.at < 600);
    }

    message() {
        const ps = this.players;
        if (this.phase === 'idle') return 'Start a race!';
        if (this.phase === 'waiting') return `${ps[0]?.name} is waiting for a second ${VEHICLE} to join.`;
        if (this.phase === 'ready') return 'Get ready…';
        if (this.phase === 'playing') return ps.map((p) => `${p.name}: ${p.score}`).join(' – ');
        if (this.reason === 'You stopped the game.') return 'The race was stopped.';
        if (this.mode === 'two' && ps.length === 2) {
            if (this.winner === 2) return `${this.reason} A draw at ${ps[0].score} points!`;
            const w = ps[this.winner];
            return `${this.reason} ${w?.name} wins with ${w?.score} points!`;
        }
        return `${this.reason} ${ps[0]?.name} scored ${ps[0]?.score ?? 0}.`;
    }

    status() {
        const s = this.s;
        return { game: this.id, mode: this.mode, two: s.twoPlayer, best: this.best, winner: this.winner,
            players: this.players.map((p) => ({ id: p.id, name: p.name, score: p.score, lives: p.lives, out: p.out, ctl: p.ctl })),
            sensor: sensor.state(), lanes: this.g.L,
            startsAt: this.phase === 'ready' ? this.startsAt : null, endsAt: this.phase === 'playing' ? this.endsAt : null,
            waitEndsAt: this.phase === 'waiting' ? this.waitEndsAt : null, colors: [s.color1, s.color2] };
    }

    // ---- drawing ----

    render(out, w, h, now) {
        if (w !== this.g.w || h !== this.g.h) this.size(w, h);
        const set = painter(out, w, h), g = this.g, s = this.s, t = now / 1000;
        const smooth = onScreen() && g.sw >= 6;
        const scrollPx = this.scroll * g.h;
        const roadL = g.ox, roadR = g.ox + g.L * g.lw;   // the two snowbank columns
        // the snowy fields at the sides: a few pines and drifts going by
        for (let x = 0; x < w; x++) {
            if (x >= roadL && x <= roadR) continue;
            for (let y = 0; y < h; y++) {
                const wy = Math.floor(y - scrollPx);
                const r = hash(x, wy);
                if (r < 0.012) set(x, y, FIELD[0]);
                else if (r < 0.05) set(x, y, FIELD[1]);
            }
        }
        const dash = Math.max(1, Math.round(g.sh / 2));
        for (let y = 0; y < h; y++) {
            set(roadL, y, BANK, 0.6 + 0.4 * (hash(1, Math.floor(y - scrollPx)) > 0.5));
            set(roadR, y, BANK, 0.6 + 0.4 * (hash(2, Math.floor(y - scrollPx)) > 0.5));
            if ((((Math.floor(y - scrollPx) % (dash * 2)) + dash * 2) % (dash * 2)) < dash) for (let i = 1; i < g.L; i++) set(g.ox + i * g.lw, y, LANE);
        }
        const cx = (lane) => g.ox + lane * g.lw + 1 + g.m;
        for (const o of this.obs) this.sprite(set, cx(o.lane), Math.round(o.f * g.h), o.kind, now, smooth);
        for (const b of this.bursts) {   // a crash or a present: sparks flying out
            const k = Math.max(0, 1 - (now - b.at) / 600), x0 = cx(b.lane) + g.sw / 2, y0 = b.f * g.h + g.sh / 2, r = (1 - k) * g.sw;
            for (let a = 0; a < 8; a++) set(x0 + Math.cos(a * 0.785) * r, y0 + Math.sin(a * 0.785) * r, b.gift ? hexRgb(s.colorGift) : [255, 255, 255], k);
        }
        // the sleighs (a second one blinking in its place while the race waits for it)
        const cols = [hexRgb(s.color1), hexRgb(s.color2)];
        const over = this.phase === 'over' && now - this.died < 3000;
        this.players.forEach((p) => {
            if (p.out && !(over && !p.left && Math.floor((now - this.died) / 250) % 2 === 0)) return;
            const blink = now - p.hitAt < HIT_MS && Math.floor((now - p.hitAt) / 120) % 2 === 0;
            const ready = this.phase === 'ready' && Math.floor((now - this.t0) / 333) % 2;
            if (blink) return;
            const won = this.phase === 'over' && (this.winner === p.slot || (this.mode === 'one' && this.reason === 'Time is up!'));
            const c = ready ? [255, 255, 255] : won ? hsv((t * 0.7) % 1, 0.6, 1) : cols[p.slot] ?? cols[0];
            this.sleigh(set, cx(p.lane), g.sy, c, smooth);
        });
        if (this.phase === 'waiting' && this.players[0] && Math.floor(t * 2) % 2) {
            const lane = Math.min(g.L - 1, this.players[0].lane + 1);
            this.sleigh(set, cx(lane), g.sy, cols[1].map((v) => v * 0.5), smooth);
        }
        // lives: dots along the top, player 1 from the left, player 2 from the right
        const dot = Math.max(1, Math.round(g.sw / 4));
        this.players.forEach((p) => {
            for (let i = 0; i < p.lives; i++) {
                const x = p.slot === 0 ? 1 + i * (dot + 1) : w - 1 - dot - i * (dot + 1);
                for (let dy = 0; dy < dot; dy++) for (let dx = 0; dx < dot; dx++) set(x + dx, 1 + dy, cols[p.slot] ?? cols[0]);
            }
        });
    }

    /** a sprite in a sw x sh box, from a shape (u, v from 0 to 1) -> a colour or null; soft edges on a screen */
    paint(set, x0, y0, shape, smooth) {
        const { sw, sh } = this.g, n = smooth ? 3 : 1;
        for (let dy = 0; dy < sh; dy++) for (let dx = 0; dx < sw; dx++) {
            let c = null, hits = 0;
            for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
                const k = shape((dx + (i + 0.5) / n) / sw, (dy + (j + 0.5) / n) / sh);
                if (k) { c = k; hits++; }
            }
            if (c) set(x0 + dx, y0 + dy, c, hits / (n * n));
        }
    }

    sprite(set, x0, y0, kind, now, smooth) {
        const { sw, sh } = this.g, box = { sw, sh, tiny: sw < 3 || sh < 3 }, s = this.s;
        let shape;
        if (kind === 'gift') {   // the prize, glowing
            const k = 0.65 + 0.35 * Math.sin(now / 130);
            shape = PRIZES[PRIZE](hexRgb(s.colorGift).map((x) => x * k), box);
        } else shape = OBSTACLES[kind](kind === KINDS[0] ? hexRgb(s.colorTree) : COLOURS[kind], box);
        this.paint(set, x0, y0, shape, smooth);
    }

    /** the vehicle (a sleigh for Christmas) seen from above, going up */
    sleigh(set, x0, y0, c, smooth) {
        const { sw, sh } = this.g;
        if (sw < 3 || sh < 3) { this.paint(set, x0, y0, () => c, false); return; }
        this.paint(set, x0, y0, VEHICLES[PICTURE](c, { sw, sh, tiny: false }, ACCENT), smooth);
    }
}

/** a steady pseudo-random number in 0..1 for a place (the scenery) */
function hash(x, y) {
    let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
