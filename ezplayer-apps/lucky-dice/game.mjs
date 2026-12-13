// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Lucky Dice: five dice, three rolls, a score sheet to fill, for 1 to 6 players, each on their own phone. The rules and
 * the computer are in dice.mjs; here are the table (seats, turns, the turn timer, players who leave), the lights and
 * the phones' events. Nothing here talks to the player (that is player.mjs).
 *
 * A turn: ROLL (the app rolls, never the phone: crypto.randomInt), tap dice to keep them, roll again (three rolls at
 * most), then pick a free box of the sheet. When the turn's time runs out the app rolls if nobody did and writes the
 * dice in the box worth most (the hard computer's choice, "a safe choice"). Empty seats can be played by the computer
 * (easy, normal or hard). A player who leaves, or misses their turns, is played by the computer or skipped (a setting).
 *
 * On the lights: the five dice as big as fit (pips drawn at any size, the dice kept marked), whose turn it is in their
 * colour and the roll (1 to 3); between turns a short table of the names and totals; at the end the winner, with the
 * ending (sound, words, machine) and the best scores of the night.
 */

import { randomInt } from 'node:crypto';
import { cleanEnd } from './ending.mjs';
import { hexRgb, hsv, cleanName, num } from './player.mjs';
import { Text, plain, onScreen, smoothMask } from './lights.mjs';
import { CATS, CAT_NAMES, newSheet, free, score, options, total, upperSum, upperBonus, extraFor, pickBox, pickHold, BONUS_AT, BONUS, FIVE_BONUS } from './dice.mjs';
import { THEME } from './theme.mjs';

export const minSize = { w: 16, h: 8 };
export const SEAT_COLS = ['ff3030', '2b8cff', '39d353', 'ffd23f', 'ff4fd8', '35e0e0'];
const CPU_NAMES = ['Robo', 'Bolt', 'Chip', 'Pixel', 'Sparky', 'Gizmo', 'Byte', 'Nova'];
const TUMBLE_MS = 800, BETWEEN_MS = 2600, AWAY_MS = 1500;

const DEFAULTS = {
    target: '', fps: 20, brightness: 100, seats: 4, cpuFill: true, cpuLevel: 'normal', lobbySecs: 60, turnSecs: 60,
    awayAfter: 2, onLeave: 'cpu', partySecs: 10,
};
function cleanGame(raw) {
    const s = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim().slice(0, 200);
    s.fps = num(raw.fps, 5, 30, s.fps);
    s.brightness = num(raw.brightness, 10, 100, s.brightness);
    s.seats = num(raw.seats, 1, 6, s.seats);
    if (typeof raw.cpuFill === 'boolean') s.cpuFill = raw.cpuFill;
    if (['easy', 'normal', 'hard'].includes(raw.cpuLevel)) s.cpuLevel = raw.cpuLevel;
    s.lobbySecs = num(raw.lobbySecs, 15, 300, s.lobbySecs);
    s.turnSecs = num(raw.turnSecs, 0, 180, s.turnSecs);
    if (s.turnSecs > 0 && s.turnSecs < 15) s.turnSecs = 15;   // 0: no timer
    s.awayAfter = num(raw.awayAfter, 1, 5, s.awayAfter);
    if (['cpu', 'skip'].includes(raw.onLeave)) s.onLeave = raw.onLeave;
    s.partySecs = num(raw.partySecs, 3, 30, s.partySecs);
    return s;
}
export const END_TEXTS = { endWinText: THEME.endWinText ?? '{winner} wins with {score}!', endLoseText: THEME.endLoseText ?? '{winner} wins with {score}!',
    endRecordText: THEME.endRecordText ?? 'Best of the night: {winner}, {score}!' };
export function cleanSettings(raw) { return cleanEnd(raw, cleanGame(raw), END_TEXTS); }

const die = () => randomInt(1, 7);   // the app rolls, with crypto-quality randomness
// the night of a show runs past midnight: a "night" starts at noon
const night = (now) => { const d = new Date(now - 12 * 3600e3); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const catName = (c) => (THEME.cats && typeof THEME.cats[c] === 'string' ? THEME.cats[c] : CAT_NAMES[c]);
const col = (k, d) => hexRgb(/^[0-9a-f]{6}$/i.test(THEME[k] ?? '') ? THEME[k] : d);
const seatCol = (i) => hexRgb((Array.isArray(THEME.seats) && /^[0-9a-f]{6}$/i.test(THEME.seats[i] ?? '') ? THEME.seats[i] : null) ?? SEAT_COLS[i % SEAT_COLS.length]);

// ---------------------------------------------------------------------------------------- a 3 x 5 font ----
const F3 = {
    0: '75557', 1: '26227', 2: '71747', 3: '71317', 4: '55711', 5: '74717', 6: '74757', 7: '71122', 8: '75757', 9: '75717',
    A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227', J: '11152',
    K: '55655', L: '44447', M: '57755', N: '65555', O: '25552', P: '65644', Q: '25563', R: '65655', S: '34216', T: '72222',
    U: '55557', V: '55552', W: '55775', X: '55255', Y: '55222', Z: '71247', ' ': '00000', '!': '22202', '+': '02720',
    '-': '00700', '?': '61202', '.': '00002', ':': '02020', '/': '11244', "'": '22000', '&': '25253', '#': '57575',
};
const up = (t) => plain(t).toUpperCase();
export const textWidth = (t, sc = 1) => { const s = up(t); return s.length ? (s.length * 4 - 1) * sc : 0; };
/** text in the 3 x 5 font, top-left at x, y (smooth letters on a projector or a screen) */
function drawText(px, t, x, y, c, sc = 1, k = 1) {
    const s = up(t);
    for (let n = 0; n < s.length; n++) {
        const g = F3[s[n]] ?? F3['?'], x0 = x + n * 4 * sc;
        if (onScreen() && sc >= 2) {
            const m = smoothMask('ld' + g, 3, 5, sc, (cx, cy) => +g[cy] & (4 >> cx));
            for (let yy = 0; yy < 5 * sc; yy++) for (let xx = 0; xx < 3 * sc; xx++) { const a = m[yy * 3 * sc + xx]; if (a > 0.02) px.blend(x0 + xx, y + yy, c, a * k); }
            continue;
        }
        for (let r = 0; r < 5; r++) for (let cx = 0; cx < 3; cx++) if (+g[r] & (4 >> cx))
            for (let dy = 0; dy < sc; dy++) for (let dx = 0; dx < sc; dx++) px.set(x0 + cx * sc + dx, y + r * sc + dy, c, k);
    }
}
/** the longest start of t that fits in w pixels */
const fit = (t, w, sc = 1) => { let s = up(t); while (s && textWidth(s, sc) > w) s = s.slice(0, -1); return s.trimEnd(); };

/** a pixel writer on an RGB frame: set (k: brightness) and blend (a: 0..1 over what is there) */
function pixels(out, w, h) {
    return {
        set(x, y, c, k = 1) {
            x = Math.floor(x); y = Math.floor(y);
            if (x < 0 || y < 0 || x >= w || y >= h) return;
            const o = (y * w + x) * 3;
            out[o] = Math.min(255, c[0] * k); out[o + 1] = Math.min(255, c[1] * k); out[o + 2] = Math.min(255, c[2] * k);
        },
        blend(x, y, c, a) {
            x = Math.floor(x); y = Math.floor(y);
            if (x < 0 || y < 0 || x >= w || y >= h || a <= 0) return;
            if (!onScreen()) { if (a >= 0.5) this.set(x, y, c); return; }   // LEDs: a pixel is on or off
            const o = (y * w + x) * 3, b = Math.min(1, a);
            for (let j = 0; j < 3; j++) out[o + j] = Math.min(255, out[o + j] + (c[j] - out[o + j]) * b);
        },
    };
}

// ---------------------------------------------------------------------------------------------- a die ----
// where the pips are on a 3 x 3 grid, for each face
const PIPS = [[], [[1, 1]], [[0, 0], [2, 2]], [[0, 0], [1, 1], [2, 2]], [[0, 0], [2, 0], [0, 2], [2, 2]],
    [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]]];
/** a die of size D x D at x, y showing face v (1-6) */
export function drawDie(px, x, y, D, v, body, pip, k = 1) {
    if (D < 18) {   // small: pixel-exact pips (D is odd here, so the middle pip is centred)
        const cut = D >= 7;
        for (let yy = 0; yy < D; yy++) for (let xx = 0; xx < D; xx++) {
            if (cut && (xx === 0 || xx === D - 1) && (yy === 0 || yy === D - 1)) continue;   // rounded corners
            px.set(x + xx, y + yy, body, k);
        }
        const c = (D - 1) / 2, sp = Math.max(1, Math.round(D * 0.28)), ps = D >= 13 ? 3 : 1, hp = (ps - 1) / 2;
        for (const [gx, gy] of PIPS[v] ?? []) {
            const cx = c + (gx - 1) * sp, cy = c + (gy - 1) * sp;
            for (let dy = -hp; dy <= hp; dy++) for (let dx = -hp; dx <= hp; dx++) {
                if (ps === 3 && Math.abs(dx) + Math.abs(dy) === 2) continue;   // a round-ish pip
                px.set(x + cx + dx, y + cy + dy, pip, k);
            }
        }
        return;
    }
    // big: a rounded square and round pips, each pixel drawn as much as the shape covers it
    const rad = D * 0.16, c = D / 2, sp = D * 0.28, pr = D * 0.095, n = 3;
    const inBody = (u, v2) => { const qx = Math.max(rad - u, 0, u - (D - rad)), qy = Math.max(rad - v2, 0, v2 - (D - rad)); return qx * qx + qy * qy <= rad * rad; };
    const pips = (PIPS[v] ?? []).map(([gx, gy]) => [c + (gx - 1) * sp, c + (gy - 1) * sp]);
    for (let yy = 0; yy < D; yy++) for (let xx = 0; xx < D; xx++) {
        let b = 0, p = 0;
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
            const u = xx + (i + 0.5) / n, w2 = yy + (j + 0.5) / n;
            if (!inBody(u, w2)) continue;
            b++;
            if (pips.some(([qx, qy]) => (u - qx) ** 2 + (w2 - qy) ** 2 <= pr * pr)) p++;
        }
        if (!b) continue;
        const a = b / (n * n), mix = p / b, cc = [0, 1, 2].map((j) => body[j] + (pip[j] - body[j]) * mix);
        px.blend(x + xx, y + yy, cc.map((q) => q * k), a);
    }
}

/** how five dice fit in aw x ah: { D, rows, cols, gap, mark } (the biggest dice; mark: rows under a die for "kept") */
export function diceLayout(aw, ah) {
    let best = null;
    for (const rows of [1, 2]) {
        const cols = rows === 1 ? 5 : 3;
        for (let D = Math.min(aw, ah); D >= 3; D--) {
            const g = D >= 7 ? Math.max(1, Math.round(D / 7)) : 1;
            const mark = D >= 5 ? Math.max(1, Math.round(D / 9)) + (D >= 7 ? 1 : 0) : 0;
            const Dd = D < 18 && D % 2 === 0 ? D - 1 : D;
            if (cols * Dd + (cols - 1) * g <= aw && rows * (Dd + mark) + (rows - 1) * g <= ah) {
                if (!best || Dd > best.D) best = { D: Dd, rows, cols, gap: g, mark };
                break;
            }
        }
    }
    return best ?? { D: 3, rows: 2, cols: 3, gap: 1, mark: 0 };
}

export class Game {
    static heartbeat = true;   // a waiting player whose page was closed is taken out (player.mjs)
    constructor(s) { this.s = s; this.id = 0; this.best = []; this.night = ''; this.record = null; this.statusMs = 0; this.reset(); }

    reset() {
        this.phase = 'idle';           // idle, lobby, playing, finished
        this.seats = [];
        this.players = this.seats;     // player.mjs reads game.players (ids, names, cpu)
        this.want = this.s?.seats ?? 4;
        this.lobbyEndsAt = 0; this.finishedAt = 0; this.n = 0;
        this.turn = -1; this.roll = 0; this.dice = [1, 2, 3, 4, 5].map(() => die()); this.held = [false, false, false, false, false];
        this.tumbleUntil = 0; this.turnEndsAt = null; this.cpuAt = 0; this.autoAt = 0; this.cpuHeldFor = -1;
        this.betweenUntil = 0; this.last = null; this.log = [];
        this.winners = []; this.reason = ''; this.newBest = false; this.newRecord = false; this.nameText = null;
    }
    size(w, h) { this.w = w; this.h = h; }

    seat(i) { return this.seats[i]; }
    seatOf(client) { const i = client ? this.seats.findIndex((s) => s.id === client) : -1; return i >= 0 && this.seats[i].cpu ? -1 : i; }
    note(t) { this.log.push(t); if (this.log.length > 4) this.log.shift(); }
    /** whether the computer plays this seat now */
    auto(i) { const s = this.seats[i]; return !!s && (s.cpu || (s.away && this.s.onLeave === 'cpu')); }
    /** whether this seat still takes turns */
    active(i) { const s = this.seats[i]; return !!s && (s.cpu || !s.away || this.s.onLeave === 'cpu'); }
    tumbling(now) { return now < this.tumbleUntil; }
    unique(name) { let n = name, k = 2; while (this.seats.some((s) => s.name === n)) n = `${name.slice(0, 13)} ${k++}`; return n; }
    sit(id, name, cpu = false) { const s = { id, name, cpu, away: false, left: false, misses: 0, sheet: newSheet(), extra: 0 }; this.seats.push(s); return s; }

    handle(client, d, now) {
        if (!d || typeof d !== 'object') return '';
        const i = this.seatOf(client);
        if (d.type === 'new') {
            if (this.phase === 'lobby' || this.phase === 'playing') return 'A game is already on. Join it, or wait for it to end.';
            this.reset();
            this.id += 1;
            this.want = num(d.seats, 1, 6, this.s.seats);
            this.sit(client, cleanName(d.name, 'Player 1'));
            this.phase = 'lobby'; this.n++;
            this.lobbyEndsAt = now + this.s.lobbySecs * 1000;
            if (this.want === 1) this.begin(now);
            return '';
        }
        if (d.type === 'join') {
            if (i >= 0) { const s = this.seat(i); if (s.away && !s.left) { s.away = false; s.misses = 0; this.note(`${s.name} is back`); this.n++; } return ''; }
            if (this.phase !== 'lobby') return this.phase === 'playing' ? 'The game has started: wait for the next one.' : 'There is no game to join: start one.';
            if (this.seats.length >= this.want) return 'The game is full.';
            this.sit(client, this.unique(cleanName(d.name, 'Player ' + (this.seats.length + 1))));
            this.n++;
            if (this.seats.length >= this.want) this.begin(now);
            return '';
        }
        if (i < 0) return d.type === 'quit' ? '' : 'You are watching this game.';
        const s = this.seat(i);
        if (d.type === 'back') { if (s.away && !s.left) { s.away = false; s.misses = 0; this.note(`${s.name} is back`); this.n++; } return ''; }
        if (d.type === 'start') {
            if (this.phase !== 'lobby') return '';
            if (i !== 0) return 'The one who started the game starts it.';
            this.begin(now);
            return '';
        }
        if (d.type === 'quit') return this.quit(i, now);
        if (this.phase !== 'playing' || d.game !== this.id) return 'This game is over.';
        if (i !== this.turn || this.betweenUntil) return 'It is not your turn.';
        if (this.tumbling(now)) return 'The dice are still rolling.';
        if (s.away && !s.left) { s.away = false; this.n++; }
        s.misses = 0;
        if (d.type === 'hold') {
            if (this.roll < 1 || this.roll >= 3) return this.roll < 1 ? 'Roll first.' : 'No rolls left: pick a box.';
            const k = d.die;
            if (!Number.isInteger(k) || k < 0 || k > 4) return '';
            this.held[k] = typeof d.on === 'boolean' ? d.on : !this.held[k];
            return '';
        }
        if (d.type === 'roll') {
            if (Number.isInteger(d.n) && d.n !== this.n) return '';   // a tap for an older turn (late or sent twice)
            if (this.roll >= 3) return 'No rolls left: pick a box.';
            if (this.roll >= 1 && Array.isArray(d.hold) && d.hold.length === 5) this.held = d.hold.map((x) => x === true);
            this.doRoll(now);
            return '';
        }
        if (d.type === 'pick') {
            if (Number.isInteger(d.n) && d.n !== this.n) return '';
            if (this.roll < 1) return 'Roll first.';
            if (typeof d.cat !== 'string' || !CATS.includes(d.cat)) return 'Pick a box of your sheet.';
            if (s.sheet[d.cat] !== null) return 'That box is already filled.';
            this.write(i, d.cat, now);
            return '';
        }
        return '';
    }

    quit(i, now) {
        const s = this.seat(i);
        if (this.phase === 'lobby') {
            this.seats.splice(i, 1);
            if (!this.seats.some((x) => !x.cpu)) this.reset(); else this.n++;
            return '';
        }
        if (this.phase !== 'playing') return '';
        if (s.left) return '';
        s.left = true; s.away = true;
        this.note(this.s.onLeave === 'cpu' ? `${s.name} left: the computer plays for them` : `${s.name} left`);
        this.n++;
        if (this.nobody()) return this.finish(now, 'Everyone left.'), '';
        if (i === this.turn && !this.betweenUntil) {
            if (this.s.onLeave === 'cpu') { this.cpuAt = now + AWAY_MS; this.turnEndsAt = null; this.autoAt = 0; }
            else this.nextTurn(now);   // skipped: the turn goes on without a box written
        }
        return '';
    }
    nobody() { return this.seats.every((x) => x.cpu || x.away); }

    begin(now) {
        if (this.phase !== 'lobby') return;
        if (this.s.cpuFill) {
            const used = new Set(this.seats.map((x) => x.name));
            while (this.seats.length < this.want) {
                const name = CPU_NAMES.find((x) => !used.has(x)) ?? 'CPU ' + (this.seats.length + 1);
                used.add(name);
                this.sit('cpu' + this.seats.length, (THEME.cpu && typeof THEME.cpu[this.seats.length] === 'string' ? cleanName(THEME.cpu[this.seats.length], name) : name), true);
            }
        }
        this.phase = 'playing'; this.n++;
        this.note('Lucky Dice: ' + this.seats.map((x) => x.name).join(', '));
        this.startTurn(randomInt(0, this.seats.length), now);
    }

    startTurn(i, now) {
        this.turn = i; this.roll = 0; this.held = [false, false, false, false, false];
        this.betweenUntil = 0; this.autoAt = 0; this.cpuHeldFor = -1; this.n++;
        if (this.auto(i)) { this.cpuAt = now + (this.seat(i).cpu ? 900 + Math.random() * 600 : AWAY_MS); this.turnEndsAt = null; }
        else { this.cpuAt = 0; this.turnEndsAt = this.s.turnSecs ? now + this.s.turnSecs * 1000 : null; }
    }

    doRoll(now) {
        if (this.roll === 0) this.held = [false, false, false, false, false];
        this.dice = this.dice.map((v, k) => (this.held[k] ? v : die()));
        this.roll += 1; this.n++;
        this.tumbleUntil = now + TUMBLE_MS;
    }

    write(i, cat, now) {
        const s = this.seat(i), pts = score(cat, this.dice), bonus = extraFor(s.sheet, this.dice);
        const upBefore = upperBonus(s.sheet);
        s.sheet[cat] = pts;
        if (bonus) s.extra += 1;
        const upNow = upperBonus(s.sheet) > upBefore;
        this.last = { seat: i, cat, pts, bonus: bonus + (upNow ? BONUS : 0), at: now };
        this.note(`${s.name}: ${pts} in ${catName(cat)}${bonus ? ` (+${bonus} for another five alike)` : ''}${upNow ? ` (+${BONUS} upper bonus)` : ''}`);
        this.n++;
        this.betweenUntil = now + BETWEEN_MS;
        this.turnEndsAt = null; this.cpuAt = 0; this.autoAt = 0;
    }

    /** the next turn: the next seat (in order) still playing, among those with the fewest boxes filled */
    nextTurn(now) {
        const n = this.seats.length, filled = (s) => CATS.length - free(s.sheet).length;
        const can = this.seats.map((s, j) => j).filter((j) => this.active(j) && free(this.seat(j).sheet).length);
        if (!can.length || this.nobody()) return this.finish(now, can.length ? 'Nobody is playing any more.' : '');
        const least = Math.min(...can.map((j) => filled(this.seat(j))));
        for (let k = 1; k <= n; k++) {
            const j = (this.turn + k) % n;
            if (can.includes(j) && filled(this.seat(j)) === least) return this.startTurn(j, now);
        }
    }

    step(now) {
        if (this.phase === 'lobby') { if (now >= this.lobbyEndsAt) this.begin(now); return; }
        if (this.phase === 'finished') { if (now - this.finishedAt > this.s.partySecs * 1000) this.reset(); return; }
        if (this.phase !== 'playing') return;
        if (this.betweenUntil) { if (now >= this.betweenUntil) this.nextTurn(now); return; }
        const i = this.turn;
        if (this.auto(i)) { if (this.cpuAt && now >= this.cpuAt) this.cpuAct(i, now); else if (!this.cpuAt) this.cpuAt = now + AWAY_MS; return; }
        if (this.autoAt) { if (now >= this.autoAt && !this.tumbling(now)) this.write(i, pickBox(this.seat(i).sheet, this.dice, 'hard'), now); return; }
        if (this.turnEndsAt && now > this.turnEndsAt) this.timeout(i, now);
    }

    /** a person's time ran out: the app rolls if nobody did and writes the dice in the box worth most */
    timeout(i, now) {
        const s = this.seat(i);
        this.turnEndsAt = null;
        s.misses += 1;
        if (s.misses >= this.s.awayAfter) s.away = true;
        this.note(s.away ? `${s.name} is away: ${this.s.onLeave === 'cpu' ? 'the computer plays for them' : 'their turns are skipped'}` : `${s.name} ran out of time`);
        this.n++;
        if (s.away && this.nobody()) return this.finish(now, 'Nobody is playing any more.');
        if (this.auto(i)) { this.cpuAt = now + 300; return; }
        if (this.roll === 0) this.doRoll(now);
        this.autoAt = now + TUMBLE_MS + 900;
    }

    /** the computer's next step in seat i: roll, keep dice (shown a moment), roll again, pick a box */
    cpuAct(i, now) {
        const s = this.seat(i), level = s.cpu ? this.s.cpuLevel : this.s.cpuLevel === 'hard' ? 'hard' : 'normal';
        this.cpuAt = 0;
        if (this.tumbling(now)) { this.cpuAt = this.tumbleUntil + 100; return; }
        const think = () => now + 700 + Math.random() * 500;
        if (this.roll === 0) { this.doRoll(now); this.cpuAt = this.tumbleUntil + 700 + Math.random() * 500; return; }
        if (this.roll < 3) {
            const keep = pickHold(s.sheet, this.dice, 3 - this.roll, level);
            if (!keep.every(Boolean)) {
                if (this.cpuHeldFor !== this.roll) { this.held = keep; this.cpuHeldFor = this.roll; this.cpuAt = think(); return; }   // the dice kept show a moment
                this.doRoll(now); this.cpuAt = this.tumbleUntil + 700 + Math.random() * 500; return;
            }
        }
        this.write(i, pickBox(s.sheet, this.dice, level), now);
    }

    finish(now, reason = '') {
        this.phase = 'finished'; this.finishedAt = now; this.reason = reason; this.n++;
        this.turnEndsAt = null; this.cpuAt = 0; this.autoAt = 0; this.betweenUntil = 0;
        this.winners = []; this.newBest = false; this.newRecord = false;
        if (reason) return;   // nobody playing: no winner, no ending, no best score
        const may = this.seats.map((x, j) => j).filter((j) => !(this.s.onLeave === 'skip' && this.seat(j).left));
        const top = Math.max(0, ...may.map((j) => this.totalOf(j)));
        this.winners = may.filter((j) => this.totalOf(j) === top);
        this.note(`${this.winners.map((j) => this.seat(j).name).join(' & ')} ${this.winners.length > 1 ? 'tie' : 'wins'} with ${top}!`);
        // the best scores of the night (5) and the record of all time: people only, a game played to its end
        if (this.night !== night(now)) { this.best = []; this.night = night(now); }
        const before = this.best[0]?.score ?? 0, rec = this.record?.score ?? 0;
        for (const s of this.seats) {
            if (s.cpu || s.left) continue;
            const sc = total(s.sheet, s.extra);
            if (sc <= 0) continue;
            this.best.push({ name: s.name, score: sc });
            if (sc > (this.record?.score ?? 0)) { this.record = { name: s.name, score: sc, night: this.night }; if (rec > 0) this.newRecord = true; }   // the very first game sets it quietly
        }
        this.best.sort((a, b) => b.score - a.score); this.best = this.best.slice(0, 5);
        const human = this.winners.find((j) => !this.seat(j).cpu && !this.seat(j).left);
        if (human !== undefined && before > 0 && top > before) this.newBest = true;   // the night's first game is not a "best" yet
    }
    totalOf(j) { const s = this.seat(j); return s ? total(s.sheet, s.extra) : 0; }

    lights(now) {
        if (this.phase !== 'finished') return 1;
        if (!this.winners.length) return 0;
        return Math.max(0, Math.min(1, (this.finishedAt + this.s.partySecs * 1000 - now) / 1000));
    }

    /** what happened, for the ending: a person won (a new best of the night: 'record'), or the computer won */
    outcome() {
        if (!this.winners.length) return null;
        const people = this.winners.filter((j) => !this.seat(j).cpu);
        const who = (people.length ? people : this.winners).map((j) => this.seat(j).name).join(' & ');
        const vars = { winner: who, colour: '', score: this.totalOf(this.winners[0]) };
        if (!people.length) return { kind: 'lose', vars };
        return { kind: this.newBest || this.newRecord ? 'record' : 'win', vars };
    }
    statResult() {
        if (!this.winners.length) return null;
        const people = this.seats.filter((s) => !s.cpu);
        if (!people.length) return null;
        const w = this.winners.map((j) => this.seat(j));
        return { players: people.map((s) => ({ name: s.name, score: total(s.sheet, s.extra) })),
            winner: w.filter((s) => !s.cpu).map((s) => s.name).join(' & '), cpuWon: w.every((s) => s.cpu) };
    }

    saveState() { return { best: this.best, night: this.night, record: this.record }; }
    restore(st) {
        if (!st || typeof st !== 'object') return;
        const ok = (b) => b && typeof b === 'object' && typeof b.name === 'string' && Number.isInteger(b.score) && b.score > 0 && b.score < 10000;
        if (Array.isArray(st.best) && typeof st.night === 'string') {
            this.best = st.best.filter(ok).slice(0, 5).map((b) => ({ name: cleanName(b.name, 'Player'), score: b.score }));
            this.night = st.night.slice(0, 10);
        }
        if (ok(st.record)) this.record = { name: cleanName(st.record.name, 'Player'), score: st.record.score, night: typeof st.record.night === 'string' ? st.record.night.slice(0, 10) : '' };
    }

    message() {
        if (this.phase === 'idle') return 'Start a game of Lucky Dice!';
        if (this.phase === 'lobby') return `${this.seats.length} of ${this.want} in the game. Join!`;
        if (this.phase === 'playing') {
            if (this.betweenUntil && this.last) { const s = this.seat(this.last.seat); return `${s?.name ?? ''}: ${this.last.pts} in ${catName(this.last.cat)}`; }
            const c = this.seat(this.turn);
            return c ? `${c.name}'s turn` + (this.auto(this.turn) ? (c.cpu ? '' : ' (the computer plays)') : '') : '';
        }
        if (!this.winners.length) return this.reason || 'The game is over.';
        const names = this.winners.map((j) => this.seat(j).name).join(' & ');
        return `${names} ${this.winners.length > 1 ? 'tie' : 'wins'} with ${this.totalOf(this.winners[0])}!` + (this.newRecord ? ' A new record! 🏆' : this.newBest ? ' Best of the night! 🏆' : '');
    }

    status(now = Date.now()) {
        const playing = this.phase === 'playing', cur = this.seat(this.turn);
        const onTurn = playing && !this.betweenUntil && !!cur;
        return {
            game: this.id, n: this.n, want: this.want, lobbyEndsAt: this.phase === 'lobby' ? this.lobbyEndsAt : null,
            players: this.seats.map((s) => ({ id: s.cpu ? '' : s.id, name: s.name })),
            seats: this.seats.map((s) => ({ id: s.cpu ? '' : s.id, name: s.name, cpu: s.cpu, away: s.away, left: s.left,
                sheet: s.sheet, upper: upperSum(s.sheet), bonus: upperBonus(s.sheet), extra: s.extra, total: total(s.sheet, s.extra) })),
            turn: onTurn ? this.turn : -1, roll: this.roll, dice: this.dice, held: this.held,
            tumbleUntil: this.tumbleUntil > now ? this.tumbleUntil : 0, auto: onTurn && this.auto(this.turn),
            turnEndsAt: onTurn ? this.turnEndsAt : null,
            can: onTurn && this.roll > 0 ? options(cur.sheet, this.dice) : {},
            fiveBonus: onTurn && this.roll > 0 ? extraFor(cur.sheet, this.dice) : 0,
            between: !!this.betweenUntil, last: this.last, log: this.log, winners: this.winners,
            cats: CATS.map((c) => [c, catName(c)]), bonusAt: BONUS_AT, bonus: BONUS, fiveExtra: FIVE_BONUS,
            seatsDefault: this.s.seats, cpuFill: this.s.cpuFill, colors: this.seats.map((_, j) => seatCol(j).map((v) => v.toString(16).padStart(2, '0')).join('')),
            best: this.night === night(now) ? this.best : [], record: this.record, newBest: this.newBest, newRecord: this.newRecord,
        };
    }

    // -------------------------------------------------------------------------------------------- drawing ----
    render(out, w, h, now) {
        const px = pixels(out, w, h);
        const felt = col('felt', '04180b');
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.set(x, y, felt);
        if (this.phase === 'finished') return this.party(px, w, h, now);
        if (this.phase === 'playing' && this.betweenUntil) return this.table(px, w, h, now);
        this.diceView(px, w, h, now);
    }

    /** the five dice, whose turn it is and the roll */
    diceView(px, w, h, now) {
        const t = now / 1000, playing = this.phase === 'playing', i = playing ? this.turn : -1;
        const tc = i >= 0 ? seatCol(i) : col('accent', 'ffc83c');
        const pulse = 0.6 + 0.4 * Math.sin(t * 4);
        const ts = Math.max(1, Math.floor(Math.min(w / 64, h / 32)));
        let x0 = 0, y0 = 0, aw = w, ah = h;
        const frame = h >= 16 && w >= 24;
        if (frame) {   // a frame round the matrix in the colour of the player whose turn it is
            for (let x = 0; x < w; x++) { px.set(x, 0, tc, pulse); px.set(x, h - 1, tc, pulse); }
            for (let y = 0; y < h; y++) { px.set(0, y, tc, pulse); px.set(w - 1, y, tc, pulse); }
            x0 = 2; y0 = 2; aw = w - 4; ah = h - 4;
        } else {       // too small for a frame: a bar on the right, in three parts for the three rolls
            for (let y = 0; y < h; y++) { const part = Math.floor(y * 3 / h); px.set(w - 1, y, playing && part < this.roll ? [255, 255, 255] : tc, playing && part < this.roll ? 1 : pulse * 0.8); }
            aw = w - 2;
        }
        // a side panel with the totals on a wide matrix
        const side = w >= 2.2 * h && w >= 64 && this.seats.length ? Math.floor(w * 0.3) : 0;
        if (side) { this.totals(px, w - side - 1, y0, side - 1, ah, now, ts); aw -= side + 1; }
        // the header: the name and the roll (1 to 3)
        if (ah >= 22 * ts && aw >= 28 && playing) {
            const s = this.seat(i);
            const marks = 3 * (3 * ts) + 2 * ts;
            if (s) drawText(px, fit(s.name, aw - marks - 2 * ts, ts), x0, y0, tc, ts);
            for (let k = 0; k < 3; k++) {
                const mx = x0 + aw - marks + k * 4 * ts, on = k < this.roll;
                for (let yy = 0; yy < 3 * ts; yy++) for (let xx = 0; xx < 3 * ts; xx++) px.set(mx + xx, y0 + ts + yy, on ? [255, 255, 255] : [90, 90, 90]);
            }
            y0 += 6 * ts; ah -= 6 * ts;
        } else if (frame && playing) {   // the roll as three marks on the frame's top edge
            for (let k = 0; k < 3; k++) for (let xx = 0; xx < 2; xx++) px.set(w - 3 - (2 - k) * 3 - xx, 0, k < this.roll ? [255, 255, 255] : [0, 0, 0]);
        } else if (this.phase === 'lobby' && ah >= 14) {   // the lobby: the name of the game and the seats taken
            const word = textWidth('LUCKY DICE', ts) <= aw ? 'LUCKY DICE' : 'DICE';
            drawText(px, word, x0 + Math.floor((aw - textWidth(word, ts)) / 2), y0, col('accent', 'ffc83c'), ts);
            const cnt = `${this.seats.length}/${this.want}`;
            drawText(px, cnt, x0 + Math.floor((aw - textWidth(cnt, ts)) / 2), y0 + ah - 5 * ts, [255, 255, 255], ts);
            y0 += 6 * ts; ah -= 12 * ts;
        }
        // the dice
        const L = diceLayout(aw, ah);
        const body = col('dieBody', 'f2f0e6'), pip = col('diePip', 'c00018'), heldBody = col('heldBody', 'ffd86a');
        const roll = this.tumbling(now), rows = L.rows, perRow = rows === 1 ? [5] : [3, 2];
        const blockH = rows * (L.D + L.mark) + (rows - 1) * L.gap;
        let k = 0;
        for (let r = 0; r < rows; r++) {
            const nn = perRow[r], rowW = nn * L.D + (nn - 1) * L.gap;
            const rx = x0 + Math.floor((aw - rowW) / 2), ry = y0 + Math.floor((ah - blockH) / 2) + r * (L.D + L.mark + L.gap);
            for (let c = 0; c < nn; c++, k++) {
                const held = this.held[k] && playing && this.roll > 0;
                let face = this.dice[k], dx = 0, dy = 0;
                if (this.phase === 'lobby') face = 1 + Math.floor((t * 1.5 + k * 1.7) % 6);
                if (roll && !held) {   // tumbling: the faces flicker and the die shakes
                    const q = Math.floor(now / 80) + k * 7;
                    face = 1 + ((q * 7 + k * 3) % 6);
                    const amp = Math.max(1, Math.round(L.D / 10));
                    dx = Math.round(Math.sin(now / 37 + k * 2) * amp); dy = Math.round(Math.cos(now / 29 + k) * amp);
                }
                const x = rx + c * (L.D + L.gap) + dx, y = ry + dy;
                const dim = playing && this.roll === 0 ? 0.35 : 1;   // before the first roll: last turn's dice, dimmed
                const b = held ? (L.D < 7 ? heldBody : body.map((v, j) => v + (heldBody[j] - v) * 0.35)) : body;
                drawDie(px, x, y, L.D, face, b, pip, dim);
                if (held && L.mark) {   // kept: a bar under the die in the player's colour
                    const mh = L.mark - (L.D >= 7 ? 1 : 0);
                    for (let yy = 0; yy < mh; yy++) for (let xx = 0; xx < L.D; xx++) px.set(x + xx, y + L.D + (L.mark - mh) + yy, tc);
                }
            }
        }
    }

    /** the names and totals, in a column (the side panel) */
    totals(px, x0, y0, w, h, now, ts) {
        for (let y = 0; y < h; y++) px.set(x0, y0 + y, [255, 255, 255], 0.15);
        const lh = 6 * ts, per = Math.max(1, Math.floor(h / lh)), n = this.seats.length;
        const page = n > per ? Math.floor(now / 2500) % Math.ceil(n / per) : 0;
        for (let r = 0; r < per && page * per + r < n; r++) {
            const j = page * per + r, s = this.seat(j), c = seatCol(j), on = j === this.turn && this.phase === 'playing';
            const tot = String(this.totalOf(j));
            if (on) for (let yy = -1; yy < 5 * ts + 1; yy++) for (let xx = 2; xx < w; xx++) px.set(x0 + xx, y0 + r * lh + yy + 1, c, 0.25);
            drawText(px, fit(s.name, w - textWidth(tot, ts) - 4 * ts - 2, ts), x0 + 2 + ts, y0 + r * lh + 1, on ? [255, 255, 255] : c, ts);
            drawText(px, tot, x0 + w - textWidth(tot, ts), y0 + r * lh + 1, [230, 230, 230], ts);
        }
    }

    /** between turns: what was just scored, then the names and totals */
    table(px, w, h, now, ts = Math.max(1, Math.floor(Math.min(w / 64, h / 32)))) {
        const lh = 6 * ts, rows = Math.max(1, Math.floor((h + ts) / lh)), n = this.seats.length, last = this.last;
        const lines = [];
        if (last) {
            const c = seatCol(last.seat);
            lines.push({ text: `+${last.pts + last.bonus} ${catName(last.cat)}`, right: '', col: c, blink: true });
        }
        const order = this.seats.map((_, j) => j).sort((a, b) => this.totalOf(b) - this.totalOf(a));
        for (const j of order) lines.push({ text: this.seat(j).name, right: String(this.totalOf(j)), col: seatCol(j), me: last && last.seat === j });
        const per = Math.min(rows, lines.length);
        const pages = Math.ceil(lines.length / per), page = pages > 1 ? Math.floor((now - (last?.at ?? 0)) / (BETWEEN_MS / pages)) % pages : 0;
        const shown = lines.slice(page * per, page * per + per);
        const top = Math.max(0, Math.floor((h - shown.length * lh + ts) / 2));
        shown.forEach((L, r) => {
            const y = top + r * lh, k = L.blink ? (Math.floor(now / 250) % 2 ? 1 : 0.6) : 1;
            const rw = L.right ? textWidth(L.right, ts) : 0;
            drawText(px, fit(L.text, w - 2 - (rw ? rw + 3 * ts : 0), ts), 1, y, L.me ? [255, 255, 255] : L.col, ts, k);
            if (L.me) for (let x = 1; x < 3; x++) px.set(0, y + x, L.col);
            if (rw) drawText(px, L.right, w - 1 - rw, y, L.col, ts);
        });
        void n;
    }

    /** the end: the winner's colour, a sparkle of dice pips, the winner's name and score */
    party(px, w, h, now) {
        const t = now / 1000, win = this.winners[0];
        const ts = Math.max(1, Math.floor(Math.min(w / 64, h / 32)));
        for (let k = 0; k < w * h / 14; k++) {
            const x = (Math.sin(k * 91.7) * 0.5 + 0.5) * w, y = ((Math.sin(k * 37.3) * 0.5 + 0.5) * h + t * (3 + k % 6)) % h;
            px.set(x, y, hsv((k * 0.13 + t * 0.2) % 1, 0.8, 1), 0.4 + 0.4 * Math.sin(t * 6 + k));
        }
        if (win === undefined) return;
        const c = seatCol(win);
        const best = this.newRecord ? (THEME.recordWord ?? 'RECORD!') : this.newBest ? (THEME.bestWord ?? 'BEST!') : '';
        const long = up(this.winners.length > 1 ? (THEME.tieWord ?? 'A TIE') : (THEME.winWord ?? 'WINNER'));
        const word = best && Math.floor(t / 1.5) % 2 ? up(best) : textWidth(long) <= w - 2 ? long : (this.winners.length > 1 ? 'TIE' : 'WIN!');
        const sc = Math.max(1, Math.min(Math.floor((w - 2) / Math.max(1, textWidth(word))), Math.floor(h / 2.5 / 5)));
        const ty = Math.max(0, Math.floor(h * 0.08));
        drawText(px, word, Math.round(w / 2 - textWidth(word, sc) / 2), ty, Math.floor(t * 4) % 2 ? c : [255, 255, 255], sc);
        const band = h - (ty + 5 * sc + 2);
        if (band < 7) return;
        const names = this.winners.map((j) => this.seat(j).name).join(' & ') + ' ' + this.totalOf(win);
        const key = names + '|' + w + '|' + band;
        if (!this.nameText || this.nameText.key !== key) this.nameText = { key, anim: new Text(w, band, plain(names), c) };
        const T = this.nameText.anim, f = T.frame(((now - this.finishedAt) / 1000) % T.seconds());
        for (let y = 0; y < band; y++) for (let x = 0; x < w; x++) {
            const o = (y * w + x) * 3;
            if (f[o] || f[o + 1] || f[o + 2]) px.set(x, h - band + y, [f[o], f[o + 1], f[o + 2]]);
        }
        void ts;
    }
}
