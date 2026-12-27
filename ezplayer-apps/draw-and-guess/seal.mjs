// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * What only one phone may read. The app's status is public (every phone gets it), so the secret word, the words to
 * choose from and the private answers to a guess are sealed for one phone with a key that only that phone and the app
 * know (the phone makes it and sends it when it joins, as in the card games). Shared by the app and the phone page (the
 * build step: "//@include seal.mjs" in _src/page.js), so nothing here is imported.
 *
 * The key stream is SHA-256 of key, salt and a counter: written out here because a page on http:// (the home network)
 * has no crypto.subtle. The salt must be new for every text sealed with a key (the game's random id and a counter). The
 * text is padded, so its length tells nothing.
 */

const SHA_K = [], SHA_H = [];
(() => {   // the constants of SHA-256: the fractions of the roots of the first primes
    const frac = (x) => ((x - Math.floor(x)) * 4294967296) | 0;
    for (let n = 2; SHA_K.length < 64; n++) {
        let prime = true;
        for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; }
        if (!prime) continue;
        if (SHA_H.length < 8) SHA_H.push(frac(Math.sqrt(n)));
        SHA_K.push(frac(Math.cbrt(n)));
    }
})();
/** SHA-256 of bytes (a Uint8Array) -> 32 bytes */
export function sha256(bytes) {
    const n = bytes.length, m = new Uint8Array(((n + 72) >> 6) << 6), v = new DataView(m.buffer);
    m.set(bytes); m[n] = 0x80;
    v.setUint32(m.length - 4, n * 8);
    const h = SHA_H.slice(), w = new Int32Array(64), rot = (x, k) => (x >>> k) | (x << (32 - k));
    for (let o = 0; o < m.length; o += 64) {
        for (let i = 0; i < 16; i++) w[i] = v.getInt32(o + i * 4);
        for (let i = 16; i < 64; i++) {
            const a = w[i - 15], b = w[i - 2];
            w[i] = (w[i - 16] + (rot(a, 7) ^ rot(a, 18) ^ (a >>> 3)) + w[i - 7] + (rot(b, 17) ^ rot(b, 19) ^ (b >>> 10))) | 0;
        }
        let [a, b, c, d, e, f, g, q] = h;
        for (let i = 0; i < 64; i++) {
            const t1 = (q + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + SHA_K[i] + w[i]) | 0;
            const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
            q = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
        }
        [a, b, c, d, e, f, g, q].forEach((x, i) => { h[i] = (h[i] + x) | 0; });
    }
    const out = new Uint8Array(32), ov = new DataView(out.buffer);
    h.forEach((x, i) => ov.setInt32(i * 4, x));
    return out;
}
function sealStream(key, salt, bytes) {   // the bytes, locked or unlocked (the same thing)
    const out = new Uint8Array(bytes.length), enc = new TextEncoder();
    for (let o = 0; o < bytes.length; o += 32) {
        const k = sha256(enc.encode(key + '|' + salt + '|' + (o >> 5)));
        for (let i = 0; i < 32 && o + i < bytes.length; i++) out[o + i] = bytes[o + i] ^ k[i];
    }
    return out;
}
export function toB64(bytes) { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); }
export function fromB64(text) { const s = atob(text), out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; }
/** an object -> text only the key opens; size: bytes it is padded to (more when it does not fit) */
export function sealBox(o, key, salt, size = 160) {
    const t = new TextEncoder().encode(JSON.stringify(o)), pad = new Uint8Array(Math.ceil(t.length / size) * size).fill(32);
    pad.set(t);
    return toB64(sealStream(key, salt, pad));
}
/** the object back, or null (another key, not a sealed text) */
export function openBox(text, key, salt) {
    try {
        const o = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(sealStream(key, salt, fromB64(text))));
        return o && typeof o === 'object' ? o : null;
    } catch (e) { return null; }
}
