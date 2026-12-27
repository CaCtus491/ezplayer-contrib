// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Where the song is in its lyrics: the same code on the app (the matrix) and on the phones (the page takes this file in
 * with //@include), so both show the same line and word at the same time. Nothing here talks to the player.
 *
 * Lyrics: { kind: 'timed', lines: [{ s, e, t, w: [{ s, e, t }] }] } (times in ms from the start of the song, lines and
 * words in order) or { kind: 'plain', lines: [{ t }] } (shown whole, without timing).
 */

/** a line still shown, all sung, this long after it ends (then the next line, or the music) */
export const HOLD_MS = 1500;
/** the next line is shown, not sung yet, this long before it starts */
export const LEAD_MS = 4000;

/** the last line that starts at or before t (-1: none) */
function lineAt(lines, t) {
    let lo = 0, hi = lines.length - 1, r = -1;
    while (lo <= hi) {
        const m = (lo + hi) >> 1;
        if (lines[m].s <= t) { r = m; lo = m + 1; } else hi = m - 1;
    }
    return r;
}

/**
 * view(lyrics, t) -> { li, state, wi, wp, next }
 *   li     the line to show big (-1: none)
 *   state  'sing' (being sung), 'done' (just sung), 'soon' (coming next), 'music' (nothing to sing now), 'end'
 *   wi     the word being sung in it (-1: none); the words before it are sung
 *   wp     how far into that word, 0..1
 *   next   the line after it (-1: none)
 */
export function view(lyr, t) {
    const lines = lyr && Array.isArray(lyr.lines) ? lyr.lines : [];
    const none = { li: -1, state: 'music', wi: -1, wp: 0, next: lines.length ? 0 : -1 };
    if (!lines.length || lyr.kind !== 'timed') return none;
    const i = lineAt(lines, t);
    if (i >= 0 && t < lines[i].e) {
        const L = lines[i], w = L.w || [];
        let wi = -1, wp = 0, sung = 0;
        for (let k = 0; k < w.length; k++) {
            if (w[k].s > t) break;
            sung = k + 1;
            if (t < w[k].e) { wi = k; wp = Math.min(1, Math.max(0, (t - w[k].s) / Math.max(1, w[k].e - w[k].s))); }
        }
        return { li: i, state: 'sing', wi, wp, sung, next: i + 1 < lines.length ? i + 1 : -1 };
    }
    const next = i + 1 < lines.length ? i + 1 : -1;
    if (i >= 0 && t - lines[i].e < HOLD_MS && !(next >= 0 && lines[next].s - t < 300)) {
        return { li: i, state: 'done', wi: -1, wp: 0, sung: (lines[i].w || []).length, next };
    }
    if (next >= 0 && lines[next].s - t <= LEAD_MS) return { li: next, state: 'soon', wi: -1, wp: 0, sung: 0, next: next + 1 < lines.length ? next + 1 : -1 };
    if (next < 0) return { li: -1, state: 'end', wi: -1, wp: 0, sung: 0, next: -1 };
    return { li: -1, state: 'music', wi: -1, wp: 0, sung: 0, next };
}

/** the time the lyrics start and end (null for plain lyrics or none) */
export function span(lyr) {
    const lines = lyr && lyr.kind === 'timed' && Array.isArray(lyr.lines) ? lyr.lines : [];
    if (!lines.length) return null;
    return { s: lines[0].s, e: lines[lines.length - 1].e };
}
