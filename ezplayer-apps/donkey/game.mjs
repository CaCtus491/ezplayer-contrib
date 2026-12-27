// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Donkey on a matrix of the show, played from phones: 2 to 6 players (the computer sits in the empty seats), the cards
 * of each trick big on the lights, the deck beside them. The rules are in rules.mjs, the seats and turns in table.mjs,
 * the cards' look in cardsdraw.mjs; this file is the game trick by trick and its drawing.
 */
import { randomInt } from 'node:crypto';
import { cleanEnd } from './ending.mjs';
import { num, hex, painter } from './player.mjs';
import { hexRgb } from './lights.mjs';
import { deck, isCard, cardText, suitOf, SUIT_NAMES } from './cards.mjs';
import { drawCard, layoutCards, SUIT_COLOURS, tinyCentre } from './cardsdraw.mjs';
import { felt, seatStrip, banner, lobby, party, fitTiny, stripH, SEAT_COLS, upper } from './tableview.mjs';
import { Table } from './table.mjs';
import { playable, trickWinner, cpuCard, power } from './rules.mjs';
import { THEME } from './theme.mjs';

export const minSize = { w: 16, h: 16 };
export const LOOK = {
    title: THEME.title ?? 'Donkey',
    felt: THEME.felt ?? '0b5d2a',
    back: THEME.back ?? 'b01a28',
    cols: THEME.cols ?? SEAT_COLS,
    win: THEME.win ?? 'ffd23f',
};
export const LEVELS = ['easy', 'normal', 'hard'];
const DEFAULTS = { target: '', seats: 3, maxSeats: 6, handSize: 7, deckSize: 52, aceHigh: true, autoDraw: true, noStock: 'any', endAt: 'donkey',
    level: 'normal', suits: 'two', turnSecs: 30, waitSecs: 45, partySecs: 10, feltColour: '' };

function cleanGame(raw) {
    const s = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim();
    for (const [k, lo, hi] of [['seats', 2, 6], ['maxSeats', 2, 6], ['turnSecs', 15, 180], ['waitSecs', 10, 300], ['partySecs', 3, 30]]) s[k] = num(raw[k], lo, hi, s[k]);
    const n = (v) => (v === '' || v === null || typeof v === 'boolean' ? NaN : Number(v));
    if ([5, 7, 10].includes(n(raw.handSize))) s.handSize = n(raw.handSize);
    if ([40, 52].includes(n(raw.deckSize))) s.deckSize = n(raw.deckSize);
    for (const k of ['aceHigh', 'autoDraw']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    if (['any', 'pass', 'take'].includes(raw.noStock)) s.noStock = raw.noStock;
    if (['donkey', 'first'].includes(raw.endAt)) s.endAt = raw.endAt;
    if (LEVELS.includes(raw.level)) s.level = raw.level;
    if (raw.suits === 'four' || raw.suits === 'two') s.suits = raw.suits;
    if (typeof raw.feltColour === 'string') s.feltColour = raw.feltColour ? hex(raw.feltColour, '') : '';
    if (s.seats > s.maxSeats) s.seats = s.maxSeats;
    return s;
}
export const END_TEXTS = { endWinText: '{winner} wins! The donkey is {score}', endLoseText: '{winner} wins!' };
export function cleanSettings(raw) { return cleanEnd(raw, cleanGame(raw), END_TEXTS); }

const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const DONKEY = ['..##....##..', '..##....##..', '..##....##..', '..###..###..', '...######...', '..########..', '..#o####o#..', '..########..', '...######...',
    '...######...', '...#n##n#...', '....####....'];

export class Game extends Table {
    static seatRange = [2, 6];
    static code = 'donkey';

    resetGame() {
        this.stock = []; this.hands = []; this.trick = []; this.order = []; this.pos = 0; this.out = []; this.donkey = -1;
        this.lastTrick = null; this.lead = -1; this.drew = null; this.played = null; this.pendingLead = -1; this.takes = 0; this.anyNow = false;
    }

    hand(i) { return this.hands[i] ?? []; }
    scoreOf() { return this.donkey >= 0 ? this.seats[this.donkey]?.name ?? '' : ''; }

    deal(now) {
        const n = this.seats.length, cards = shuffle(deck(this.s.deckSize));
        const each = Math.max(3, Math.min(this.s.handSize, Math.floor((cards.length - n) / n)));
        this.hands = Array.from({ length: n }, () => cards.splice(0, each));
        this.stock = cards;
        this.say(`${each} cards each; ${this.stock.length} in the deck.`, now);
        this.startTrick(randomInt(n), now);
    }

    active() { return this.seats.map((_, i) => i).filter((i) => this.hands[i].length); }

    startTrick(leader, now) {
        const act = this.active();
        if (act.length <= 1 || (this.s.endAt === 'first' && this.out.length)) { this.end(now); return; }
        const n = this.seats.length;
        while (!this.hands[leader].length) leader = (leader + 1) % n;
        this.trick = []; this.lastTrick = null; this.lead = leader;
        this.order = []; for (let k = 0; k < n; k++) { const i = (leader + k) % n; if (this.hands[i].length) this.order.push(i); }
        this.pos = 0;
        this.next(leader, now);
    }

    /** what a player who cannot follow does when the deck is over: the setting, or 'any' once the table goes round in circles */
    noStock() { return this.anyNow ? 'any' : this.s.noStock; }

    canFollow(seat) { return playable(this.hands[seat], this.trick).length > 0; }
    stuck(seat) { return !this.canFollow(seat) && !this.stock.length; }

    act(seat, d, now) {
        if (seat !== this.turn) return 'It is not your turn.';
        const name = this.seats[seat].name;
        if (d.draw) {
            if (this.canFollow(seat)) return 'You have a card of that suit: play it!';
            if (!this.stock.length) return 'The deck is over.';
            const k = this.draw(seat);
            this.say(`${name} drew ${k} card${k === 1 ? '' : 's'}.`, now);
            this.next(seat, now);
            return '';
        }
        if (d.pass) {
            if (this.noStock() !== 'pass' || !this.stuck(seat)) return 'You cannot pass now.';
            this.say(`${name} passed.`, now);
            this.advance(now);
            return '';
        }
        if (d.take) {
            if (this.noStock() !== 'take' || !this.stuck(seat) || !this.trick.length) return 'You cannot take the cards now.';
            this.takeTrick(seat, now);
            return '';
        }
        const c = d.card;
        if (!isCard(c) || !this.hands[seat].includes(c)) return 'That card is not in your hand.';
        const ok = playable(this.hands[seat], this.trick);
        if (!ok.includes(c)) {
            if (!ok.length && this.stock.length) return 'You have no ' + SUIT_NAMES[suitOf(this.trick[0].card)] + ': draw from the deck.';
            if (!ok.length && this.noStock() !== 'any') return this.noStock() === 'pass' ? 'You have no card of that suit: pass.' : 'You have no card of that suit: take the cards on the table.';
            if (ok.length) return 'Follow the suit: play a ' + SUIT_NAMES[suitOf(this.trick[0].card)].replace(/s$/, '') + '.';
        }
        this.play(seat, c, now);
        return '';
    }

    /** draws one card, or (draw by itself) until a card of the suit comes; how many */
    draw(seat) {
        let k = 0;
        do { this.hands[seat].push(this.stock.shift()); k++; } while ((this.s.autoDraw || this.seats[seat].cpu) && this.stock.length && !this.canFollow(seat));
        this.drew = { seat, k, at: Date.now() };
        return k;
    }

    takeTrick(seat, now) {
        const cards = this.trick.map((t) => t.card);
        this.hands[seat].push(...cards);
        this.say(`${this.seats[seat].name} takes the ${cards.length} card${cards.length === 1 ? '' : 's'} on the table!`, now);
        // the cards could go round the table for ever: after many takes with nobody going out, any card may be played
        this.takes += 1;
        if (this.takes >= this.seats.length * 3) { this.anyNow = true; this.say(`${this.seats[seat].name} takes the cards: the table goes round in circles, so from now on a player who cannot follow plays any card.`, now); }
        this.trick = [];
        this.holdUntil = now + 1200;
        const n = this.seats.length;
        let nx = (seat + 1) % n; while (!this.hands[nx].length) nx = (nx + 1) % n;
        this.startTrick(nx, now);
        if (this.turnEndsAt) this.turnEndsAt += 1200;   // (none when that ended the game)
        if (this.cpuAt) this.cpuAt += 1200;
    }

    play(seat, c, now) {
        this.hands[seat] = this.hands[seat].filter((x) => x !== c);
        this.trick.push({ seat, card: c });
        this.played = { seat, card: c, at: now };
        const name = this.seats[seat].name;
        if (!this.hands[seat].length) { this.takes = 0; this.out.push(seat); this.say(`${name} played the ${cardText(c)} and has no cards left!`, now); }
        else this.say(`${name} played the ${cardText(c)}.`, now);
        this.advance(now);
    }

    advance(now) {
        this.pos += 1;
        if (this.pos < this.order.length) { this.next(this.order[this.pos], now); return; }
        // the trick is over: the highest card of the suit wins it
        const w = trickWinner(this.trick, this.s.aceHigh);
        this.lastTrick = { cards: [...this.trick], winner: w, at: now };
        this.say(`${this.seats[w].name} wins the trick with the ${cardText(this.trick.find((t) => t.seat === w).card)}${this.hands[w].length ? ' and starts the next one' : ''}.`, now);
        this.trick = []; this.turn = -1; this.turnEndsAt = null; this.cpuAt = 0;
        this.holdUntil = now + 1800; this.pendingLead = w;
    }

    tick(now) {
        if (this.pendingLead >= 0 && now >= this.holdUntil) {
            const w = this.pendingLead; this.pendingLead = -1; this.holdUntil = 0;
            this.startTrick(w, now);
            if (this.phase === 'playing') this.n += 1;
        }
    }

    cpuAct(seat, now) {
        if (!this.canFollow(seat) && this.stock.length) {
            const k = this.draw(seat);
            this.say(`${this.seats[seat].name} drew ${k} card${k === 1 ? '' : 's'}.`, now);
        }
        if (this.canFollow(seat)) { this.play(seat, cpuCard(this.hands[seat], this.trick, this.s.level, this.s.aceHigh), now); return; }
        // the deck is over and no card of the suit
        if (this.noStock() === 'take' && this.trick.length) { this.takeTrick(seat, now); return; }
        if (this.noStock() === 'pass') { this.say(`${this.seats[seat].name} passed.`, now); this.advance(now); return; }
        const big = [...this.hands[seat]].sort((a, b) => power(b, this.s.aceHigh) - power(a, this.s.aceHigh))[0];
        this.play(seat, big, now);
    }

    end(now) {
        const act = this.active();
        this.donkey = act.length === 1 ? act[0] : -1;
        const first = this.out[0] ?? -1;
        if (this.s.endAt === 'first' || this.donkey < 0) {
            this.finish(first >= 0 ? [first] : [], first >= 0 ? `${this.seats[first].name} has no cards left!` : 'Nobody is out.', now);
        } else this.finish(first >= 0 ? [first] : [], `${this.seats[this.donkey].name} is the donkey! 🫏`, now);
    }

    view() {
        const lt = this.lastTrick;
        return {
            trick: this.trick.map((t) => [t.seat, t.card]), stock: this.stock.length, hc: this.hands.map((h) => h.length), out: this.out, donkey: this.donkey,
            lastTrick: lt ? { cards: lt.cards.map((t) => [t.seat, t.card]), winner: lt.winner } : null,
            noStock: this.noStock(), autoDraw: this.s.autoDraw, aceHigh: this.s.aceHigh, endAt: this.s.endAt, suits: this.s.suits, cols: LOOK.cols, title: LOOK.title,
            holdUntil: this.holdUntil,
        };
    }

    // ---- the drawing
    render(out, w, h, now) {
        const set = painter(out, w, h);
        const feltCol = this.s.feltColour || LOOK.felt, back = hexRgb(LOOK.back), colours = SUIT_COLOURS[this.s.suits] ?? SUIT_COLOURS.two;
        if (this.phase === 'waiting') { lobby(set, w, h, now, { joined: this.seats.length, want: this.want, back, feltCol }); return; }
        if (this.phase === 'finished') { this.drawEnd(set, w, h, now, feltCol); return; }
        if (this.phase !== 'playing') return;
        felt(set, w, h, feltCol);
        const n = this.seats.length, sh = stripH(h);
        const outIdx = this.seats.map((_, i) => this.out.includes(i));
        seatStrip(set, w, 0, sh, this.seats, { turn: this.turn, cols: LOOK.cols, now, out: outIdx,
            labels: this.seats.map((p, i) => (outIdx[i] ? 'OUT' : [p.name + ' ' + this.hands[i].length, p.name.slice(0, 1) + ' ' + this.hands[i].length, String(this.hands[i].length)])) });
        const top = sh + 1, ah = h - top;
        // the cards of this trick (or the last one, a moment, its winner framed)
        const showLast = !this.trick.length && this.lastTrick;
        const cards = showLast ? this.lastTrick.cards : this.trick;
        const deckW = w >= 40 && this.stock.length ? Math.max(4, Math.floor(Math.min(ah * 0.45, w * 0.12) * 5 / 7)) : 0;
        const L = layoutCards(Math.max(1, cards.length), w - deckW - (deckW ? 3 : 0) - 2, ah - 2, { gap: Math.max(1, Math.floor(ah / 30)), maxRows: ah >= 12 ? 2 : 1, x0: (deckW ? deckW + 3 : 0) + 1, y0: top + 1, minCh: 5 });
        const blink = Math.floor(now / 180) % 2;
        cards.forEach((t, i) => {
            const p = L.pos[i], win = showLast && t.seat === this.lastTrick.winner;
            const fresh = this.played && this.played.card === t.card && now - this.played.at < 500;
            drawCard(set, p.x, p.y - (fresh ? Math.round((1 - (now - this.played.at) / 500) * 4) : 0), L.cw, L.ch, t.card,
                { colours, ring: win ? (blink ? [255, 255, 255] : hexRgb(LOOK.win)) : hexRgb(LOOK.cols[t.seat % LOOK.cols.length]), k: showLast && !win ? 0.6 : 1 });
        });
        if (!cards.length && this.turn >= 0) {   // a new trick: whose lead, in their colour
            const word = w >= 36 ? 'LEAD' : '?', sc = fitTiny(word, w - deckW - 4, Math.floor(ah / 3));
            if (sc) tinyCentre(set, word, (deckW ? deckW + 3 : 0) + (w - deckW - (deckW ? 3 : 0)) / 2, top + ah / 2, hexRgb(LOOK.cols[this.turn % LOOK.cols.length]), sc, 0.6 + 0.4 * Math.sin(now / 150));
        }
        if (deckW) {
            const dch = Math.round(deckW * 7 / 5), dy = top + Math.floor((ah - dch) / 2);
            const drawing = this.drew && now - this.drew.at < 700;
            drawCard(set, 1, dy - (drawing ? 2 : 0), deckW, dch, 0, { down: true, back, ring: drawing ? hexRgb(LOOK.cols[this.drew.seat % LOOK.cols.length]) : null });
            if (deckW >= 7) tinyCentre(set, String(this.stock.length), 1 + deckW / 2, dy + dch / 2, [255, 255, 255]);
        } else if (!this.stock.length && h >= 24 && this.drew && now - this.drew.at < 1500) banner(set, w, h, 'NO DECK', LOOK.win, now);
    }

    /** the end: the winner's party, then the donkey with its ears */
    drawEnd(set, w, h, now, feltCol) {
        if (!this.winners.length) { felt(set, w, h, feltCol); return; }
        const half = this.finishedAt + (this.s.partySecs * 1000) / 2;
        if (now < half || this.donkey < 0) {
            party(set, w, h, now, { names: this.winnerNames(), word: 'WINS!', cols: [LOOK.win, LOOK.cols[this.winners[0] % LOOK.cols.length]] });
            return;
        }
        felt(set, w, h, feltCol);
        const name = this.seats[this.donkey]?.name ?? '';
        const sp = Math.max(1, Math.floor(Math.min(h * 0.8, w * 0.4, h - 12) / 12)), dw = 12 * sp;
        const wide = w >= h * 1.6 && w >= 40;
        const dx = wide ? 2 : Math.floor((w - dw) / 2), dy = wide ? Math.floor((h - dw) / 2) : 1;
        const bob = Math.round(Math.sin(now / 200) * sp);
        DONKEY.forEach((row, y) => [...row].forEach((ch, x) => {
            if (ch === '.') return;
            const c = ch === 'o' ? [20, 20, 20] : ch === 'n' ? [70, 50, 50] : [160, 150, 165];
            for (let a = 0; a < sp; a++) for (let b = 0; b < sp; b++) set(dx + x * sp + b, dy + y * sp + a + bob, c);
        }));
        const tx = wide ? dx + dw + 2 : 0, tw = wide ? w - tx : w, ty = wide ? 0 : dy + dw + 1, th = wide ? h : h - ty;
        const word = 'DONKEY!', nm = upper(name);
        const s1 = fitTiny(word, tw - 2, Math.floor(th / 2)), s2 = fitTiny(nm, tw - 2, Math.floor(th / 2));
        if (s1 && th >= 5) {
            const both = s2 && th >= 5 * s1 + 5 * s2 + 2;
            const y0 = ty + Math.floor((th - (both ? 5 * s1 + 5 * s2 + 2 : 5 * s1)) / 2);
            tinyCentre(set, word, tx + tw / 2, y0 + 2.5 * s1, Math.floor(now / 250) % 2 ? hexRgb(LOOK.cols[this.donkey % LOOK.cols.length]) : [255, 255, 255], s1);
            if (both) tinyCentre(set, nm, tx + tw / 2, y0 + 5 * s1 + 2 + 2.5 * s2, [255, 255, 255], s2);
        }
    }
}
