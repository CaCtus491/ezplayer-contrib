// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Beat Catcher: a rhythm game on the music the show is already playing. EZPlayer analyses the show's audio (ear.mjs);
 * each beat or jump in a band makes a note (notes.mjs) in the lane of that band (bass on the left, highs on the right),
 * which falls down a matrix of the show and reaches the line near the bottom a beat-long while later (about 1.3 to 2 s,
 * a whole number of beats when the tempo is known). Up to 4 phones tap the lane's pad (or shake the phone) when it gets
 * there. On a player with no audio analysis (or by choice) the notes follow a steady beat at a set tempo.
 *
 * The taps are judged ON THE PHONE (the delay through the network would ruin the timing): the status carries the notes
 * near now ([id, ms after t0, lane, fall ms]) and t0 on the player computer's clock; the phone keeps its clock in step and
 * sends what it hit in small batches: { type: 'hits', h: [[id, deltaMs, lane], ...] } (lane -1: a shake, any lane).
 * The app checks every hit (the note exists, the lane matches or the player shakes, not counted before for that phone,
 * at most 140 ms off, and it arrives no sooner than 1 s before the note and no later than 3 s after) and counts it:
 * perfect (within 70 ms) 3 points, good 1, plus a bonus for a long run of notes hit in a row.
 */

import { cleanEnd, colourName } from './ending.mjs';
import { THEME } from './theme.mjs';
import { painter, cleanName, num, hex, hexRgb } from './player.mjs';
import { NoteMaker, SteadyBeat, LEVELS } from './notes.mjs';

export const minSize = { w: 8, h: 8 };
export const PERFECT_MS = 70, GOOD_MS = 140;
const EARLY_MS = 1000, LATE_MS = 3000;          // when a hit may arrive, around its note's time
const COUNT_IN_MS = 2500;                       // a steady beat: the phones get ready
const NO_EAR_MS = 8000;                         // the player never answered the audio analysis: a steady beat instead
const WAIT_MUSIC_MS = 120000;                   // no music in 2 minutes: the game ends
const SONG_MIN_MS = 30000, SONG_MAX_MS = 360000;   // "the song playing": at least 30 s (into the next one), at most 6 minutes
const QUIET_END_MS = 5000, QUIET_GIVEUP_MS = 60000;
const FPP_EVERY_MS = 2000;
const TC = THEME.colors ?? {};
const GREETING = THEME.greeting ?? 'Merry Christmas!';
const TITLE = THEME.title ?? 'Beat Catcher';
export const LENGTHS = ['song', 30, 45, 60, 90, 120, 180];

const DEFAULTS = { target: '', source: 'show', length: 'song', level: 'normal', lanes: 4, bpm: 110, delay: 0, maxPlayers: 4, waitSecs: 15,
    partySecs: 8, shake: true, colorLane1: TC.colorLane1 ?? 'ff2a2a', colorLane2: TC.colorLane2 ?? '39d353', colorLane3: TC.colorLane3 ?? 'ffc83c',
    colorLane4: TC.colorLane4 ?? '2bb7ff' };

// a select gives its value as text ("110"); a number field as a number
const numOf = (v, lo, hi, d) => num(typeof v === 'string' && v.trim() !== '' ? Number(v) : v, lo, hi, d);

function cleanGame(raw) {
    const s = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim();
    if (['show', 'beat'].includes(raw.source)) s.source = raw.source;
    if (raw.length === 'song') s.length = 'song';
    else { const n = numOf(raw.length, 30, 300, NaN); if (Number.isFinite(n)) s.length = n; }
    if (typeof raw.level === 'string' && Object.hasOwn(LEVELS, raw.level)) s.level = raw.level;
    s.lanes = numOf(raw.lanes, 3, 4, s.lanes);
    s.bpm = numOf(raw.bpm, 60, 180, s.bpm);
    s.delay = numOf(raw.delay, -300, 800, s.delay);
    s.maxPlayers = numOf(raw.maxPlayers, 1, 4, s.maxPlayers);
    s.waitSecs = numOf(raw.waitSecs, 5, 60, s.waitSecs);
    s.partySecs = numOf(raw.partySecs, 3, 30, s.partySecs);
    if (typeof raw.shake === 'boolean') s.shake = raw.shake;
    for (const k of ['colorLane1', 'colorLane2', 'colorLane3', 'colorLane4']) s[k] = hex(raw[k], s[k]);
    return s;
}

// the season's greeting goes into the ending's words ({greeting}), so the same settings page serves every pack
export const END_TEXTS = { endWinText: '{winner} catches the most beats! {greeting}', endLoseText: 'Song over: {score} points. {greeting}', endRecordText: 'New record: {score}! {greeting}' };
export function cleanSettings(raw) {
    const s = cleanEnd(raw, cleanGame(raw), END_TEXTS);
    for (const k of Object.keys(END_TEXTS)) s[k] = String(s[k]).replace(/\{greeting\}/g, GREETING).replace(/\s+/g, ' ').trim();
    return s;
}

// the local date (not UTC, which turns the day in the evening in the Americas)
const day = (now) => { const d = new Date(now); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const newPlayer = (id, name, shake) => ({ id, name, shake, score: 0, combo: 0, maxCombo: 0, perfect: 0, good: 0, hit: new Set(), last: -1, left: false });

export class Game {
    static heartbeat = true;   // a waiting player whose page was closed is taken out (player.mjs)
    static ear = null;         // the show's music (ear.mjs; main.mjs puts it here), null when the player has none
    static compat = false;     // an EZPlayer from before the apps framework: no audio analysis, a steady beat
    constructor(s) {
        this.s = s; this.id = 0; this.statusMs = 250; this.w = 16; this.h = 16; this.best = []; this.bestDay = '';
        this.ear = Game.ear;
        this.reset();
    }

    size(w, h) { this.w = w; this.h = h; }
    get lanes() { return this.s.lanes === 3 ? 3 : 4; }
    cols() { return [this.s.colorLane1, this.s.colorLane2, this.s.colorLane3, this.s.colorLane4].slice(0, this.lanes); }

    reset() {
        if (this.ear) { this.ear.onFrame = null; this.ear.stop(); }
        this.phase = 'idle';
        this.players = [];
        this.mode = '';
        this.notes = []; this.hitBy = []; this.laneLast = [-Infinity, -Infinity, -Infinity, -Infinity];
        this.maker = null; this.beat = null; this.source = ''; this.why = ''; this.music = '';
        this.t0 = null; this.startedAt = 0; this.endAt = null; this.closeAt = null; this.lastNoteAt = 0;
        this.inbox = []; this.frames = []; this.quietSince = 0;
        this.fpp = { first: undefined, at: 0, busy: false, changed: false };
        this.flash = [0, 0, 0, 0];
        this.winner = 0; this.draw = false; this.counted = false; this.reason = ''; this.until = 0; this.waitEndsAt = null; this.newBest = false;
    }

    /** the show's music is the source: a player with the audio analysis, and the setting */
    showSource() { return !Game.compat && !!this.ear && this.s.source === 'show'; }

    /** listen to the show's music (also in the lobby: the lights pulse to it while friends join) */
    listen() {
        if (!this.showSource()) return;
        this.ear.onFrame = (f) => { if (this.inbox.length < 600) this.inbox.push(f); };
        this.ear.start();
    }

    handle(client, d, now) {
        const me = this.players.findIndex((p) => p.id === client);
        const shake = d.control === 'shake' && this.s.shake;
        if (d.type === 'new') {
            if (this.phase === 'waiting') return me >= 0 ? 'You are in the game: tap Start now, or wait for friends.' : 'A game is open: tap Join the game.';
            if (this.phase === 'playing') return 'A song is already on. Wait for it to end.';
            const mode = d.mode === 'group' && this.s.maxPlayers > 1 ? 'group' : 'solo';
            this.reset();
            this.id += 1;
            this.mode = mode;
            this.players = [newPlayer(client, cleanName(d.name, 'Player 1'), shake)];
            this.listen();
            if (mode === 'solo') this.start(now);
            else { this.phase = 'waiting'; this.waitEndsAt = now + this.s.waitSecs * 1000; }
            return '';
        }
        if (d.type === 'join') {
            if (this.phase !== 'waiting') return 'There is no game waiting for players.';
            if (me >= 0) return 'You are already in this game.';
            if (this.players.length >= this.s.maxPlayers) return 'The game is full.';
            this.players.push(newPlayer(client, cleanName(d.name, `Player ${this.players.length + 1}`), shake));
            if (this.players.length >= this.s.maxPlayers) this.start(now);
            return '';
        }
        if (me < 0) return '';
        if (d.type === 'start' && this.phase === 'waiting') this.start(now);
        else if (d.type === 'hits') this.hits(me, d.h, now);
        else if (d.type === 'control') this.players[me].shake = shake;
        else if (d.type === 'quit') {
            if (this.phase === 'waiting') {
                this.players.splice(me, 1);
                if (!this.players.length) this.reset();
            } else if (this.phase === 'playing') {
                this.players[me].left = true;
                if (this.players.every((p) => p.left)) this.finish(now, false, this.players.length > 1 ? 'Everyone left the song.' : 'You left the song.');
            }
        }
        return '';
    }

    start(now) {
        const s = this.s;
        this.phase = 'playing'; this.waitEndsAt = null; this.startedAt = now;
        this.maker = new NoteMaker({ lanes: this.lanes, level: s.level, delay: s.delay });
        if (this.showSource()) { this.source = 'show'; this.music = 'waiting'; this.listen(); }
        else this.beatStart(now, Game.compat ? 'compat' : this.ear ? 'set' : 'none');
    }

    /** a steady beat at the set tempo (no audio analysis on this player, or chosen, or the player never answered it) */
    beatStart(now, why) {
        if (this.ear) { this.ear.onFrame = null; this.ear.stop(); }
        this.inbox = []; this.frames = [];
        this.source = 'beat'; this.why = why; this.music = 'beat';
        this.t0 = now + COUNT_IN_MS;
        this.beat = new SteadyBeat({ bpm: this.s.bpm, from: this.t0, seed: (Math.random() * 2 ** 31) >>> 0, level: this.s.level, lanes: this.lanes });
        this.maker = new NoteMaker({ lanes: this.lanes, level: this.s.level, delay: 0 });
        this.maker.setPeriod(this.beat.beatMs);
        this.setLength();
    }

    /** a set length counts from the first sound; "the song playing" ends with it (the steady beat: 60 s) */
    setLength() {
        const L = this.s.length;
        this.endAt = L === 'song' ? (this.source === 'show' ? null : this.t0 + 60000) : this.t0 + L * 1000;
    }

    /** one analysis frame: kept for the lights, and turned into notes while the song counts */
    frame(f) {
        this.frames.push(f);
        while (this.frames.length > 200) this.frames.shift();
        const made = this.maker.push(f);
        if (this.t0 === null || f.at < this.t0 || this.closeAt !== null) return;
        for (const n of made) {
            const { at, travel } = this.maker.place(n.t);
            if (this.endAt !== null && at > this.endAt - 150) continue;   // it would land after the end
            if (at <= this.laneLast[n.lane] + 120) continue;              // never on top of the lane's last note
            this.laneLast[n.lane] = at;
            this.notes.push({ at, lane: n.lane, travel });
            this.hitBy.push(0);
            this.lastNoteAt = Math.max(this.lastNoteAt, at);
        }
    }

    /** no more notes: the song is over once the last ones have landed */
    close(now) { if (this.closeAt === null) this.closeAt = Math.max(now, this.lastNoteAt); }

    /** which sequence plays (for "the song playing"), asked now and then without holding up the game */
    watchSong(now) {
        const f = this.fpp, id = this.id;
        if (f.busy || now - f.at < FPP_EVERY_MS || !this.ear?.song) return;
        f.busy = true; f.at = now;
        this.ear.song().then((r) => {
            if (this.id !== id || this.fpp !== f) return;
            if (r) { if (f.first === undefined) f.first = r.seq; else if (r.seq !== f.first) f.changed = true; }
        }).catch(() => {}).finally(() => { f.busy = false; });
    }

    /** a phone's batch of hits: each checked, and counted once */
    hits(me, h, now) {
        const p = this.players[me];
        if (this.phase !== 'playing' || this.t0 === null || !p || p.left || !Array.isArray(h)) return 0;
        const list = h.slice(0, 32).filter((x) => Array.isArray(x) && Number.isInteger(x[0]) && typeof x[1] === 'number' && Number.isFinite(x[1]))
            .sort((a, b) => a[0] - b[0]);
        let counted = 0;
        for (const [i, delta, lane] of list) {
            const note = this.notes[i];
            if (!note || p.hit.has(i) || Math.abs(delta) > GOOD_MS) continue;
            if (lane === -1 ? !p.shake : lane !== undefined && lane !== note.lane) continue;
            if (now < note.at - EARLY_MS || now > note.at + LATE_MS) continue;
            p.hit.add(i);
            // a run: unbroken while every note between the last one hit and this one was hit too (a shake catches
            // one note at a time: the other note of a chord does not break its run)
            if (i > p.last) {
                let broken = false;
                for (let j = p.last + 1; j < i && !broken; j++) {
                    if (p.hit.has(j)) continue;
                    if (p.shake && this.notes.some((o, k) => k !== j && p.hit.has(k) && Math.abs(o.at - this.notes[j].at) < 60)) continue;
                    broken = true;
                }
                p.combo = broken ? 1 : p.combo + 1;
                p.last = i;
            }
            p.maxCombo = Math.max(p.maxCombo, p.combo);
            const perfect = Math.abs(delta) <= PERFECT_MS;
            if (perfect) p.perfect++; else p.good++;
            p.score += (perfect ? 3 : 1) + Math.min(4, Math.floor(p.combo / 8));
            this.hitBy[i] |= 1 << me;
            this.flash[note.lane] = now;
            counted++;
        }
        return counted;
    }

    /** notes that have gone past the line (a miss for whoever did not hit them) */
    passed(now) { let n = 0; for (const x of this.notes) if (x.at < now - GOOD_MS) n++; return n; }

    /** how bright the game still is on the lights, 0 to 1 (player.mjs gives the lights back to the show at 0, and the phones
     * still show the result until the end): everyone who left gives the lights back at once; a song nobody scored in shows its shower 3 s and fades out; a real end shows the party and fades out in its last second. */
    lights(now) {
        if (this.phase !== 'over') return 1;
        if (!this.counted && /left/i.test(this.reason)) return 0;
        const end = this.counted ? this.until : Math.min(this.until, this.until - this.s.partySecs * 1000 + 3000);
        return Math.max(0, Math.min(1, (end - now) / 1000));
    }

    finish(now, counted, reason = '') {
        if (counted && this.players.every((p) => p.left || p.score === 0)) { counted = false; reason = this.notes.length ? 'Nobody caught a beat this time. Try again!' : 'The music made no notes this time. Try again!'; }
        this.total = this.passed(Infinity);
        if (this.ear) { this.ear.onFrame = null; this.ear.stop(); }
        this.phase = 'over'; this.counted = counted; this.reason = reason; this.until = now + this.s.partySecs * 1000;
        if (this.bestDay !== day(now)) { this.best = []; this.bestDay = day(now); }
        if (!counted) return;          // everyone left: no winner, no ending, no best score
        const scores = this.players.map((p) => (p.left ? -1 : p.score)), top = Math.max(...scores);   // who left does not win
        this.winner = scores.indexOf(top) + 1;
        this.draw = this.players.length > 1 && scores.filter((x) => x === top).length > 1;
        const before = this.best[0]?.score ?? 0;
        for (const p of this.players) if (p.score > 0) this.best.push({ name: p.name, score: p.score });
        if (top > before) this.newBest = true;
        this.best.sort((a, b) => b.score - a.score); this.best = this.best.slice(0, 5);
    }

    /** what happened, for the ending: alone, a new best of the day or "song over"; together, who won */
    outcome() {
        if (!this.counted || !this.winner) return null;
        const w = this.winner - 1, p = this.players[w], cols = this.cols();
        if (this.players.length < 2) return { kind: this.newBest ? 'record' : 'lose', vars: { winner: p.name, colour: colourName(cols[0]), score: p.score } };
        const names = this.players.filter((x) => x.score === p.score).map((x) => x.name).join(' & ');
        return { kind: 'win', vars: { winner: names, colour: colourName(cols[w % cols.length]), score: p.score } };
    }

    /** the game for the statistics (player.mjs sends it when the game ends): null when it did not really end */
    statResult() {
        if (!this.counted || !this.winner) return null;   // everyone left, or nobody caught a note
        const w = this.players[this.winner - 1];
        return { players: this.players.map((p) => ({ name: p.name, score: p.score })), winner: this.players.length > 1 && !this.draw ? w.name : '', cpuWon: false, what: this.source };
    }

    step(now) {
        if (this.phase === 'waiting') {
            this.inbox.splice(0).forEach((f) => { this.frames.push(f); while (this.frames.length > 200) this.frames.shift(); });
            if (now > this.waitEndsAt) this.start(now);
            return;
        }
        if (this.phase === 'over') { if (now > this.until) this.reset(); return; }
        if (this.phase !== 'playing') return;
        if (this.source === 'beat') {
            for (const f of this.beat.framesUntil(now + 400)) this.frame(f);
            if (this.closeAt === null && now >= this.endAt) this.close(now);
        } else {
            const ear = this.ear;
            if (this.music === 'waiting') {
                if (ear.hearing(now)) { this.music = 'on'; this.t0 = now; this.setLength(); }
                else if (!ear.everActive && now - this.startedAt > NO_EAR_MS) {
                    console.log('music: the player does not answer the audio analysis; a steady beat instead');
                    this.beatStart(now, 'noear');
                    return;
                } else if (now - this.startedAt > WAIT_MUSIC_MS) { this.finish(now, false, "The show's music did not start. Try again while a song plays."); return; }
            }
            for (const f of this.inbox.splice(0)) this.frame(f);
            if (this.t0 !== null) {
                if (ear.hearing(now)) { this.music = 'on'; this.quietSince = 0; } else { this.music = 'paused'; this.quietSince ||= now; }
                const played = now - this.t0, quiet = this.quietSince ? now - this.quietSince : 0;
                if (this.closeAt === null) {
                    if (this.endAt !== null) { if (now >= this.endAt || quiet > QUIET_GIVEUP_MS) this.close(now); }
                    else {
                        this.watchSong(now);
                        if ((quiet > QUIET_END_MS && played > SONG_MIN_MS) || quiet > QUIET_GIVEUP_MS || (this.fpp.changed && played > SONG_MIN_MS) || played > SONG_MAX_MS) this.close(now);
                    }
                }
            }
        }
        if (this.closeAt !== null && now > Math.max(this.closeAt, this.endAt ?? 0) + 800) this.finish(now, true);
    }

    saveState() { return { best: this.best, day: this.bestDay }; }
    restore(st) {
        if (st && Array.isArray(st.best) && typeof st.day === 'string') {
            this.best = st.best.filter((b) => b && typeof b.name === 'string' && Number.isInteger(b.score)).slice(0, 5).map((b) => ({ name: cleanName(b.name, 'Player'), score: b.score }));
            this.bestDay = st.day;
        }
    }

    message() {
        if (this.phase === 'idle') return `${TITLE}: catch the beats of the show's music!`;
        if (this.phase === 'waiting') return `${this.players[0].name} is waiting for players (${this.players.length} of ${this.s.maxPlayers}).`;
        if (this.phase === 'playing') {
            if (this.music === 'waiting') return "Waiting for the show's music…";
            if (this.music === 'paused') return "Waiting for the show's music…  " + this.players.map((p) => `${p.name} ${p.score}`).join('  ·  ');
            return this.t0 > Date.now() ? 'Get ready…' : this.players.map((p) => `${p.name} ${p.score}`).join('  ·  ');
        }
        if (!this.counted) return this.reason;
        const p = this.players[this.winner - 1];
        if (this.players.length === 1) return `${p.name} scored ${p.score} point${p.score === 1 ? '' : 's'}!${this.newBest ? ' Best of the day! 🏆' : ''}`;
        if (this.draw) return `A draw: ${this.players.filter((x) => x.score === p.score).map((x) => x.name).join(' & ')} with ${p.score}!`;
        return `${p.name} wins with ${p.score} points!${this.newBest ? ' Best of the day! 🏆' : ''}`;
    }

    status(now = Date.now()) {
        const s = this.s, playing = this.phase === 'playing' && this.t0 !== null;
        const notes = [];
        if (playing) for (let i = this.notes.length - 1; i >= 0 && notes.length < 80; i--) {
            const n = this.notes[i];
            if (n.at < now - 6000) break;        // made in time order, give or take: the rest are older still
            if (n.at < now - 2500) continue;
            notes.push([i, n.at - this.t0, n.lane, n.travel]);
        }
        notes.reverse();
        const passed = this.phase === 'over' ? this.total : this.phase === 'playing' ? this.passed(now) : 0;
        const fr = this.frameAt(now);
        return {
            game: this.id, mode: this.mode, title: TITLE, cols: this.cols(), lanes: this.lanes, maxPlayers: s.maxPlayers, waitEndsAt: this.waitEndsAt,
            players: this.players.map((p) => ({ id: p.id, name: p.name, left: p.left, shake: p.shake })),
            score: this.players.map((p) => p.score), combo: this.players.map((p) => p.combo),
            perfect: this.players.map((p) => p.perfect), good: this.players.map((p) => p.good), maxCombo: this.players.map((p) => p.maxCombo),
            miss: this.players.map((p) => Math.max(0, passed - p.perfect - p.good)), notesSoFar: passed,
            winner: this.winner, draw: this.draw, counted: this.counted,
            source: this.source || (this.showSource() ? 'show' : 'beat'), why: this.why, compat: Game.compat, music: this.music, bpm: s.bpm, shakeOk: s.shake,
            // the notes near now while the song is on: [id, ms after t0, lane, fall ms]; t0 is the player computer's clock (the phones follow it)
            t0: playing ? this.t0 : null, notes,
            endsIn: playing && this.endAt !== null ? this.endAt - this.t0 : null, songMode: this.endAt === null,
            bass: fr ? Math.round(((fr.bands[0] + fr.bands[1]) / 2) * 100) / 100 : 0,
            perfectMs: PERFECT_MS, goodMs: GOOD_MS, level: s.level,
            best: this.bestDay === day(now) ? this.best : [],
        };
    }

    /** the frame sounding at `now` (the lights pulse to it) */
    frameAt(now) {
        const f = this.frames;
        for (let i = f.length - 1; i >= 0; i--) if (f[i].at <= now) return now - f[i].at < 500 ? f[i] : null;
        return null;
    }

    /** the last onset heard by now (the line pulses on it) */
    lastOnset(now) {
        const f = this.frames;
        for (let i = f.length - 1; i >= 0; i--) if (f[i].at <= now && f[i].onset) return f[i].at;
        return -Infinity;
    }

    render(out, w, h, now) {
        const set = painter(out, w, h), L = this.lanes, cols = this.cols().map(hexRgb), t = now / 1000;
        const lw = w / L, gap = lw >= 3 ? 1 : 0, hy = h >= 10 ? h - 2 : h - 1;
        const laneOf = (x) => Math.min(L - 1, Math.floor(x / lw));
        const lane = (l, y, c, k) => { for (let x = Math.floor(l * lw); x <= Math.floor((l + 1) * lw) - 1 - gap; x++) set(x, y, c, k); };
        if (this.phase === 'over') {   // a shower of the lane colours (the winner's colour more)
            const wc = this.counted && this.players.length > 1 && !this.draw ? (this.winner - 1) % L : -1;
            for (let i = 0; i < (w * h) / 5; i++) {
                const r = Math.sin(i * 12.9898 + Math.floor(t * 8) * 78.233) * 43758.5453, f = r - Math.floor(r);
                set(Math.floor(f * w), Math.floor(((f * 977) % 1) * h), cols[wc >= 0 && i % 2 ? wc : i % L], 0.4 + 0.6 * ((f * 31) % 1));
            }
            return;
        }
        const fr = this.frameAt(now), level = fr ? Math.min(1, fr.level * 2.5) : 0, bass = fr ? (fr.bands[0] + fr.bands[1]) / 2 : 0;
        const calm = this.phase === 'waiting' || this.t0 === null || now < this.t0 || this.music === 'paused';
        if (calm) {
            // the gentle look before the song (and while the music pauses): slow waves of the lane colours, never dark,
            // a little brighter with whatever sound there is
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
                const v = 0.18 + 0.06 * Math.sin(t * 1.3 + y * 0.45 - x * 0.18) + 0.04 * Math.sin(t * 0.7 + x * 0.3) + 0.25 * level;
                set(x, y, cols[laneOf(x)], v);
            }
        } else {
            // the background breathes with the bass
            const k = 0.025 + 0.14 * bass;
            for (let y = 0; y < hy; y++) for (let x = 0; x < w; x++) set(x, y, cols[laneOf(x)], k);
            for (let l = 0; l < L; l++) for (let y = 0; y < hy; y++) lane(l, y, cols[l], k + 0.04);
        }
        if (this.phase === 'waiting') {   // a lane lights up for each player in
            for (let l = 0; l < L; l++) lane(l, hy, cols[l], l < this.players.length ? 0.6 + 0.4 * Math.sin(t * 5 + l) : 0.15);
            return;
        }
        if (this.phase !== 'playing') return;
        // the line: pulses on each beat heard (the count-in: a slow blink)
        const pulse = this.t0 === null || now < this.t0 ? (Math.floor(now / 400) % 2 ? 0.5 : 0.15) : Math.max(0, 1 - (now - this.lastOnset(now)) / 250);
        for (let l = 0; l < L; l++) {
            const f = Math.max(0, 1 - (now - this.flash[l]) / 250);
            lane(l, hy, f > 0 ? [255, 255, 255].map((v, i) => cols[l][i] + (v - cols[l][i]) * f * 0.6) : cols[l], Math.min(1, 0.3 + 0.5 * pulse + f));
            if (f > 0) { lane(l, hy - 1, cols[l], f * 0.7); if (hy + 1 < h) lane(l, hy + 1, cols[l], f); }
        }
        if (this.t0 === null) return;
        const nh = Math.max(1, Math.round(h / 16));
        for (let i = this.notes.length - 1; i >= 0; i--) {
            const n = this.notes[i], dt = n.at - now;
            if (dt < -2000) break;               // the older ones are gone (the notes are made in time order, give or take)
            if (dt > n.travel || dt < -400 || this.hitBy[i]) continue;
            const y = Math.round(hy - (dt / n.travel) * hy), k = dt < -GOOD_MS ? 0.25 : 1;   // missed: dim, falling past the line
            for (let r = 0; r < nh; r++) lane(n.lane, y - r, cols[n.lane], k);
        }
    }
}
