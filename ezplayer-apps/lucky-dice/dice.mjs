// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * The rules of Lucky Dice and the computer that plays them, with nothing about the player or the lights.
 *
 * Five dice, up to three rolls a turn (keep any dice between rolls), then the turn's dice are written in one free box of
 * the player's score sheet; thirteen boxes, so thirteen turns each. The boxes:
 *   c1..c6  Ones to Sixes: the dice showing that number, added up
 *   three   Three alike: at least three dice the same: all five dice added up
 *   four    Four alike: at least four the same: all five added up
 *   house   Full house: three of one number and two of another: 25
 *   small   Small run: four numbers in a row (1-2-3-4, 2-3-4-5 or 3-4-5-6): 30
 *   big     Big run: five in a row (1-2-3-4-5 or 2-3-4-5-6): 40
 *   five    Lucky five: all five dice the same: 50
 *   any     Any: all five added up
 * Bonuses: 35 when Ones to Sixes add up to 63 or more (three of each number, on average), and 100 for every further
 * five alike once Lucky five holds its 50 (whatever box it goes in).
 *
 * The computer: easy keeps the number it has most of and writes the best score it sees; normal also goes for runs and
 * full houses, keeps an eye on the upper bonus and keeps the boxes that are hard to fill; hard looks at every way to
 * keep dice and every roll that can follow (all 252 sets of five dice, exactly) and picks what gives the best expected
 * value, each box being worth its score less what it is expected to bring later (and the upper bonus counted in).
 */

export const CATS = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'three', 'four', 'house', 'small', 'big', 'five', 'any'];
export const UPPER = CATS.slice(0, 6);
export const CAT_NAMES = {
    c1: 'Ones', c2: 'Twos', c3: 'Threes', c4: 'Fours', c5: 'Fives', c6: 'Sixes', three: 'Three alike', four: 'Four alike',
    house: 'Full house', small: 'Small run', big: 'Big run', five: 'Lucky five', any: 'Any',
};
export const BONUS_AT = 63, BONUS = 35, FIVE_BONUS = 100;

const counts = (d) => { const c = [0, 0, 0, 0, 0, 0, 0]; for (const x of d) c[x]++; return c; };
const sum = (d) => d.reduce((a, b) => a + b, 0);
function runLen(c) { let best = 0, n = 0; for (let v = 1; v <= 6; v++) { n = c[v] ? n + 1 : 0; if (n > best) best = n; } return best; }

/** the score of dice d (five numbers 1-6) in box cat (the bonuses not counted) */
export function score(cat, d) {
    const c = counts(d), most = Math.max(...c);
    switch (cat) {
        case 'three': return most >= 3 ? sum(d) : 0;
        case 'four': return most >= 4 ? sum(d) : 0;
        case 'house': return c.includes(3) && c.includes(2) ? 25 : 0;
        case 'small': return runLen(c) >= 4 ? 30 : 0;
        case 'big': return runLen(c) >= 5 ? 40 : 0;
        case 'five': return most === 5 ? 50 : 0;
        case 'any': return sum(d);
        default: { const f = UPPER.indexOf(cat) + 1; return f > 0 ? c[f] * f : 0; }
    }
}
export const fiveAlike = (d) => d.length === 5 && d.every((x) => x === d[0]);

/** a new empty score sheet */
export const newSheet = () => Object.fromEntries(CATS.map((c) => [c, null]));
export const free = (sheet) => CATS.filter((c) => sheet[c] === null);
export const upperSum = (sheet) => UPPER.reduce((a, c) => a + (sheet[c] ?? 0), 0);
export const upperBonus = (sheet) => (upperSum(sheet) >= BONUS_AT ? BONUS : 0);
/** the sheet's total: every box, the upper bonus, the extra five alike bonuses (extra: how many) */
export const total = (sheet, extra = 0) => CATS.reduce((a, c) => a + (sheet[c] ?? 0), 0) + upperBonus(sheet) + extra * FIVE_BONUS;
/** the extra bonus dice d would earn on this sheet (another five alike after a Lucky five of 50) */
export const extraFor = (sheet, d) => (sheet.five === 50 && fiveAlike(d) ? FIVE_BONUS : 0);
/** what each free box would score with dice d (the five alike bonus not in it) */
export function options(sheet, d) { const o = {}; for (const c of free(sheet)) o[c] = score(c, d); return o; }

// ------------------------------------------------------------------------- every set of five dice, exactly ----
// The 252 sets of five dice (sorted), the 462 sets of 0 to 5 dice that may be kept, and for each kept set the sets of
// five it can become after the others are rolled again, with their chances.
const key = (a) => a.join('');
function multisets(k, from = 1, pre = [], out = []) {
    if (pre.length === k) { out.push(pre.slice()); return out; }
    for (let v = from; v <= 6; v++) { pre.push(v); multisets(k, v, pre, out); pre.pop(); }
    return out;
}
const FACT = [1, 1, 2, 6, 24, 120];
let T = null;
function tables() {
    if (T) return T;
    const fives = multisets(5), idx = new Map(fives.map((d, i) => [key(d), i]));
    const keeps = [], keepIdx = new Map();
    for (let k = 0; k <= 5; k++) for (const m of multisets(k)) { keepIdx.set(key(m), keeps.length); keeps.push(m); }
    // the chance of each set of r dice rolled (sorted): r! / (n1! n2! ...) / 6^r
    const rolls = [];
    for (let r = 0; r <= 5; r++) rolls.push(multisets(r).map((m) => { const c = counts(m); return [m, FACT[r] / c.reduce((a, n) => a * FACT[n], 1) / 6 ** r]; }));
    const after = keeps.map((h) => rolls[5 - h.length].map(([m, p]) => [idx.get(key([...h, ...m].sort())), p]));
    // for each set of five, the distinct sets it can keep (kept dice as a sorted list)
    const holds = fives.map((d) => { const s = new Set(); for (let mask = 0; mask < 32; mask++) s.add(keepIdx.get(key(d.filter((_, j) => mask & (1 << j))))); return [...s]; });
    T = { fives, idx, keeps, keepIdx, after, holds };
    return T;
}
export const fiveIndex = (d) => tables().idx.get(key(d.slice().sort()));

/** the best value of each set of five with r rolls left, the end value of each set being U[i]; returns [V0, V1, ...] */
function values(U, r) {
    const t = tables(), out = [Float64Array.from(U)];
    for (let k = 1; k <= r; k++) {
        const prev = out[k - 1], ev = new Float64Array(t.keeps.length);
        for (let h = 0; h < t.keeps.length; h++) { let e = 0; for (const [i, p] of t.after[h]) e += p * prev[i]; ev[h] = e; }
        const v = new Float64Array(t.fives.length);
        for (let i = 0; i < t.fives.length; i++) { let b = -Infinity; for (const h of t.holds[i]) if (ev[h] > b) b = ev[h]; v[i] = b; }
        out.push(v);
    }
    return out;
}

/** what each box is expected to bring when a whole turn is played for it alone (worked out once) */
let EXPECT = null;
export function expected() {
    if (EXPECT) return EXPECT;
    const t = tables();
    EXPECT = {};
    for (const c of CATS) EXPECT[c] = values(t.fives.map((d) => score(c, d)), 2)[2].reduce((a, v, i) => a + v * startChance(i), 0);
    return EXPECT;
}
let START = null;
function startChance(i) {
    if (!START) { const t = tables(); START = new Float64Array(t.fives.length); for (const [j, p] of t.after[0]) START[j] += p; }   // the first roll of all five
    return START[i];
}

// --------------------------------------------------------------------------------------------- the computer ----
/**
 * How much writing dice d in box c is worth to this sheet, for the computer: the score, the bonuses it brings or helps
 * towards, less (k times) what the box is expected to bring later.
 */
function worth(sheet, c, d, k = 1) {
    const E = expected(), sc = score(c, d) + extraFor(sheet, d);
    let adj = 0;
    const f = UPPER.indexOf(c) + 1;
    if (f > 0) {
        const need = BONUS_AT - upperSum(sheet);
        const reach = UPPER.filter((u) => sheet[u] === null).reduce((a, u) => a + 5 * (UPPER.indexOf(u) + 1), 0);
        if (need > 0 && reach >= need) adj = sc >= need ? BONUS * 0.9 : (sc - 3 * f) * 0.6;   // the bonus made now, or nearer (or further)
    }
    return sc + adj - k * E[c];
}
/** the box the computer writes dice d in: level easy, normal or hard ("safe": the hard choice, used when time runs out) */
export function pickBox(sheet, d, level = 'hard', rnd = Math.random) {
    const open = free(sheet);
    if (!open.length) return null;
    if (level === 'easy') {   // the best score it sees (a little at random between the two best)
        const by = open.map((c) => [c, score(c, d) + rnd() * 3]).sort((a, b) => b[1] - a[1]);
        return by.length > 1 && rnd() < 0.2 ? by[1][0] : by[0][0];
    }
    const k = level === 'normal' ? 0.6 : 1;
    let best = open[0], bv = -Infinity;
    for (const c of open) { const v = worth(sheet, c, d, k) + (level === 'normal' ? rnd() * 2 : 0); if (v > bv) { bv = v; best = c; } }
    return best;
}

/** which dice the computer keeps before rolling again (rollsLeft 1 or 2): an array of 5 booleans; all true = it stops */
export function pickHold(sheet, d, rollsLeft, level = 'hard', rnd = Math.random) {
    if (level === 'hard') return hardHold(sheet, d, rollsLeft);
    const c = counts(d), open = new Set(free(sheet));
    const keepAll = () => d.map(() => true);
    const run = runLen(c);
    if (level === 'normal') {
        if (run >= 5 && open.has('big')) return keepAll();
        if (c.includes(3) && c.includes(2) && open.has('house')) return keepAll();
        if (Math.max(...c) === 5 && (open.has('five') || sheet.five === 50)) return keepAll();
        if (run >= 4 && (open.has('big') || open.has('small'))) {   // keep the run, roll the rest for the big one
            if (!open.has('big')) return keepAll();
            return keepRun(d, c, 4);
        }
        if (run >= 3 && Math.max(...c) < 3 && (open.has('small') || open.has('big'))) return keepRun(d, c, 3);
    } else if (rnd() < 0.15) return keepAll();   // easy: sometimes happy with what it has
    // the number it has most of (the higher on a tie, one whose upper box is free first)
    let v = 6, bn = -1;
    for (let x = 6; x >= 1; x--) { const n = c[x] + (open.has('c' + x) ? 0.5 : 0); if (n > bn) { bn = n; v = x; } }
    if (c[v] === 1 && level === 'normal') { const m = Math.max(...d); return d.map((x) => x === m && x >= 5); }   // nothing alike: keep a 5 or 6 only
    return d.map((x) => x === v);
}
function keepRun(d, c, len) {
    // the highest run of len numbers present, one die of each
    for (let s = 7 - len; s >= 1; s--) {
        let ok = true;
        for (let v = s; v < s + len; v++) if (!c[v]) ok = false;
        if (!ok) continue;
        const want = new Set(); for (let v = s; v < s + len; v++) want.add(v);
        return d.map((x) => (want.has(x) ? (want.delete(x), true) : false));
    }
    return d.map(() => false);
}
const HOLD_CACHE = { sheet: '', V: null };
function hardHold(sheet, d, rollsLeft) {
    const t = tables(), r = Math.max(1, Math.min(2, rollsLeft));
    const sk = JSON.stringify(sheet);
    if (HOLD_CACHE.sheet !== sk) {
        const open = free(sheet);
        const U = t.fives.map((f) => Math.max(...open.map((c) => worth(sheet, c, f))));
        HOLD_CACHE.sheet = sk; HOLD_CACHE.V = values(U, 2);
    }
    const prev = HOLD_CACHE.V[r - 1];
    let best = 31, bv = -Infinity;
    for (let mask = 31; mask >= 0; mask--) {   // all kept first: stopping wins a tie
        const kept = d.filter((_, j) => mask & (1 << j)).sort();
        let e = 0;
        for (const [i, p] of afterOf(kept)) e += p * prev[i];
        if (e > bv + 1e-9) { bv = e; best = mask; }
    }
    return d.map((_, j) => !!(best & (1 << j)));
}
const afterOf = (kept) => { const t = tables(); return t.after[t.keepIdx.get(key(kept))]; };
