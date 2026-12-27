// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Briscola (the Portuguese Bisca), on the same engine as the sueca (cards.mjs, table.mjs): 2 players, or 4 in two pairs
 * (partners opposite), the deck of 40 cards. 3 cards in the hand (9 in 9-card Briscola); after each trick everyone draws
 * one from the stock, the winner first. The next card, turned up under the stock, is the trump and is drawn last. While
 * the stock lasts any card may be played; once it is empty, everyone must follow suit. The same points as the sueca:
 * A 11, 7 10, K 4, J 3, Q 2 (120); more than 60 wins the hand (one game), 91 or more two, all 120 four.
 */

import { cleanEnd } from './ending.mjs';
import { num, hex } from './player.mjs';
import { Table } from './table.mjs';
import { LEVELS } from './cards.mjs';
import { THEME } from './theme.mjs';

export const minSize = { w: 16, h: 16 };
export const LOOK = {
    title: THEME.title ?? 'Briscola',
    cols: THEME.cols ?? ['ff3b3b', '2bb7ff', 'ffd23f', '39d353'],
    win: THEME.win ?? 'ffd23f',
    felt: THEME.felt ?? '0b3d1c',
    back: THEME.back ?? 'b01c2e',
};
const DEFAULTS = { target: '', level: 'normal', variant: 'b3', players: 'both', wins: 4, turnSecs: 40, waitSecs: 60, partySecs: 10, four: true, felt: '', cardBack: '' };

function cleanGame(raw) {
    const s = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim();
    if (LEVELS.includes(raw.level)) s.level = raw.level;   // how well the computer plays: easy, normal (the default), hard
    if (raw.variant === 'b3' || raw.variant === 'b9') s.variant = raw.variant;
    if (['both', '2', '4'].includes(raw.players)) s.players = raw.players;
    for (const [k, lo, hi] of [['wins', 1, 10], ['turnSecs', 10, 120], ['waitSecs', 10, 300], ['partySecs', 3, 30]]) s[k] = num(raw[k], lo, hi, s[k]);
    if (typeof raw.four === 'boolean') s.four = raw.four;
    for (const k of ['felt', 'cardBack']) s[k] = hex(raw[k], '');
    return s;
}

export const END_TEXTS = { endWinText: '{winner} win the briscola! {score}', endLoseText: 'The computer wins the briscola!' };
export function cleanSettings(raw) { return cleanEnd(raw, cleanGame(raw), END_TEXTS); }

export class Game extends Table {
    constructor(s) { super(s, 'briscola', LOOK); }
    allowPlayers(p) { return this.s.players === 'both' || +this.s.players === p; }
    handSizeFor() { return this.s.variant === 'b9' ? 9 : 3; }
}
