// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Advent calendar: 24 doors on the visitors' page, one more open every day from the first day (1 December by default).
 * Each door holds an effect or a message; tapping an open door shows it on the matrix (in turn, with a wait per
 * phone). The doors not open yet stay a surprise: the phones only learn what the open ones hold.
 */

import { num } from './player.mjs';
import { THEME } from './theme.mjs';
import { Text, Fx, FX_LIST, FX_NAMES, plain, isBad, hexRgb } from './lights.mjs';
import { Turns } from './turns.mjs';

export const minSize = { w: 8, h: 5 };
const ALL_FX = Object.keys(FX_NAMES);
const DEFAULT_DOORS = THEME.doors ?? (() => {
    const fx = FX_LIST.xm.map(([k]) => k), texts = ['Hello December!', 'Ho ho ho!', 'Let it snow!', 'Santa is coming!', 'Happy Holidays!', 'Almost Christmas!'];
    const out = [];
    for (let d = 1; d <= 24; d++) out.push(d === 24 ? 'text: MERRY CHRISTMAS!' : d % 2 ? `fx: ${fx[(d >> 1) % fx.length]}` : `text: ${texts[(d / 2 - 1) % texts.length]}`);
    return out.join('\n');
})();
const DEFAULTS = { target: '', month: THEME.month ?? 12, first: THEME.first ?? 1, days: THEME.days ?? 24, testDay: 0, doors: DEFAULT_DOORS, secs: 15, waitSecs: 20 };

export function cleanSettings(raw) {
    const s = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim();
    for (const [k, lo, hi] of [['month', 1, 12], ['first', 1, 28], ['days', 1, 24], ['testDay', 0, 24], ['secs', 5, 120], ['waitSecs', 0, 600]]) s[k] = num(raw[k], lo, hi, s[k]);
    if (typeof raw.doors === 'string') s.doors = raw.doors.slice(0, 4000);
    return s;
}

/** the doors from the settings: one a line, "fx: <effect>" or "text: <message>"; missing or bad lines get the defaults */
export function doorsOf(s) {
    const own = s.doors.split('\n'), def = DEFAULT_DOORS.split('\n');
    return def.map((d, i) => {
        for (const line of [own[i] ?? '', d]) {
            const m = /^\s*(fx|text)\s*:\s*(.+?)\s*$/i.exec(line);
            if (!m) continue;
            if (m[1].toLowerCase() === 'fx' && ALL_FX.includes(m[2])) return { kind: 'fx', fx: m[2], label: FX_NAMES[m[2]] };
            const t = plain(m[2]).slice(0, 30).trim();
            if (m[1].toLowerCase() === 'text' && t && !isBad(t)) return { kind: 'text', text: t, label: t };
        }
        return { kind: 'fx', fx: 'twinkle', label: FX_NAMES.twinkle };
    });
}

/** today's door: 0 before the first day, days + 1 after the last (all open) */
export function today(s, now = new Date()) {
    if (s.testDay > 0) return Math.min(s.testDay, s.days);
    // whole days in UTC (no daylight saving hour); the calendar is last year's until 60 days after its last door, then next year's
    const t = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000;
    let y = now.getFullYear() - 1;
    while (t - (Date.UTC(y, s.month - 1, s.first) / 86400000 + s.days - 1) > 60) y++;
    const d = t - Date.UTC(y, s.month - 1, s.first) / 86400000 + 1;
    return d < 1 ? 0 : Math.min(d, s.days + 1);
}

export class Game {
    static startTypes = ['open'];

    constructor(s) {
        this.s = s; this.w = 32; this.h = 16; this.usesBy = {};
        // the doors waiting for the lights (turns.mjs), one at a time; a phone opens another door waitSecs after its last
        // one (any number in line, the wait allowing). A phone whose page has closed keeps its doors: people tap a door,
        // then put the phone away to watch the house (so this game takes no presence events)
        this.turns = new Turns({ maxQueue: 10, perPhone: Infinity, lockoutSecs: () => this.s.waitSecs, lockoutFrom: 'join',
            onTurn: (it, now) => this.show(it, now), onEnd: () => { this.cur = null; this.phase = 'idle'; } });
        this.reset();
    }
    size(w, h) { this.w = w; this.h = h; }
    reset() { this.phase = 'idle'; this.turns.clear(); this.cur = null; this.players = []; }
    get queue() { return this.turns.queue; }


    handle(client, d, now) {
        if (d.type !== 'open') return '';
        const day = today(this.s), n = d.door;
        if (!Number.isInteger(n) || n < 1 || n > this.s.days) return '';
        if (n > day) return `Door ${n} is still closed. Come back on that day!`;
        const left = this.turns.lockLeft(client, now);
        if (left > 0) return `You can open another door in ${left} s.`;
        if (this.turns.join(client, { ...doorsOf(this.s)[n - 1], door: n, client }, now) === 'full') return 'The lights are busy. Try again in a moment.';
        this.usesBy['door'] = (this.usesBy['door'] ?? 0) + 1;
        return '';
    }

    make(it) { return it.kind === 'fx' ? new Fx(this.w, this.h, it.fx) : new Text(this.w, this.h, it.text, hexRgb('ffd23f')); }

    /** a door's turn on the lights: secs, or a message's full scroll */
    show(it, now) {
        it.anim = this.make(it);
        it.until = now + Math.max(this.s.secs, it.kind === 'text' ? it.anim.seconds() : 0) * 1000;
        this.cur = it; this.phase = 'showing';
    }

    step(now) { this.turns.step(now); }

    render(out, w, h, now) {
        if (!this.cur) return;
        if (this.cur.anim.w !== w || this.cur.anim.h !== h) { this.size(w, h); this.cur.anim = this.make(this.cur); }
        out.set(this.cur.anim.frame((now - this.cur.t0) / 1000));
    }

    message() { return this.cur ? `Door ${this.cur.door} is on the lights: ${this.cur.label}` : 'Tap an open door!'; }

    status() {
        const s = this.s, day = today(s), doors = doorsOf(s);
        return { day, days: s.days, month: s.month, first: s.first, players: [],
            doors: doors.slice(0, Math.min(day, s.days)).map((d) => [d.kind === 'fx' ? '✨' : '💬', d.label]),
            now: this.cur ? { door: this.cur.door, id: this.cur.client } : null, queue: this.queue.map((q) => ({ id: q.client, door: q.door })) };
    }
}
