// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Sea Battle: the fleets and how ships sit on an n x n sea, shared by the app (game.mjs) and the phones' page (page.js
 * includes this file), so both check a fleet by the same rules. No imports here: the page takes the file as it is.
 * A fleet is a list of [row, col, vertical 0/1], one per ship, in the order of the fleet's lengths.
 * Only theme.mjs is imported (the page includes it before this file): a theme pack names the ships its own way.
 */

import { THEME } from './theme.mjs';

export const FLEETS = { classic: [5, 4, 3, 3, 2], small: [4, 3, 2, 2] };
export const SHIP_NAMES = THEME.ships ?? {
    classic: ['Sleigh carrier', 'Reindeer cruiser', 'Gingerbread destroyer', 'Snowman submarine', 'Elf patrol boat'],
    small: ['Reindeer cruiser', 'Gingerbread destroyer', 'Elf patrol boat', 'Elf skiff'],
};

/** the cells (row * n + col) a ship of len covers from (r, c), or null when it leaves the sea */
export function shipCells(n, len, r, c, v) {
    const out = [];
    for (let k = 0; k < len; k++) {
        const rr = v ? r + k : r, cc = v ? c : c + k;
        if (rr < 0 || cc < 0 || rr >= n || cc >= n) return null;
        out.push(rr * n + cc);
    }
    return out;
}

/** can a ship's cells go on this sea (owner: the ship number of each cell, -1 for water)? */
export function fits(n, owner, cells, touch) {
    if (!cells) return false;
    for (const i of cells) {
        if (owner[i] >= 0) return false;
        if (touch) continue;
        const r = Math.floor(i / n), c = i % n;
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
            const rr = r + dr, cc = c + dc;
            if (rr >= 0 && cc >= 0 && rr < n && cc < n && owner[rr * n + cc] >= 0) return false;
        }
    }
    return true;
}

/** a fleet sent by a phone, checked: the cells of each ship, or null when it breaks the rules (never throws) */
export function checkFleet(n, lens, fleet, touch) {
    if (!Array.isArray(fleet) || fleet.length !== lens.length) return null;
    const owner = new Array(n * n).fill(-1), ships = [];
    for (let s = 0; s < lens.length; s++) {
        const f = fleet[s];
        if (!Array.isArray(f) || f.length !== 3) return null;
        const [r, c, v] = f;
        if (!Number.isInteger(r) || !Number.isInteger(c) || (v !== 0 && v !== 1)) return null;
        const cells = shipCells(n, lens[s], r, c, v);
        if (!fits(n, owner, cells, touch)) return null;
        for (const i of cells) owner[i] = s;
        ships.push(cells);
    }
    return ships;
}

/** a fleet placed at random by the rules */
export function randomFleet(n, lens, touch) {
    for (let tries = 0; tries < 500; tries++) {
        const owner = new Array(n * n).fill(-1), fleet = [];
        let ok = true;
        for (let s = 0; s < lens.length && ok; s++) {
            ok = false;
            for (let k = 0; k < 300; k++) {
                const v = Math.random() < 0.5 ? 1 : 0;
                const r = Math.floor(Math.random() * (v ? n - lens[s] + 1 : n)), c = Math.floor(Math.random() * (v ? n : n - lens[s] + 1));
                const cells = shipCells(n, lens[s], r, c, v);
                if (fits(n, owner, cells, touch)) { for (const i of cells) owner[i] = s; fleet.push([r, c, v]); ok = true; break; }
            }
        }
        if (ok) return fleet;
    }
    // never reached with the fleets above; the ships in rows, touching or not
    return lens.map((_, s) => [s * (touch ? 1 : 2) % n, 0, 0]);
}
