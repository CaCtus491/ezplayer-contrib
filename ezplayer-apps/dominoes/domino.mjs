// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * The tiles of a double-six set and the line of play, shared by the app and the phone page (the build step: a line
 * "//@include domino.mjs" in _src/page.js), so nothing here is imported and nothing talks to the player.
 *
 * A tile is a 2-character string of its two numbers, the smaller first: "00" (double blank) … "36" … "66" (double six).
 * The line of play is a list of tiles as they lie, read from its left end to its right end: each one turned so that its
 * second number touches the next one's first ("63", "35", "52"); its ends are the first number of the first tile and
 * the second number of the last one.
 */

export const TOP = 6;

/** the 28 tiles of a double-six set, in order */
export function makeSet() {
    const out = [];
    for (let a = 0; a <= TOP; a++) for (let b = a; b <= TOP; b++) out.push('' + a + b);
    return out;
}
export const isTile = (t) => typeof t === 'string' && /^[0-6][0-6]$/.test(t) && t[0] <= t[1];
export const pips = (t) => +t[0] + +t[1];
export const isDouble = (t) => t[0] === t[1];
export const handPips = (h) => h.reduce((s, t) => s + pips(t), 0);
/** the line's two open numbers, [left, right] (null when nothing is laid yet) */
export const endsOf = (line) => (line.length ? [+line[0][0], +line[line.length - 1][1]] : null);
/** the ends where tile t may go: a list of 'L' and 'R' (only 'R' on an empty line: the first tile) */
export function placesFor(t, ends) {
    if (!ends) return ['R'];
    const out = [];
    if (+t[0] === ends[0] || +t[1] === ends[0]) out.push('L');
    if (+t[0] === ends[1] || +t[1] === ends[1]) out.push('R');
    return out;
}
/** tile t laid at end side ('L' or 'R') of the line: the new line (the line itself is not changed) */
export function lay(line, t, side) {
    const ends = endsOf(line);
    if (!ends) return [t];
    if (side === 'L') return [+t[1] === ends[0] ? t : t[1] + t[0], ...line];
    return [...line, +t[0] === ends[1] ? t : t[1] + t[0]];
}
/** a hand sorted: by its first number, then its second */
export const sortTiles = (h) => h.slice().sort((a, b) => +a[0] - +b[0] || +a[1] - +b[1]);

// ---- hands only their own phone reads ----
// The app's status is public (every phone gets it), so each hand is sealed with a secret that only its phone and the
// app know (the phone makes it and sends it when it sits down). A light lock for a family game, not banking cryptography.
function hash32(s) {             // FNV-1a, 32 bits
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i) & 0xff; h = Math.imul(h, 0x01000193) >>> 0; }
    return h >>> 0;
}
function keyStream(secret, salt, n) {
    let x = hash32(String(secret) + '|' + String(salt)) || 0x9e3779b9;
    const out = new Array(n);
    for (let i = 0; i < n; i++) { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; out[i] = x & 0xff; }
    return out;
}
/** tiles -> a hex string only someone with the secret reads; salt: anything that changes with each hand */
export function sealTiles(tiles, secret, salt = '') {
    const s = tiles.join('');
    const k = keyStream(secret, salt, s.length);
    let o = '';
    for (let i = 0; i < s.length; i++) o += ((s.charCodeAt(i) & 0x7f) ^ k[i]).toString(16).padStart(2, '0');
    return o;
}
/** the tiles back from sealTiles' string ([] when it does not fit) */
export function openTiles(hex, secret, salt = '') {
    if (typeof hex !== 'string' || hex.length % 4) return [];
    const k = keyStream(secret, salt, hex.length / 2);
    let s = '';
    for (let i = 0; i < hex.length / 2; i++) s += String.fromCharCode((parseInt(hex.substr(i * 2, 2), 16) ^ k[i]) & 0x7f);
    const out = s.match(/../g) ?? [];
    return out.every(isTile) ? out : [];
}
