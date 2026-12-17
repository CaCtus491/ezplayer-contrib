// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * A card table, the same in every card game of this pack (scopa, donkey, poker): seats, a game opened from a phone,
 * friends joining from theirs, the computer filling the empty seats, turns with a clock, and the end of the game.
 *
 * A phone opens a game ("new": against the computer at once, or waiting a little for friends), others "join" while it
 * waits, and the one who opened it can "start" sooner; when the wait is over the computer sits in the empty seats. On a
 * turn the phone sends "move"; a phone that runs out of time has its turn played for it (the computer's choice), and
 * after two turns in a row like that the computer takes the seat over (until that phone makes a move again: its hand stays on it). A player who leaves ("quit") is replaced by the
 * computer too, so the others play on. When no person is left at the table the game stops.
 *
 * The game (a subclass) gives: deal(now) to start; act(seat, d, now) for a move ('' or why not); cpuAct(seat, now) for the
 * computer's move (and, if a timed-out turn should not be the computer's choice, timeoutAct(seat, now)); hand(seat) the cards only that seat may see (scrambled in the status with the phone's key);
 * view() what everybody sees; and, if it needs, tick(now) for its own timers. It calls this.next(seat, now) to give the
 * turn and this.finish(winners, reason, now) at the end.
 */
import { scramble } from './cards.mjs';

const KEY_RE = /^[a-z0-9]{8,32}$/;

export class Table {
    /** the range of seats this game allows (a subclass sets its own) */
    static seatRange = [2, 4];

    constructor(s) {
        this.s = s; this.id = 0;
        this.reset();
    }

    reset() {
        this.phase = 'idle';       // idle, waiting (for friends), playing, finished
        this.seats = [];           // [{ id, name, key, cpu, wasHuman, misses }]
        this.want = 0;             // how many seats this game has
        this.starter = '';
        this.turn = -1; this.n = 0;
        this.turnEndsAt = null; this.waitEndsAt = null; this.cpuAt = 0; this.holdUntil = 0;
        this.finishedAt = 0; this.winners = []; this.reason = ''; this.stopped = false;
        this.news = ''; this.newsAt = 0;   // the last thing that happened, for the phones ("Ana took 3 cards")
        this.resetGame();
    }

    /** a subclass clears its own game here */
    resetGame() {}

    get range() { return this.constructor.seatRange; }
    /** a phone's seat: its own, also while the computer plays it for them (away), never a computer's own seat */
    seatOf(client) { return this.seats.findIndex((p) => p.id === client && (!p.cpu || this.away(p))); }
    /** a person out of time twice: the computer plays for them until they make a move again from their phone */
    away(p) { return p.cpu && p.wasHuman && p.id && !String(p.id).startsWith('cpu'); }
    humans() { return this.seats.filter((p) => !p.cpu); }
    say(text, now) { this.news = text; this.newsAt = now; }

    handle(client, d, now) {
        const me = this.seatOf(client);
        const key = typeof d.key === 'string' && KEY_RE.test(d.key) ? d.key : '';
        if (d.type === 'new') {
            if (this.phase === 'waiting' || this.phase === 'playing') return 'A game is already on. Wait for it to end, or join it.';
            const [lo, hi] = this.range;
            const want = Math.max(lo, Math.min(hi, Math.min(this.s.maxSeats ?? hi, Number.isInteger(d.seats) ? d.seats : this.s.seats ?? lo)));
            this.reset();
            this.id += 1;
            this.want = want;
            this.starter = client;
            this.seats = [{ id: client, name: this.nameOf(d.name, 1), key, cpu: false, wasHuman: true, misses: 0 }];
            if (d.mode === 'cpu' || want === 1) this.begin(now);
            else { this.phase = 'waiting'; this.waitEndsAt = now + this.s.waitSecs * 1000; }
            return '';
        }
        if (d.type === 'join') {
            if (this.phase !== 'waiting') return 'There is no game waiting for players right now.';
            if (me >= 0) { if (key) this.seats[me].key = key; return ''; }
            if (this.seats.length >= this.want) return 'This table is full: wait for the next game.';
            this.seats.push({ id: client, name: this.nameOf(d.name, this.seats.length + 1), key, cpu: false, wasHuman: true, misses: 0 });
            if (this.seats.length >= this.want) this.begin(now);
            return '';
        }
        if (d.type === 'start') {
            if (this.phase !== 'waiting') return '';
            if (me < 0) return 'Only a player at the table can start the game.';
            this.begin(now);
            return '';
        }
        if (d.type === 'key') {   // a phone that reloaded sends its key again
            if (me >= 0 && key) this.seats[me].key = key;
            return '';
        }
        if (d.type === 'quit') {
            if (me < 0) return '';
            if (this.phase === 'waiting') {
                this.seats.splice(me, 1);
                if (!this.seats.length) this.reset();
                else if (client === this.starter) this.starter = this.seats[0].id;
                return '';
            }
            if (this.phase === 'playing') {
                const p = this.seats[me];
                p.cpu = true; p.id = 'cpu' + me; p.key = '';
                this.say(`${p.name} left: the computer plays for them.`, now);
                if (!this.humans().length) { this.stopped = true; this.finish([], 'Everybody left the table.', now); }
                else if (this.turn === me) this.cpuAt = now + 600;
            }
            return '';
        }
        if (d.type === 'move') {
            if (this.phase !== 'playing' || (d.game !== undefined && d.game !== this.id)) return 'This game is over.';
            if (me < 0) return 'You are watching this game.';
            if (Number.isInteger(d.n) && d.n !== this.n) return 'Too late: the table has changed.';
            if (this.holdUntil > now) return 'Wait a moment…';
            const why = this.act(me, d, now);
            if (!why) { const p = this.seats[me]; p.misses = 0; p.cpu = false; this.n += 1; }   // a person who was away plays again
            return why;
        }
        return '';
    }

    nameOf(name, i) {
        const n = (typeof name === 'string' ? name : '').replace(/[^\p{L}\p{N} '.-]/gu, '').trim().slice(0, 16);
        return n || 'Player ' + i;
    }

    /** the game starts: the computer sits in the empty seats */
    begin(now) {
        const names = this.cpuNames();
        let k = 0;
        while (this.seats.length < this.want) {
            const i = this.seats.length;
            this.seats.push({ id: 'cpu' + i, name: names[k++ % names.length], key: '', cpu: true, wasHuman: false, misses: 0 });
        }
        this.phase = 'playing'; this.waitEndsAt = null; this.n = 0;
        this.deal(now);
        this.n += 1;
    }

    cpuNames() { return ['Robbie', 'Bella', 'Max', 'Luna', 'Toby', 'Ruby', 'Leo']; }

    /** gives the turn to a seat; the computer answers after a moment */
    next(seat, now, extra = 0) {
        this.turn = seat;
        const p = this.seats[seat];
        this.turnEndsAt = now + extra + this.s.turnSecs * 1000;
        this.cpuAt = p && p.cpu ? now + extra + (this.away(p) ? 2500 : 900 + Math.random() * 700) : 0;   // a person away has a moment to come back
    }

    /** the end: winners are seat numbers (none: nobody wins) */
    finish(winners, reason, now) {
        this.phase = 'finished'; this.winners = winners; this.reason = reason;
        this.turn = -1; this.turnEndsAt = null; this.cpuAt = 0; this.finishedAt = now;
    }

    step(now) {
        if (this.phase === 'waiting' && now > this.waitEndsAt) this.begin(now);
        else if (this.phase === 'playing') {
            this.tick?.(now);
            if (this.phase !== 'playing' || this.holdUntil > now || this.turn < 0) return;
            const p = this.seats[this.turn];
            if (!p) return;
            if (p.cpu) {
                if (this.cpuAt && now >= this.cpuAt) { this.cpuAt = 0; this.cpuAct(this.turn, now); this.n += 1; }
                else if (!this.cpuAt) this.cpuAt = now + 900;
            } else if (this.turnEndsAt && now > this.turnEndsAt) {
                p.misses += 1;
                const seat = this.turn;
                this.say(`${p.name} ran out of time${this.timeoutAct ? "" : ": the computer played for them"}.`, now);
                if (p.misses >= 2) { p.cpu = true; this.say(`${p.name} is away: the computer plays for them.`, now); }
                // nobody plays any more: the game stops (the computers do not play it out on the lights for nobody)
                if (!this.humans().length) { this.stopped = true; this.finish([], 'Nobody is playing any more.', now); return; }
                if (this.timeoutAct) this.timeoutAct(seat, now); else this.cpuAct(seat, now);
                this.n += 1;
            }
        } else if (this.phase === 'finished' && now - this.finishedAt > this.s.partySecs * 1000) this.reset();
    }

    /** how bright the game still is on the lights (player.mjs gives them back to the show at 0): a game nobody won goes
     * at once; a win shows its party and fades out in its last second */
    lights(now) {
        if (this.phase !== 'finished') return 1;
        if (!this.winners.length) return 0;
        const end = this.finishedAt + this.s.partySecs * 1000;
        return Math.max(0, Math.min(1, (end - now) / 1000));
    }

    winnerNames() { return this.winners.map((i) => this.seats[i]?.name ?? '?').join(' and '); }

    /** for the ending (a sound, the words, a machine): a person won, or only the computer did */
    outcome() {
        if (!this.winners.length || this.stopped) return null;
        const people = this.winners.filter((i) => !this.seats[i]?.cpu || this.seats[i]?.wasHuman);
        if (people.length) return { kind: 'win', vars: { winner: people.map((i) => this.seats[i].name).join(' and '), colour: '', score: this.scoreOf?.(people[0]) ?? '' } };
        if (this.seats.some((p) => p.wasHuman)) return { kind: 'lose', vars: { winner: this.winnerNames(), colour: '', score: '' } };
        return null;
    }

    statResult() {
        if (!this.winners.length || this.stopped) return null;
        const people = this.seats.filter((p) => p.wasHuman);
        if (!people.length) return null;
        const won = this.winners.map((i) => this.seats[i]).filter((p) => p && p.wasHuman);
        return { players: people.map((p) => ({ name: p.name, score: this.scoreOf?.(this.seats.indexOf(p)) })), winner: won.map((p) => p.name).join(' and '),
            cpuWon: !won.length, what: this.constructor.code ?? 'cards' };
    }

    /** the seats, the turn and the clock for the phones, and each seat's hand scrambled with its phone's key */
    status() {
        const hands = {};
        if (this.phase === 'playing' || this.phase === 'finished')
            this.seats.forEach((p, i) => { if ((!p.cpu || this.away(p)) && p.key) hands[i] = scramble(this.hand(i), p.key, this.id + ':' + i + ':' + this.n); });
        return {
            game: this.id, n: this.n, want: this.want, range: this.range, starter: this.starter, maxSeats: this.s.maxSeats, defSeats: this.s.seats,
            seats: this.seats.map((p) => ({ id: p.id, name: p.name, cpu: p.cpu })),
            turn: this.turn, turnEndsAt: this.turnEndsAt, waitEndsAt: this.waitEndsAt,
            winners: this.winners, reason: this.reason, news: this.news, hands, ...this.view(),
        };
    }

    message() {
        if (this.phase === 'idle') return 'Start a game!';
        if (this.phase === 'waiting') return `${this.seats[0]?.name} opened a table for ${this.want}: join in!`;
        if (this.phase === 'playing') return this.seats[this.turn]?.cpu ? `${this.seats[this.turn].name} (computer) is thinking…` : `${this.seats[this.turn]?.name ?? ''}'s turn.`;
        if (!this.winners.length) return this.reason || 'The game is over.';
        return `${this.winnerNames()} win${this.winners.length === 1 ? 's' : ''}!${this.reason ? ' ' + this.reason : ''}`;
    }
}
