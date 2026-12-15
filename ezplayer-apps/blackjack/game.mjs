// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Blackjack: every phone plays its own hands against the dealer at the same time, with chips only (no money), and the
 * dealer's cards are drawn big on the matrix. A session is a few rounds; whoever has the most chips at the end wins.
 * Classic blackjack or Spanish 21 (48-card decks without the tens, and its bonuses). Nothing here talks to the player
 * (that is player.mjs); the cards and their drawing are in cards.mjs.
 */

import { cleanEnd } from './ending.mjs';
import { hexRgb, hsv, painter, cleanName, num, hex } from './player.mjs';
import { makeDeck, shuffle, drawCard, drawRow, drawText, drawTextCentred, textWidth, drawPile } from './cards.mjs';
import { Text, plain } from './lights.mjs';
import { THEME } from './theme.mjs';

export const minSize = { w: 16, h: 16 };
export const VARIANTS = ['classic', 'spanish21'];
const DEFAULTS = {
    target: '', variant: 'classic', decks: 6, startChips: 100, minBet: 5, maxBet: 100, rounds: 5,
    betSecs: 20, actSecs: 30, soft17: 'stand', surrender: false, maxPlayers: 500, partySecs: 10, felt: '002a0e',
};

function cleanGame(raw) {
    const s = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim();
    if (VARIANTS.includes(raw.variant)) s.variant = raw.variant;
    s.decks = num(raw.decks, 1, 8, s.decks);
    s.startChips = num(raw.startChips, 10, 100000, s.startChips);
    s.minBet = num(raw.minBet, 1, 10000, s.minBet);
    s.maxBet = Math.max(s.minBet, num(raw.maxBet, 1, 100000, s.maxBet));
    s.rounds = num(raw.rounds, 1, 50, s.rounds);
    s.betSecs = num(raw.betSecs, 8, 120, s.betSecs);
    s.actSecs = num(raw.actSecs, 10, 120, s.actSecs);
    if (['stand', 'hit'].includes(raw.soft17)) s.soft17 = raw.soft17;
    if (typeof raw.surrender === 'boolean') s.surrender = raw.surrender;
    s.maxPlayers = num(raw.maxPlayers, 1, 3000, s.maxPlayers);
    s.partySecs = num(raw.partySecs, 3, 30, s.partySecs);
    s.felt = hex(raw.felt, s.felt);
    return s;
}

export const END_TEXTS = { endWinText: '{winner} wins with {score} chips!', endLoseText: 'The dealer wins!' };
export function cleanSettings(raw) { return cleanEnd(raw, cleanGame(raw), END_TEXTS); }

// ---------------------------------------------------------------------------------------------- the rules ----
const VAL = { A: 1, T: 10, J: 10, Q: 10, K: 10 };
export const cardValue = (c) => VAL[c[0]] ?? +c[0];
/** a hand's total: { total, soft } (an ace counts 11 when it does not bust the hand) */
export function handTotal(cards) {
    let t = 0, aces = 0;
    for (const c of cards) { t += cardValue(c); if (c[0] === 'A') aces++; }
    const soft = aces > 0 && t + 10 <= 21;
    return { total: soft ? t + 10 : t, soft };
}
export const isBlackjack = (cards, split) => !split && cards.length === 2 && handTotal(cards).total === 21;

/** Spanish 21's bonus for a 21 that is not a blackjack: how many times the bet it wins (1 = even money) */
export function spanishBonus(hand) {
    const c = hand.cards;
    if (hand.doubled || handTotal(c).total !== 21) return 1;
    if (c.length === 3) {
        const ranks = c.map((x) => x[0]).sort().join(''), suits = new Set(c.map((x) => x[1]));
        if (ranks === '678' || ranks === '777') return suits.size === 1 ? (c[0][1] === 'S' ? 3 : 2) : 1.5;
    }
    if (c.length >= 7) return 3;
    if (c.length === 6) return 2;
    if (c.length === 5) return 1.5;
    return 1;
}

/** what a hand wins back (the bet included) against the dealer's cards */
export function payout(hand, dealer, spanish) {
    const bet = hand.bet;
    if (hand.st === 'sur') return { pay: Math.floor(bet / 2), res: 'sur' };
    const me = handTotal(hand.cards).total;
    if (me > 21) return { pay: 0, res: 'bust' };
    const dBJ = isBlackjack(dealer, false), d = handTotal(dealer).total;
    if (isBlackjack(hand.cards, hand.split)) {
        if (dBJ && !spanish) return { pay: bet, res: 'push' };
        return { pay: bet + Math.floor(bet * 1.5), res: 'bj' };
    }
    if (spanish && me === 21) { const m = spanishBonus(hand); return { pay: bet + Math.floor(bet * m), res: m > 1 ? 'bonus' : 'win' }; }
    if (dBJ) return { pay: 0, res: 'lose' };
    if (d > 21 || me > d) return { pay: bet * 2, res: 'win' };
    if (me === d) return { pay: bet, res: 'push' };
    return { pay: 0, res: 'lose' };
}

/** the basic strategy, short (the tests' players use it): hit, stand, double, split or surrender, only what can is true for */
export function basicMove(hand, up, can) {
    if (!can.hit) return 'stand';          // split aces (classic) take no more cards
    const { total, soft } = handTotal(hand.cards), u = cardValue(up) === 1 ? 11 : cardValue(up);
    const c = hand.cards;
    if (can.split && cardValue(c[0]) === cardValue(c[1])) {
        const v = cardValue(c[0]);
        if (v === 1 || v === 8) return 'split';
        if ([2, 3, 7].includes(v) && u <= 7) return 'split';
        if (v === 6 && u <= 6) return 'split';
        if (v === 9 && u <= 9 && u !== 7) return 'split';
    }
    if (soft) {
        if (total >= 19) return 'stand';
        if (total === 18) return u >= 9 ? 'hit' : (can.double && u >= 3 && u <= 6 ? 'double' : 'stand');
        return can.double && u >= 5 && u <= 6 ? 'double' : 'hit';
    }
    if (total >= 17) return 'stand';
    if (total >= 13) return u <= 6 ? 'stand' : (can.surrender && total === 16 && u >= 9 ? 'surrender' : 'hit');
    if (total === 12) return u >= 4 && u <= 6 ? 'stand' : 'hit';
    if (total === 11) return can.double ? 'double' : 'hit';
    if (total === 10) return can.double && u <= 9 ? 'double' : 'hit';
    if (total === 9) return can.double && u >= 3 && u <= 6 ? 'double' : 'hit';
    return 'hit';
}

const CHIP_COLS = ['ff2a2a', '2bb7ff', '39d353', 'ffd23f', 'ff4fd8'];

export class Game {
    static startTypes = ['join'];
    constructor(s) { this.s = s; this.id = 0; this.statusMs = 250; this.reset(); }

    reset() {
        this.phase = 'idle';           // idle, betting, playing, dealer, results, finished
        this.players = [];             // { id, name, secret, chips, bet, hands: [{ cards, bet, st, split, doubled, res, pay }], v, misses, left, played }
        this.round = 0; this.n = 0;
        this.dealer = []; this.hole = true; this.shoe = []; this.shoeSize = 0;
        this.until = 0; this.nextAt = 0; this.finishedAt = 0; this.dealtAt = 0; this.lastCardAt = 0;
        this.result = ''; this.winner = null; this.nameText = null;
        this.spanish = this.s.variant === 'spanish21';
    }

    get spanishOn() { return this.spanish; }
    player(id) { return this.players.find((p) => p.id === id) ?? null; }
    inRound() { return this.players.filter((p) => p.hands.length); }

    newShoe() {
        this.shoe = shuffle(makeDeck(this.spanish ? 'spanish21' : 'french52', { decks: this.s.decks }));
        this.shoeSize = this.shoe.length;
    }
    draw() {
        if (!this.shoe.length) this.newShoe();
        this.lastCardAt = Date.now();
        return this.shoe.pop();
    }

    handle(client, d, now) {
        const p = this.player(client);
        if (d.type === 'join') {
            if (p) { if (typeof d.secret === 'string') p.secret = d.secret.slice(0, 40); p.left = false; p.misses = 0; return ''; }
            if (this.phase === 'finished') return 'The game is over. Wait a moment for the next one.';
            if (this.players.filter((x) => !x.left).length >= this.s.maxPlayers) return 'The table is full.';
            if (this.phase === 'idle') this.open(now);
            const name = this.uniqueName(cleanName(d.name, 'Player ' + (this.players.length + 1)));
            this.players.push({ id: client, name, secret: typeof d.secret === 'string' ? d.secret.slice(0, 40) : '', chips: this.s.startChips, bet: 0,
                hands: [], cur: 0, v: 0, misses: 0, left: false, played: 0, last: 0 });
            this.n++;
            return '';
        }
        if (!p) return d.type === 'quit' ? '' : 'Join the table first.';
        if (d.type === 'quit') {
            p.left = true; p.bet = this.phase === 'betting' ? 0 : p.bet;
            for (const h of p.hands) if (h.st === 'play') h.st = 'stand';
            this.n++;
            this.checkAllDone(now);
            return '';
        }
        if (d.type === 'bet') {
            if (this.phase !== 'betting') return 'Wait for the next round to bet.';
            const a = Math.round(Number(d.amount));
            if (!Number.isFinite(a) || a < 0) return 'Pick a bet.';
            if (a === 0) { p.bet = 0; this.n++; return ''; }
            if (a < this.s.minBet) return `The smallest bet is ${this.s.minBet}.`;
            if (a > this.s.maxBet) return `The biggest bet is ${this.s.maxBet}.`;
            if (a > p.chips) return 'You do not have that many chips.';
            p.bet = a; p.left = false; p.misses = 0; this.n++;
            if (this.players.every((x) => x.left || x.bet || x.chips < this.s.minBet)) this.until = Math.min(this.until, now + 1500);   // everybody has bet: deal now
            return '';
        }
        if (d.type === 'act') {
            if (this.phase !== 'playing' || d.game !== this.id) return 'This hand is over.';
            if (Number.isInteger(d.v) && d.v !== p.v) return '';          // a tap for a hand that changed since (sent twice)
            const i = Number.isInteger(d.h) ? d.h : p.cur;
            const h = p.hands[i];
            if (!h || h.st !== 'play' || i !== p.cur) return 'That hand is done.';
            const why = this.act(p, i, String(d.a), now);
            if (!why) { p.misses = 0; p.left = false; }
            return why;
        }
        return '';
    }

    uniqueName(name) {
        let n = name, k = 2;
        while (this.players.some((x) => x.name === n)) n = `${name.slice(0, 13)} ${k++}`;
        return n;
    }

    open(now) {
        this.reset();
        this.id += 1;
        this.newShoe();
        this.startBetting(now);
    }

    startBetting(now) {
        this.phase = 'betting'; this.round += 1; this.n++;
        this.dealer = []; this.hole = true; this.result = '';
        for (const p of this.players) { p.hands = []; p.cur = 0; if (p.bet) p.last = p.bet; p.bet = 0; }
        this.until = now + this.s.betSecs * 1000;
    }

    /** what the hand at i may do now */
    can(p, i) {
        const h = p.hands[i];
        if (!h || h.st !== 'play') return {};
        const c = h.cards, sp = this.spanish;
        const pair = c.length === 2 && cardValue(c[0]) === cardValue(c[1]);
        const splitAce = h.split && h.cards[0][0] === 'A' && !sp;
        return {
            hit: !splitAce,
            stand: true,
            double: !splitAce && p.chips >= h.bet && (sp ? !h.doubled : c.length === 2),
            split: pair && p.hands.length < 4 && p.chips >= h.bet && !(splitAce),
            surrender: (sp || this.s.surrender) && c.length === 2 && !h.split && p.hands.length === 1,
        };
    }

    act(p, i, a, now) {
        const h = p.hands[i], can = this.can(p, i);
        if (!Object.hasOwn(can, a) || !can[a]) return { hit: 'You cannot hit this hand.', double: 'You cannot double now.', split: 'You cannot split this hand.',
            surrender: 'You cannot surrender now.' }[a] ?? 'Pick hit or stand.';
        if (a === 'hit') h.cards.push(this.draw());
        else if (a === 'stand') h.st = 'stand';
        else if (a === 'double') { p.chips -= h.bet; h.bet *= 2; h.doubled = true; h.cards.push(this.draw()); h.st = handTotal(h.cards).total > 21 ? 'bust' : 'stand'; }   // one card only (Spanish 21 too)
        else if (a === 'surrender') h.st = 'sur';
        else if (a === 'split') {
            p.chips -= h.bet;
            const two = { cards: [h.cards.pop()], bet: h.bet, st: 'play', split: true, doubled: false, res: '', pay: 0 };
            h.split = true;
            h.cards.push(this.draw()); two.cards.push(this.draw());
            p.hands.splice(i + 1, 0, two);
            // split aces get one card each (classic), unless that card is another ace and they may split again
            if (!this.spanish && h.cards[0][0] === 'A') for (const x of [h, two]) if (!(x.cards[1][0] === 'A' && p.hands.length < 4)) x.st = 'stand';
        }
        if (h.st === 'play') {
            const t = handTotal(h.cards).total;
            if (t > 21) h.st = 'bust';
            else if (t === 21) h.st = 'stand';
        }
        this.advance(p);
        p.v++; this.n++;
        this.checkAllDone(now);
        return '';
    }

    /** the player's next hand still to play */
    advance(p) {
        while (p.cur < p.hands.length && p.hands[p.cur].st !== 'play') p.cur++;
    }

    deal(now) {
        const inPlay = this.players.filter((p) => p.bet >= this.s.minBet && p.bet <= p.chips && !p.left);
        if (!inPlay.length) {
            // nobody bet: the table closes (after a round played, the session ends there)
            if (this.round > 1 && this.players.some((p) => p.played)) return this.finish(now, 'Nobody bet: the game ends.');
            this.reset();
            return;
        }
        if (this.shoe.length < this.shoeSize * 0.25 + inPlay.length * 6) this.newShoe();   // the cut card: a new shoe
        for (const p of this.players) { p.hands = []; p.cur = 0; }
        for (const p of inPlay) { p.chips -= p.bet; p.played++; p.hands = [{ cards: [], bet: p.bet, st: 'play', split: false, doubled: false, res: '', pay: 0 }]; }
        for (let k = 0; k < 2; k++) { for (const p of inPlay) p.hands[0].cards.push(this.draw()); this.dealer.push(this.draw()); }
        this.hole = true; this.dealtAt = now;
        for (const p of inPlay) {
            if (isBlackjack(p.hands[0].cards, false)) p.hands[0].st = 'stand';
            p.v++;
        }
        this.phase = 'playing'; this.n++;
        this.until = now + this.s.actSecs * 1000;
        // the dealer looks at the hole card under an ace or a ten: a blackjack ends the round at once
        if ([1, 10].includes(cardValue(this.dealer[0])) && isBlackjack(this.dealer, false)) {
            for (const p of inPlay) p.hands[0].st = p.hands[0].st === 'play' ? 'stand' : p.hands[0].st;
            this.result = 'Dealer blackjack!';
            this.toDealer(now);
            return;
        }
        this.checkAllDone(now);
    }

    checkAllDone(now) {
        if (this.phase !== 'playing') return;
        if (this.inRound().every((p) => p.hands.every((h) => h.st !== 'play'))) this.toDealer(now);
    }

    toDealer(now) {
        this.phase = 'dealer'; this.n++;
        this.nextAt = now + 900;
    }

    dealerStep(now) {
        if (this.hole) { this.hole = false; this.nextAt = now + 1000; this.n++; return; }
        const live = this.inRound().some((p) => p.hands.some((h) => h.st === 'stand' && handTotal(h.cards).total <= 21
            && !(isBlackjack(h.cards, h.split) && !isBlackjack(this.dealer, false)) && !(this.spanish && handTotal(h.cards).total === 21)));
        const { total, soft } = handTotal(this.dealer);
        if (live && !isBlackjack(this.dealer, false) && (total < 17 || (total === 17 && soft && this.s.soft17 === 'hit'))) {
            this.dealer.push(this.draw()); this.nextAt = now + 1000; this.n++;
            return;
        }
        this.settle(now);
    }

    settle(now) {
        let wins = 0, losses = 0;
        for (const p of this.inRound()) {
            for (const h of p.hands) {
                const r = payout(h, this.dealer, this.spanish);
                h.res = r.res; h.pay = r.pay; p.chips += r.pay;
                if (r.pay > h.bet) wins++; else if (r.pay < h.bet) losses++;
            }
            p.v++;
        }
        const d = handTotal(this.dealer).total;
        this.result = this.result || (d > 21 ? 'Dealer busts!' : `Dealer ${d}`);
        this.tally = { wins, losses };
        this.phase = 'results'; this.n++;
        this.until = now + 6000;
    }

    afterResults(now) {
        // whoever sat out two rounds in a row is taken as gone (they come back by betting again)
        for (const p of this.players) if (!p.hands.length && !p.left && p.played && ++p.misses >= 2) p.left = true;
        // whoever left (or sat out two rounds) leaves the table; the session ends after the last round or when everyone is out
        this.players = this.players.filter((p) => !(p.left && !p.played));
        const able = this.players.filter((p) => !p.left && p.chips >= this.s.minBet);
        if (this.round >= this.s.rounds) return this.finish(now, '');
        if (!able.length) return this.finish(now, this.players.some((p) => p.played) ? 'Everyone is out of chips!' : '');
        this.startBetting(now);
    }

    finish(now, why) {
        const ranked = this.ranking();
        this.winner = ranked[0] ?? null;
        this.result = why || (this.winner ? `${this.winner.name} wins with ${this.winner.chips} chips!` : 'The game is over.');
        if (why && this.winner) this.result += ` ${this.winner.name} has the most chips (${this.winner.chips}).`;
        this.phase = 'finished'; this.finishedAt = now; this.n++;
    }

    ranking() { return this.players.filter((p) => p.played).sort((a, b) => b.chips - a.chips); }

    /** the matrix fades out in the party's last second (player.mjs gives the lights back at 0) */
    lights(now) {
        if (this.phase !== 'finished') return 1;
        if (!this.winner) return 0;
        return Math.max(0, Math.min(1, (this.finishedAt + this.s.partySecs * 1000 - now) / 1000));
    }

    outcome() {
        const w = this.winner;
        if (!w) return null;
        return w.chips > this.s.startChips ? { kind: 'win', vars: { winner: w.name, colour: '', score: w.chips } }
            : { kind: 'lose', vars: { winner: 'The dealer', colour: '', score: w.chips } };
    }

    statResult() {
        const ps = this.ranking();
        if (!ps.length) return null;
        const w = this.winner;
        return { players: ps.slice(0, 50).map((p) => ({ name: p.name, score: p.chips })), winner: w && w.chips > this.s.startChips ? w.name : '',
            cpuWon: !w || w.chips <= this.s.startChips, what: this.s.variant };
    }

    step(now) {
        if (this.phase === 'betting' && now >= this.until) this.deal(now);
        else if (this.phase === 'playing' && now >= this.until) {
            // time is up: the hands not finished stand (whoever ran out of time twice is taken as gone)
            for (const p of this.inRound()) if (p.hands.some((h) => h.st === 'play')) {
                for (const h of p.hands) if (h.st === 'play') h.st = 'stand';
                p.v++;
                if (++p.misses >= 2) p.left = true;
            }
            this.toDealer(now);
        } else if (this.phase === 'dealer' && now >= this.nextAt) this.dealerStep(now);
        else if (this.phase === 'results' && now >= this.until) this.afterResults(now);
        else if (this.phase === 'finished' && now - this.finishedAt > this.s.partySecs * 1000) this.reset();
    }

    message() {
        const ph = this.phase;
        if (ph === 'idle') return 'Join the table to start!';
        if (ph === 'betting') return `Round ${this.round} of ${this.s.rounds}: place your bets!`;
        if (ph === 'playing') return `Round ${this.round}: play your hand.`;
        if (ph === 'dealer') return this.hole ? 'The dealer turns the hole card…' : `Dealer has ${handTotal(this.dealer).total}…`;
        if (ph === 'results') return this.result;
        return this.result;
    }

    status() {
        const s = this.s, show = this.phase === 'dealer' && this.hole || this.phase === 'playing';
        const live = this.players.filter((p) => !p.left || p.hands.length);
        return {
            game: this.id, n: this.n, round: this.round, rounds: s.rounds, variant: s.variant, until: this.until,
            dealer: show ? [this.dealer[0] ?? '', this.dealer.length ? '??' : ''].filter(Boolean) : this.dealer,
            dealerTotal: show ? (this.dealer[0] ? handTotal([this.dealer[0]]).total : 0) : handTotal(this.dealer).total,
            players: live.slice(0, 400).map((p) => ({ id: p.id, name: p.name, chips: p.chips, bet: p.bet, last: p.last || undefined, cur: p.cur, v: p.v, left: p.left || undefined,
                can: this.phase === 'playing' ? Object.entries(this.can(p, p.cur)).filter(([, v]) => v).map(([k]) => ({ hit: 'h', stand: 't', double: 'd', split: 'p', surrender: 'r' })[k]).join('') || undefined : undefined,
                hands: p.hands.map((h) => ({ c: h.cards.join(''), bet: h.bet, st: h.st, d: h.doubled || undefined, sp: h.split || undefined, res: h.res || undefined, pay: h.res ? h.pay : undefined })) })),
            count: live.length,
            minBet: s.minBet, maxBet: s.maxBet, startChips: s.startChips, surrender: s.surrender || this.spanish, result: this.phase === 'results' || this.phase === 'finished' ? this.result : '',
            winner: this.winner ? this.winner.name : '', top: this.phase === 'finished' ? this.ranking().slice(0, 5).map((p) => [p.name, p.chips]) : undefined,
        };
    }

    // -------------------------------------------------------------------------------------------- drawing ----
    render(out, w, h, now) {
        const set = painter(out, w, h);
        const felt = hexRgb(THEME.felt ?? this.s.felt);
        const backCols = (THEME.back ?? ['c00018', 'ffffff']).map(hexRgb);
        const accent = hexRgb(THEME.accent ?? 'ffc83c');
        const t = now / 1000;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) set(x, y, felt, 0.6 + 0.4 * (1 - Math.abs(y / h - 0.4)));
        if (this.phase === 'finished') return this.party(set, w, h, now, accent);
        if (this.phase === 'betting') return this.betting(set, w, h, now, backCols, accent);
        // the table: the dealer's cards as big as fit, a line of words under them, the players on the right of a wide matrix
        const side = w >= 2.2 * h && w >= 64 ? Math.floor(w * 0.34) : 0;
        const textH = h >= 24 ? (h >= 48 ? 11 : 6) : 0;
        const sc = h >= 48 ? 2 : 1;
        const cw = w - side;
        const ch = h - textH - (h >= 24 ? 2 : 0);
        const cards = this.phase === 'playing' || (this.phase === 'dealer' && this.hole) ? [this.dealer[0], ''] : this.dealer;
        const pad = Math.max(1, Math.floor(Math.min(cw, ch) / 20));
        const pileW = h >= 32 && w >= 40 && !side ? Math.max(6, Math.floor(w / 12)) : 0;   // the shoe, top right
        if (pileW) drawPile(set, w - pileW - 1, 1, pileW, Math.round(pileW * 1.4), this.shoe.length, backCols, 0.7);
        drawRow(set, pad, pad, cw - 2 * pad - (pileW ? pileW + 1 : 0), ch - pad, cards, { gap: Math.max(1, pad), backCols, glowLast: this.phase === 'dealer' && now - this.lastCardAt < 700 ? accent : null,
            maxW: Math.floor((ch - pad) / 1.4) });
        if (textH) {
            const line = this.line(now);
            const tw = textWidth(line, sc);
            const scale = tw > cw - 2 && sc > 1 ? 1 : sc;
            drawTextCentred(set, line, cw / 2, Math.round(h - textH + (textH - 5 * scale) / 2), this.phase === 'results' ? accent : [255, 255, 255], scale);
        }
        if (side) this.sidePanel(set, w - side, 0, side, h, now, accent);
    }

    line(now) {
        const d = handTotal(this.dealer).total;
        if (this.phase === 'playing') { const done = this.inRound().filter((p) => p.hands.every((h) => h.st !== 'play')).length; return `${done}/${this.inRound().length} ${Math.max(0, Math.ceil((this.until - now) / 1000))}S`; }
        if (this.phase === 'dealer') return this.hole ? 'DEALER' : d > 21 ? 'BUST ' + d : String(d);
        if (this.phase === 'results') return isBlackjack(this.dealer, false) ? 'BLACKJACK' : d > 21 ? 'BUST!' : 'DEALER ' + d;
        return '';
    }

    sidePanel(set, x0, y0, w, h, now, accent) {
        // the players with their total (or result): as many as fit, the ones still playing first
        const rows = this.inRound().slice().sort((a, b) => (b.hands.some((hh) => hh.st === 'play') ? 1 : 0) - (a.hands.some((hh) => hh.st === 'play') ? 1 : 0));
        const lh = 7, n = Math.floor((h - 2) / lh);
        for (let y = 0; y < h; y++) set(x0, y, [255, 255, 255], 0.15);
        const more = rows.length > n && n > 0;
        rows.slice(0, more ? n - 1 : n).forEach((p, i) => {
            const hand = p.hands[Math.min(p.cur, p.hands.length - 1)];
            const tot = handTotal(hand.cards).total;
            let right = String(tot), col = [255, 255, 255];
            if (this.phase === 'results') {
                const pay = p.hands.reduce((a, hh) => a + hh.pay - hh.bet, 0);
                right = pay > 0 ? '+' + pay : pay < 0 ? String(pay) : '=';
                col = pay > 0 ? [80, 255, 80] : pay < 0 ? [255, 70, 70] : [200, 200, 200];
            } else if (hand.st === 'bust') { right = 'X'; col = [255, 70, 70]; }
            else if (hand.st === 'play') col = accent;
            const rw = textWidth(right);
            const maxName = Math.max(1, Math.floor((w - rw - 6) / 4));
            drawText(set, plain(p.name).toUpperCase().slice(0, maxName), x0 + 3, y0 + 1 + i * lh, [200, 200, 220]);
            drawText(set, right, x0 + w - rw - 1, y0 + 1 + i * lh, col);
        });
        if (more) drawText(set, '+' + (rows.length - n + 1) + ' MORE', x0 + 3, y0 + 1 + (n - 1) * lh, accent);
    }

    betting(set, w, h, now, backCols, accent) {
        // chips falling, the word BETS and the seconds left, how many have bet
        const t = now / 1000;
        for (let i = 0; i < Math.max(4, Math.floor(w * h / 120)); i++) {
            const x = (Math.sin(i * 12.9898) * 0.5 + 0.5) * w, y = ((Math.sin(i * 78.233) * 0.5 + 0.5) * h + t * (4 + (i % 5) * 2)) % (h + 4) - 2;
            const col = hexRgb(CHIP_COLS[i % CHIP_COLS.length]);
            const r = Math.max(1, Math.floor(Math.min(w, h) / 24));
            for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r) set(x + dx, y + dy, (dx + dy) % 2 ? [255, 255, 255] : col, 0.5);
        }
        const secs = Math.max(0, Math.ceil((this.until - now) / 1000));
        const bet = this.players.filter((p) => p.bet && !p.left).length;
        const word = h >= 20 ? 'BETS' : 'BET';
        const sc = Math.max(1, Math.min(Math.floor((w - 2) / textWidth(word)), Math.floor(h / 2.2 / 5)));
        drawTextCentred(set, word, w / 2, Math.max(1, Math.floor(h * 0.12)), accent, sc);
        const line = `${secs}`;
        const sc2 = Math.max(1, Math.min(sc, Math.floor((h - 5 * sc - 4) / 5 / (h >= 32 ? 1.6 : 1))));
        drawTextCentred(set, line, w / 2, Math.floor(h * 0.12) + 5 * sc + Math.max(2, sc), [255, 255, 255], sc2);
        if (h >= 32) drawTextCentred(set, `${bet} IN`, w / 2, h - 6, [200, 255, 200], 1);
        // a card back in each corner on a big matrix
        if (w >= 48 && h >= 32) { const cw = Math.max(8, Math.floor(h / 4)); drawCard(set, 2, h - Math.round(cw * 1.4) - 2, cw, Math.round(cw * 1.4), '', { backCols }); drawCard(set, w - cw - 2, h - Math.round(cw * 1.4) - 2, cw, Math.round(cw * 1.4), 'AS'); }
    }

    party(set, w, h, now, accent) {
        const t = now / 1000;
        for (let i = 0; i < w * h / 18; i++) {
            const x = (Math.sin(i * 91.7) * 0.5 + 0.5) * w, y = ((Math.sin(i * 37.3) * 0.5 + 0.5) * h + t * (3 + i % 6)) % h;
            set(x, y, hsv(((i * 0.13 + t * 0.2) % 1), 0.8, 1), 0.5 + 0.5 * Math.sin(t * 6 + i));
        }
        const w0 = this.winner;
        const long = w0 && w0.chips > this.s.startChips ? 'WINNER' : 'DEALER';
        const word = textWidth(long) <= w - 2 ? long : ({ WINNER: 'WIN!', 'MAU-MAU': 'MAU', DEALER: 'LOST', 'DONE!': 'DONE' })[long] ?? long;   // a short word on a narrow matrix
        const sc = Math.max(1, Math.min(Math.floor((w - 2) / textWidth(word)), Math.floor(h / 2.5 / 5)));
        drawTextCentred(set, word, w / 2, Math.max(1, Math.floor(h * 0.1)), Math.floor(t * 4) % 2 ? accent : [255, 255, 255], sc);
        if (!w0 || h < 16) return;
        const band = h - (Math.floor(h * 0.1) + 5 * sc + 2);
        if (band < 8) return;
        const words = `${plain(w0.name)} ${w0.chips}`;
        const key = words + '|' + w + '|' + band;
        if (!this.nameText || this.nameText.key !== key) this.nameText = { key, anim: new Text(w, band, words, [255, 255, 255]) };
        const T = this.nameText.anim, f = T.frame((now - this.finishedAt) / 1000 % T.seconds());
        const y0 = h - band;
        for (let y = 0; y < band; y++) for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 3;
            if (f[i] || f[i + 1] || f[i + 2]) set(x, y0 + y, [f[i], f[i + 1], f[i + 2]]);
        }
    }
}
