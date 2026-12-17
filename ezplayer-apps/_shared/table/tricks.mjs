// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * A card table on the lights, the same in every card app (sueca, briscola, hearts; game.mjs says which game and its
 * settings): one table at a time. A visitor opens it from their phone, others take the free seats, and when the opener
 * taps Start (or the time to wait runs out) the computer takes the empty seats. Each hand is on its own phone, sealed
 * in the public status with a key only that phone has (cards.mjs); the table (the trick, the trump, the score, whose
 * turn) is on the matrix. A player who runs out of time has a card played for them by the computer; twice in a row and
 * the computer takes their seat (they can take it back from their phone). A visitor can take a computer's seat during
 * the game too.
 */

import { newHand, legal, play, collect, trickFull, winningPlay, handResult, cpuPlay, cpuPass, passCards, takenPoints,
    enc, seal, sortHand, partnerOf, suitOf, GAMES } from './cards.mjs';
import { layout, drawCard, drawBack, text35, textWidth, fitText, rect, outline, suitGlyph, SUIT_RGB4, SUIT_RGB2, cardSize } from './draw.mjs';
import { painter, hexRgb, hsv, cleanName } from './player.mjs';
import { Text, plain, isBad } from './lights.mjs';
import { colourName } from './ending.mjs';
import { randomInt } from 'node:crypto';

const defaultRand = (n) => randomInt(n);

const KEY_RE = /^[A-Za-z0-9]{8,40}$/;
export const TRICK_MS = 1700, CPU_MS = 1100, SCORE_MS = 7000;

export class Table {
    static startTypes = ['open'];

    /** game: 'sueca' | 'briscola' | 'hearts'; look: the theme's colours */
    constructor(s, game, look) {
        this.s = s; this.kind = game; this.baseLook = look; this.id = 0; this.w = 32; this.h = 32; this.usesBy = {};
        this.reset();
    }
    size(w, h) { this.w = w; this.h = h; }
    /** the theme's colours, with the settings' own felt and card back */
    get look() { return { ...this.baseLook, felt: this.s.felt || this.baseLook.felt, back: this.s.cardBack || this.baseLook.back }; }

    reset() {
        this.phase = 'idle'; this.seats = []; this.n = 0; this.H = null; this.handNo = 0; this.dealer = 0;
        this.score = []; this.result = null; this.winner = -1; this.reason = ''; this.opener = '';
        this.turnEndsAt = null; this.waitEndsAt = null; this.collectAt = 0; this.cpuAt = 0; this.nextAt = 0; this.finishedAt = 0;
        this.handSize = 0; this.history = [];   // each hand's points (kept for the tests and the log)
    }

    // ---- what the game app says ----
    /** the number of players: hearts and sueca 4, briscola 2 or 4 (the opener picks when the settings allow both) */
    playersFor(d) { const ok = GAMES[this.kind].players.filter((p) => this.allowPlayers(p)); return ok.includes(+d?.players) ? +d.players : ok[ok.length - 1]; }
    allowPlayers() { return true; }
    handSizeFor() { return GAMES[this.kind].hand[0]; }
    /** the match is over: the winning side (or seat), or -1 */
    matchWinner() {
        if (this.kind === 'hearts') {
            if (!this.score.some((x) => x >= this.s.limit)) return -1;
            const low = Math.min(...this.score);
            if (this.score.filter((x) => x === low).length > 1) return -1;   // a tie for the fewest points: one more hand
            return this.score.indexOf(low);
        }
        const i = this.score.findIndex((x) => x >= this.s.wins);
        return i;
    }
    sides() { return this.kind === 'hearts' ? this.n : this.n === 4 ? 2 : this.n; }
    sideOf(seat) { return this.kind === 'hearts' ? seat : this.n === 4 ? seat % 2 : seat; }
    sideSeats(side) { return this.seats.map((_, i) => i).filter((i) => this.sideOf(i) === side); }
    /** where a seat's card goes on the lights: 0 bottom, 1 right, 2 top, 3 left; sueca and briscola are played to the right
     * (counter-clockwise, as in Portugal), hearts to the left */
    slotOf(seat) { return this.n === 2 ? seat : this.kind === 'hearts' ? [0, 3, 2, 1][seat] : seat; }

    // ---- the phones ----
    seatOf(client) { return this.seats.findIndex((p) => p && !p.cpu && p.id === client); }
    humans() { return this.seats.filter((p) => p && !p.cpu); }
    newSeat(client, d, i) {
        let name = plain(cleanName(d.name, '')).trim();
        if (!name || isBad(name)) name = 'Player ' + (i + 1);
        return { id: client, name, cpu: false, key: d.key, away: 0 };
    }
    cpuSeat(i, old) { return { id: 'cpu', name: old && !old.cpu ? old.name + ' (CPU)' : 'Computer ' + (i + 1), cpu: true, key: '', away: 0, was: old?.cpu ? old.was : old?.name }; }

    handle(client, d, now) {
        const me = this.seatOf(client);
        if (d.type === 'open') {
            if (!['idle', 'finished'].includes(this.phase)) return 'A table is already on. Take a free seat or wait for it to end.';
            if (!KEY_RE.test(String(d.key ?? ''))) return 'Reload the page and try again.';
            this.reset();
            this.id += 1;
            this.n = this.playersFor(d);
            this.handSize = this.handSizeFor(d);
            this.seats = Array(this.n).fill(null);
            this.seats[0] = this.newSeat(client, d, 0);
            this.opener = client;
            this.phase = 'waiting';
            this.waitEndsAt = now + this.s.waitSecs * 1000;
            this.usesBy._ = (this.usesBy._ ?? 0) + 1;
            return '';
        }
        if (d.type === 'sit') {
            if (me >= 0) return 'You have a seat already.';
            if (!KEY_RE.test(String(d.key ?? ''))) return 'Reload the page and try again.';
            if (this.phase === 'waiting') {
                let i = Number.isInteger(d.seat) && this.seats[d.seat] === null ? d.seat : this.seats.indexOf(null);
                if (i < 0) return 'The table is full.';
                this.seats[i] = this.newSeat(client, d, i);
                this.usesBy._ = (this.usesBy._ ?? 0) + 1;
                if (this.seats.every(Boolean)) this.start(now);
                return '';
            }
            if (['passing', 'playing', 'scored'].includes(this.phase)) {
                // a computer's seat, taken over by a visitor: the hand carries on
                let i = Number.isInteger(d.seat) && this.seats[d.seat]?.cpu ? d.seat : this.seats.findIndex((p) => p.cpu);
                if (i < 0) return 'Every seat has a player.';
                const old = this.seats[i];
                this.seats[i] = this.newSeat(client, { ...d, name: d.name || old.was }, i);
                if (this.H && this.H.turn === i) { this.turnEndsAt = now + this.s.turnSecs * 1000; this.cpuAt = 0; }
                this.usesBy._ = (this.usesBy._ ?? 0) + 1;
                return '';
            }
            return 'No table now: open one!';
        }
        if (d.type === 'start') {
            if (this.phase !== 'waiting') return '';
            if (me < 0) return 'Only a player at the table can start it.';
            this.start(now);
            return '';
        }
        if (d.type === 'leave') {
            if (me < 0 || this.phase === 'finished') return '';   // after the match: the winner and the party stay
            if (this.phase === 'waiting') {
                this.seats[me] = null;
                if (!this.humans().length) this.reset();
                return '';
            }
            this.seats[me] = this.cpuSeat(me, this.seats[me]);
            this.afterLeave(now);
            return '';
        }
        if (d.type === 'play') {
            if (this.phase !== 'playing' || d.game !== this.id) return 'This hand is over.';
            if (me < 0) return 'You are watching this table.';
            if (Number.isInteger(d.n) && d.n !== this.H.moves) return 'It is not your turn.';   // a card sent for an older table (late or twice)
            if (!Number.isInteger(d.card)) return 'Pick a card.';
            const why = play(this.H, me, d.card);
            if (why) return why;
            this.seats[me].away = 0;
            this.afterPlay(now);
            return '';
        }
        if (d.type === 'pass') {
            if (this.phase !== 'passing' || d.game !== this.id) return '';
            if (me < 0) return 'You are watching this table.';
            const why = passCards(this.H, me, Array.isArray(d.cards) ? d.cards.filter(Number.isInteger) : []);
            if (why) return why;
            this.seats[me].away = 0;
            this.afterPass(now);
            return '';
        }
        return '';
    }

    afterLeave(now) {
        if (!this.humans().length) { this.finish(-1, 'Everybody left the table.', now); return; }
        if (this.phase === 'passing') {   // the computer that took the seat passes at once (nobody waits for the clock)
            for (let i = 0; i < this.n; i++) if (this.seats[i].cpu && !this.H.passed[i]) passCards(this.H, i, cpuPass(this.H, i, this.s.level, this.rand ?? defaultRand));
            this.afterPass(now);
            return;
        }
        if (this.H && this.H.turn >= 0 && this.seats[this.H.turn].cpu) this.cpuAt = now + CPU_MS;
    }

    start(now) {
        for (let i = 0; i < this.n; i++) if (!this.seats[i]) this.seats[i] = this.cpuSeat(i, null);
        this.score = Array(this.sides()).fill(0);
        this.dealer = this.n - 1;          // the first to play is the opener (the seat after the dealer)
        this.handNo = 0;
        this.waitEndsAt = null;
        this.deal(now);
    }

    deal(now) {
        this.handNo += 1;
        const passes = this.s.passing === false ? [0] : [1, 2, 3, 0];
        this.H = newHand({ game: this.kind, n: this.n, dealer: this.dealer, hand: this.handSize, rand: this.rand ?? defaultRand,
            pass: this.kind === 'hearts' ? passes[(this.handNo - 1) % passes.length] : 0 });
        this.result = null;
        if (this.kind === 'hearts' && this.H.pass) {
            this.phase = 'passing';
            this.turnEndsAt = now + this.s.turnSecs * 1000;
            for (let i = 0; i < this.n; i++) if (this.seats[i].cpu) passCards(this.H, i, cpuPass(this.H, i, this.s.level, this.rand ?? defaultRand));
            this.afterPass(now);
        } else this.toPlay(now);
    }

    afterPass(now) {
        if (this.H.turn >= 0) this.toPlay(now);
    }

    toPlay(now) {
        this.phase = 'playing';
        this.nextTurn(now);
    }

    // the computer's seats play at the settings' level (easy, normal, hard); a person out of time gets the normal computer's card
    nextTurn(now) {
        const t = this.H.turn;
        if (t < 0) return;
        this.turnEndsAt = now + this.s.turnSecs * 1000;
        this.cpuAt = this.seats[t].cpu ? now + CPU_MS * (0.8 + 0.4 * (this.jitter ?? Math.random())) : 0;   // jitter: fixed in the tests
    }

    afterPlay(now) {
        this.cpuAt = 0;
        if (trickFull(this.H)) { this.collectAt = now + TRICK_MS; this.turnEndsAt = null; }
        else this.nextTurn(now);
    }

    endHand(now) {
        const r = handResult(this.H, this.s.moon !== false);
        this.result = r;
        if (this.kind === 'hearts') r.add.forEach((a, i) => { this.score[i] += a; });
        else if (r.win >= 0) this.score[r.win] += r.games;
        this.history.push(this.kind === 'hearts' ? r.add : r.pts);
        this.phase = 'scored';
        this.nextAt = now + SCORE_MS;
        this.turnEndsAt = null;
        console.log(`${this.kind}: hand ${this.handNo}: ${JSON.stringify(r)} score ${this.score.join('-')}`);
    }

    finish(winner, reason, now) {
        this.phase = 'finished'; this.winner = winner; this.reason = reason;
        this.turnEndsAt = null; this.finishedAt = now; this.cpuAt = 0; this.collectAt = 0;
    }

    step(now) {
        if (this.phase === 'waiting') {
            if (now > this.waitEndsAt) { if (this.humans().length) this.start(now); else this.reset(); }
            return;
        }
        if (this.phase === 'passing') {
            if (now > this.turnEndsAt) {   // the slow ones: the computer passes for them
                for (let i = 0; i < this.n; i++) if (!this.H.passed[i]) { this.away(i, now); passCards(this.H, i, cpuPass(this.H, i)); }
                if (this.phase === 'passing') this.afterPass(now);   // not when everybody is gone (the table is finished)
            }
            return;
        }
        if (this.phase === 'playing') {
            const H = this.H;
            if (trickFull(H)) {
                if (now >= this.collectAt) {
                    collect(H);
                    if (H.done) this.endHand(now); else this.nextTurn(now);
                }
                return;
            }
            const t = H.turn;
            if (t < 0) return;
            if (this.seats[t].cpu) {
                if (!this.cpuAt) this.cpuAt = now + CPU_MS;
                if (now >= this.cpuAt) { play(H, t, cpuPlay(H, t, this.s.level, this.rand ?? defaultRand)); this.afterPlay(now); }
            } else if (now > this.turnEndsAt) {
                this.away(t, now);
                if (this.phase !== 'playing') return;   // everybody is gone: the table is finished
                play(H, t, cpuPlay(H, t));
                this.afterPlay(now);
            }
            return;
        }
        if (this.phase === 'scored') {
            if (now >= this.nextAt) {
                const w = this.matchWinner();
                if (w >= 0) this.finish(w, '', now);
                else { this.dealer = (this.dealer + 1) % this.n; this.deal(now); }
            }
            return;
        }
        if (this.phase === 'finished' && now - this.finishedAt > this.s.partySecs * 1000) this.reset();
    }

    /** a player ran out of time: the computer played for them; twice in a row and the computer takes the seat */
    away(i, now) {
        const p = this.seats[i];
        if (!p || p.cpu) return;
        p.away += 1;
        if (p.away >= 2) { this.seats[i] = this.cpuSeat(i, p); console.log(`${this.kind}: ${p.name} is away: the computer plays for them`); if (!this.humans().length) this.finish(-1, 'Everybody left the table.', now); }
    }

    /** how bright the game still is on the lights, 0 to 1: the party fades out in its last second; a table everybody left goes dark at once */
    lights(now) {
        if (this.phase !== 'finished') return 1;
        if (this.winner < 0) return 0;
        const end = this.finishedAt + this.s.partySecs * 1000;
        return Math.max(0, Math.min(1, (end - now) / 1000));
    }

    sideName(side) {
        const seats = this.sideSeats(side), people = seats.filter((i) => !this.seats[i].cpu).map((i) => this.seats[i].name);
        return people.length ? people.join(' & ') : seats.length > 1 ? 'The computers' : 'The computer';
    }
    scoreText() { return this.kind === 'hearts' ? this.score.join('-') : this.score.join('-'); }

    /** for the ending: a win when the winners have a person, a loss when the computer won */
    outcome() {
        if (this.winner < 0 || !this.humans().length && !this.seats.some((p) => p?.was)) return null;
        const seats = this.sideSeats(this.winner), human = seats.some((i) => !this.seats[i].cpu);
        return human ? { kind: 'win', vars: { winner: this.sideName(this.winner), colour: colourName(this.look.cols[this.winner % this.look.cols.length]), score: this.scoreText() } }
            : { kind: 'lose', vars: { winner: 'The computer', colour: '', score: this.scoreText() } };
    }

    statResult() {
        if (this.winner < 0) return null;
        const people = this.seats.filter((p) => p && !p.cpu);
        if (!people.length) return null;
        const seats = this.sideSeats(this.winner), human = seats.some((i) => !this.seats[i].cpu);
        return { players: this.seats.map((p, i) => ({ p, i })).filter(({ p }) => !p.cpu).map(({ p, i }) => ({ name: p.name, score: this.score[this.sideOf(i)] })),
            winner: human ? this.sideName(this.winner) : '', cpuWon: !human, what: this.kind + (this.n === 2 ? ' 2' : '') };
    }

    message() {
        const H = this.H;
        if (this.phase === 'idle') return 'Open a table!';
        if (this.phase === 'waiting') { const free = this.seats.filter((p) => !p).length; return `A table is open: ${free} free seat${free === 1 ? '' : 's'}. Take one!`; }
        if (this.phase === 'passing') return `Pass 3 cards ${['', 'to the left', 'to the right', 'across'][H.pass]}.`;
        if (this.phase === 'playing') {
            if (H.turn < 0) return `${this.seats[winningPlay(H).s].name} takes the trick.`;
            return this.seats[H.turn].cpu ? `${this.seats[H.turn].name} is thinking…` : `${this.seats[H.turn].name}'s turn.`;
        }
        if (this.phase === 'scored') return this.resultText();
        if (this.winner < 0) return this.reason || 'The game is over.';
        const who = this.sideName(this.winner);
        return `${who} win${who.includes(' & ') || who === 'The computers' ? '' : 's'}! ${this.scoreText()}`;
    }
    resultText() {
        const r = this.result;
        if (!r) return '';
        if (this.kind === 'hearts') return r.moon >= 0 ? `${this.seats[r.moon].name} shot the moon!` : 'Points this hand: ' + r.pts.join(', ');
        if (r.win < 0) return `A draw: ${r.pts[0]} to ${r.pts[1]}.`;
        const what = r.games === 4 ? ' (all 120: four games!)' : r.games === 2 ? ' (91 or more: two games!)' : '';
        return `${this.sideName(r.win)}: ${r.pts[r.win]} points${what}`;
    }

    status() {
        const H = this.H, nonce = this.id + '.' + this.handNo;
        const hands = {};
        if (H) this.seats.forEach((p, i) => { if (p && !p.cpu && p.key) hands[i] = seal(enc(sortHand(this.kind, H.hands[i])), p.key, nonce); });
        const show = H && trickFull(H) ? winningPlay(H).s : -1;
        return {
            game: this.id, kind: this.kind, n: this.n, handNo: this.handNo, nonce,
            seats: this.seats.map((p) => (p ? { id: p.id, name: p.name, cpu: p.cpu } : null)),
            dealer: this.dealer, turn: H && this.phase === 'playing' ? H.turn : -1, moves: H ? H.moves : 0,
            trick: H ? H.trick.map((t) => [t.s, t.c]) : [], won: show,
            last: H && H.last ? { t: H.last.trick.map((t) => [t.s, t.c]), w: H.last.winner } : null,
            trump: H ? H.trump : -1, trumpCard: H && H.trumpShown ? H.trumpCard : -1, stock: H ? H.stock.length : 0,
            counts: H ? H.hands.map((h) => h.length) : [], tricks: H ? H.tricks : 0, broken: !!H?.broken,
            pts: H ? (this.kind === 'hearts' ? takenPoints(H) : sidePts(this, H)) : [],
            pass: H ? H.pass : 0, passed: H ? H.passed.map(Boolean) : [], hands,
            score: this.score, goal: this.kind === 'hearts' ? this.s.limit : this.s.wins, result: this.result, winner: this.winner,
            turnEndsAt: this.turnEndsAt, waitEndsAt: this.waitEndsAt, nextAt: this.phase === 'scored' ? this.nextAt : 0,
            players: this.kind === 'briscola' ? GAMES.briscola.players.filter((p) => this.allowPlayers(p)) : GAMES[this.kind].players,
            handSize: this.handSize || this.handSizeFor({}), four: this.s.four !== false, cols: this.look.cols, title: this.look.title,
        };
    }

    // ---- the lights ----
    render(out, w, h, now) {
        const set = painter(out, w, h), t = now / 1000, L = this.look;
        const felt = hexRgb(L.felt), back = hexRgb(L.back), cols = L.cols.map(hexRgb), win = hexRgb(L.win);
        const look = { four: this.s.four !== false };
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) set(x, y, felt, 0.55 + 0.25 * Math.sin((x + y) * 0.35) * 0.2);
        if (this.phase === 'finished') { this.renderParty(set, w, h, now, cols, win); return; }
        const places = this.n === 2 ? 2 : 4;
        const lay = layout(w, h, places), { kind, sc, cw, ch, slots } = lay;
        const H = this.H;
        const sideCol = (seat) => cols[this.sideOf(seat) % cols.length];
        const slot = (seat) => slots[this.slotOf(seat)];
        const white = [255, 255, 255];

        // the players' names, beside their cards (big matrices)
        if (lay.names && this.n) {
            const ns = lay.nameSc;
            this.seats.forEach((p, i) => {
                const [x, y] = slot(i), sl = this.slotOf(i);
                const label = p ? p.name : 'FREE';
                const width = sl === 0 || sl === 2 || this.n === 2 ? Math.max(cw * 3, 40) : cw + 6;
                const txt = fitText(label, width, ns);
                const tw = textWidth(txt, ns);
                const nx = Math.round(x + cw / 2 - tw / 2);
                const ny = sl === 2 || (this.n === 2 && i === 1) ? y - 6 * ns : y + ch + 2;
                const turnNow = H && this.phase === 'playing' && H.turn === i;
                text35(set, txt, nx, ny, p ? (turnNow ? win : sideCol(i)) : [90, 90, 90], ns);
            });
        }

        if (this.phase === 'waiting') {
            this.seats.forEach((p, i) => {
                const [x, y] = slot(i);
                if (p) drawBack(set, x, y, kind, sc, p.cpu ? [80, 80, 80] : back);
                else outline(set, x + 1, y + 1, cw - 2, ch - 2, white, 0.25 + 0.25 * Math.sin(t * 4 + i));
            });
            const left = Math.max(0, Math.ceil((this.waitEndsAt - now) / 1000));
            this.centreText(set, lay, String(left), win);
            return;
        }
        if (!H) return;

        // the trump (top left), the stock (briscola, bottom left), the score (top right)
        this.renderInfo(set, lay, w, h, now, look, cols, win, back);

        if (this.phase === 'passing') {
            this.seats.forEach((p, i) => {
                const [x, y] = slot(i);
                if (H.passed[i]) drawBack(set, x, y, kind, sc, back);
                else outline(set, x + 1, y + 1, cw - 2, ch - 2, sideCol(i), 0.3 + 0.3 * Math.sin(t * 5 + i));
            });
            const word = ['', '<', '>', '^'][H.pass];
            this.centreText(set, lay, word, win);
            return;
        }
        if (this.phase === 'scored') { this.renderScored(set, lay, w, h, now, cols, win); return; }

        // the trick, each card at its player's place; the winner's card shines before the trick is taken
        const show = trickFull(H) ? winningPlay(H).s : -1;
        for (const tr of H.trick) {
            const [x, y] = slot(tr.s);
            const glow = tr.s === show ? (Math.floor(t * 6) % 2 ? win : white) : null;
            drawCard(set, tr.c, x, y, kind, sc, look, 1, glow);
        }
        // whose turn: their place pulses in their side's colour
        if (H.turn >= 0) {
            const [x, y] = slot(H.turn);
            const k = 0.45 + 0.45 * Math.sin(t * 6);
            outline(set, x + 1, y + 1, cw - 2, ch - 2, sideCol(H.turn), k);
            if (kind === 'card') outline(set, x + 2, y + 2, cw - 4, ch - 4, sideCol(H.turn), k * 0.5);
        }
    }

    /** a short text in the middle of the cross of cards (the room between the four places), when it fits */
    centreText(set, lay, s, col) {
        const { slots, cw, ch } = lay;
        const gw = this.n === 2 ? lay.table.w : slots[1][0] - (slots[3][0] + cw) - 2;
        const gh = this.n === 2 ? slots[0][1] - (slots[1][1] + ch) - 2 : slots[0][1] - (slots[2][1] + ch) - 2;
        const sc = Math.min(Math.floor(gw / textWidth(s)), Math.floor(gh / 5), 8);
        if (sc < 1) return;
        const cx = this.n === 2 ? lay.table.x + lay.table.w / 2 : (slots[3][0] + cw + slots[1][0]) / 2;
        const cy = this.n === 2 ? (slots[1][1] + ch + slots[0][1]) / 2 : (slots[2][1] + ch + slots[0][1]) / 2;
        text35(set, s, Math.round(cx - textWidth(s, sc) / 2), Math.round(cy - 2.5 * sc), col, sc);
    }

    renderInfo(set, lay, w, h, now, look, cols, win, back) {
        const H = this.H, { kind, slots, side } = lay;
        const T = lay.table, grey = [200, 200, 200];
        // the room in the corners of the cross (or the side panels)
        const cornerW = side ? side - 1 : Math.max(0, slots[this.n === 2 ? 0 : 2][0] - T.x - 1);
        const cornerH = side ? h : Math.max(0, (this.n === 2 ? h : slots[1][1]) - 1);
        const x0 = side ? 0 : T.x, xr = side ? w : T.x + T.w;
        const suitCol = (s) => (look.four === false ? SUIT_RGB2 : SUIT_RGB4)[s].map((v) => (s === 0 ? 170 : v));   // a black suit on the felt: grey
        // the trump: the card while it shows, else its suit
        if (H.trump >= 0) {
            const tc = H.trumpShown ? H.trumpCard : -1;
            const big = side ? Math.min(Math.floor((side - 1) / 10), Math.floor((h / 2 - 1) / 14)) : 0;
            if (tc >= 0 && big >= 1) drawCard(set, tc, x0, 0, 'card', big, look);
            else if (tc >= 0 && cornerW >= 10 && cornerH >= 14 && kind === 'card') drawCard(set, tc, x0, 0, 'card', 1, look);
            else if (tc >= 0 && cornerW >= 5 && cornerH >= 7) drawCard(set, tc, x0, 0, 'mini', 1, look);
            else if (cornerW >= 5 && cornerH >= 5) { const gs = side ? Math.max(1, Math.min(Math.floor((side - 1) / 5), 3)) : 1; suitGlyph(set, H.trump, x0, 0, suitCol(H.trump), gs); }
            else if (cornerW >= 2 && cornerH >= 2) rect(set, x0, 0, 2, 2, tc >= 0 ? (look.four === false ? SUIT_RGB2 : SUIT_RGB4)[H.trump].map((v) => (H.trump === 0 ? 170 : v)) : suitCol(H.trump));   // a tiny matrix: a dot in the trump's colour
        }
        if (this.kind === 'hearts' && H.broken && cornerW >= 5 && cornerH >= 5) suitGlyph(set, 1, x0, 0, [225, 0, 0], 1, 0.8);
        // a line of coloured parts ("2:1"), right-aligned at xr, only when it fits in the width
        const row = (parts, y, sc, maxW) => {
            const s = parts.map((p) => p[0]).join(':'), sw = textWidth(s, sc);
            if (sw > maxW) return false;
            let x = xr - sw;
            parts.forEach(([v, c], i) => { text35(set, v, x, y, c, sc); x += textWidth(v, sc) + 4 * sc; if (i < parts.length - 1) text35(set, ':', x - 4 * sc, y, grey, sc); });
            return true;
        };
        // the stock (briscola): a card back and how many are left
        if (this.kind === 'briscola' && H.stock.length) {
            const num = String(H.stock.length);
            if (side && side >= 5 + 1 + textWidth(num) && h >= 24) { const by = h - 7; drawBack(set, x0, by, 'mini', 1, back); text35(set, num, x0 + 6, by + 1, grey); }
            else if (!side && cornerW >= textWidth(num) + 1 && h - ((this.n === 2 ? slots[0][1] : slots[3][1]) + lay.ch) >= 6) text35(set, num, x0, h - 5, grey);
            else if (!side && this.n === 2 && cornerW >= textWidth(num) + 1) text35(set, num, x0, h - 5, grey);
        }
        // the score: one number per side, in its colour
        const parts = this.score.map((v, i) => [String(v), cols[i % cols.length]]);
        if (side) {
            const ssc = Math.max(1, Math.min(3, Math.floor((side - 1) / 12)));
            if (this.kind === 'hearts') {
                const ls = Math.max(1, Math.min(2, Math.floor(h / 48))), lh = h >= 32 ? 7 * ls : 6 * ls;
                parts.forEach(([v, c], i) => {
                    if (i * lh + 5 * ls > h) return;
                    const nm = fitText(this.seats[i]?.name ?? '', side - textWidth(v, ls) - 3 * ls, ls);
                    text35(set, nm, w - side + 1, i * lh + (h >= 32 ? 1 : 0), c, ls); text35(set, v, xr - textWidth(v, ls), i * lh + (h >= 32 ? 1 : 0), c, ls);
                });
            } else {
                row(parts, 0, ssc, side - 1) || row(parts, 0, 1, side - 1);
                // the points of this hand so far, smaller, under it, and what the match is played to
                const hp = sidePts(this, H).map((v) => [String(v), [170, 170, 170]]);
                if (h >= 24) row(hp, 2 + 6 * ssc, 1, side - 1);
                const tg = 'TO ' + this.s.wins;
                if (h >= 40 && textWidth(tg) <= side - 1) text35(set, tg, xr - textWidth(tg), h - 5, [120, 120, 120]);
            }
        } else if (this.kind !== 'hearts' && cornerH >= 5) row(parts, 0, 1, cornerW + 1);
    }

    renderScored(set, lay, w, h, now, cols, win) {
        const r = this.result, T = lay.table;
        if (!r) return;
        if (this.kind === 'hearts') {
            // each seat's points of the hand at its place; the moon shines
            this.seats.forEach((p, i) => {
                const [x, y] = lay.slots[this.slotOf(i)];
                const v = (lay.kind === 'card' ? '+' : '') + r.add[i], sc = lay.kind === 'card' ? Math.max(1, Math.min(lay.sc * 2, Math.floor(lay.cw / textWidth(v)))) : 1;
                const tx = Math.max(0, Math.min(w - textWidth(v, sc), Math.round(x + lay.cw / 2 - textWidth(v, sc) / 2)));
                text35(set, v, tx, Math.round(y + lay.ch / 2 - 2.5 * sc), r.moon === i ? win : cols[i % cols.length], sc);
            });
            return;
        }
        if (textWidth(r.pts.join(':')) > T.w) {   // a small matrix: only the winners' points, and what they won
            const v = String(r.win < 0 ? r.pts[0] : r.pts[r.win]), g = r.win < 0 ? '=' : '+' + r.games, c = r.win < 0 ? [200, 200, 200] : cols[r.win % cols.length];
            text35(set, v, Math.round(T.x + T.w / 2 - textWidth(v) / 2), Math.max(0, Math.round(h / 2 - 6)), c);
            text35(set, g, Math.round(T.x + T.w / 2 - textWidth(g) / 2), Math.min(h - 5, Math.round(h / 2 + 1)), Math.floor(now / 250) % 2 ? win : c);
            return;
        }
        const s = r.pts.join(':'), sc = Math.max(1, Math.min(Math.floor((T.w - 2) / textWidth(s)), Math.floor(h / 12), 8));
        let x = Math.round(T.x + T.w / 2 - textWidth(s, sc) / 2);
        const y = Math.round(h / 2 - 5 * sc - 1);
        r.pts.forEach((v, i) => { const vs = String(v); text35(set, vs, x, y < 0 ? 0 : y, cols[i % cols.length], sc); x += textWidth(vs, sc) + 4 * sc; if (i < r.pts.length - 1) text35(set, ':', x - 4 * sc, y < 0 ? 0 : y, [200, 200, 200], sc); });
        const g = r.win < 0 ? '=' : '+' + r.games;
        const gs = Math.max(1, sc), gy = Math.min(h - 5 * gs, Math.round(h / 2 + 1));
        if (r.win >= 0) text35(set, g, Math.round(T.x + T.w / 2 - textWidth(g, gs) / 2), gy, Math.floor(now / 250) % 2 ? win : cols[r.win % cols.length], gs);
    }

    renderParty(set, w, h, now, cols, win) {
        const t = now / 1000, col = this.winner >= 0 ? cols[this.winner % cols.length] : [80, 80, 80];
        for (let i = 0; i < w * h / 20; i++) {
            const x = Math.floor((Math.sin(i * 91.7) * 0.5 + 0.5) * w), y = Math.floor(((Math.sin(i * 37.3) * 0.5 + 0.5) * h + t * (3 + (i % 5))) % h);
            set(x, y, i % 3 ? col : win, 0.5 + 0.5 * Math.sin(t * 6 + i));
        }
        if (this.winner < 0) return;
        const name = plain(this.sideName(this.winner)).toUpperCase();
        if (!this.nameText || this.nameText.key !== name + w + h) this.nameText = { key: name + w + h, anim: new Text(w, Math.min(h, h >= 16 ? 16 : 8), name + ' WIN' + (name.includes(' & ') || name.endsWith('COMPUTERS') ? '' : 'S') + '!', win) };
        const a = this.nameText.anim, f = a.frame(t % a.seconds()), oy = Math.floor((h - a.h) / 2);
        for (let y = 0; y < a.h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 3; if (f[i] || f[i + 1] || f[i + 2]) set(x, oy + y, [f[i], f[i + 1], f[i + 2]]); }
    }
}

export function sidePts(table, H) {
    const t = takenPoints(H);
    if (table.kind === 'hearts') return t;
    return table.n === 4 ? [t[0] + t[2], t[1] + t[3]] : [t[0], t[1]];
}

