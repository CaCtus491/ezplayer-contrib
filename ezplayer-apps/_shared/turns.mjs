// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Turns: who holds the floor and who waits for it, the same in every app where phones take turns (a line of phones,
 * one or more of them on the lights at a time). The player says which pages are open (its presence events, which the
 * runner passes on to the game): a phone whose page has closed leaves the line, or passes its turn on, at once.
 *
 *   const turns = new Turns({ seats, holdSecs, idleSecs, lockoutSecs, lockoutFrom, maxQueue, perPhone, canStart, onTurn, onEnd });
 *
 * Options (a number may also be a function, read when it is needed, so it follows the settings):
 *   seats        how many phones hold the floor at once (1); 0: a line only, the game takes the next one with next()
 *   holdSecs     a turn's time limit (0: none, the game ends it with end())
 *   idleSecs     a turn passes on after this long without input (touch()) from the holder (0: never)
 *   lockoutSecs  a phone waits this long before it may get in line again (0: no wait)
 *   lockoutFrom  'end': the wait starts when its turn ends (default); 'join': when it got in line
 *   maxQueue     the most phones waiting (Infinity)
 *   perPhone     how many places one phone may hold, in line and on the floor together (1)
 *   canStart(now)        false while no turn may start (the applause between two turns)
 *   onTurn(entry, now)   a turn starts: entry = { id, ...info, joinedAt, t0, until, heard }; it may set entry.until
 *   onEnd(entry, why, now) a turn ended: why = 'time' | 'idle' | 'gone' | 'left' | 'done' or the game's own word
 *
 * join(id, info, now) → '' (in line, or on the floor already) | 'full' | 'locked' | 'already' | 'bad'
 * leave(id, now, why = 'left') the phone's places go (a turn ends: onEnd); gone(id, now) the same, why 'gone'
 * touch(id, now) input from the holder (the idle rule); end(id, now, why = 'done') its turn ends
 * step(now) turns that ran out end, free seats go to the next phones in line; next(now) (seats 0) the next in line
 * clear() everybody out, without onEnd (a reset); the lockouts stay
 * holders, holder, queue (entries); position(id): 0 on the floor, 1.. in line, -1 neither; holds(id);
 * timeLeft(id, now), lockLeft(id, now) (whole seconds); status() { holders: [{ id, until }], queue: [ids] }
 */

const LOCKS_MAX = 2000;

export class Turns {
    constructor(opts = {}) {
        this.o = { seats: 1, holdSecs: 0, idleSecs: 0, lockoutSecs: 0, lockoutFrom: 'end', maxQueue: Infinity, perPhone: 1, ...opts };
        this.holders = [];
        this.queue = [];
        this.locks = new Map();   // phone → when its wait started
        this.stepping = false;
    }

    /** an option's value now (a number may be given as a function) */
    v(k) {
        const x = this.o[k], n = typeof x === 'function' ? x() : x;
        return typeof n === 'number' && !Number.isNaN(n) ? Math.max(0, n) : 0;
    }

    get holder() { return this.holders[0] ?? null; }
    holds(id) { return this.holders.some((e) => e.id === id); }
    position(id) {
        if (this.holds(id)) return 0;
        const i = this.queue.findIndex((e) => e.id === id);
        return i < 0 ? -1 : i + 1;
    }
    timeLeft(id, now) {
        const e = this.holders.find((x) => x.id === id);
        return e && e.until ? Math.max(0, Math.ceil((e.until - now) / 1000)) : 0;
    }
    lockLeft(id, now) {
        const at = this.locks.get(id);
        return at === undefined ? 0 : Math.max(0, Math.ceil((at + this.v('lockoutSecs') * 1000 - now) / 1000));
    }

    lock(id, now) {
        if (!(this.v('lockoutSecs') > 0)) return;
        this.locks.set(id, now);
        if (this.locks.size > LOCKS_MAX) for (const [k, at] of this.locks) if (now - at > Math.max(3600000, this.v('lockoutSecs') * 1000) || now < at) this.locks.delete(k);
    }

    join(id, info = {}, now = Date.now()) {
        if (typeof id !== 'string' || !id) return 'bad';
        const mine = this.holders.filter((e) => e.id === id).length + this.queue.filter((e) => e.id === id).length;
        if (mine >= Math.max(1, this.v('perPhone'))) return 'already';
        if (this.lockLeft(id, now) > 0) return 'locked';
        if (this.queue.length >= this.v('maxQueue')) return 'full';
        this.queue.push({ ...(info && typeof info === 'object' ? info : {}), id, joinedAt: now });
        if (this.o.lockoutFrom === 'join') this.lock(id, now);
        this.step(now);
        return '';
    }

    leave(id, now = Date.now(), why = 'left') {
        const before = this.queue.length;
        this.queue = this.queue.filter((e) => e.id !== id);
        let any = this.queue.length !== before;
        for (const e of this.holders.filter((x) => x.id === id)) { this.finish(e, why, now); any = true; }
        if (any) this.step(now);
        return any;
    }
    gone(id, now = Date.now()) { return this.leave(id, now, 'gone'); }

    touch(id, now = Date.now()) { for (const e of this.holders) if (e.id === id) e.heard = now; }

    end(id, now = Date.now(), why = 'done') {
        const list = this.holders.filter((x) => x.id === id);
        for (const e of list) this.finish(e, why, now);
        if (list.length) this.step(now);
        return list.length > 0;
    }

    finish(e, why, now) {
        const i = this.holders.indexOf(e);
        if (i < 0) return;
        this.holders.splice(i, 1);
        if (this.o.lockoutFrom !== 'join') this.lock(e.id, now);
        this.o.onEnd?.(e, why, now);
    }

    step(now = Date.now()) {
        if (this.stepping) return;   // (a turn that starts or ends from inside onTurn / onEnd: the outer step goes on)
        this.stepping = true;
        try {
            const idle = this.v('idleSecs') * 1000;
            for (const e of [...this.holders]) {
                if (e.until && now >= e.until) this.finish(e, 'time', now);
                else if (idle > 0 && now - e.heard > idle) this.finish(e, 'idle', now);
            }
            while (this.holders.length < this.v('seats') && this.queue.length && (!this.o.canStart || this.o.canStart(now))) {
                const e = this.queue.shift(), hold = this.v('holdSecs');
                e.t0 = now; e.heard = now; e.until = hold > 0 ? now + hold * 1000 : 0;
                this.holders.push(e);
                this.o.onTurn?.(e, now);
            }
        } finally { this.stepping = false; }
    }

    /** a line only (seats 0): the next phone in line, out of the line (null: nobody) */
    next() { return this.queue.shift() ?? null; }

    clear() { this.holders = []; this.queue = []; }

    status() { return { holders: this.holders.map((e) => ({ id: e.id, until: e.until })), queue: this.queue.map((e) => e.id) }; }
}
