// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * A 90-ball bingo card, the same on the phone and in the app: 3 rows of 9 columns, 5 numbers in each row (15 in all),
 * column 1 holds 1-9, column 2 10-19 … column 9 80-90, each column 1 to 3 numbers, top to bottom in order. The card
 * comes from the game's seed and the phone's id, so the app can work out every player's card to check a line or a bingo.
 * bingoCard(seed, id, format) -> rows of numbers (0: an empty cell on 90 balls, -1: the free centre on 75 balls)
 */

function seedHash(str) {        // FNV-1a, 32 bits
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h >>> 0;
}

function rng(seed) {            // mulberry32
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** the formats: 90 balls (3 x 9, 15 numbers, 5 in each row), 75 balls (5 x 5 B-I-N-G-O, the centre free), a quick game of
 * 30 balls (3 x 3), or a custom one (balls, rows, columns: each column takes its share of the numbers) */
export function bingoFormat(kind, balls, rows, cols) {
    if (kind === 'b75') return { kind, balls: 75, rows: 5, cols: 5, free: true };
    if (kind === 'b30') return { kind, balls: 30, rows: 3, cols: 3 };
    if (kind === 'custom') {
        const c = Math.max(2, Math.min(9, cols | 0 || 4)), r = Math.max(2, Math.min(5, rows | 0 || 4));
        return { kind, balls: Math.max(c * r, Math.min(99, balls | 0 || 50)), rows: r, cols: c };
    }
    return { kind: 'b90', balls: 90, rows: 3, cols: 9 };
}

/** the numbers column c may hold, from lo to hi (90 balls: 1-9, 10-19 … 80-90; the others: equal shares of 1..balls) */
export function columnRange(f, c) {
    if (f.kind === 'b90') return [c === 0 ? 1 : c * 10, c === 8 ? 90 : c * 10 + 9];
    const size = f.balls / f.cols;
    return [Math.floor(c * size) + 1, Math.floor((c + 1) * size)];
}

/** the column of a number (its colour on the lights and the phones) */
export function columnOf(f, n) {
    for (let c = 0; c < f.cols; c++) { const [lo, hi] = columnRange(f, c); if (n >= lo && n <= hi) return c; }
    return 0;
}

export function bingoCard(seed, id, f = bingoFormat('b90')) {
    const r = rng(seedHash(String(seed) + '|' + String(id) + '|' + f.kind + f.balls + 'x' + f.rows + 'x' + f.cols));
    const pick = (n) => Math.floor(r() * n);
    // the same on every phone and in the app: a shuffle that takes the random numbers in a fixed order, then a sort with
    // no ties (a sort with a random comparer gives other results in Safari, Chrome and Node)
    const shuffled = (list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = pick(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const byThen = (list, key) => list.map((v, i) => [v, i]).sort((x, y) => key(x[0]) - key(y[0]) || x[1] - y[1]).map((x) => x[0]);
    const fill = (c, k) => {              // k different numbers of column c, smallest first
        const [lo, hi] = columnRange(f, c), pool = [];
        for (let n = lo; n <= hi; n++) pool.push(n);
        const chosen = [];
        for (let i = 0; i < k && pool.length; i++) chosen.push(pool.splice(pick(pool.length), 1)[0]);
        return chosen.sort((a, b) => a - b);
    };
    if (f.kind !== 'b90') {               // every cell has a number (the free centre of 75 balls is -1)
        const grid = Array.from({ length: f.rows }, () => new Array(f.cols).fill(0));
        for (let c = 0; c < f.cols; c++) { const v = fill(c, f.rows); for (let x = 0; x < f.rows; x++) grid[x][c] = v[x]; }
        if (f.free) grid[2][2] = -1;
        return grid;
    }
    for (let attempt = 0; attempt < 200; attempt++) {
        // how many numbers in each column: 1 each, then 6 more where there is room (at most 3)
        const count = new Array(9).fill(1);
        let extra = 6;
        while (extra > 0) { const c = pick(9); if (count[c] < 3) { count[c]++; extra--; } }
        // which rows: the fullest columns first, each into the rows with the fewest numbers so far
        const grid = [new Array(9).fill(0), new Array(9).fill(0), new Array(9).fill(0)];
        const inRow = [0, 0, 0];
        const order = byThen(shuffled([...Array(9).keys()]), (c) => -count[c]);
        let ok = true;
        for (const c of order) {
            const rows = byThen(shuffled([0, 1, 2].filter((x) => inRow[x] < 5)), (x) => inRow[x]).slice(0, count[c]);
            if (rows.length < count[c]) { ok = false; break; }
            for (const x of rows) { grid[x][c] = -1; inRow[x]++; }
        }
        if (!ok || inRow.some((n) => n !== 5)) continue;
        // the numbers of each column, smallest at the top
        for (let c = 0; c < 9; c++) {
            const chosen = fill(c, count[c]);
            let k = 0;
            for (let x = 0; x < 3; x++) if (grid[x][c] === -1) grid[x][c] = chosen[k++];
        }
        return grid;
    }
    return null;
}

/** what the card has with these numbers drawn: { lines: lines complete, full: every number }. A line is a row; on
 * 75 balls also a column or a diagonal (the free centre counts as drawn) */
export function cardScore(card, drawnSet, f = bingoFormat('b90')) {
    if (!card) return { lines: 0, full: false };
    const ok = (n) => !n || n === -1 || drawnSet.has(n);
    let lines = 0;
    for (const row of card) if (row.every(ok)) lines++;
    if (f.kind === 'b75') {
        for (let c = 0; c < 5; c++) if (card.every((row) => ok(row[c]))) lines++;
        if ([0, 1, 2, 3, 4].every((i) => ok(card[i][i]))) lines++;
        if ([0, 1, 2, 3, 4].every((i) => ok(card[i][4 - i]))) lines++;
    }
    return { lines, full: card.every((row) => row.every(ok)) };
}
