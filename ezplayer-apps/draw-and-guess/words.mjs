// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/** The words: the host's own list, whether a guess is right, close or gives the word away, and the letters shown as hints. */

export const LEVELS = ['easy', 'medium', 'hard'];
const SAME = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ı: 'i' };
/** a word as it is compared: no capitals, accents, spaces, hyphens or other marks */
export const norm = (s) => String(s).normalize('NFKC').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[ßæœøłđðþı]/g, (c) => SAME[c]).normalize('NFC').replace(/[^\p{L}\p{M}\p{N}]/gu, '');
const ARTICLE = /^(?:an?|the|o|os|as|uma?|el|la|los|las|una?|le|les|une|der|die|das|ein|eine|il|lo)\s+/i;

/** a word and its simple singulars ("wolves" -> wolf, "boxes" -> box, "balões" -> balão): two words match when they share one */
export function forms(word) {
    const w = norm(word), out = new Set([w]);
    const add = (end, to, min = 3) => { if (w.endsWith(end) && w.length - end.length + to.length >= min) out.add(w.slice(0, -end.length) + to); };
    if (!w.endsWith('ss')) add('s', '');
    if (/(?:s|x|z|ch|sh|o|r|l)es$/.test(w)) add('es', '');
    add('ies', 'y'); add('ves', 'f'); add('ves', 'fe');
    add('oes', 'ao'); add('aes', 'ao'); add('ais', 'al'); add('eis', 'el');
    return out;
}
const share = (a, b) => { for (const x of a) if (b.has(x)) return true; return false; };

/** one letter more, less or different, or two neighbours swapped */
export function oneOff(a, b) {
    const x = [...a], y = [...b];
    if (a === b || Math.abs(x.length - y.length) > 1) return false;
    let i = 0, j = 0;
    while (i < x.length && i < y.length && x[i] === y[i]) i++;
    while (j < x.length - i && j < y.length - i && x[x.length - 1 - j] === y[y.length - 1 - j]) j++;
    const p = x.length - i - j, q = y.length - i - j;
    return (p <= 1 && q <= 1) || (p === 2 && q === 2 && x[i] === y[i + 1] && x[i + 1] === y[i]);
}

/**
 * a guess against the word: 'yes'; 'close' (one letter off); 'part' (one of the words of a word of several); 'inside'
 * (the word with other words round it); 'no'. Everything but 'no' says something about the word: never shown to others.
 */
export function judge(guess, word) {
    const g = String(guess).trim(), W = forms(word), tries = [g, g.replace(ARTICLE, '')], w = norm(word);
    if (!norm(g)) return 'no';
    const bare = forms(String(word).trim().replace(ARTICLE, ''));
    if (tries.some((t) => norm(t) && (share(forms(t), W) || share(forms(t), bare)))) return 'yes';
    if ([...w].length >= 4 && tries.some((t) => [...forms(t)].some((f) => [...W].some((x) => oneOff(f, x))))) return 'close';
    if (givesAway(g, word)) return 'inside';
    const parts = String(word).split(/[\s-]+/).map(norm).filter((p) => p.length >= 3);
    if (parts.length > 1 && parts.some((p) => share(forms(p), forms(g)))) return 'part';
    return 'no';
}
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' };
/** does a text hold the word (also with digits for letters, or written backwards), or a good piece of it? */
export function givesAway(text, word) {
    const t = norm(text), alt = t.replace(/[013457]/g, (c) => LEET[c]), back = [...alt].reverse().join('');
    for (const f of forms(word)) if (f.length >= 2 && [t, alt, back].some((x) => x.includes(f))) return true;
    return false;
}
export const pieceOf = (text, word) => { const t = norm(text); return t.length >= 3 && norm(word).includes(t); };

/** a word as the host wrote it: letters, digits, spaces, hyphens and apostrophes, at most 24 characters */
export const cleanWord = (t) => [...String(t).normalize('NFC').replace(/[^\p{L}\p{M}\p{N} '’-]/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, 24).join('').trim();
/** the host's list (a line or a comma each; "easy: cat", "hard: opera" set how hard, medium otherwise) -> { easy, medium, hard } */
export function ownWords(text) {
    const out = { easy: [], medium: [], hard: [] }, seen = new Set();
    for (const line of String(text ?? '').split(/[\n,;]+/).slice(0, 1000)) {
        const m = /^\s*(easy|medium|hard)\s*:(.*)$/i.exec(line), w = cleanWord(m ? m[2] : line), n = norm(w);
        if (n.length < 2 || seen.has(n)) continue;
        seen.add(n); out[m ? m[1].toLowerCase() : 'medium'].push(w);
    }
    return out;
}

/** the places of the letters shown as hints, in the order they show: at most a third of them, 3 at the most */
export function hintPlaces(word, rand) {
    const at = [...word].map((c, i) => (/[\p{L}\p{N}]/u.test(c) ? i : -1)).filter((i) => i >= 0);
    const n = at.length >= 9 ? 3 : at.length >= 6 ? 2 : at.length >= 4 ? 1 : 0;
    for (let i = at.length - 1; i > 0; i--) { const j = rand(i + 1); [at[i], at[j]] = [at[j], at[i]]; }
    return at.slice(0, n);
}
/** the word as the guessers see it: '_' for a letter not shown yet */
export const mask = (word, shown) => [...word].map((c, i) => (/[\p{L}\p{N}]/u.test(c) && !shown.includes(i) ? '_' : /\p{M}/u.test(c) ? '' : c)).filter(Boolean);
