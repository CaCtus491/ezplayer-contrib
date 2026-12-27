// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Playing cards, the part the app and the phones share (the phone page includes this file): a card is one small number,
 * suit * 16 + rank, with suit 0 ♠ spades, 1 ♥ hearts, 2 ♦ diamonds (the coins of Scopa), 3 ♣ clubs, and rank 1 = ace,
 * 2 to 10, 11 jack, 12 queen, 13 king. The same in every card game of this pack (scopa, donkey, poker).
 *
 * A hand is secret, but the app's status goes to every phone: so each phone sends a random key of its own when it sits
 * down, and its hand is put in the status scrambled with that key (scramble / unscramble below). Only that phone can read
 * it back. It is a light lock for a family game, not banking security.
 */

export const SUITS = ['♠', '♥', '♦', '♣'];
export const SUIT_NAMES = ['spades', 'hearts', 'diamonds', 'clubs'];
export const RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const RANK_NAMES = ['', 'ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'];

export const card = (suit, rank) => suit * 16 + rank;
export const suitOf = (c) => c >> 4;
export const rankOf = (c) => c & 15;
export const cardText = (c) => RANKS[rankOf(c)] + SUITS[suitOf(c)];
export const cardName = (c) => RANK_NAMES[rankOf(c)] + ' of ' + SUIT_NAMES[suitOf(c)];
export const isCard = (c) => Number.isInteger(c) && c >= 0 && c < 64 && rankOf(c) >= 1 && rankOf(c) <= 13;

/** a full deck: 52 cards, or the 40 of Scopa and Donkey (no 8, 9, 10) */
export function deck(size = 52) {
    const out = [];
    for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) if (size !== 40 || r <= 7 || r >= 11) out.push(card(s, r));
    return out;
}

// ---- the scrambled hand: a small, fixed stream of bytes from the key and a nonce (the game, the seat, the move)
function seedOf(text) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
}
function stream(key, nonce, n) {
    let a = seedOf(String(key) + '|' + String(nonce)) || 1;
    const out = [];
    for (let i = 0; i < n; i++) {      // mulberry32
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        out.push(((t ^ (t >>> 14)) >>> 0) & 255);
    }
    return out;
}
const HEX = '0123456789abcdef';
/** cards -> a hex string only the holder of the key can read */
export function scramble(cards, key, nonce) {
    const k = stream(key, nonce, cards.length);
    return cards.map((c, i) => { const v = (c ^ k[i]) & 255; return HEX[v >> 4] + HEX[v & 15]; }).join('');
}
/** the hex string -> the cards (garbage with a wrong key, so check them with isCard) */
export function unscramble(hex, key, nonce) {
    if (typeof hex !== 'string' || hex.length % 2) return [];
    const n = hex.length / 2, k = stream(key, nonce, n), out = [];
    for (let i = 0; i < n; i++) out.push((parseInt(hex.slice(2 * i, 2 * i + 2), 16) ^ k[i]) & 255);
    return out;
}
