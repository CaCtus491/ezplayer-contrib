// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * What the show is playing, and where in the song it is: EZPlayer's FPP-compatible status (GET /api/fppd/status, on the
 * same address as the rest of the player's API, no token needed; there since EZPlayer 0.6.5, so also on the players
 * of compatibility mode). It is asked about once a second; in between, the song's clock runs on here, so the words
 * move smoothly, and each answer puts the clock right again (a small drift is eased out, a jump, a pause or a new song
 * is taken at once).
 */

const STALE_MS = 6000;   // no answer for this long: nothing is known to play

export function nowPlaying(base) {
    let cur = { seq: '', song: '', state: 'idle' };
    let clock = { ms: 0, at: 0, run: false };
    let okAt = 0, error = '', play = 0;

    /** one question to the player; -> true when it answered */
    async function poll() {
        const t0 = Date.now();
        let j;
        try {
            const r = await fetch(`${base}/api/fppd/status`, { signal: AbortSignal.timeout(2500), headers: { accept: 'application/json' } });
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            j = await r.json();
        } catch (e) { error = e.message || String(e); return false; }
        const t1 = Date.now(), at = Math.round((t0 + t1) / 2);
        okAt = t1; error = '';
        const name = String(j?.status_name ?? '').toLowerCase();
        const state = name === 'playing' || name.startsWith('stopping') ? 'playing' : name === 'paused' ? 'paused' : 'idle';
        const seq = typeof j?.current_sequence === 'string' ? j.current_sequence : '';
        const song = typeof j?.current_song === 'string' ? j.current_song : '';
        const ms = Number.isFinite(Number(j?.milliseconds_elapsed)) ? Math.max(0, Number(j.milliseconds_elapsed)) : 0;
        const same = state !== 'idle' && cur.state !== 'idle' && seq === cur.seq && song === cur.song;
        const guess = clock.run ? clock.ms + (at - clock.at) : clock.ms;
        if (state !== 'idle' && (!same || ms < guess - 5000)) play++;   // a new song, or the same one started again
        // an answer that took long says less exactly when it was true: it moves a running clock only when it jumped (a seek)
        const d = ms - guess, sure = t1 - t0 <= 150;
        if (state === 'idle') clock = { ms: 0, at, run: false };
        else if (!same || state !== cur.state || state === 'paused' || Math.abs(d) > 1500 || (sure && Math.abs(d) > 300)) clock = { ms, at, run: state === 'playing' };
        else if (sure) clock = { ms: guess + d * 0.25, at, run: state === 'playing' };   // a small drift: eased out
        cur = { seq, song, state };
        return true;
    }

    return {
        poll,
        /** { state: 'idle' | 'playing' | 'paused', seq, song, ms (where the song is now), play (one number per song played), ok, error } */
        now(now = Date.now()) {
            const ok = now - okAt < STALE_MS;
            if (!ok) return { state: 'idle', seq: '', song: '', ms: 0, run: false, play, ok, error: error || 'no answer yet' };
            return { ...cur, ms: clock.run ? clock.ms + (now - clock.at) : clock.ms, run: clock.run, play, ok, error: '' };
        },
    };
}
