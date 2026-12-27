// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Hearts (Copas), on the same engine as the sueca and the briscola (cards.mjs, table.mjs): 4 players each for themselves,
 * 52 cards, 13 each. Before each hand 3 cards are passed (left, right, across, then a hand without passing). The 2 of
 * clubs leads the first trick; everyone follows suit if they can; no hearts or queen of spades on the first trick, and
 * hearts are not led until one has been played. Each heart taken is 1 point, the queen of spades 13; whoever takes all
 * 26 shoots the moon (0 for them, 26 for everyone else). When someone reaches the limit, the lowest score wins.
 */

import { cleanEnd } from './ending.mjs';
import { num, hex } from './player.mjs';
import { Table } from './table.mjs';
import { LEVELS } from './cards.mjs';
import { THEME } from './theme.mjs';

export const minSize = { w: 16, h: 16 };
export const LOOK = {
    title: THEME.title ?? 'Hearts',
    cols: THEME.cols ?? ['ff3b3b', '2bb7ff', 'ffd23f', '39d353'],   // the four players
    win: THEME.win ?? 'ffd23f',
    felt: THEME.felt ?? '0b3d1c',
    back: THEME.back ?? 'b01c2e',
};
const DEFAULTS = { target: '', level: 'normal', limit: 50, passing: true, moon: true, turnSecs: 40, waitSecs: 60, partySecs: 10, four: true, felt: '', cardBack: '' };

function cleanGame(raw) {
    const s = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim();
    if (LEVELS.includes(raw.level)) s.level = raw.level;   // how well the computer plays: easy, normal (the default), hard
    for (const [k, lo, hi] of [['limit', 20, 200], ['turnSecs', 10, 120], ['waitSecs', 10, 300], ['partySecs', 3, 30]]) s[k] = num(raw[k], lo, hi, s[k]);
    for (const k of ['passing', 'moon', 'four']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    for (const k of ['felt', 'cardBack']) s[k] = hex(raw[k], '');
    return s;
}

export const END_TEXTS = { endWinText: '{winner} wins at hearts! {score}', endLoseText: 'The computer wins at hearts!' };
export function cleanSettings(raw) { return cleanEnd(raw, cleanGame(raw), END_TEXTS); }

export class Game extends Table {
    constructor(s) { super(s, 'hearts', LOOK); }
}
