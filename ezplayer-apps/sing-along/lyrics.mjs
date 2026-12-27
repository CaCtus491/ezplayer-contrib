// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Where the lyrics come from:
 *   - the xLights sequence (.xsq) of the song playing: its lyric timing track (layer 1 phrases, layer 2 words, layer 3
 *     phonemes, not used), found in the show folder by the name of the .fseq playing;
 *   - the host's own lyrics in the settings: songs by name, in LRC ("[mm:ss.xx] line", words "<mm:ss.xx>") or as plain
 *     text (shown whole, without timing).
 * Only *.xsq files are ever opened in the show folder (read as a stream, never whole); Backup folders are skipped, and so
 * is any showplay_config*.json by name. The parsed sequences are kept by file time, so a sequence is read again only
 * when it is saved again.
 */

import fs from 'node:fs';
import path from 'node:path';

const MAX_LINES = 600, MAX_WORDS = 60, MAX_LINE = 200, MAX_WORD = 40;
const clip = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

/** a name for matching: lower case, no accents, letters and digits only, no file extension */
export function norm(s) {
    return String(s ?? '').replace(/\.(fseq|xsq|mp3|wav|ogg|m4a|flac|aac|mp4)$/i, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toLowerCase().replace(/[^a-z0-9]+/g, '');
}
/** a file name without its folder and extension */
export const baseName = (f) => String(f ?? '').split(/[\\/]/).pop().replace(/\.[^.]*$/, '');

// ---- words spread over a line when only the line has a time ----
/** words of a line with no word timing: spread over the line by their length (a guess, shown the same way) */
export function spreadWords(text, s, e) {
    const words = clip(text, MAX_LINE).split(' ').filter(Boolean).slice(0, MAX_WORDS);
    if (!words.length) return [];
    const total = words.reduce((a, w) => a + w.length + 1, 0);
    let at = s;
    return words.map((w) => {
        const d = (e - s) * (w.length + 1) / total, r = { s: Math.round(at), e: Math.round(at + d), t: w.slice(0, MAX_WORD) };
        at += d;
        return r;
    });
}

/** lines in order, clean, each with words: what every source gives */
function finish(lines) {
    const out = [];
    for (const L of lines.filter((x) => Number.isFinite(x.s) && Number.isFinite(x.e) && x.e > x.s).sort((a, b) => a.s - b.s)) {
        let w = (L.w || []).filter((x) => x.t && Number.isFinite(x.s) && Number.isFinite(x.e) && x.e > x.s).sort((a, b) => a.s - b.s).slice(0, MAX_WORDS)
            .map((x) => ({ s: Math.round(x.s), e: Math.round(x.e), t: clip(x.t, MAX_WORD) })).filter((x) => x.t);
        const t = clip(L.t, MAX_LINE) || w.map((x) => x.t).join(' ');
        if (!t) continue;
        if (!w.length) w = spreadWords(t, L.s, L.e);
        // a line ends where the next one starts at the latest
        const prev = out[out.length - 1];
        if (prev && prev.e > L.s) { prev.e = Math.max(prev.s + 1, Math.round(L.s)); for (const x of prev.w) { x.e = Math.min(x.e, prev.e); x.s = Math.min(x.s, x.e - 1); } }
        out.push({ s: Math.round(L.s), e: Math.round(L.e), t, w });
        if (out.length >= MAX_LINES) break;
    }
    return out.length ? { kind: 'timed', lines: out } : null;
}

// ---- the host's lyrics (LRC or plain text) ----
const TIME = /\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/y;
const toMs = (m, s) => Math.round((Number(m) * 60 + Number(String(s).replace(':', '.'))) * 1000);

/** LRC text -> lyrics (timed), or plain text (no time anywhere) -> { kind: 'plain' } */
export function parseLrc(text) {
    const rows = String(text ?? '').replace(/\r/g, '').split('\n');
    let offset = 0;
    const stamped = [], plain = [];
    for (const raw of rows) {
        const row = raw.trim();
        const tag = /^\[([a-z#]+):(.*)\]$/i.exec(row);
        if (tag && !/^\d/.test(tag[1])) { if (tag[1].toLowerCase() === 'offset') offset = Number(tag[2]) || 0; continue; }
        const times = [];
        TIME.lastIndex = 0;
        let i = 0, m;
        for (;;) { TIME.lastIndex = i; m = TIME.exec(row); if (!m) break; times.push(toMs(m[1], m[2])); i = TIME.lastIndex; }
        const rest = row.slice(i);
        if (times.length) for (const t of times) stamped.push({ t, rest });
        else if (row || (plain.length && plain[plain.length - 1])) plain.push(clip(row, MAX_LINE));   // one empty line between verses
    }
    while (plain.length && !plain[plain.length - 1]) plain.pop();
    if (!stamped.length) return plain.length ? { kind: 'plain', lines: plain.slice(0, MAX_LINES).map((t) => ({ t })) } : null;
    stamped.sort((a, b) => a.t - b.t);
    const lines = [];
    for (let k = 0; k < stamped.length; k++) {
        const { t, rest } = stamped[k];
        const nextAt = k + 1 < stamped.length ? stamped[k + 1].t : Infinity;
        // words: "<mm:ss.xx>word <mm:ss.xx>word <mm:ss.xx>" (a last time with no word ends the last word)
        const parts = rest.split(/<(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)>/);
        const words = [];
        let lead = clip(parts[0], MAX_LINE), endAt = null;
        for (let p = 1; p + 2 <= parts.length; p += 3) {
            const at = toMs(parts[p], parts[p + 1]), wt = clip(parts[p + 2], MAX_LINE);
            if (words.length && words[words.length - 1].e === null) words[words.length - 1].e = at;
            if (wt) words.push({ s: at, e: null, t: wt }); else endAt = at;
        }
        const text = [lead, ...words.map((w) => w.t)].filter(Boolean).join(' ');
        if (!text) continue;   // an empty line: the line before ends here (music)
        // how long a line is sung when nothing says: its words at a steady pace, never past the next line
        const guess = Math.max(1200, text.split(' ').length * 450 + 300);
        let e = Math.min(nextAt, endAt ?? (words.length ? (words[words.length - 1].e ?? words[words.length - 1].s + 600) : t + guess));
        if (!Number.isFinite(e) || e <= t) e = Math.min(nextAt, t + guess);
        let w;
        if (words.length) {
            if (words[words.length - 1].e === null) words[words.length - 1].e = Math.max(words[words.length - 1].s + 200, e);
            // words of the lead text (before the first word time): spread from the line's start to the first word
            w = [...(lead ? spreadWords(lead, t, Math.max(t + 1, words[0].s)) : []), ...words];
            e = Math.max(e, w[w.length - 1].e);
        }
        lines.push({ s: t - offset, e: e - offset, t: text, w: w ? w.map((x) => ({ ...x, s: x.s - offset, e: x.e - offset })) : null });
    }
    return finish(lines);
}

/**
 * The host's songs: a line "# Song name" starts each one (an LRC "[ti:Song name]" names it too when it has no "#" line),
 * then its lyrics. -> [{ name, key (norm), lyrics }]
 */
export function parseManual(text) {
    const songs = [];
    let cur = null;
    const flush = () => {
        if (!cur) return;
        if (!cur.name) { const ti = /^\s*\[ti:(.*)\]\s*$/im.exec(cur.rows.join('\n')); if (ti) cur.name = clip(ti[1], 80); }
        const lyrics = parseLrc(cur.rows.join('\n'));
        if (cur.name && lyrics && norm(cur.name)) songs.push({ name: cur.name, key: norm(cur.name), lyrics });
    };
    for (const row of String(text ?? '').replace(/\r/g, '').split('\n')) {
        const h = /^\s*#\s*(.*)$/.exec(row);
        if (h) { flush(); cur = { name: clip(h[1], 80), rows: [] }; continue; }
        if (!cur) cur = { name: '', rows: [] };
        cur.rows.push(row);
    }
    flush();
    return songs.slice(0, 200);
}

/** the host's song for what plays: the same name, or the playing name containing it (the longest wins) */
export function matchManual(songs, names) {
    const keys = names.map(norm).filter(Boolean);
    if (!keys.length) return null;
    let best = null;
    for (const s of songs) {
        const exact = keys.includes(s.key);
        const part = s.key.length >= 4 && keys.some((k) => k.includes(s.key) || (k.length >= 4 && s.key.includes(k)));
        const score = exact ? 1e6 : part ? s.key.length : -1;
        if (score >= 0 && (!best || score > best.score)) best = { score, song: s };
    }
    return best ? best.song : null;
}

// ---- xLights sequences ----
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unxml = (s) => String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e] ?? m));
const attrs = (tag) => { const o = {}; for (const m of tag.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)) o[m[1]] = unxml(m[2]); return o; };

/** a timing element's layers: [[{ s, e, t }]] */
function timingLayers(body) {
    const layers = [];
    for (const m of body.matchAll(/<EffectLayer\b[^>]*?(?:\/>|>([\s\S]*?)<\/EffectLayer>)/g)) {
        const list = [];
        for (const e of (m[1] ?? '').matchAll(/<Effect\b([^>]*?)\/?>/g)) {
            const a = attrs(e[1]), s = Number(a.startTime), en = Number(a.endTime);
            if (Number.isFinite(s) && Number.isFinite(en) && en > s) list.push({ s, e: en, t: clip(a.label ?? '', MAX_LINE) });
            if (list.length > 20000) break;
        }
        layers.push(list.sort((x, y) => x.s - y.s));
        if (layers.length >= 3) break;
    }
    return layers;
}

const STRUCTURE = /^(intro|verse|chorus|pre-?chorus|bridge|outro|break|breakdown|solo|instrumental|interlude|hook|drop|build|build-?up|end|ending|start|refrain|coda|tag|vamp|[a-z]?\d*|\d+[a-z]?)\s*\d*$/i;
const wordy = (list) => {
    const labelled = list.filter((x) => /\p{L}/u.test(x.t));
    if (labelled.length < 2 || labelled.length < list.length * 0.5) return 0;
    if (labelled.every((x) => STRUCTURE.test(x.t))) return 0;   // a song structure track (Intro, Verse, Chorus…)
    return labelled.length;
};

/** the timing track that holds the lyrics: the one named, else one named like "Lyrics", else the most wordy */
export function pickTrack(timings, wanted = '') {
    if (wanted) {
        const t = timings.find((x) => x.name.toLowerCase() === wanted.toLowerCase());
        return t && t.layers.length ? t : null;
    }
    let best = null;
    for (const t of timings) {
        const n0 = wordy(t.layers[0] ?? []);
        if (!n0) continue;
        const words = t.layers[1] && wordy(t.layers[1]) ? 1 : 0;
        const score = (/lyric|vocal|sing|words|letra/i.test(t.name) ? 1000 : 0) + words * 500 + Math.min(n0, 400);
        if (!best || score > best.score) best = { score, t };
    }
    return best ? best.t : null;
}

/** a lyric track -> lyrics: phrases with their words (a track of words only is cut into lines at the pauses) */
export function trackLyrics(track) {
    const [l0 = [], l1 = []] = track.layers;
    const phrases = l0.filter((x) => x.t), words = l1.filter((x) => x.t);
    const avgWords = phrases.length ? phrases.reduce((a, p) => a + p.t.split(' ').length, 0) / phrases.length : 0;
    if (phrases.length && !words.length && avgWords < 1.3 && phrases.length > 12) {
        // one layer of single words: lines of up to 7 words, cut where the singer pauses
        const lines = [];
        let cur = null;
        for (const w of phrases) {
            if (!cur || w.s - cur.e > 700 || cur.w.length >= 7) { cur = { s: w.s, e: w.e, w: [] }; lines.push(cur); }
            cur.w.push(w); cur.e = w.e;
        }
        return finish(lines.map((L) => ({ ...L, t: L.w.map((x) => x.t).join(' ') })));
    }
    const lines = phrases.map((p) => ({ s: p.s, e: p.e, t: p.t, w: [] }));
    let k = 0;
    for (const w of words) {
        while (k < lines.length && lines[k].e <= w.s + 20) k++;
        let j = k;
        if (j < lines.length && lines[j].s > w.s + 50) j = -1;   // a word outside any phrase
        if (j >= 0 && j < lines.length) lines[j].w.push(w);
    }
    return finish(lines);
}

/**
 * Reads a .xsq as a stream: the song's title and artist (<head>) and the timing tracks of <ElementEffects>; the models'
 * effects are skipped without being kept. -> { song, artist, timings: [{ name, layers }] }
 */
export async function readXsq(file) {
    const timings = [];
    let song = '', artist = '', headDone = false, mode = 'pre', buf = '';
    const MAX_KEEP = 32 * 1024 * 1024;   // a timing element larger than this is not a lyric track
    const stream = fs.createReadStream(file, { encoding: 'utf8', highWaterMark: 1 << 18 });
    try {
        outer: for await (const chunk of stream) {
            buf += chunk;
            for (;;) {
                if (mode === 'pre') {
                    if (!headDone) {
                        const he = buf.indexOf('</head>');
                        const part = he >= 0 ? buf.slice(0, he) : buf;
                        const sm = /<song>([^<]*)<\/song>/.exec(part), am = /<artist>([^<]*)<\/artist>/.exec(part);
                        if (sm) song = clip(unxml(sm[1]), 80);
                        if (am) artist = clip(unxml(am[1]), 80);
                        if (he >= 0 || buf.length > (1 << 20)) headDone = true;
                    }
                    const i = buf.indexOf('<ElementEffects');
                    if (i < 0) { if (headDone) buf = buf.slice(-24); continue outer; }
                    buf = buf.slice(i + 15); mode = 'list';
                }
                if (mode === 'skip') {   // inside a model's element: only its end is looked for
                    const c = buf.indexOf('</Element>');
                    if (c < 0) { buf = buf.slice(-12); continue outer; }
                    buf = buf.slice(c + 10); mode = 'list';
                }
                if (mode === 'list') {
                    const st = buf.search(/<Element[\s>]/), end = buf.indexOf('</ElementEffects>');
                    if (end >= 0 && (st < 0 || end < st)) break outer;
                    if (st < 0) { buf = buf.slice(-24); continue outer; }
                    const gt = buf.indexOf('>', st);
                    if (gt < 0) { buf = buf.slice(st); continue outer; }
                    const tag = buf.slice(st, gt + 1), a = attrs(tag);
                    if (tag.endsWith('/>')) { buf = buf.slice(gt + 1); continue; }
                    if (a.type !== 'timing') { buf = buf.slice(gt + 1); mode = 'skip'; continue; }
                    const c = buf.indexOf('</Element>', gt);
                    if (c < 0) { if (buf.length - st > MAX_KEEP) { buf = buf.slice(gt + 1); mode = 'skip'; continue; } buf = buf.slice(st); continue outer; }
                    timings.push({ name: clip(a.name ?? '', 80), layers: timingLayers(buf.slice(gt + 1, c)) });
                    buf = buf.slice(c + 10);
                }
            }
        }
    } finally { stream.destroy(); }
    return { song, artist, timings };
}

// ---- finding the sequence in the show folder ----
const SKIP_DIR = /^(backup.*|\..*|node_modules|apps|apps-data|\$recycle\.bin|system volume information)$/i;
const NEVER = /^showplay_config.*\.json$/i;   // never opened, never even looked at

/** a list of the show folder's .xsq files by name (lower case base name -> [paths]), walked again when asked for a
 *  name it does not have (at most every 30 s) and every 5 minutes */
export function xsqIndex() {
    let root = '', map = new Map(), walkedAt = -Infinity, walking = null;
    async function walk(dir) {
        const found = new Map();
        let seen = 0;
        const go = async (d, depth) => {
            let list;
            try { list = await fs.promises.readdir(d, { withFileTypes: true }); } catch { return; }
            for (const e of list) {
                if (++seen > 20000) return;
                if (NEVER.test(e.name)) continue;
                if (e.isDirectory()) { if (depth < 5 && !SKIP_DIR.test(e.name)) await go(path.join(d, e.name), depth + 1); }
                else if (e.isFile() && /\.xsq$/i.test(e.name)) {
                    const k = e.name.replace(/\.xsq$/i, '').toLowerCase();
                    if (!found.has(k)) found.set(k, []);
                    found.get(k).push({ file: path.join(d, e.name), depth });
                }
            }
        };
        await go(dir, 0);
        return found;
    }
    async function refresh(force) {
        if (!root) { map = new Map(); return; }
        if (!force && Date.now() - walkedAt < 30_000) return;
        if (!walking) walking = walk(root).then((m) => { map = m; walkedAt = Date.now(); }).finally(() => { walking = null; });
        await walking;
    }
    return {
        setRoot(dir) { if (dir !== root) { root = dir; map = new Map(); walkedAt = -Infinity; } },
        get root() { return root; },
        /** the .xsq for a sequence name (the .fseq's base name): the same name, else the same letters and digits */
        async find(name) {
            if (!root || !name) return null;
            if (Date.now() - walkedAt > 300_000) await refresh(true);
            const pick = () => {
                const k = baseName(name).toLowerCase();
                let list = map.get(k);
                if (!list) { const n = norm(k); for (const [kk, v] of map) if (n && norm(kk) === n) { list = v; break; } }
                if (!list) return null;
                return [...list].sort((a, b) => a.depth - b.depth)[0].file;   // the one nearest the show folder
            };
            let f = pick();
            if (!f) { await refresh(false); f = pick(); }
            return f;
        },
    };
}

/** lyrics of a .xsq, kept by file time and size: { song, artist, lyrics (null: no lyric track), track } */
export function xsqReader() {
    const cache = new Map();
    return async (file, wanted = '') => {
        const st = await fs.promises.stat(file);
        const k = file + '|' + wanted, c = cache.get(k);
        if (c && c.mtime === st.mtimeMs && c.size === st.size) return c.r;
        const x = await readXsq(file);
        const track = pickTrack(x.timings, wanted);
        const r = { song: x.song, artist: x.artist, lyrics: track ? trackLyrics(track) : null, track: track?.name ?? '' };
        if (cache.size > 100) cache.clear();
        cache.set(k, { mtime: st.mtimeMs, size: st.size, r });
        return r;
    };
}
