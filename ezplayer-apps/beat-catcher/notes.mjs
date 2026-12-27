// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Beat Catcher's notes, made from the music: nothing here talks to the player.
 *
 * The player's audio analysis gives a frame every ~43 ms: { at (ms, this computer's clock), level, peak, bands[8] (low
 * to high, 0..1, each against its own slowly decaying peak), onset (a jump in the low end) }.
 *
 * NoteMaker.push(frame) turns the frames into notes: the 8 bands are grouped into the lanes (4 lanes: bass, low mid,
 * high mid, high; 3 lanes: bass, mid, high), a lane gets a note when its group's energy jumps (or the analysis says
 * onset, for the bass), at most as often as the difficulty allows, never the same lane again too soon, and a lane that
 * has had most of the last notes gives the next one to the loudest other lane. It also follows the tempo (from the
 * onsets) so place(t) can make a note arrive a whole number of beats after the sound that made it: on a later beat of
 * the song, a fixed travel time of about the difficulty's fall time.
 *
 * SteadyBeat makes the same kind of frames for a steady beat at a tempo (no music, or a player with no audio analysis).
 */

/** per difficulty: the shortest gap between two notes, between two notes in one lane, the fall time, chords, notes a second at most */
export const LEVELS = {
    easy: { gap: 520, laneGap: 760, fall: 2000, chords: false, perSec: 2 },
    normal: { gap: 330, laneGap: 480, fall: 1600, chords: false, perSec: 3 },
    hard: { gap: 210, laneGap: 320, fall: 1300, chords: true, perSec: 5 },
};
export const FRAME_MS = 2048 / 48;   // the analysis' block at 48 kHz

/** which bands make each lane, low to high */
export const groupsFor = (lanes) => (lanes === 3 ? [[0, 1, 2], [3, 4, 5], [6, 7]] : [[0, 1], [2, 3], [4, 5], [6, 7]]);

/** a small seeded random generator (the same seed, the same numbers) */
export function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** the beat's period (ms) from onset times: the period whose multiples fit the gaps between onsets best; 0 when unsure */
export function tempoOf(times) {
    if (times.length < 6) return 0;
    const pairs = [];
    for (let i = 0; i < times.length; i++) for (let j = i + 1; j < times.length; j++) { const d = times[j] - times[i]; if (d >= 280 && d <= 2100) pairs.push(d); }
    if (pairs.length < 8) return 0;
    let best = 0, bestScore = 0;
    for (let p = 300; p <= 1000; p += 5) {
        let sc = 0;
        for (const d of pairs) { const k = Math.round(d / p); if (k < 1 || k > 4) continue; const e = d - k * p; sc += Math.exp(-(e * e) / (2 * 28 * 28)) / Math.sqrt(k); }
        if (sc > bestScore) { bestScore = sc; best = p; }
    }
    return bestScore / pairs.length > 0.25 ? best : 0;
}

export class NoteMaker {
    constructor({ lanes = 4, level = 'normal', delay = 0 } = {}) {
        this.lanes = lanes === 3 ? 3 : 4;
        this.groups = groupsFor(this.lanes);
        this.lv = LEVELS[level] ?? LEVELS.normal;
        this.delay = delay;
        this.prev = new Array(this.lanes).fill(0);
        this.mean = new Array(this.lanes).fill(0.02);
        this.lastAt = -Infinity;
        this.laneAt = new Array(this.lanes).fill(-Infinity);
        this.recent = [];          // the lanes of the last notes
        this.made = [];            // times of the last notes (notes a second)
        this.onsets = [];          // onset times, for the tempo
        this.period = 0; this.fixedPeriod = 0; this.tempoAt = -Infinity;
        this.chordAt = -Infinity;
        this.lastT = -Infinity;
    }

    /** a steady beat knows its own period */
    setPeriod(p) { this.fixedPeriod = p; this.period = p; }

    /** one analysis frame -> the notes it makes: [{ t, lane }] (t: when the sound that made it plays) */
    push(f) {
        if (!f || !Array.isArray(f.bands) || !Number.isFinite(f.at) || f.at <= this.lastT) return [];
        this.lastT = f.at;
        const t = f.at, lv = this.lv;
        const e = this.groups.map((g) => g.reduce((a, b) => a + (Number(f.bands[b]) || 0), 0) / g.length);
        const cands = [];
        for (let l = 0; l < this.lanes; l++) {
            const flux = Math.max(0, e[l] - this.prev[l]);
            if (flux > 2 * this.mean[l] + 0.08 && e[l] > 0.25) cands.push({ lane: l, str: flux / (this.mean[l] + 0.03) });
            this.mean[l] = this.mean[l] * 0.9 + flux * 0.1;
            this.prev[l] = e[l];
        }
        if (f.onset) {
            this.onsets.push(t);
            const c = cands.find((x) => x.lane === 0);
            if (c) c.str = Math.max(c.str, 3); else cands.push({ lane: 0, str: 3 });
        }
        while (this.onsets.length && t - this.onsets[0] > 12000) this.onsets.shift();
        if (!this.fixedPeriod && t - this.tempoAt > 1000) { this.tempoAt = t; this.period = tempoOf(this.onsets); }
        if ((Number(f.level) || 0) < 0.01 || !cands.length) return [];   // silence, or nothing new
        if (t - this.lastAt < lv.gap) return [];
        while (this.made.length && t - this.made[0] >= 1000) this.made.shift();
        if (this.made.length >= lv.perSec) return [];
        cands.sort((a, b) => b.str - a.str);
        // a lane that had most of the last notes gives this one to the loudest other lane (the music still decides)
        let lane = cands[0].lane;
        const used = this.recent.filter((x) => x === lane).length;
        if (this.recent.length >= 8 && used > this.recent.length * 0.55) {
            const other = cands.find((c) => c.lane !== lane) ?? { lane: e.map((v, i) => [v, i]).filter(([, i]) => i !== lane).sort((a, b) => b[0] - a[0])[0][1] };
            lane = other.lane;
        }
        if (t - this.laneAt[lane] < lv.laneGap) {
            const other = cands.find((c) => c.lane !== lane && t - this.laneAt[c.lane] >= lv.laneGap);
            if (!other) return [];
            lane = other.lane;
        }
        const out = [{ t, lane }];
        // hard: two lanes at once now and then, on a strong onset with a second lane jumping too
        if (lv.chords && f.onset && t - this.chordAt > 2000) {
            const two = cands.find((c) => c.lane !== lane && c.str > 2 && t - this.laneAt[c.lane] >= lv.laneGap);
            if (two) { out.push({ t, lane: two.lane }); this.chordAt = t; }
        }
        for (const n of out) { this.laneAt[n.lane] = t; this.recent.push(n.lane); this.made.push(t); }
        while (this.recent.length > 12) this.recent.shift();
        this.lastAt = t;
        return out;
    }

    /** where the beat grid is (ms, the time of a beat), from the recent onsets; null when unsure */
    phase() {
        const p = this.period;
        if (!p || this.onsets.length < 4) return null;
        let x = 0, y = 0;
        for (const t of this.onsets.slice(-10)) { const a = (2 * Math.PI * (t % p)) / p; x += Math.cos(a); y += Math.sin(a); }
        if (Math.hypot(x, y) / Math.min(10, this.onsets.length) < 0.5) return null;   // the onsets do not agree on a grid
        return ((Math.atan2(y, x) / (2 * Math.PI)) * p + p) % p;
    }

    /**
     * when a note made by a sound at t reaches the line, and how long it falls: a whole number of beats later when the
     * tempo is known (snapped to the half-beat grid when close), else the difficulty's fall time; plus the sound delay
     */
    place(t) {
        const fall = this.lv.fall, p = this.period;
        let at = t, travel = fall;
        if (p) {
            const ph = this.phase();
            if (ph !== null) {
                const half = p / 2, k = Math.round((t - ph) / half), g = ph + k * half;
                if (Math.abs(g - t) <= 60) at = g;
            }
            travel = Math.max(1, Math.round(fall / p)) * p;
            while (travel < fall * 0.75) travel += p;
            while (travel > fall * 1.45 && travel - p >= fall * 0.75) travel -= p;
        }
        return { at: Math.round(at + travel + this.delay), travel: Math.round(travel) };
    }
}

/**
 * A steady beat as analysis frames: a kick on beats 1 and 3 (bass, and an onset), a snare on 2 and 4 (a middle lane), hats
 * between the beats (the high lanes) on harder levels, a bar's pattern picked by a seed so the lanes wander.
 */
export class SteadyBeat {
    constructor({ bpm = 110, from = Date.now(), seed = 1, level = 'normal', lanes = 4 } = {}) {
        this.beatMs = 60000 / Math.max(40, Math.min(240, bpm));
        this.from = from; this.t = from; this.rand = rng(seed); this.level = level; this.lanes = lanes === 3 ? 3 : 4;
        this.hits = new Map();   // the hits of the bar being made: step (eighth) -> group
        this.bar = -1;
    }

    /** the group (lane) each eighth of a bar sounds in: null for none */
    barPattern() {
        const r = this.rand, L = this.lanes, top = L - 1, mids = L === 3 ? [1] : [1, 2];
        const pick = (list) => list[Math.floor(r() * list.length)];
        const p = new Array(8).fill(null);
        p[0] = 0; p[4] = r() < 0.7 ? 0 : pick(mids);
        p[2] = pick(mids); p[6] = r() < 0.5 ? pick(mids) : top;
        if (this.level !== 'easy') for (const k of [1, 3, 5, 7]) if (r() < (this.level === 'hard' ? 0.6 : 0.3)) p[k] = r() < 0.6 ? top : pick(mids);
        return p;
    }

    /** the frames from where it got to up to `until` */
    framesUntil(until) {
        const out = [], eighth = this.beatMs / 2;
        while (this.t <= until) {
            const t = this.t, pos = (t - this.from) / eighth, step = Math.round(pos), bar = Math.floor(step / 8);
            if (bar !== this.bar) { this.bar = bar; this.pattern = this.barPattern(); }
            const near = Math.abs(pos - step) * eighth < FRAME_MS / 2 && step >= 0;
            const bands = new Array(8).fill(0.15);
            let onset = false;
            const g = near ? this.pattern[((step % 8) + 8) % 8] : null;
            if (g !== null && !this.hits.has(step)) {
                this.hits.set(step, g);
                for (const b of groupsFor(this.lanes)[g]) bands[b] = 0.95;
                onset = step % 2 === 0;   // every beat is an onset (the tempo); the eighths between only a band jump
            }
            for (const k of this.hits.keys()) if (k < step - 16) this.hits.delete(k);
            const since = (pos - Math.floor(pos / 2) * 2) * eighth;   // ms since the last beat
            out.push({ at: Math.round(t), level: 0.25 + 0.35 * Math.max(0, 1 - since / 300), peak: 0.8, bands, onset });
            this.t += FRAME_MS;
        }
        return out;
    }
}
