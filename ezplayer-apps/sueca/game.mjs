// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Sueca, the Portuguese card game: 4 players in two pairs (partners sit opposite), the deck of 40 cards, 10 cards each.
 * The trump is the dealer's last card, shown to everyone until it is played. Everyone must follow suit; the highest
 * trump takes the trick, or the highest card of the suit led (A, 7, K, J, Q, 6 … 2). Points: A 11, 7 10, K 4, J 3, Q 2,
 * 120 in all. More than 60 wins the hand (one game), 91 or more two games, all 120 four; 60 each is a draw. The pair
 * that first wins the games set wins. The table, the computer and the drawing are in table.mjs (the same in every card
 * app), the rules in cards.mjs.
 */

import { cleanEnd } from './ending.mjs';
import { num, hex } from './player.mjs';
import { Table } from './table.mjs';
import { LEVELS } from './cards.mjs';
import { THEME } from './theme.mjs';

export const minSize = { w: 16, h: 16 };
export const LOOK = {
    title: THEME.title ?? 'Sueca',
    cols: THEME.cols ?? ['ff3b3b', '2bb7ff', 'ffd23f', '39d353'],   // the two pairs (hearts: the four players)
    win: THEME.win ?? 'ffd23f',
    felt: THEME.felt ?? '0b3d1c',
    back: THEME.back ?? 'b01c2e',
};
const DEFAULTS = { target: '', level: 'normal', wins: 4, turnSecs: 40, waitSecs: 60, partySecs: 10, four: true, felt: '', cardBack: '' };

function cleanGame(raw) {
    const s = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim();
    if (LEVELS.includes(raw.level)) s.level = raw.level;   // how well the computer plays: easy, normal (the default), hard
    for (const [k, lo, hi] of [['wins', 1, 10], ['turnSecs', 10, 120], ['waitSecs', 10, 300], ['partySecs', 3, 30]]) s[k] = num(raw[k], lo, hi, s[k]);
    if (typeof raw.four === 'boolean') s.four = raw.four;
    for (const k of ['felt', 'cardBack']) s[k] = hex(raw[k], '');
    return s;
}

export const END_TEXTS = { endWinText: '{winner} win the sueca! {score}', endLoseText: 'The computer wins the sueca!' };
export function cleanSettings(raw) { return cleanEnd(raw, cleanGame(raw), END_TEXTS); }

export class Game extends Table {
    constructor(s) { super(s, 'sueca', LOOK); }
}
