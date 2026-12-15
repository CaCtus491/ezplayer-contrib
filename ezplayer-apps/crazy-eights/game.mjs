// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Crazy Eights and its cousins, for 2 to 6 players: the hand is on each phone, the discard pile and whose turn it is
 * on the matrix, and the computer plays the empty seats. Three ways to play in one app:
 *   eights  Crazy Eights (Oito Louco): match the suit or the rank; an 8 goes on anything and picks the suit.
 *   maumau  Mau-Mau (32 cards, 7 to ace): a 7 makes the next player draw 2 (another 7 passes it on, +2 more), an 8 skips
 *           the next player, a jack goes on anything (not on a jack) and picks the suit; say "Mau!" with one card left.
 *   splash  Splash, ShowPlay's own coloured deck: match the colour or the symbol; jump (the next player misses a turn),
 *           swap (the direction changes), +2, splash (pick the colour) and +4 splash; say "Last card!" with one left.
 * The first to play their last card wins. Nothing here talks to the player (that is player.mjs); the cards, the seats
 * and the turns are cards.mjs.
 */

import { cleanEnd } from './ending.mjs';
import { hexRgb, hsv, painter, cleanName, num } from './player.mjs';
import { makeDeck, makeRng, shuffle, drawCard, drawPile, drawPip, drawText, drawTextCentred, textWidth, sealHand, cardInfo, cardName, Table, CARD_RGB } from './cards.mjs';
import { Text, plain } from './lights.mjs';
import { THEME } from './theme.mjs';

export const minSize = { w: 16, h: 16 };
export const VARIANTS = ['eights', 'maumau', 'splash'];
export const VARIANT_NAMES = { eights: 'Crazy Eights', maumau: 'Mau-Mau', splash: 'Splash' };
const SUIT_WORD = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs', m: 'magenta', o: 'orange', c: 'cyan', l: 'lime' };
export const SEAT_COLS = ['ff3030', '2b8cff', '39d353', 'ffd23f', 'ff4fd8', '35e0e0'];
const DEFAULTS = {
    target: '', eights: true, maumau: true, splash: true, seats: 4, turnSecs: 30, lobbySecs: 60,
    awayAfter: 2, cpuLevel: 'normal', callRule: true, drawRule: 'one', partySecs: 8,
};

function cleanGame(raw) {
    const s = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim();
    for (const k of [...VARIANTS, 'callRule']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    if (!VARIANTS.some((v) => s[v])) s.eights = true;
    s.seats = num(raw.seats, 2, 6, s.seats);
    s.turnSecs = num(raw.turnSecs, 10, 120, s.turnSecs);
    s.lobbySecs = num(raw.lobbySecs, 15, 300, s.lobbySecs);
    s.awayAfter = num(raw.awayAfter, 1, 5, s.awayAfter);
    if (['easy', 'normal', 'hard'].includes(raw.cpuLevel)) s.cpuLevel = raw.cpuLevel;
    if (['one', 'until'].includes(raw.drawRule)) s.drawRule = raw.drawRule;
    s.partySecs = num(raw.partySecs, 3, 30, s.partySecs);
    return s;
}

export const END_TEXTS = { endWinText: '{winner} wins!', endLoseText: '{winner} wins!' };
export function cleanSettings(raw) { return cleanEnd(raw, cleanGame(raw), END_TEXTS); }

// ---------------------------------------------------------------------------------------------- the rules ----
/** the deck for a game of variant with n players */
export function deckFor(variant, n) {
    if (variant === 'splash') return makeDeck('splash');
    if (variant === 'maumau') return makeDeck('french32', { decks: n > 4 ? 2 : 1 });
    return makeDeck('french52', { decks: n > 5 ? 2 : 1 });
}
export const handSize = (variant, n) => (variant === 'eights' ? (n === 2 ? 7 : 5) : variant === 'maumau' ? 5 : 7);
/** a wild card: an 8 (eights), a jack (maumau), splash and +4 splash */
export const isWild = (variant, c) => (variant === 'eights' ? c[0] === '8' : variant === 'maumau' ? c[0] === 'J' : c[1] === 'w');
/** a card that cannot start the discard pile (it would act on nobody) */
const isSpecial = (variant, c) => isWild(variant, c) || (variant === 'maumau' && '78'.includes(c[0])) || (variant === 'splash' && !/[0-9]/.test(c[0]));

/** may card c go on the pile now (top card, the suit or colour asked, cards still to draw)? */
export function canPlay(variant, c, top, suit, pending) {
    if (pending > 0) return variant === 'maumau' ? c[0] === '7' : false;   // a 7 passes the 7s on; Splash's +2 / +4 are drawn at once
    if (variant === 'maumau' && c[0] === 'J') return top[0] !== 'J';        // a jack on anything, but not on a jack
    if (isWild(variant, c)) return true;
    return c[1] === suit || c[0] === top[0];
}

// the hard computer (Game.cpuHard)
const HARD_SIMS = 240;     // quick games played for each move (all the moves together)
const HARD_MARGIN = 0.03;  // the normal computer's move is kept unless another wins clearly more often (3 games in 100)

// ---- the hard computer's look-ahead: quick games played on for a few rounds in its head, with the cards it has not
// seen dealt at random (but not the suits a player could not follow), everyone playing like the normal computer
/** the normal computer's choice in a quick game: the index of the card to play, or -1 */
function simPick(v, h, top, suit, pending, nextLen, rnd) {
    let best = -1, bestV = -Infinity;
    for (let k = 0; k < h.length; k++) {
        const c = h[k];
        if (!canPlay(v, c, top, suit, pending)) continue;
        let val = rnd() * 0.5;
        if (isWild(v, c)) val -= h.length > 2 ? 30 : -5;
        if (v === 'splash' && 'JSDF'.includes(c[0])) val += nextLen <= 2 ? 25 : 2;
        if (v === 'maumau' && '78'.includes(c[0])) val += nextLen <= 2 ? 20 : 3;
        for (const x of h) if (x[1] === c[1]) val += 2;
        if (val > bestV) { bestV = val; best = k; }
    }
    return best;
}
/** the suit held most (wild cards left out) */
function simSuit(v, h) {
    const suits = v === 'splash' ? 'mocl' : 'SHDC';
    let best = suits[0], bestN = -1;
    for (const x of suits) { let n = 0; for (const c of h) if (c[1] === x && !isWild(v, c)) n++; if (n > bestN) { bestN = n; best = x; } }
    return best;
}
const simAfter = (st, i, skip = 0) => ((i + st.dir * (1 + skip)) % st.n + st.n * 2) % st.n;
function simDraw(st, t, count, rnd) {
    let got = 0;
    for (let k = 0; k < count; k++) {
        if (!st.deck.length) {
            if (st.pile.length <= 1) break;
            const top = st.pile.pop();
            st.deck = shuffle(st.pile, rnd);
            st.pile = [top];
        }
        st.hands[t].push(st.deck.pop()); got++;
    }
    return got;
}
/** seat t plays its card k (asking for suit when it is a wild card) */
function simPlay(st, t, k, suit) {
    const v = st.v, h = st.hands[t], c = h.splice(k, 1)[0];
    st.pile.push(c);
    st.suit = isWild(v, c) ? suit : c[1];
    if (!h.length) { st.winner = t; return; }
    let skip = 0;
    if (v === 'maumau') { if (c[0] === '7') st.pending += 2; if (c[0] === '8') skip = 1; }
    else if (v === 'splash') {
        if (c[0] === 'J') skip = 1;
        if (c[0] === 'S') { if (st.n === 2) skip = 1; else st.dir = -st.dir; }
        if (c[0] === 'D' || c[0] === 'F') { simDraw(st, simAfter(st, t), c[0] === 'D' ? 2 : 4, st.rnd); skip = 1; }
    }
    st.turn = simAfter(st, t, skip);
}
/** seat t draws (what is pending, or one card, or until one fits); the card drawn is played when it fits */
function simDrawTurn(st, t, play = true) {
    const v = st.v, h = st.hands[t];
    if (st.pending) { simDraw(st, t, st.pending, st.rnd); st.pending = 0; st.turn = simAfter(st, t); return; }
    let got = 0;
    if (st.until && v === 'eights') {
        while (got < 30 && simDraw(st, t, 1, st.rnd)) { got++; if (canPlay(v, h[h.length - 1], st.pile[st.pile.length - 1], st.suit, 0)) break; }
    } else got = simDraw(st, t, 1, st.rnd);
    const c = h[h.length - 1];
    if (play && got && canPlay(v, c, st.pile[st.pile.length - 1], st.suit, 0)) simPlay(st, t, h.length - 1, simSuit(v, h.slice(0, -1)));
    else st.turn = simAfter(st, t);
}
/** plays the quick game on to its end (or maxSteps turns); returns how it went for seat me, 0 to 1 */
function simRun(st, me, maxSteps) {
    const v = st.v;
    for (let step = 0; st.winner < 0 && step < maxSteps; step++) {
        const t = st.turn, h = st.hands[t];
        const k = simPick(v, h, st.pile[st.pile.length - 1], st.suit, st.pending, st.hands[simAfter(st, t)].length, st.rnd);
        if (k < 0) simDrawTurn(st, t);
        else simPlay(st, t, k, simSuit(v, h.filter((_, x) => x !== k)));
    }
    if (st.winner >= 0) return st.winner === me ? 1 : 0;
    let least = 99;
    st.hands.forEach((h, j) => { if (j !== me) least = Math.min(least, h.length); });
    // not over: judged by its cards against the fewest of another player (a wild card kept is worth almost one card less)
    return 1 / (1 + Math.exp(0.9 * (st.hands[me].length - least - 0.8 * st.hands[me].filter((c) => isWild(v, c)).length)));
}

/** what a card counts in the usual scoring (8s and wild cards 50, actions 20, faces 10, others their number) */
function hardPoints(variant, c) {
    if (isWild(variant, c)) return 50;
    if (variant === 'splash') return /[0-9]/.test(c[0]) ? +c[0] : 20;
    return { A: 1, T: 10, J: 10, Q: 10, K: 10 }[c[0]] ?? +c[0];
}

export class Game {
    constructor(s) { this.s = s; this.id = 0; this.reset(); }

    reset() {
        this.phase = 'idle';            // idle, lobby, playing, finished
        this.variant = 'eights';
        this.table = new Table({ max: 6 });
        this.players = this.table.seats;  // player.mjs reads game.players (names for its notices)
        this.want = 4;                  // seats at the table (the opener picks it)
        this.deck = []; this.pile = []; this.suit = ''; this.pending = 0; this.drew = false;
        this.n = 0; this.lobbyEndsAt = 0; this.finishedAt = 0; this.winner = -1; this.reason = '';
        this.last = null;               // { seat, card, at, what }
        this.log = [];                  // the last few things that happened, for the phones
        this.nameText = null;
        this.mem = { full: {}, lacks: [] };   // what the hard computer remembers (see cpuHard)
    }

    get top() { return this.pile[this.pile.length - 1] ?? ''; }
    seat(i) { return this.table.seats[i]; }
    me(client) { const i = this.table.seatOf(client); return i >= 0 && this.seat(i).cpu ? -1 : i; }   // never a computer's seat (a client called "cpu1")
    note(t) { this.log.push(t); if (this.log.length > 4) this.log.shift(); }

    handle(client, d, now) {
        const i = this.me(client);
        if (d.type === 'new') {
            if (this.phase === 'lobby' || this.phase === 'playing') return 'A game is already on. Join it, or wait for it to end.';
            const variant = VARIANTS.includes(d.variant) && this.s[d.variant] ? d.variant : VARIANTS.find((v) => this.s[v]);
            this.reset();
            this.id += 1;
            this.variant = variant;
            this.want = num(d.seats, 2, 6, this.s.seats);
            this.table = new Table({ max: this.want, turnSecs: this.s.turnSecs, awayAfter: this.s.awayAfter, cpuMs: [900, 1700] });
            this.players = this.table.seats;
            this.table.add(client, cleanName(d.name, 'Player 1'), this.seatExtra(d));
            this.phase = 'lobby'; this.n++;
            this.lobbyEndsAt = now + this.s.lobbySecs * 1000;
            if (this.want === 1) this.deal(now);
            return '';
        }
        if (d.type === 'join') {
            if (i >= 0) { if (typeof d.secret === 'string') this.seat(i).secret = d.secret.slice(0, 40); if (!this.seat(i).left) this.table.acted(i); return ''; }
            if (this.phase !== 'lobby') return this.phase === 'playing' ? 'The game has started: wait for the next one.' : 'There is no table to join: open one.';
            const name = this.unique(cleanName(d.name, 'Player ' + (this.table.size + 1)));
            if (!this.table.add(client, name, this.seatExtra(d))) return 'The table is full.';
            this.n++;
            if (this.table.size >= this.want) this.deal(now);
            return '';
        }
        if (i < 0) return d.type === 'quit' ? '' : 'You are watching this game.';
        if (d.type === 'start') {
            if (this.phase !== 'lobby') return '';
            if (i !== 0) return 'The one who opened the table starts it.';
            this.deal(now);
            return '';
        }
        if (d.type === 'quit') {
            if (this.phase === 'lobby') {
                this.table.seats.splice(i, 1);
                if (!this.table.humans.length) this.reset(); else this.n++;
                return '';
            }
            if (this.phase === 'playing') {
                this.table.leave(client);
                this.note(`${this.seat(i).name} left: the computer plays for them`);
                this.n++;
                if (!this.table.seats.some((s) => !s.cpu && !s.left)) { this.reason = 'Everyone left.'; this.end(-1, now); }
            }
            return '';
        }
        if (this.phase !== 'playing' || d.game !== this.id) return 'This game is over.';
        if (i !== this.table.turn) return 'It is not your turn.';
        if (Number.isInteger(d.n) && d.n !== this.n) return 'It is not your turn.';   // a tap for an older table (late or sent twice)
        this.table.acted(i);
        if (d.type === 'play') return this.play(i, String(d.card ?? ''), String(d.suit ?? ''), d.call === true, now);
        if (d.type === 'draw') return this.drawTurn(i, now);
        if (d.type === 'pass') {
            if (!this.drew) return 'Draw a card first.';
            this.endTurn(now, 0);
            return '';
        }
        return '';
    }

    seatExtra(d) { return { hand: [], secret: typeof d.secret === 'string' ? d.secret.slice(0, 40) : '', called: false, said: 0 }; }
    unique(name) { let n = name, k = 2; while (this.table.seats.some((s) => s.name === n)) n = `${name.slice(0, 13)} ${k++}`; return n; }

    deal(now) {
        if (this.phase !== 'lobby') return;
        this.table.fillCpu(this.want, () => ({ hand: [], secret: '', called: false, said: 0 }));
        const n = this.table.size;
        this.deck = shuffle(deckFor(this.variant, n));
        for (const s of this.table.seats) s.hand = [];
        for (let k = 0; k < handSize(this.variant, n); k++) for (const s of this.table.seats) s.hand.push(this.deck.pop());
        // the first card of the pile is a plain card (a special one goes back into the deck)
        let c = this.deck.pop(), tries = 0;
        while (isSpecial(this.variant, c) && tries++ < 50) { this.deck.unshift(c); c = this.deck.pop(); }
        this.pile = [c]; this.suit = c[1]; this.pending = 0; this.drew = false;
        // the hard computer's memory: every card of the game (so the ones not seen yet are known), and the suits or
        // colours each player could not follow (they drew instead)
        const full = {};
        for (const x of deckFor(this.variant, n)) full[x] = (full[x] ?? 0) + 1;
        this.mem = { full, lacks: this.table.seats.map(() => '') };
        this.phase = 'playing'; this.n++;
        this.last = { seat: -1, card: c, at: now, what: 'start' };
        this.note(`${VARIANT_NAMES[this.variant]}: ${cardName(c)} starts the pile`);
        this.table.begin(Math.floor(Math.random() * n), now);
    }

    /** the cards of seat i that may be played now */
    playable(i) {
        const h = this.seat(i)?.hand ?? [];
        if (this.drew) { const c = h[h.length - 1]; return c && canPlay(this.variant, c, this.top, this.suit, this.pending) ? [h.length - 1] : []; }
        return h.map((c, k) => (canPlay(this.variant, c, this.top, this.suit, this.pending) ? k : -1)).filter((k) => k >= 0);
    }

    take(i, count) {
        const s = this.seat(i);
        let got = 0;
        for (let k = 0; k < count; k++) {
            if (!this.deck.length) {
                // the pile but its top card is shuffled into a new deck
                if (this.pile.length <= 1) break;
                const top = this.pile.pop();
                this.deck = shuffle(this.pile);
                this.pile = [top];
            }
            s.hand.push(this.deck.pop()); got++;
        }
        if (got) s.called = false;
        if (got >= 2 && this.mem.lacks[i] !== undefined) this.mem.lacks[i] = '';   // a handful of new cards: it may follow again
        return got;
    }

    play(i, card, suit, call, now) {
        const s = this.seat(i);
        let k = this.drew ? (s.hand[s.hand.length - 1] === card ? s.hand.length - 1 : -1) : s.hand.indexOf(card);
        if (k < 0) return this.drew ? 'You may only play the card you drew (or pass).' : 'That card is not in your hand.';
        if (!canPlay(this.variant, card, this.top, this.suit, this.pending)) return this.pending ? (this.variant === 'maumau' ? `Play a 7 or draw ${this.pending}.` : `Draw ${this.pending}.`) : 'That card does not go on the pile.';
        const wild = isWild(this.variant, card);
        const suits = this.variant === 'splash' ? 'mocl' : 'SHDC';
        if (wild && !suits.includes(suit) || !suit) suit = wild ? '' : card[1];
        if (wild && !suit) return this.variant === 'splash' ? 'Pick a colour.' : 'Pick a suit.';
        s.hand.splice(k, 1);
        this.pile.push(card);
        this.suit = wild ? suit : card[1];
        this.last = { seat: i, card, at: now, what: 'play' };
        this.drew = false;
        if (this.mem.lacks[i]) this.mem.lacks[i] = this.mem.lacks[i].replace(this.suit, '');   // it had that suit after all
        this.note(`${s.name}: ${cardName(card)}${wild ? ` (${SUIT_WORD[this.suit]})` : ''}`);
        if (!s.hand.length) { this.end(i, now); return ''; }
        // "Mau!" / "Last card!": forgetting it with one card left costs cards
        if (s.hand.length === 1 && this.s.callRule && this.variant !== 'eights') {
            if (call) { s.called = true; s.said = now; }
            else { const pen = this.variant === 'maumau' ? 1 : 2; this.take(i, pen); this.note(`${s.name} forgot to say ${this.variant === 'maumau' ? 'Mau' : 'Last card'}: +${pen}`); }
        }
        // what the card does
        let skip = 0;
        if (this.variant === 'maumau') {
            if (card[0] === '7') this.pending += 2;
            if (card[0] === '8') skip = 1;
        } else if (this.variant === 'splash') {
            const r = card[0];
            if (r === 'J') skip = 1;
            if (r === 'S') { if (this.table.size === 2) skip = 1; else this.table.dir *= -1; }
            if (r === 'D' || r === 'F') {
                const next = this.table.after(i);
                const got = this.take(next, r === 'D' ? 2 : 4);
                this.note(`${this.seat(next).name} draws ${got} and misses a turn`);
                skip = 1;
            }
        }
        this.endTurn(now, skip);
        return '';
    }

    drawTurn(i, now) {
        if (this.drew) return 'You drew already: play that card or pass.';
        const s = this.seat(i);
        if (this.pending) {
            const got = this.take(i, this.pending);
            this.note(`${s.name} draws ${got}`);
            this.pending = 0;
            this.endTurn(now, 0);
            return '';
        }
        if (this.mem.lacks[i] !== undefined && !this.mem.lacks[i].includes(this.suit)) this.mem.lacks[i] += this.suit;   // could not follow
        if (this.s.drawRule === 'until' && this.variant === 'eights') {
            let got = 0;
            while (got < 30 && this.take(i, 1)) { got++; if (canPlay(this.variant, s.hand[s.hand.length - 1], this.top, this.suit, 0)) break; }
            this.note(`${s.name} draws ${got}`);
        } else {
            if (!this.take(i, 1)) { this.note(`${s.name} cannot draw: no cards left`); this.endTurn(now, 0); return ''; }
            this.note(`${s.name} draws a card`);
        }
        this.last = { seat: i, card: '', at: now, what: 'draw' };
        // the card drawn may be played at once (or the turn is passed); a card that does not go ends the turn
        if (canPlay(this.variant, s.hand[s.hand.length - 1] ?? '', this.top, this.suit, 0)) { this.drew = true; this.n++; this.table.arm(now); }
        else this.endTurn(now, 0);
        return '';
    }

    endTurn(now, skip) {
        this.drew = false; this.n++;
        this.table.next(now, skip);
    }

    /** the computer's move for seat i (a computer player, or a person away or out of time) */
    cpuMove(i, now) {
        if (this.s.cpuLevel === 'hard') return this.cpuHard(i, now);
        const s = this.seat(i);
        const can = this.playable(i);
        if (!can.length) {
            if (this.drew) { this.endTurn(now, 0); return; }
            this.drawTurn(i, now);
            if (this.drew && this.phase === 'playing') { const c = s.hand[s.hand.length - 1]; this.play(i, c, this.bestSuit(s.hand, c), this.cpuCalls(), now); }
            return;
        }
        let pick = can[Math.floor(Math.random() * can.length)];
        if (this.s.cpuLevel === 'normal' || s.left || !s.cpu) {
            // keep the wild cards for later, hit the next player when they are close to winning, get rid of many of a suit
            const next = this.seat(this.table.after(i));
            const score = (k) => {
                const c = s.hand[k];
                let v = 0;
                if (isWild(this.variant, c)) v -= s.hand.length > 2 ? 30 : -5;
                if (this.variant === 'splash' && /[JSDF]/.test(c[0])) v += next.hand.length <= 2 ? 25 : 2;
                if (this.variant === 'maumau' && '78'.includes(c[0])) v += next.hand.length <= 2 ? 20 : 3;
                v += s.hand.filter((x) => x[1] === c[1]).length * 2;
                return v + Math.random();
            };
            pick = can.reduce((a, b) => (score(b) > score(a) ? b : a));
        }
        const c = s.hand[pick];
        this.play(i, c, this.bestSuit(s.hand.filter((_, k) => k !== pick), c), this.cpuCalls(), now);
    }
    cpuCalls() { return this.s.cpuLevel !== 'easy' || Math.random() < 0.75; }
    bestSuit(hand, played) {
        if (!isWild(this.variant, played)) return '';
        const suits = this.variant === 'splash' ? 'mocl' : 'SHDC';
        const count = [...suits].map((x) => [x, hand.filter((c) => c[1] === x && !isWild(this.variant, c)).length]);
        count.sort((a, b) => b[1] - a[1] || Math.random() - 0.5);
        return count[0][0];
    }

    // ------------------------------------------------------------------------------- the hard computer ----
    // It counts the cards: the ones not seen yet are the whole deck less the discard pile and its own hand. It
    // remembers the suits (colours) each player could not follow (mem.lacks). Before a move it tries each card that
    // fits in many worlds that fit what it knows, plays each world on for a few rounds, and picks the move that comes
    // out best: so it keeps its wild and action cards for when they count, passes the 7s on in Mau-Mau, blocks a
    // player close to winning. A wild card asks for the suit it holds most and the next player lacks. It never
    // forgets to call.

    /** how worrying seat j is: 8 with one card left, 4 with two, 2 with three... */
    hardThreat(j) { return 8 / 2 ** Math.max(0, (this.seat(j)?.hand.length ?? 9) - 1); }

    /** the cards seat i has not seen: { code: how many } */
    hardUnseen(i) {
        const u = { ...this.mem.full };
        for (const c of this.pile) if (u[c]) u[c]--;
        for (const c of this.seat(i).hand) if (u[c]) u[c]--;
        return u;
    }

    /** the chance that seat j holds a card for which ok(card) is true (u: the cards not seen) */
    hardChance(u, j, ok) {
        const n = this.seat(j)?.hand.length ?? 0;
        let all = 0, good = 0;
        for (const c in u) { if (u[c] > 0) { all += u[c]; if (ok(c)) good += u[c]; } }
        return all && n ? 1 - (1 - good / all) ** n : 0;
    }

    /** the chance that seat j can play on top card top with suit asked (a suit it could not follow before: not that) */
    hardFollow(u, j, top, suit) {
        const lacks = this.mem.lacks[j] ?? '';
        return this.hardChance(u, j, (c) => canPlay(this.variant, c, top, suit, 0)
            && !(lacks.includes(suit) && c[1] === suit && c[0] !== top[0] && !isWild(this.variant, c)));
    }

    /** the suit (colour) to ask for with wild card played, the hand left being rest, answered by seat resp */
    hardSuit(rest, played, resp, u) {
        const suits = this.variant === 'splash' ? 'mocl' : 'SHDC';
        let best = suits[0], bestV = -Infinity;
        for (const x of suits) {
            let v = rest.filter((c) => c[1] === x && !isWild(this.variant, c)).length + Math.random() * 0.01;
            if (resp >= 0 && resp !== this.table.turn) v += (1 - this.hardFollow(u, resp, played, x)) * (0.6 + 0.5 * this.hardThreat(resp));
            if (v > bestV) { bestV = v; best = x; }
        }
        return best;
    }

    /** who plays after card c played by seat i (i itself after a jump, a +2 or a +4 with two players) */
    hardResp(i, c) {
        const v = this.variant, n = this.table.size;
        if ((v === 'maumau' && c[0] === '8') || (v === 'splash' && 'JDF'.includes(c[0]))) return this.table.after(i, 1);
        if (v === 'splash' && c[0] === 'S') return n === 2 ? i : ((i - this.table.dir) % n + n) % n;
        return this.table.after(i);
    }

    /** a world that fits what seat i knows: the cards it has not seen (pool) dealt at random to the others and the deck */
    hardWorld(i, pool, rnd) {
        const v = this.variant, p = shuffle(pool.slice(), rnd);
        const hands = this.table.seats.map((s, j) => {
            if (j === i) return s.hand.slice();
            const need = s.hand.length, lacks = this.mem.lacks[j] ?? '', got = [];
            for (let x = p.length - 1; x >= 0 && got.length < need; x--) {
                const c = p[x];
                if (!lacks || isWild(v, c) || !lacks.includes(c[1])) { got.push(c); p.splice(x, 1); }
            }
            while (got.length < need && p.length) got.push(p.pop());
            return got;
        });
        return { v, n: hands.length, hands, deck: p, pile: this.pile.slice(), suit: this.suit, pending: this.pending, dir: this.table.dir,
            turn: i, winner: -1, until: this.s.drawRule === 'until' };
    }

    cpuHard(i, now) {
        const s = this.seat(i), v = this.variant, h = s.hand;
        const can = this.playable(i);
        if (!can.length) {
            if (this.drew) { this.endTurn(now, 0); return; }
            this.drawTurn(i, now);   // nothing fits: draw (the cards pending, or one)
            if (this.drew && this.phase === 'playing' && this.table.turn === i) this.cpuHard(i, now);   // the card drawn fits: play it or keep it
            return;
        }
        // the moves: each card that fits (a wild card asking for the suit it holds and the next player lacks), and
        // drawing (or, after a draw, passing)
        const u = this.hardUnseen(i), moves = [], seen = new Set();
        for (const k of can) {
            const c = h[k];
            if (h.length === 1) { this.play(i, c, isWild(v, c) ? simSuit(v, []) : '', true, now); return; }   // the last card: it wins
            if (seen.has(c)) continue;
            seen.add(c);
            moves.push({ k, suit: isWild(v, c) ? this.hardSuit(h.filter((_, x) => x !== k), c, this.hardResp(i, c), u) : '' });
        }
        if (this.drew || this.pending) moves.push({ k: -1 });   // pass after a draw, or take the cards pending
        // each move is tried in the same worlds, and the quick game played on
        const pool = [];
        for (const c in u) for (let m = 0; m < u[c]; m++) pool.push(c);
        const worlds = Math.max(6, Math.round(HARD_SIMS / moves.length)), tot = moves.map(() => 0);
        const seed = Math.floor(Math.random() * 2 ** 31);
        for (let w = 0; w < worlds; w++) {
            const base = this.hardWorld(i, pool, makeRng(seed + w * 7919));
            moves.forEach((mv, m) => {
                const st = { ...base, hands: base.hands.map((x) => x.slice()), deck: base.deck.slice(), pile: base.pile.slice(), rnd: makeRng(seed + w * 7919 + 1) };
                if (mv.k >= 0) simPlay(st, i, mv.k, mv.suit);
                else if (this.drew) st.turn = simAfter(st, i);
                else simDrawTurn(st, i);
                tot[m] += simRun(st, i, Math.max(16, 4 * st.n));   // about four rounds (eight with two players), then judged by the cards left
            });
        }
        if (!this.drew) {   // the normal computer's move gets a head start: another must be clearly better
            const k0 = simPick(v, h, this.top, this.suit, this.pending, this.seat(this.table.after(i)).hand.length, Math.random);
            const m0 = moves.findIndex((mv) => mv.k >= 0 && h[mv.k] === h[k0]);
            if (m0 >= 0) tot[m0] += HARD_MARGIN * worlds;
        }
        // someone is about to win: a little more for getting rid of the cards that count most (8s and wild cards 50,
        // actions 20, faces 10)
        if (this.table.seats.some((x, j) => j !== i && x.hand.length <= 2)) moves.forEach((mv, m) => { if (mv.k >= 0) tot[m] += worlds * 0.02 * hardPoints(v, h[mv.k]) / 50; });
        let best = 0;
        tot.forEach((t, m) => { if (t > tot[best]) best = m; });
        const mv = moves[best];
        if (mv.k >= 0) this.play(i, h[mv.k], mv.suit, true, now);
        else if (this.drew) this.endTurn(now, 0);
        else {
            this.drawTurn(i, now);
            if (this.drew && this.phase === 'playing' && this.table.turn === i) this.cpuHard(i, now);
        }
    }

    end(winner, now) {
        this.winner = winner;
        this.phase = 'finished'; this.finishedAt = now; this.n++;
        this.table.turnEndsAt = null; this.table.cpuAt = 0;
        if (winner >= 0) this.note(`${this.seat(winner).name} wins!`);
    }

    lights(now) {
        if (this.phase !== 'finished') return 1;
        if (this.winner < 0) return 0;
        return Math.max(0, Math.min(1, (this.finishedAt + this.s.partySecs * 1000 - now) / 1000));
    }

    outcome() {
        const w = this.seat(this.winner);
        if (!w) return null;
        return w.cpu ? { kind: 'lose', vars: { winner: w.name, colour: '', score: '' } } : { kind: 'win', vars: { winner: w.name, colour: '', score: '' } };
    }

    statResult() {
        const w = this.seat(this.winner);
        if (!w) return null;
        return { players: this.table.seats.filter((s) => !s.cpu).map((s) => ({ name: s.name, score: s.hand.length })), winner: w.cpu ? '' : w.name,
            cpuWon: !!w.cpu, what: this.variant };
    }

    step(now) {
        if (this.phase === 'lobby' && now >= this.lobbyEndsAt) this.deal(now);
        else if (this.phase === 'playing') {
            const due = this.table.due(now);
            if (due === 'cpu') this.cpuMove(this.table.turn, now);
            else if (due === 'timeout') {
                const i = this.table.turn, s = this.seat(i);
                const away = this.table.missed(i);
                this.note(away ? `${s.name} is away: the computer plays for them` : `${s.name} ran out of time`);
                // nobody plays any more: the game stops (the computers do not play it out on the lights for nobody)
                if (away && this.table.seats.every((x) => x.cpu || x.away)) { this.reason = 'Nobody is playing any more.'; this.end(-1, now); return; }
                this.cpuMove(i, now);
            }
        } else if (this.phase === 'finished' && now - this.finishedAt > this.s.partySecs * 1000) this.reset();
    }

    message() {
        if (this.phase === 'idle') return 'Open a table!';
        if (this.phase === 'lobby') return `${VARIANT_NAMES[this.variant]}: ${this.table.size} of ${this.want} at the table. Join!`;
        if (this.phase === 'playing') { const c = this.table.current(); return c ? `${c.name}'s turn` + (this.table.auto(this.table.turn) ? ' (the computer plays)' : '') : ''; }
        if (this.winner >= 0) return `${this.seat(this.winner).name} wins!`;
        return this.reason || 'The game is over.';
    }

    status() {
        const t = this.table;
        const hands = {};
        if (this.phase === 'playing' || this.phase === 'finished')
            t.seats.forEach((s, i) => { if (!s.cpu && s.secret) hands[i] = sealHand(s.hand, s.secret, this.id); });
        return {
            game: this.id, n: this.n, variant: this.variant, want: this.want, lobbyEndsAt: this.phase === 'lobby' ? this.lobbyEndsAt : null,
            seats: t.public((s) => ({ cards: s.hand.length, called: s.called || undefined, left: s.left || undefined })),
            players: t.seats.filter((s) => !s.cpu).map((s) => ({ id: s.id, name: s.name })),
            turn: t.turn, dir: t.dir, turnEndsAt: this.phase === 'playing' ? t.turnEndsAt : null, auto: this.phase === 'playing' && t.auto(t.turn),
            top: this.top, under: this.pile.slice(-4, -1), suit: this.suit, pending: this.pending, drew: this.drew, deck: this.deck.length,
            can: this.phase === 'playing' ? this.playable(t.turn).length : 0,
            hands, last: this.last, log: this.log, winner: this.winner,
            variants: VARIANTS.filter((v) => this.s[v]), seatsDefault: this.s.seats, back: THEME.back ?? ['c00018', 'ffffff'], callRule: this.s.callRule && this.variant !== 'eights',
        };
    }

    // -------------------------------------------------------------------------------------------- drawing ----
    render(out, w, h, now) {
        const set = painter(out, w, h);
        const t = now / 1000;
        const backCols = (THEME.back ?? ['c00018', 'ffffff']).map(hexRgb);
        const accent = hexRgb(THEME.accent ?? 'ffc83c');
        const bg = hexRgb(THEME.felt ?? '06200f');
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) set(x, y, bg, 0.7);
        if (this.phase === 'finished') return this.party(set, w, h, now, accent);
        if (this.phase === 'lobby') return this.lobby(set, w, h, now, backCols, accent);
        const seats = this.table.seats, n = seats.length, turn = this.table.turn;
        const tc = hexRgb(SEAT_COLS[turn % SEAT_COLS.length] ?? 'ffffff');
        // whose turn: a frame round the matrix in that seat's colour, pulsing
        const pulse = 0.55 + 0.45 * Math.sin(t * 5);
        for (let x = 0; x < w; x++) { set(x, 0, tc, pulse); set(x, h - 1, tc, pulse); }
        for (let y = 0; y < h; y++) { set(0, y, tc, pulse); set(w - 1, y, tc, pulse); }
        const side = w >= 2.2 * h && w >= 64 ? Math.floor(w * 0.3) : 0;
        const strip = !side && h >= 28 ? 7 : 0;
        const mw = w - side - 2, mh = h - strip - 2;
        // the pile: its top card as big as fits, the draw pile left of it, the suit asked right of it, all centred
        const ch = Math.max(8, mh - 2);
        const cw = Math.max(5, Math.min(Math.round(ch / 1.4), Math.floor(mw * (mw >= 40 ? 0.42 : 0.72))));
        const chh = Math.min(ch, Math.round(cw * 1.4));
        const gap = Math.max(2, Math.floor(cw / 6));
        const pw = Math.max(5, Math.round(cw * 0.6)), ph = Math.round(pw * 1.4);
        const sz = Math.max(3, Math.min(Math.floor(chh / 3), 24));
        const withPile = mw >= cw + pw + gap + 2, withSide = mw >= cw + (withPile ? pw + gap : 0) + gap + sz + 1;
        const total = cw + (withPile ? pw + gap : 0) + (withSide ? gap + sz : 0);
        const x0 = 1 + Math.max(0, Math.floor((mw - total) / 2));
        const cx = x0 + (withPile ? pw + gap : 0), cy = 1 + Math.floor((mh - chh) / 2);
        if (withPile) drawPile(set, x0, cy + Math.floor((chh - ph) / 2), pw, ph, this.deck.length, backCols);
        const fresh = this.last && this.last.what === 'play' && now - this.last.at < 800;
        drawCard(set, cx, cy, cw, chh, this.top, { glow: fresh ? [255, 255, 255] : null });
        // the suit or colour asked (after a wild card), the cards waiting to be drawn, the direction of play
        if (withSide) {
            const rx = cx + cw + gap;
            if (isWild(this.variant, this.top)) {
                const splash = this.variant === 'splash';
                const col = splash ? CARD_RGB[this.suit] : [235, 235, 225];
                for (let yy = 0; yy < sz; yy++) for (let xx = 0; xx < sz; xx++) if ((xx - sz / 2 + 0.5) ** 2 + (yy - sz / 2 + 0.5) ** 2 <= (sz / 2) ** 2) set(rx + xx, cy + yy, col);
                if (!splash && sz >= 7) { const ps = Math.max(1, Math.floor((sz - 2) / 7)); drawPip(set, this.suit, rx + Math.floor((sz - 5 * ps) / 2), cy + Math.floor((sz - 5 * ps) / 2), ps, ['H', 'D'].includes(this.suit) ? [225, 0, 0] : [0, 0, 0]); }
            }
            if (this.pending) drawText(set, '+' + this.pending, rx, cy + chh - 5, Math.floor(t * 3) % 2 ? accent : [255, 255, 255]);
            if (n > 2 && h >= 20) drawText(set, this.table.dir > 0 ? '>' : '<', rx + Math.floor(sz / 2) - 1, cy + Math.floor(chh / 2) - 2, [180, 180, 200]);
        } else if (this.pending) drawText(set, '+' + this.pending, cx + 1, cy + chh - 6, Math.floor(t * 3) % 2 ? accent : [255, 255, 255]);
        if (side) this.sidePanel(set, w - side - 1, 1, side, h - 2, now, accent);
        else if (strip) this.seatStrip(set, 1, h - strip - 1, w - 2, strip, now);
    }

    seatStrip(set, x0, y0, w, h, now) {
        const seats = this.table.seats, n = seats.length, cell = Math.floor(w / n);
        seats.forEach((s, i) => {
            const col = hexRgb(SEAT_COLS[i % SEAT_COLS.length]);
            const x = x0 + i * cell, on = i === this.table.turn;
            for (let xx = 1; xx < cell - 1; xx++) set(x + xx, y0, col, on ? 1 : 0.35);
            const cnt = String(s.hand.length);
            const nameRoom = Math.floor((cell - textWidth(cnt) - 3) / 4);
            if (nameRoom >= 1) drawText(set, plain(s.name).toUpperCase().slice(0, nameRoom), x + 1, y0 + 2, col, 1, on ? 1 : 0.6);
            drawText(set, cnt, x + cell - textWidth(cnt) - 1, y0 + 2, s.called ? [255, 255, 255] : col, 1, on ? 1 : 0.7);
        });
    }

    sidePanel(set, x0, y0, w, h, now, accent) {
        const seats = this.table.seats, lh = Math.max(7, Math.min(12, Math.floor(h / seats.length)));
        for (let y = 0; y < h; y++) set(x0, y0 + y, [255, 255, 255], 0.15);
        seats.forEach((s, i) => {
            const col = hexRgb(SEAT_COLS[i % SEAT_COLS.length]), on = i === this.table.turn, y = y0 + 1 + i * lh;
            if (on) for (let yy = -1; yy < 6; yy++) for (let xx = 2; xx < w - 1; xx++) set(x0 + xx, y + yy, col, 0.25 + 0.15 * Math.sin(now / 150));
            const cnt = String(s.hand.length) + (s.called ? '!' : '');
            const maxName = Math.max(1, Math.floor((w - textWidth(cnt) - 8) / 4));
            drawText(set, plain(s.name).toUpperCase().slice(0, maxName), x0 + 3, y, on ? [255, 255, 255] : col);
            drawText(set, cnt, x0 + w - textWidth(cnt) - 2, y, on ? accent : [220, 220, 220]);
        });
    }

    lobby(set, w, h, now, backCols, accent) {
        const t = now / 1000;
        // cards dealt round and round, the game's name, the seats taken
        const word = this.variant === 'maumau' ? 'MAU' : this.variant === 'splash' ? 'SPLASH' : 'EIGHTS';
        const sc = Math.max(1, Math.min(Math.floor((w - 2) / textWidth(word)), Math.floor(h / 3 / 5)));
        drawTextCentred(set, word, w / 2, 1 + Math.floor(h * 0.06), this.variant === 'splash' ? CARD_RGB['mocl'[Math.floor(t * 2) % 4]] : accent, sc);
        const cw = Math.max(6, Math.min(Math.floor(w / 8), Math.floor(h / 3))), chh = Math.round(cw * 1.4);
        const yy = Math.min(h - chh - 1, 2 + 5 * sc + Math.floor(h * 0.08));
        const n = this.want;
        for (let i = 0; i < n; i++) {
            const x = Math.round((i + 0.5) * w / n - cw / 2);
            const taken = i < this.table.size;
            drawCard(set, x, yy + (taken ? 0 : Math.round(Math.sin(t * 3 + i) * 1.5)), cw, chh, taken ? '' : '', { backCols: taken ? [hexRgb(SEAT_COLS[i]), [255, 255, 255]] : backCols, k: taken ? 1 : 0.35 });
        }
        if (h >= 32) drawTextCentred(set, `${this.table.size}/${n}`, w / 2, h - 6, [255, 255, 255]);
    }

    party(set, w, h, now, accent) {
        const t = now / 1000, win = this.seat(this.winner);
        for (let i = 0; i < w * h / 16; i++) {
            const x = (Math.sin(i * 91.7) * 0.5 + 0.5) * w, y = ((Math.sin(i * 37.3) * 0.5 + 0.5) * h + t * (3 + i % 6)) % h;
            set(x, y, this.variant === 'splash' ? CARD_RGB['mocl'[i % 4]] : hsv((i * 0.13 + t * 0.2) % 1, 0.8, 1), 0.5 + 0.5 * Math.sin(t * 6 + i));
        }
        if (!win) return;
        const col = hexRgb(SEAT_COLS[this.winner % SEAT_COLS.length]);
        const long = this.variant === 'maumau' ? 'MAU-MAU' : 'WINNER';
        const word = textWidth(long) <= w - 2 ? long : ({ WINNER: 'WIN!', 'MAU-MAU': 'MAU', DEALER: 'LOST', 'DONE!': 'DONE' })[long] ?? long;   // a short word on a narrow matrix
        const sc = Math.max(1, Math.min(Math.floor((w - 2) / textWidth(word)), Math.floor(h / 2.5 / 5)));
        drawTextCentred(set, word, w / 2, Math.max(1, Math.floor(h * 0.1)), Math.floor(t * 4) % 2 ? col : [255, 255, 255], sc);
        const band = h - (Math.floor(h * 0.1) + 5 * sc + 2);
        if (band < 8) return;
        const key = win.name + '|' + w + '|' + band;
        if (!this.nameText || this.nameText.key !== key) this.nameText = { key, anim: new Text(w, band, plain(win.name), col) };
        const T = this.nameText.anim, f = T.frame(((now - this.finishedAt) / 1000) % T.seconds());
        for (let y = 0; y < band; y++) for (let x = 0; x < w; x++) {
            const k = (y * w + x) * 3;
            if (f[k] || f[k + 1] || f[k + 2]) set(x, h - band + y, [f[k], f[k + 1], f[k + 2]]);
        }
        void accent;
    }
}

export { cardInfo };
