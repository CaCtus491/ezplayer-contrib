// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Texas Hold'em on a matrix of the show, played from phones, with chips only (no money, nothing of value): 2 to 8 seats
 * (the computer sits in the empty ones), the blinds, fold / check / call / raise on the phone, the shared cards and the
 * pot big on the lights. The hand ranking and the pots are in rules.mjs, the seats and turns in table.mjs, the cards'
 * look in cardsdraw.mjs; this file is the game hand by hand, street by street, and its drawing.
 */
import { randomInt } from 'node:crypto';
import { cleanEnd } from './ending.mjs';
import { num, hex, painter } from './player.mjs';
import { hexRgb } from './lights.mjs';
import { deck, cardText } from './cards.mjs';
import { drawCard, layoutCards, SUIT_COLOURS, tinyCentre, shortNum, numForms } from './cardsdraw.mjs';
import { felt, seatStrip, banner, lobby, party, fitTiny, stripH, SEAT_COLS, upper } from './tableview.mjs';
import { Table } from './table.mjs';
import { bestHand, makePots, sharePots, equity, cpuChoice } from './rules.mjs';
import { THEME } from './theme.mjs';

export const minSize = { w: 16, h: 16 };
export const LOOK = {
    title: THEME.title ?? 'Poker',
    felt: THEME.felt ?? '0b5d2a',
    back: THEME.back ?? 'b01a28',
    cols: THEME.cols ?? SEAT_COLS,
    win: THEME.win ?? 'ffd23f',
};
export const LEVELS = ['easy', 'normal', 'hard'];
const DEFAULTS = { target: '', seats: 4, maxSeats: 8, chips: 1000, bigBlind: 20, blindsUp: 10, maxHands: 30, showSecs: 6,
    level: 'normal', suits: 'two', turnSecs: 40, waitSecs: 45, partySecs: 10, feltColour: '' };

function cleanGame(raw) {
    const s = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim();
    for (const [k, lo, hi] of [['seats', 2, 8], ['maxSeats', 2, 8], ['chips', 100, 100000], ['bigBlind', 2, 10000], ['blindsUp', 0, 50], ['maxHands', 0, 200],
        ['showSecs', 3, 30], ['turnSecs', 15, 180], ['waitSecs', 10, 300], ['partySecs', 3, 30]]) s[k] = num(raw[k], lo, hi, s[k]);
    if (s.bigBlind % 2) s.bigBlind += 1;
    if (s.bigBlind * 5 > s.chips) s.bigBlind = Math.max(2, Math.floor(s.chips / 10 / 2) * 2);   // at least a few hands of blinds
    if (LEVELS.includes(raw.level)) s.level = raw.level;
    if (raw.suits === 'four' || raw.suits === 'two') s.suits = raw.suits;
    if (typeof raw.feltColour === 'string') s.feltColour = raw.feltColour ? hex(raw.feltColour, '') : '';
    if (s.seats > s.maxSeats) s.seats = s.maxSeats;
    return s;
}
export const END_TEXTS = { endWinText: '{winner} wins with {score} chips!', endLoseText: '{winner} wins the game!' };
export function cleanSettings(raw) { return cleanEnd(raw, cleanGame(raw), END_TEXTS); }

const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const STREETS = ['Before the flop', 'The flop', 'The turn', 'The river', 'Showdown'];

export class Game extends Table {
    static seatRange = [2, 8];
    static code = 'poker';

    cpuNames() { return ['Robbie', 'Bella', 'Max', 'Luna', 'Toby', 'Ruby', 'Leo', 'Mia']; }

    resetGame() {
        this.stacks = []; this.button = -1; this.handNo = 0; this.sb = 0; this.bb = 0; this.sbSeat = -1; this.bbSeat = -1;
        this.street = 0; this.board = []; this.cards = []; this.holes = []; this.bets = []; this.put = []; this.folded = []; this.allIn = []; this.dealt = []; this.acted = [];
        this.curBet = 0; this.minRaise = 0; this.lastAct = null; this.result = null; this.runout = false; this.broke = [];
    }

    hand(i) { return this.dealt[i] ? this.holes[i] ?? [] : []; }
    scoreOf(i) { return this.stacks[i] ?? 0; }
    count() { return this.seats.length; }
    nextFrom(i, ok) { const n = this.count(); for (let k = 1; k <= n; k++) { const j = (i + k) % n; if (ok(j)) return j; } return -1; }
    inHand(i) { return this.dealt[i] && !this.folded[i]; }
    canAct(i) { return this.inHand(i) && !this.allIn[i]; }
    pot() { return this.put.reduce((t, x) => t + x, 0); }

    deal(now) {
        this.stacks = this.seats.map(() => this.s.chips);
        this.broke = this.seats.map(() => false);
        this.button = randomInt(this.count());
        this.handNo = 0;
        this.startHand(now, true);
    }

    peopleLeft() { return this.seats.some((p, i) => !p.cpu && this.stacks[i] > 0); }

    startHand(now, first = false) {
        const n = this.count(), alive = this.seats.map((_, i) => this.stacks[i] > 0);
        const living = alive.filter(Boolean).length;
        if (living <= 1 || (this.s.maxHands && this.handNo >= this.s.maxHands) || !this.peopleLeft()) { this.endGame(now); return; }
        this.handNo += 1;
        const level = this.s.blindsUp ? Math.floor((this.handNo - 1) / this.s.blindsUp) : 0;
        this.bb = this.s.bigBlind * 2 ** Math.min(level, 12); this.sb = Math.max(1, Math.floor(this.bb / 2));
        if (!first || !alive[this.button]) this.button = this.nextFrom(this.button, (j) => alive[j]);
        this.cards = shuffle(deck(52));
        this.dealt = alive; this.folded = alive.map((a) => !a); this.allIn = this.seats.map(() => false);
        this.holes = this.seats.map((_, i) => (alive[i] ? [this.cards.pop(), this.cards.pop()] : []));
        this.bets = this.seats.map(() => 0); this.put = this.seats.map(() => 0); this.acted = this.seats.map(() => false);
        this.board = []; this.street = 0; this.result = null; this.runout = false; this.lastAct = null;
        if (living === 2) { this.sbSeat = this.button; this.bbSeat = this.nextFrom(this.button, (j) => alive[j]); }
        else { this.sbSeat = this.nextFrom(this.button, (j) => alive[j]); this.bbSeat = this.nextFrom(this.sbSeat, (j) => alive[j]); }
        this.post(this.sbSeat, this.sb); this.post(this.bbSeat, this.bb);
        this.curBet = this.bb; this.minRaise = this.bb;
        this.say(`Hand ${this.handNo}: blinds ${this.sb} / ${this.bb}; ${this.seats[this.button].name} has the button.`, now);
        const firstUp = this.nextFrom(this.bbSeat, (j) => this.canAct(j));
        if (firstUp < 0 || this.seats.filter((_, j) => this.canAct(j)).length < 1) { this.endStreet(now); return; }
        if (this.needsAction(firstUp)) this.next(firstUp, now, 600);
        else this.endStreet(now);
    }

    post(i, x) {
        x = Math.min(x, this.stacks[i]);
        this.stacks[i] -= x; this.bets[i] += x; this.put[i] += x;
        if (this.stacks[i] === 0 && this.dealt[i]) this.allIn[i] = true;
        return x;
    }

    needsAction(i) { return this.canAct(i) && (!this.acted[i] || this.bets[i] < this.curBet); }

    act(seat, d, now) {
        if (seat !== this.turn || this.street > 3 || this.runout) return 'It is not your turn.';
        return this.apply(seat, d.act, Number.isFinite(d.to) ? Math.round(d.to) : 0, now);
    }

    apply(seat, what, to, now) {
        const name = this.seats[seat].name, toCall = this.curBet - this.bets[seat], maxTo = this.bets[seat] + this.stacks[seat];
        let word = '';
        if (what === 'fold') { this.folded[seat] = true; word = 'folds'; }
        else if (what === 'check') { if (toCall > 0) return `You cannot check: ${toCall} to call.`; word = 'checks'; }
        else if (what === 'call') {
            if (toCall <= 0) word = 'checks';
            else { const x = this.post(seat, toCall); word = this.allIn[seat] ? `calls ${x}: all in` : `calls ${x}`; }
        } else if (what === 'raise' || what === 'allin') {
            if (what === 'allin') to = maxTo;
            if (to >= maxTo) to = maxTo;
            if (to <= this.curBet) {   // all in for less than the bet: a call
                if (what === 'allin' && maxTo > 0) { const x = this.post(seat, maxTo - this.bets[seat]); word = `calls ${x}: all in`; }
                else return 'Raise to more than the bet, or call.';
            } else {
                // a seat that already acted is only asked again because of an all-in short of a full raise: it may call or fold
                if (this.acted[seat]) return 'That all-in was not a full raise: call or fold.';
                const full = to - this.curBet >= this.minRaise;
                if (!full && to < maxTo) return `The smallest raise is to ${this.curBet + this.minRaise}.`;
                this.post(seat, to - this.bets[seat]);
                if (full) { this.minRaise = to - this.curBet; this.acted = this.acted.map(() => false); }
                this.curBet = to;
                word = this.allIn[seat] ? `goes all in (${to})` : `raises to ${to}`;
            }
        } else return 'Fold, check, call or raise.';
        this.acted[seat] = true;
        this.lastAct = { seat, word, at: now };
        this.say(`${name} ${word}.`, now);
        this.after(seat, now);
        return '';
    }

    timeoutAct(seat, now) { this.apply(seat, this.curBet > this.bets[seat] ? 'fold' : 'check', 0, now); }

    cpuAct(seat, now) {
        const opp = this.seats.filter((_, j) => j !== seat && this.inHand(j)).length;
        const sims = this.s.level === 'hard' ? 400 : this.s.level === 'easy' ? 120 : 250;
        const eq = equity(this.holes[seat], this.board, opp, sims);
        const c = cpuChoice({ eq, toCall: this.curBet - this.bets[seat], pot: this.pot(), stack: this.stacks[seat], bet: this.bets[seat],
            minTo: this.curBet + this.minRaise, bigBlind: this.bb, level: this.s.level, opponents: opp });
        let why = this.apply(seat, c.act, c.to ?? 0, now);
        if (why) why = this.apply(seat, this.curBet > this.bets[seat] ? 'call' : 'check', 0, now);
        if (why) this.apply(seat, 'fold', 0, now);
    }

    after(seat, now) {
        const left = this.seats.map((_, i) => i).filter((i) => this.inHand(i));
        if (left.length === 1) { this.award(now, left[0]); return; }
        const nx = this.nextFrom(seat, (j) => this.needsAction(j));
        if (nx >= 0) this.next(nx, now);
        else this.endStreet(now);
    }

    endStreet(now) {
        this.bets = this.bets.map(() => 0); this.curBet = 0; this.minRaise = this.bb; this.acted = this.acted.map(() => false);
        this.street += 1;
        if (this.street >= 4) { this.showdown(now); return; }
        this.board.push(...this.cards.splice(-(this.street === 1 ? 3 : 1)));
        this.say(`${STREETS[this.street]}: ${this.board.map(cardText).join(' ')}.`, now);
        const able = this.seats.map((_, i) => i).filter((i) => this.canAct(i));
        if (able.length <= 1) {   // everyone else is all in: the cards are turned one street at a time
            if (!this.runout) this.lastAct = { seat: -1, word: 'ALL IN', at: now };
            this.runout = true; this.turn = -1; this.turnEndsAt = null; this.cpuAt = 0; this.holdUntil = now + 1800;
            return;
        }
        this.next(this.nextFrom(this.button, (j) => this.canAct(j)), now, 900);
        this.holdUntil = now + 900;
    }

    award(now, w) {
        const won = this.pot();
        this.stacks[w] += won;
        this.result = { winners: [w], pots: [{ amount: won, winners: [w] }], shown: {}, names: {}, best: [], top: '', uncontested: true };
        this.say(`${this.seats[w].name} wins ${won} chips: everyone else folded.`, now);
        this.closeHand(now);
    }

    showdown(now) {
        this.street = 4; this.runout = false;
        const contenders = this.seats.map((_, i) => i).filter((i) => this.inHand(i));
        const hands = {}, score = this.seats.map(() => -1);
        for (const i of contenders) { hands[i] = bestHand([...this.holes[i], ...this.board]); score[i] = hands[i].score; }
        const pots = makePots(this.put, this.folded);
        const order = []; for (let k = 1; k <= this.count(); k++) order.push((this.button + k) % this.count());
        const share = sharePots(pots, score, order);
        share.won.forEach((x, i) => { this.stacks[i] += x; });
        const winners = [...new Set(share.pots.flatMap((p) => p.winners))];
        const topSeat = share.pots[0]?.winners[0] ?? winners[0];
        this.result = { winners, pots: share.pots, shown: Object.fromEntries(contenders.map((i) => [i, this.holes[i]])),
            names: Object.fromEntries(contenders.map((i) => [i, hands[i].name])), best: hands[topSeat]?.best ?? [], top: hands[topSeat]?.name ?? '', topSeat, uncontested: false };
        const main = share.pots[0];
        this.say(main ? `${main.winners.map((i) => this.seats[i].name).join(' and ')} win${main.winners.length > 1 ? ' and share' : 's'} ${main.amount} chips with ${(hands[main.winners[0]].name).toLowerCase()}` +
            (share.pots.length > 1 ? ` (and ${share.pots.length - 1} side pot${share.pots.length > 2 ? 's' : ''})` : '') + '.' : 'Showdown.', now);
        this.closeHand(now);
    }

    closeHand(now) {
        this.street = 4; this.turn = -1; this.turnEndsAt = null; this.cpuAt = 0;
        this.holdUntil = now + this.s.showSecs * 1000;
        this.seats.forEach((p, i) => { if (this.dealt[i] && this.stacks[i] === 0 && !this.broke[i]) this.broke[i] = true; });
    }

    tick(now) {
        if (now < this.holdUntil) return;
        if (this.runout && this.street < 4) { this.holdUntil = 0; this.endStreet(now); if (this.street < 4) this.holdUntil = now + 1800; this.n += 1; return; }
        if (this.street === 4 && this.result) {
            for (const [i, p] of this.seats.entries()) if (this.broke[i] && this.dealt[i]) { this.dealt[i] = false; this.say(`${p.name} is out of chips.`, now); }
            this.holdUntil = 0; this.startHand(now); this.n += 1;
        }
    }

    endGame(now) {
        const top = Math.max(...this.stacks), w = this.stacks.map((x, i) => (x === top ? i : -1)).filter((i) => i >= 0);
        this.finish(w, `${top} chips after ${this.handNo} hand${this.handNo === 1 ? '' : 's'}.`, now);
    }

    view() {
        const r = this.result;
        return {
            board: this.board, stacks: this.stacks, bets: this.bets, put: this.put, folded: this.folded, allIn: this.allIn, dealt: this.dealt, broke: this.broke,
            button: this.button, sbSeat: this.sbSeat, bbSeat: this.bbSeat, sb: this.sb, bb: this.bb, curBet: this.curBet, minTo: this.curBet + this.minRaise, acted: this.acted,
            pot: this.pot(), street: this.street, handNo: this.handNo, maxHands: this.s.maxHands, runout: this.runout,
            lastAct: this.lastAct ? { seat: this.lastAct.seat, word: this.lastAct.word } : null,
            result: r ? { winners: r.winners, pots: r.pots, shown: r.shown, names: r.names, best: r.best, top: r.top, uncontested: r.uncontested } : null,
            suits: this.s.suits, cols: LOOK.cols, title: LOOK.title, holdUntil: this.holdUntil,
        };
    }

    message() {
        if (this.phase === 'playing' && this.street === 4) return 'The hand is over.';
        return super.message();
    }

    // ---- the drawing
    render(out, w, h, now) {
        const set = painter(out, w, h);
        const feltCol = this.s.feltColour || LOOK.felt, back = hexRgb(LOOK.back), colours = SUIT_COLOURS[this.s.suits] ?? SUIT_COLOURS.two;
        if (this.phase === 'waiting') { lobby(set, w, h, now, { joined: this.seats.length, want: this.want, back, feltCol }); return; }
        if (this.phase === 'finished') {
            if (!this.winners.length) { felt(set, w, h, feltCol); return; }
            party(set, w, h, now, { names: this.winnerNames(), word: 'WINS!', cols: [LOOK.win, ...this.winners.map((i) => LOOK.cols[i % LOOK.cols.length])] });
            return;
        }
        if (this.phase !== 'playing') return;
        felt(set, w, h, feltCol);
        const n = this.count(), sh = stripH(h);
        const dim = this.seats.map((_, i) => !this.dealt[i] || this.folded[i]);
        seatStrip(set, w, 0, sh, this.seats, { turn: this.turn, cols: LOOK.cols, now, out: dim,
            labels: this.seats.map((p, i) => (this.broke[i] && !this.dealt[i] ? 'OUT' : [...numForms(this.stacks[i]).map((x) => p.name.slice(0, 1) + ' ' + x), ...numForms(this.stacks[i])])) });
        // the band at the bottom: the pot, or what was just done, or who won and with what
        const bsc = h >= 64 ? Math.max(1, Math.floor(h / 40)) : 1, bh = h >= 20 ? 5 * bsc + 2 : 0;
        const top = sh + 1, ah = h - top - bh;
        const r = this.street === 4 ? this.result : null;
        // the cards: the board (5 places), and at the end of a hand the winner's two cards beside it
        const extra = r && !r.uncontested && r.shown[r.topSeat] ? r.shown[r.topSeat] : [];
        const cards = [...this.board], slots = 5 + (extra.length ? 2 : 0);
        const L = layoutCards(slots, w - 2, ah - 2, { gap: Math.max(1, Math.floor(ah / 25)), maxRows: ah >= 18 && w < ah * 2.2 ? 2 : 1, x0: 1, y0: top + 1, minCh: 5 });
        const blink = Math.floor(now / 200) % 2, best = r ? r.best ?? [] : [];
        for (let i = 0; i < 5; i++) {
            const p = L.pos[i];
            if (i < cards.length) drawCard(set, p.x, p.y, L.cw, L.ch, cards[i], { colours, ring: best.includes(cards[i]) ? (blink ? [255, 255, 255] : hexRgb(LOOK.win)) : null, k: r && best.length && !best.includes(cards[i]) ? 0.45 : 1 });
            else drawCard(set, p.x, p.y, L.cw, L.ch, 0, { down: true, back, k: 0.22 });
        }
        extra.forEach((c, k) => { const p = L.pos[5 + k]; if (p) drawCard(set, p.x, p.y, L.cw, L.ch, c, { colours, ring: best.includes(c) ? hexRgb(LOOK.cols[r.topSeat % LOOK.cols.length]) : null, k: best.includes(c) ? 1 : 0.45 }); });
        if (bh) {
            let word, col = hexRgb(LOOK.win);
            const la = this.lastAct;
            if (r) {
                const names = r.winners.map((i) => this.seats[i]?.name ?? '').join(' & ');
                word = Math.floor((now - (this.holdUntil - this.s.showSecs * 1000)) / 1500) % 2 && r.top ? r.top : names + (r.uncontested ? ' +' + shortNum(r.pots[0].amount) : '');
                col = hexRgb(LOOK.cols[r.winners[0] % LOOK.cols.length]);
            } else if (la && la.seat >= 0 && now - la.at < 1800) { word = this.seats[la.seat].name + ' ' + la.word.replace(/^goes /, '').replace(/:.*/, ''); col = hexRgb(LOOK.cols[la.seat % LOOK.cols.length]); }
            else word = 'POT ' + shortNum(this.pot());
            word = upper(word);
            let sc = bsc;
            while (sc > 1 && fitTiny(word, w - 2, 5 * sc) < sc) sc--;
            const tw = (word.length * 4 - 1) * sc, y = h - bh + 1;
            if (tw <= w - 2) tinyCentre(set, word, w / 2, y + 2.5 * sc, col, sc);
            else { const x = w - ((now / 30) % (tw + w)); for (let k = 0; k < word.length; k++) tinyCentre(set, word[k], x + k * 4 * sc + 1.5 * sc, y + 2.5 * sc, col, sc); }
        }
        const la = this.lastAct;
        if (la && la.seat === -1 && now - la.at < 1500 && h >= 16) banner(set, w, h, 'ALL IN', LOOK.win, now);
    }
}
