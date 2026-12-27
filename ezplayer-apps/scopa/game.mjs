// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Scopa on a matrix of the show, played from phones: 2 to 4 players (the computer sits in the empty seats), 3 cards in
 * each hand, the table's cards big on the lights. The rules are in rules.mjs, the seats and turns in table.mjs, the cards'
 * look in cardsdraw.mjs; this file is the game round by round and its drawing.
 */
import { randomInt } from 'node:crypto';
import { cleanEnd } from './ending.mjs';
import { num, hex, painter } from './player.mjs';
import { hexRgb } from './lights.mjs';
import { deck, isCard, cardText } from './cards.mjs';
import { drawCard, layoutCards, SUIT_COLOURS, tinyCentre } from './cardsdraw.mjs';
import { felt, seatStrip, banner, lobby, party, fitTiny, stripH, SEAT_COLS, upper } from './tableview.mjs';
import { Table } from './table.mjs';
import { captures, validTake, sum, roundScore, cpuMove } from './rules.mjs';
import { THEME } from './theme.mjs';

export const minSize = { w: 16, h: 16 };
export const LOOK = {
    title: THEME.title ?? 'Scopa',
    felt: THEME.felt ?? '0b5d2a',
    back: THEME.back ?? 'b01a28',
    cols: THEME.cols ?? SEAT_COLS,
    win: THEME.win ?? 'ffd23f',
};
export const LEVELS = ['easy', 'normal', 'hard'];
const DEFAULTS = { target: '', seats: 2, maxSeats: 4, points: 11, mustCapture: false, level: 'normal', suits: 'two',
    turnSecs: 40, waitSecs: 45, partySecs: 10, roundSecs: 8, feltColour: '' };

function cleanGame(raw) {
    const s = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim();
    for (const [k, lo, hi] of [['seats', 2, 4], ['maxSeats', 2, 4], ['turnSecs', 15, 180], ['waitSecs', 10, 300], ['partySecs', 3, 30], ['roundSecs', 3, 30]]) s[k] = num(raw[k], lo, hi, s[k]);
    if ([0, 11, 15, 21].includes(Number(raw.points)) && raw.points !== '' && raw.points !== null) s.points = Number(raw.points);
    if (typeof raw.mustCapture === 'boolean') s.mustCapture = raw.mustCapture;
    if (LEVELS.includes(raw.level)) s.level = raw.level;
    if (raw.suits === 'four' || raw.suits === 'two') s.suits = raw.suits;
    if (typeof raw.feltColour === 'string') s.feltColour = raw.feltColour ? hex(raw.feltColour, '') : '';
    if (s.seats > s.maxSeats) s.seats = s.maxSeats;
    return s;
}
export const END_TEXTS = { endWinText: '{winner} wins the Scopa!', endLoseText: 'The computer wins the Scopa!' };
export function cleanSettings(raw) { return cleanEnd(raw, cleanGame(raw), END_TEXTS); }

const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export class Game extends Table {
    static seatRange = [2, 4];
    static code = 'scopa';

    resetGame() {
        this.deck = []; this.table = []; this.hands = []; this.piles = []; this.escopas = []; this.totals = [];
        this.dealer = 0; this.round = 0; this.lastCapturer = -1; this.anim = null; this.scores = null; this.sub = 'play'; this.endAfter = null;
    }

    hand(i) { return this.hands[i] ?? []; }
    scoreOf(i) { return this.totals[i] ?? 0; }

    deal(now) {
        const n = this.seats.length;
        this.totals = Array(n).fill(0);
        this.dealer = randomInt(n);
        this.round = 0;
        this.startRound(now);
    }

    startRound(now) {
        const n = this.seats.length;
        this.round += 1;
        this.deck = shuffle(deck(40));
        this.piles = Array.from({ length: n }, () => []);
        this.escopas = Array(n).fill(0);
        this.hands = Array.from({ length: n }, () => []);
        this.table = this.deck.splice(0, 4);
        this.lastCapturer = -1; this.scores = null; this.sub = 'play'; this.anim = null;
        this.dealHands();
        const t = sum(this.table);
        if (t === 15 || t === 30) {   // the table dealt adds up to 15 (or 30): the dealer takes it, an scopa for each 15
            this.escopas[this.dealer] += t / 15;
            this.piles[this.dealer].push(...this.table);
            this.anim = { seat: this.dealer, card: -1, take: [...this.table], before: [...this.table], sweep: true, at: now };
            this.table = []; this.lastCapturer = this.dealer;
            this.say(`The table adds up to ${t}: ${this.seats[this.dealer].name} deals and takes it, an scopa!`, now);
            this.holdUntil = now + 2500;
        } else this.say(`Round ${this.round}: ${this.seats[this.dealer].name} deals.`, now);
        this.next((this.dealer + 1) % n, now, Math.max(0, this.holdUntil - now));
    }

    dealHands() {
        const n = this.seats.length;
        for (let k = 0; k < 3; k++) for (let j = 1; j <= n; j++) { const c = this.deck.shift(); if (c !== undefined) this.hands[(this.dealer + j) % n].push(c); }
    }

    act(seat, d, now) {
        if (this.sub !== 'play' || seat !== this.turn) return 'It is not your turn.';
        const c = d.card;
        if (!isCard(c) || !this.hands[seat].includes(c)) return 'That card is not in your hand.';
        const take = Array.isArray(d.take) ? d.take.filter((x) => Number.isInteger(x)) : [];
        if (take.length) { if (!validTake(c, take, this.table)) return 'Those cards do not add up to 15 with yours.'; }
        else if (this.s.mustCapture && captures(c, this.table).length) return 'This card can take cards: pick them on the table.';
        this.play(seat, c, take, now);
        return '';
    }

    cpuAct(seat, now) {
        const seen = new Set([...this.hands[seat], ...this.table, ...this.piles.flat()]);
        const unseen = deck(40).filter((c) => !seen.has(c));
        const left = this.hands.reduce((t, h) => t + h.length, 0);
        const m = cpuMove(this.hands[seat], this.table, this.s.level, { last: !this.deck.length && left === 1, unseen, mustCapture: this.s.mustCapture });
        this.play(seat, m.card, m.take, now);
    }

    play(seat, c, take, now) {
        const n = this.seats.length, name = this.seats[seat].name;
        this.hands[seat] = this.hands[seat].filter((x) => x !== c);
        const before = [...this.table];
        let wait = 700;
        if (take.length) {
            this.table = this.table.filter((x) => !take.includes(x));
            this.piles[seat].push(c, ...take);
            this.lastCapturer = seat;
            const last = !this.deck.length && this.hands.every((h) => !h.length);
            const sweep = !this.table.length && !last;
            if (sweep) this.escopas[seat] += 1;
            this.anim = { seat, card: c, take, before, sweep, at: now };
            this.say(sweep ? `SCOPA! ${name} took the whole table with the ${cardText(c)}.` : `${name} took ${take.map(cardText).join(' ')} with the ${cardText(c)}.`, now);
            wait = sweep ? 2600 : 1600;
        } else {
            this.table.push(c);
            this.anim = { seat, card: c, take: [], before, sweep: false, at: now };
            this.say(`${name} put down the ${cardText(c)}.`, now);
        }
        this.holdUntil = now + wait;
        if (this.hands.every((h) => !h.length)) {
            if (this.deck.length) { this.dealHands(); this.next((seat + 1) % n, now, wait); }
            else this.endRound(now + wait);
        } else this.next((seat + 1) % n, now, wait);
    }

    endRound(at) {
        if (this.table.length && this.lastCapturer >= 0) { this.piles[this.lastCapturer].push(...this.table); this.leftover = { seat: this.lastCapturer, cards: [...this.table] }; }
        else this.leftover = null;
        this.table = [];
        this.scores = roundScore(this.piles, this.escopas);
        this.scores.forEach((r, i) => { this.totals[i] += r.total; });
        this.sub = 'scores'; this.turn = -1; this.turnEndsAt = null; this.cpuAt = 0;
        this.holdUntil = at + this.s.roundSecs * 1000;
        const top = Math.max(...this.totals), best = this.totals.map((t, i) => (t === top ? i : -1)).filter((i) => i >= 0);
        this.endAfter = null;
        if (this.s.points === 0) this.endAfter = best;                                   // one round only (a tie: all of them win)
        else if (top >= this.s.points && best.length === 1) this.endAfter = best;        // a tie at the top: one more round
    }

    tick(now) {
        if (this.sub === 'scores' && now >= this.holdUntil) {
            if (this.endAfter) {
                const w = this.endAfter;
                this.finish(w, this.s.points ? `${this.totals[w[0]]} points.` : 'One round played.', now);
            } else {
                this.dealer = (this.dealer + 1) % this.seats.length;
                this.holdUntil = 0;
                this.startRound(now);
                this.n += 1;
            }
        }
    }

    view() {
        const a = this.anim;
        return {
            table: this.table, deck: this.deck.length, hc: this.hands.map((h) => h.length), pc: this.piles.map((p) => p.length), esc: this.escopas,
            totals: this.totals, round: this.round, dealer: this.dealer, points: this.s.points, sub: this.sub, scores: this.scores,
            leftover: this.sub === 'scores' ? this.leftover : null, mustCapture: this.s.mustCapture,
            last: a ? { seat: a.seat, card: a.card, take: a.take, sweep: a.sweep } : null, suits: this.s.suits, cols: LOOK.cols, title: LOOK.title,
            holdUntil: this.holdUntil,
        };
    }

    message() {
        if (this.phase === 'playing' && this.sub === 'scores') return `Round ${this.round} is over: the points!`;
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
        const n = this.seats.length;
        // the seats on top: their points (and whose turn it is)
        const sh = stripH(h);
        seatStrip(set, w, 0, sh, this.seats, { turn: this.turn, cols: LOOK.cols, now, labels: this.seats.map((p, i) => [p.name + ' ' + this.totals[i], p.name.slice(0, 1) + ' ' + this.totals[i], String(this.totals[i])]) });
        const top = sh + 1, ah = h - top;
        if (this.sub === 'scores') { this.drawScores(set, w, h, top, now); return; }
        // the table's cards; a take is shown for a moment: the cards taken framed, the card played beside them
        const a = this.anim, showing = a && now - a.at < (a.sweep ? 2400 : 1500) && a.take.length;
        const cards = showing ? [...a.before, ...(a.card >= 0 ? [a.card] : [])] : this.table;
        const deckW = w >= 40 && this.deck.length ? Math.max(4, Math.floor(Math.min(ah * 0.45, w * 0.12) * 5 / 7)) : 0;
        const L = layoutCards(Math.max(1, cards.length), w - deckW - (deckW ? 3 : 0) - 2, ah - 2, { gap: Math.max(1, Math.floor(ah / 30)), maxRows: ah >= 12 ? 3 : 1, x0: (deckW ? deckW + 3 : 0) + 1, y0: top + 1, minCh: 5 });
        const blink = Math.floor(now / 180) % 2;
        cards.forEach((c, i) => {
            const p = L.pos[i], taken = showing && a.take.includes(c), played = showing && i === cards.length - 1 && a.card >= 0;
            const ring = taken ? (blink ? [255, 255, 255] : hexRgb(LOOK.win)) : played ? hexRgb(LOOK.cols[a.seat % LOOK.cols.length]) : null;
            const fresh = !showing && a && !a.take.length && c === a.card && now - a.at < 900;
            drawCard(set, p.x, p.y - (fresh ? Math.round((1 - (now - a.at) / 900) * 3) : 0), L.cw, L.ch, c, { colours, ring, k: taken && now - a.at > 1100 ? 0.5 : 1 });
        });
        if (!cards.length && h >= 12) { const sc = fitTiny('EMPTY', w - 4, Math.floor(ah / 3)); if (sc) tinyCentre(set, 'EMPTY', w / 2, top + ah / 2, [120, 160, 120], sc); }
        if (deckW) {   // the deck, face down, with how many are left
            const dch = Math.round(deckW * 7 / 5), dy = top + Math.floor((ah - dch) / 2);
            drawCard(set, 1, dy, deckW, dch, 0, { down: true, back });
            if (deckW >= 7) tinyCentre(set, String(this.deck.length), 1 + deckW / 2, dy + dch / 2, [255, 255, 255]);
        }
        if (a && a.sweep && now - a.at < 2400) banner(set, w, h, 'SCOPA!', LOOK.win, now);
    }

    /** the points of the round: a row a seat (its colour, + the round's points, = the total) */
    drawScores(set, w, h, top, now) {
        const n = this.seats.length, ah = h - top, rh = Math.floor(ah / n);
        this.seats.forEach((p, i) => {
            const r = this.scores?.[i], y0 = top + i * rh, c = hexRgb(LOOK.cols[i % LOOK.cols.length]);
            for (let y = y0; y < y0 + rh - 1; y++) for (let x = 0; x < Math.max(2, Math.floor(w * 0.06)); x++) set(x, y, c);
            const word = (w >= 48 ? upper(p.name).slice(0, Math.floor((w - 30) / 8)) + ' ' : '') + '+' + (r?.total ?? 0) + ' ' + this.totals[i];
            const sc = Math.max(1, fitTiny(word, w - Math.floor(w * 0.06) - 3, rh - 1));
            if (rh >= 5) tinyCentre(set, word, Math.floor(w * 0.06) + (w - Math.floor(w * 0.06)) / 2, y0 + (rh - 1) / 2, this.endAfter?.includes(i) && Math.floor(now / 250) % 2 ? hexRgb(LOOK.win) : [255, 255, 255], sc);
        });
    }
}
