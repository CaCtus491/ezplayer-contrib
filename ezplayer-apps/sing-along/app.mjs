// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Sing-Along Lyrics: while the show plays a song, the visitors' phones show its lyrics in time (karaoke style) and,
 * when the host wants, a matrix of the show shows the word or the line being sung. This is the app itself: the
 * settings, which lyrics go with the song playing, what the matrix shows and what the phones are told. runner.mjs does
 * the talking to the player; nowplaying.mjs reads what plays; lyrics.mjs finds and reads the lyrics; matrix.mjs draws.
 *
 * The phones get the lyrics once per song (the public "lyrics" document, or, when a phone cannot read it, in the status
 * for a few seconds) and then only small updates of where the song is.
 */

import crypto from 'node:crypto';
import { hexRgb } from './lights.mjs';
import { THEME } from './theme.mjs';
import { view, span } from './timeline.mjs';
import { parseManual, matchManual, xsqIndex, xsqReader, baseName } from './lyrics.mjs';
import { Painter, drawLyrics, Idle } from './matrix.mjs';

export const minSize = { w: 16, h: 8 };
const LIGHTS = ['off', 'word', 'line'];
const DEFAULTS = { target: '', lights: 'word', wordColor: THEME.wordColor ?? 'ffd23f', restColor: THEME.restColor ?? '8fa8ff',
    idleColor: THEME.idleColor ?? '2bb7ff', idle: true, idleText: THEME.idleText ?? 'Sing along!', offsetMs: 0, useXsq: true,
    track: '', showFolder: '', manual: '' };
const hex = (v, d) => (typeof v === 'string' && /^#?[0-9a-fA-F]{6}$/.test(v) ? v.replace('#', '').toLowerCase() : d);
const txt = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f]/g, '').slice(0, n) : '');

export function cleanSettings(raw) {
    const s = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim().slice(0, 200);
    if (LIGHTS.includes(raw.lights)) s.lights = raw.lights;
    for (const k of ['wordColor', 'restColor', 'idleColor']) s[k] = hex(raw[k], s[k]);
    for (const k of ['idle', 'useXsq']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    if (typeof raw.idleText === 'string') s.idleText = txt(raw.idleText, 60).replace(/\s+/g, ' ').trim();
    const off = typeof raw.offsetMs === 'string' && raw.offsetMs.trim() !== '' ? Number(raw.offsetMs) : raw.offsetMs;
    if (typeof off === 'number' && Number.isFinite(off)) s.offsetMs = Math.round(Math.min(10000, Math.max(-10000, off)));
    if (typeof raw.track === 'string') s.track = txt(raw.track, 80).trim();
    if (typeof raw.showFolder === 'string') s.showFolder = txt(raw.showFolder, 400).trim();
    if (typeof raw.manual === 'string') s.manual = txt(raw.manual, 200_000);
    return s;
}

const NO_SONG = { id: '', title: '', lyrics: null, key: '', source: '', file: '' };

export class App {
    constructor(s, { showFolder = '' } = {}) {
        this.envFolder = showFolder;
        this.index = xsqIndex();
        this.read = xsqReader();
        this.manual = { text: null, songs: [] };
        this.cur = NO_SONG;          // the song playing and its lyrics
        this.looking = null;         // the lyrics being looked for: { id }
        this.checkedAt = 0;
        this.sig = '';
        this.withPlay = -1; this.with = new Set();   // the phones singing along with this song
        this.fullUntil = 0;          // the lyrics go in the status until then (a phone could not read the document)
        this.usesBy = {};            // phones that sang along, for the statistics (runner.mjs sends them)
        this.idle = new Idle();
        this.problem = '';
        this.setSettings(s);
    }

    get root() { return this.s.showFolder || this.envFolder; }

    setSettings(s) {
        this.s = s;
        this.index.setRoot(this.root);
        if (this.manual.text !== s.manual) this.manual = { text: s.manual, songs: parseManual(s.manual) };
        const sig = JSON.stringify([s.manual, s.useXsq, s.track, this.root]);
        if (sig !== this.sig) { this.sig = sig; this.checkedAt = 0; this.cur = { ...this.cur, id: '' }; }   // looked for again
    }

    /** the lyrics for what plays (looked for when the song changes, and again every 15 s in case the sequence was saved) */
    update(np, now) {
        if (np.state === 'idle') { if (this.cur !== NO_SONG) this.cur = NO_SONG; return; }
        const id = `${np.seq}|${np.song}`;
        if (this.looking) return;
        if (id === this.cur.id && (now - this.checkedAt < 15_000 || this.cur.source === 'manual')) return;
        this.checkedAt = now;
        const look = { id };
        this.looking = look;
        this.find(np.seq, np.song).then((r) => {
            if (this.looking !== look) return;
            const key = r.lyrics ? crypto.createHash('sha1').update(JSON.stringify([r.title, r.lyrics])).digest('hex').slice(0, 12) : '';
            if (key !== this.cur.key || id !== this.cur.id || r.title !== this.cur.title) this.cur = { id, ...r, key };
        }).catch((e) => {
            this.problem = `Could not read the lyrics: ${e.message}`;
            console.log(this.problem);
            this.cur = { ...NO_SONG, id, title: baseName(np.song) || baseName(np.seq) };
        }).finally(() => { if (this.looking === look) this.looking = null; });
    }

    async find(seq, song) {
        const names = [baseName(seq), baseName(song)].filter(Boolean);
        let title = baseName(song) || baseName(seq), lyrics = null, source = '', file = '';
        this.problem = '';
        const m = matchManual(this.manual.songs, names);
        if (m) { title = m.name; lyrics = m.lyrics; source = 'manual'; }
        if (this.s.useXsq && this.root && (seq || song)) {
            file = await this.index.find(baseName(seq) || baseName(song));
            if (file) {
                const r = await this.read(file, this.s.track);
                if (!m && r.song) title = r.artist ? `${r.song} – ${r.artist}` : r.song;
                if (!lyrics && r.lyrics) { lyrics = r.lyrics; source = 'xsq'; }
            }
        }
        return { title: String(title).slice(0, 100), lyrics, source, file };
    }

    /** the lyrics' document for the phones, when it changed */
    doc() {
        const c = this.cur;
        if (!c.key) return null;
        return { key: c.key, song: c.title, kind: c.lyrics.kind, lines: c.lyrics.lines };
    }

    lyricTime(np) { return np.ms + this.s.offsetMs; }

    /** what the matrix shows now: 'song', 'idle' or '' (the show has it) */
    wants(np) {
        const s = this.s;
        if (s.lights === 'off' || !s.target) return '';
        if (np.state === 'idle') return s.idle ? 'idle' : '';
        const lyr = this.cur.lyrics;
        if (!lyr || lyr.kind !== 'timed' || this.cur.id !== `${np.seq}|${np.song}`) return '';
        const sp = span(lyr), t = this.lyricTime(np);
        if (t < sp.s - 1500 || t > sp.e + 1500) return '';
        return view(lyr, t).state === 'music' ? '' : 'song';   // a long stretch of music: the show has the matrix meanwhile
    }

    render(out, w, h, np, now) {
        if (!this.p || this.p.w !== w || this.p.h !== h) this.p = new Painter(w, h);
        const s = this.s, p = this.p;
        if (np.state === 'idle') this.idle.draw(p, now, hexRgb(s.idleColor), s.idleText, hexRgb(s.wordColor));
        else if (this.cur.lyrics) drawLyrics(p, this.cur.lyrics, this.lyricTime(np), s.lights, { word: hexRgb(s.wordColor), rest: hexRgb(s.restColor) }, now / 1000);
        else p.glow(hexRgb(s.restColor), now / 1000, 0.35);
        out.set(p.buf.subarray(0, out.length));
    }

    handle(client, d, now, np) {
        if (d.type === 'need') { this.fullUntil = now + 10_000; return ''; }
        if (d.type === 'with') {
            if (!this.cur.key || d.play !== np.play || np.state === 'idle') return '';
            if (this.withPlay !== np.play) { this.withPlay = np.play; this.with = new Set(); }
            if (!this.with.has(client) && this.with.size < 5000) { this.with.add(client); this.usesBy.song = (this.usesBy.song ?? 0) + 1; }
        }
        return '';
    }

    /** what the phones are told: small, except the lyrics themselves for a few seconds when a phone asked for them */
    status(np, now) {
        const c = this.cur, playing = np.state !== 'idle';
        const live = playing && c.id === `${np.seq}|${np.song}`;
        const st = {
            phase: playing ? 'song' : 'idle', players: [],
            song: playing ? (c.title || baseName(np.song) || baseName(np.seq)) : '',
            key: live ? c.key : '', kind: live && c.lyrics ? c.lyrics.kind : '', run: np.run, paused: np.state === 'paused',
            pos: Math.round(this.lyricTime(np)), t: now, play: np.play,
            n: this.withPlay === np.play && playing ? this.with.size : 0,
            looking: playing && !live,
        };
        if (now < this.fullUntil && live && c.key) st.lyr = this.doc();
        if (!np.ok) st.message = 'Cannot see what the show is playing right now.';
        else if (!playing) st.message = 'Waiting for the next song…';
        else if (!live) st.message = 'Looking for the lyrics…';
        else if (!c.key) st.message = 'No lyrics for this song: enjoy the show!';
        else st.message = np.state === 'paused' ? 'The song is paused.' : '';
        if (!playing && !this.root && !this.manual.songs.length) { st.phase = 'unconfigured'; st.message = 'No lyrics to show yet: the host adds them in the app settings.'; }
        return st;
    }
}
