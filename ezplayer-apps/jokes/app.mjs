// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Jokes: a visitor taps "Tell me a joke!" and the show tells one. A narrator introduces it, then two characters talk
 * (the set-up, the reply, the punchline) and everybody laughs. Each line scrolls on a matrix in the speaker's colour
 * while the speaker's mouth moves:
 *   - a singing model of the show (a face of the "node range" type in xLights) moves its mouth with the letters;
 *   - another model (or a group) chosen for a character glows in the character's colour while it speaks;
 *   - a character with no model of its own is drawn on the matrix, above the text, looking like its kind of voice.
 * With no models at all, the three are drawn on the matrix. Jokes: the built-in ones, the owner's own, and (optional)
 * jokes from JokeAPI, family-safe, through the word filter. The lines are also said out loud (voice.mjs): each character
 * in its own kind of voice (a woman, a man, a girl, a boy, a deep Santa, an elf, a robot; American or British), on the show's speakers through
 * EZPlayer, and the mouths then follow the sound.
 */

import { num, cleanName } from './multi-helpers.mjs';
import { geomsFor, showXml, xmlAttr } from './models.mjs';
import { plain, isBad, setBadExtra } from './lights.mjs';
import { THEME } from './theme.mjs';
import { CATS, OWN, Decks, builtIn, ownJokes, scene, onlineUrl, fromOnline, ONLINE_NAME, catsFor, LANGS } from './jokes.mjs';
import { MOUTHS, speech, laughShape, openOf, drawCharacter, layout, Line } from './draw.mjs';
import { speakAll, jokeClip, mouthTrack, VOICE_KEYS, ACCENT_KEYS, kindOf, FPS } from './voice.mjs';
import { playSound, busFor, closeAudio } from './audio.mjs';

const ROLES = ['N', 'A', 'B'];
const GAP = 0.45, LAUGH = 2.6, BETWEEN = 1500;
const SPEEDS = { slow: 14, normal: 22, fast: 32 };
const SOURCES = { builtin: 'The built-in jokes and yours', own: 'Only yours', online: 'Built-in, yours and from the internet' };
const INTROS = ['Joke time!', 'Here comes a joke!', 'Get ready to laugh!', 'Listen to this one!', 'Are you ready? A joke!'];
const INTROS_FOR = ['A joke for {name}!', '{name} asked for a joke!', 'This one is for {name}!'];
const CLOSERS = ['Ba-dum-tss!', 'Ha ha ha!', 'Good one!', 'Oh no, that was terrible!', THEME.laugh ?? 'Ho ho ho!', 'I laughed so hard!'];
// the narrator in Portuguese (the jokes' language)
const INTROS_PT = ['Hora da piada!', 'Aí vem uma piada!', 'Preparem-se para rir!', 'Ouçam esta!', 'Prontos? Uma piada!'];
const INTROS_FOR_PT = ['Uma piada para {name}!', '{name} pediu uma piada!', 'Esta é para {name}!'];
const CLOSERS_PT = ['Ba-dum-tss!', 'Ah ah ah!', 'Boa!', 'Ai, esta foi mesmo má!', 'Ho ho ho!', 'Ri-me tanto!'];
const NAMES = THEME.names ?? ['Jingle', 'Jangle'], COLS = THEME.cols ?? ['ff3b3b', '39d353', 'ffd23f'];
const DEFAULTS = { target: '', propN: '', propA: '', propB: '', source: 'builtin', own: '', cats: CATS.map(([k]) => k), pickCat: true,
    nameN: 'Narrator', nameA: NAMES[0], nameB: NAMES[1], colN: COLS[2], colA: COLS[0], colB: COLS[1], speed: 'normal', intro: true, laugh: true,
    waitSecs: 60, queueMax: 5, everyMins: 0, badWords: '',
    voice: true, voiceN: 'woman', voiceA: 'man', voiceB: 'girl', accentN: 'gb', accentA: 'us', accentB: 'us', voiceBus: 'immediate', piHost: '', piKey: '', volume: 100, voiceLang: 'en', voiceEngine: 'auto', piperDir: '', jokesLang: 'en' };
const ENGINES = { auto: 1, system: 1 };
const BUSES = { immediate: 1, main: 1, local: 1, pi: 1 };

const hex = (v, d) => (typeof v === 'string' && /^#?[0-9a-fA-F]{6}$/.test(v) ? v.replace('#', '').toLowerCase() : d);
const rgb = (h) => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
const pickOne = (l) => l[Math.floor(Math.random() * l.length)];

export function cleanSettings(raw) {
    const s = { ...DEFAULTS, cats: [...DEFAULTS.cats] };
    if (!raw || typeof raw !== 'object') return s;
    for (const [k, lo, hi] of [['waitSecs', 0, 3600], ['queueMax', 1, 20], ['everyMins', 0, 240], ['volume', 5, 100]]) s[k] = Math.round(num(raw[k], lo, hi, s[k]));
    for (const k of ['target', 'propN', 'propA', 'propB']) if (typeof raw[k] === 'string') s[k] = raw[k].trim().slice(0, 200);
    for (const k of ['nameN', 'nameA', 'nameB']) if (typeof raw[k] === 'string') s[k] = cleanName(plain(raw[k]), s[k]);
    for (const k of ['colN', 'colA', 'colB']) s[k] = hex(raw[k], s[k]);
    for (const k of ['pickCat', 'intro', 'laugh', 'voice']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    for (const k of ['voiceN', 'voiceA', 'voiceB']) if (typeof raw[k] === 'string' && (VOICE_KEYS.includes(raw[k]) || raw[k] === 'child')) s[k] = kindOf(raw[k]);   // ("child" of version 1: a girl)
    for (const k of ['accentN', 'accentA', 'accentB']) if (typeof raw[k] === 'string' && ACCENT_KEYS.includes(raw[k])) s[k] = raw[k];
    if (typeof raw.voiceBus === 'string' && Object.hasOwn(BUSES, raw.voiceBus)) s.voiceBus = raw.voiceBus;
    if (typeof raw.voiceEngine === 'string' && Object.hasOwn(ENGINES, raw.voiceEngine)) s.voiceEngine = raw.voiceEngine;
    if (typeof raw.piperDir === 'string' && !/[\0\n]/.test(raw.piperDir)) s.piperDir = raw.piperDir.trim().slice(0, 300);
    if (typeof raw.piHost === 'string' && (raw.piHost.trim() === '' || /^[\w.-]{1,253}(:\d{1,5})?$/.test(raw.piHost.trim()))) s.piHost = raw.piHost.trim();
    if (typeof raw.piKey === 'string') s.piKey = raw.piKey.trim().slice(0, 64);
    if (typeof raw.voiceLang === 'string' && /^[a-zA-Z-]{0,10}$/.test(raw.voiceLang.trim())) s.voiceLang = raw.voiceLang.trim() || 'en';
    if (LANGS.includes(raw.jokesLang)) s.jokesLang = raw.jokesLang;
    if (typeof raw.source === 'string' && Object.hasOwn(SOURCES, raw.source)) s.source = raw.source;
    if (typeof raw.speed === 'string' && Object.hasOwn(SPEEDS, raw.speed)) s.speed = raw.speed;
    if (Array.isArray(raw.cats)) s.cats = CATS.map(([k]) => k).filter((k) => raw.cats.includes(k));
    if (typeof raw.own === 'string') s.own = raw.own.slice(0, 20000);
    if (typeof raw.badWords === 'string') s.badWords = raw.badWords.slice(0, 3000);
    setBadExtra(s.badWords);
    return s;
}

/** '1-5,9,12-13' (xLights node numbers, from 1) -> [0, 1, 2, 3, 4, 8, 11, 12] */
export function nodeList(spec) {
    const out = [];
    for (const part of String(spec ?? '').split(',').map((x) => x.trim()).filter(Boolean)) {
        const m = /^(\d+)(?:-(\d+))?$/.exec(part);
        if (!m) continue;
        const a = +m[1], b = m[2] ? +m[2] : a;
        if (a > 0 && a <= b && b <= 100000) for (let i = a - 1; i < b; i++) out.push(i);
    }
    return out;
}

/** the singing models of the show: models with a node-range face (with mouths) -> { model: { face, parts } } (as in sing) */
export function facesOf(xml) {
    const out = {};
    for (const m of String(xml ?? '').matchAll(/<model\b([^>]*?)(\/?)>/g)) {
        if (m[2]) continue;
        const name = xmlAttr(m[0], 'name'), end = xml.indexOf('</model>', m.index);
        if (!name || end < 0) continue;
        const faces = [...xml.slice(m.index, end).matchAll(/<faceInfo\b[^>]*>/g)].map((f) => f[0])
            .filter((f) => xmlAttr(f, 'Type') === 'NodeRange' && (xmlAttr(f, 'Mouth-O') || xmlAttr(f, 'Mouth-AI')));
        if (!faces.length) continue;
        const attrs = (f) => [...f.matchAll(/\s([\w-]+)="([^"]*)"/g)].map((x) => [x[1], x[2]]);
        const score = (f) => attrs(f).filter(([k, v]) => v && !k.endsWith('-Color') && !['Name', 'Type', 'Description', 'CustomColors'].includes(k)).length;
        const f = faces.reduce((a, b) => (score(b) > score(a) ? b : a));
        const colours = xmlAttr(f, 'CustomColors') === '1', parts = {};
        for (const [k, v] of attrs(f)) {
            const base = k.replace(/\d+$/, '');
            if (k.endsWith('-Color') || !v || ![...MOUTHS.map((x) => 'Mouth-' + x), 'Eyes-Open', 'Eyes-Closed', 'FaceOutline'].includes(base)) continue;
            const col = colours ? xmlAttr(f, k + '-Color') ?? '' : '';
            (parts[base] ??= []).push([nodeList(v), /^#[0-9a-fA-F]{6}$/.test(col) ? col.slice(1).toLowerCase() : '']);
        }
        out[name] = { face: xmlAttr(f, 'Name'), parts };
    }
    return out;
}

/** a custom model drawn as a grid, used as the matrix through its render buffer (when its pixels fill at least half of it,
 *  as the settings page lists it), or null; very big ones are made smaller, as for a matrix */
export async function bufferGeom(base, model) {
    try {
        const r = await fetch(`${base}/api/ezp/overlays/targets?model=${encodeURIComponent(model)}&detail=submodels`, { signal: AbortSignal.timeout(10000) });
        if (!r.ok) return null;
        const t = ((await r.json()).targets ?? []).find((x) => (x.target ?? x.model) === model && !x.subModel);
        let w = t?.buffer?.width, h = t?.buffer?.height;
        if (!(w > 0 && h > 0) || t.nodeCount < 0.5 * w * h) return null;
        if (w * h > 40000) { const k = Math.sqrt(40000 / (w * h)); w = Math.max(16, Math.round(w * k)); h = Math.max(8, Math.round(h * k)); }
        return { model, fmt: 'buffer', n: w * h, w, h };
    } catch (e) { return null; }
}

export class App {
    static startTypes = ['joke'];
    statusMs = 300;

    constructor(s) {
        this.s = s; this.ready = false; this.problems = [];
        this.matrix = null; this.roles = { N: [], A: [], B: [] }; this.lay = layout(32, 16, ROLES);
        this.queue = []; this.cur = null; this.from = new Map(); this.decks = new Decks(); this.nextAt = 0; this.nextAuto = Date.now() + 60000;
        this.online = { christmas: [], general: [] }; this.fetching = {}; this.fetchAt = {}; this.seenOnline = new Set();
        this.say = speakAll; this.play = playSound; this.preparing = null;   // the voice (tests put their own)
        this.usesBy = {};   // jokes asked for, for the statistics (multi.mjs sends it)
    }

    async prepare({ base, groups }) {
        const s = this.s, problems = [];
        this.matrix = null;
        if (s.target) {
            const r = await geomsFor(base, [s.target], false);
            problems.push(...r.problems);
            let g = r.geoms[0]?.fmt === 'grid' ? r.geoms[0] : null;
            if (!g && r.geoms[0]) g = await bufferGeom(base, s.target);   // a custom model drawn as a grid (a garage door, a panel)
            if (g && g.w >= 16 && g.h >= 8) this.matrix = g;
            else if (r.geoms[0]) problems.push(`${s.target}: not a matrix of at least 16 x 8 pixels`);
        }
        const wanted = ROLES.map((k) => s['prop' + k]).filter(Boolean);
        // the faces stay read from the show's xml until the player exposes them (the rest comes from the player's API)
        const faces = wanted.length ? facesOf(showXml()) : {};
        const roles = { N: [], A: [], B: [] }, used = new Set();
        for (const k of ROLES) {
            const name = s['prop' + k];
            if (!name) continue;
            const models = Object.hasOwn(groups ?? {}, name) ? groups[name].slice(0, 32) : name.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 32);
            for (const m of models) {
                if (m === s.target) { problems.push(`${m} is the matrix: pick another model for ${s['name' + k]}`); continue; }
                if (used.has(m)) { problems.push(`${m} is used twice`); continue; }
                const r = await geomsFor(base, [m], false);
                problems.push(...r.problems.map((x) => `${s['name' + k]}: ${x}`));
                const g = r.geoms[0];
                if (!g) continue;
                used.add(m);
                const face = g.fmt === 'nodes' && Object.hasOwn(faces, m) ? faces[m] : null;
                roles[k].push({ geom: g, face, kind: g.fmt === 'grid' ? 'drawn' : face ? 'face' : 'glow' });
            }
        }
        this.roles = roles;
        this.problems = problems;
        this.relayout();
        this.ready = !!this.matrix;
        this.notReady = s.target ? `"${s.target}" cannot show the jokes: ${problems[0] ?? 'not a matrix'}.` : 'Not set up yet: pick the matrix in the app settings.';
    }

    /** where the text and the drawn characters go on the matrix */
    relayout() {
        const drawn = ['A', 'N', 'B'].filter((k) => !this.roles[k].length);
        this.lay = layout(this.matrix?.w ?? 32, this.matrix?.h ?? 16, drawn);
    }

    handle(client, d, now) {
        if (d.type !== 'joke') return '';
        const s = this.s;
        const left = Math.ceil(((this.from.get(client) ?? -Infinity) + s.waitSecs * 1000 - now) / 1000);
        if (left > 0) return `You can ask for another joke in ${left} s.`;
        if (this.queue.some((q) => q.client === client) || this.cur?.client === client) return 'Your joke is already on its way!';
        if (this.queue.length >= s.queueMax) return 'Lots of jokes waiting. Try again in a moment!';
        const cats = this.cats().map(([k]) => k);
        const cat = s.pickCat && typeof d.cat === 'string' && cats.includes(d.cat) ? d.cat : 'any';
        let name = plain(cleanName(d.name, '')).trim();
        if (name && isBad(name)) name = '';
        this.from.set(client, now);
        if (this.from.size > 2000) for (const [k, v] of this.from) if (now - v > 3600000) this.from.delete(k);
        this.queue.push({ client, name, cat });
        this.usesBy['joke'] = (this.usesBy['joke'] ?? 0) + 1;
        return '';
    }

    /** the categories visitors can pick */
    cats() {
        const s = this.s, own = ownJokes(s.own).length > 0;
        const C = catsFor(s.jokesLang);
        if (s.source === 'own') return own ? [OWN] : C.filter(([k]) => s.cats.includes(k));
        return [...C.filter(([k]) => s.cats.includes(k)), ...(own ? [OWN] : [])];
    }

    /** a joke of that category ('any': any of them) */
    pick(cat) {
        const s = this.s, own = ownJokes(s.own);
        const allowed = new Set(s.cats.length ? s.cats : CATS.map(([k]) => k));
        const built = builtIn(s.jokesLang).filter((j) => allowed.has(j.c));
        let list;
        if (cat === 'own' || (s.source === 'own' && own.length)) list = own;
        else if (cat !== 'any') list = built.filter((j) => j.c === cat);
        else list = s.source === 'own' ? built : built.concat(own);
        if (s.source === 'online' && cat !== 'own' && Math.random() < 0.6) {   // from the internet when there is one ready, else from the list
            const pool = cat === 'christmas' ? this.online.christmas : cat === 'any' || cat === 'silly' ? (Math.random() < 0.4 && this.online.christmas.length ? this.online.christmas : this.online.general) : null;
            const j = pool?.shift();
            if (j && !isBad(j.q) && !isBad(j.a)) return j;
        }
        return this.decks.draw(cat + ':' + s.source + ':' + list.length, list) ?? this.decks.draw('all:' + s.jokesLang, builtIn(s.jokesLang));
    }

    /** a joke picked and its lines; with the voice on, the lines are said first (a second or two), then the joke begins */
    start(item, now) {
        const s = this.s, j = this.pick(item.cat), pt = s.jokesLang === 'pt', lines = scene(j, undefined, s.jokesLang).map(([who, text]) => ({ who, text }));
        if (s.intro && lines[0]?.who !== 'N') lines.unshift({ who: 'N', text: item.name ? pickOne(pt ? INTROS_FOR_PT : INTROS_FOR).replace('{name}', item.name) : pickOne(pt ? INTROS_PT : INTROS) });
        if (s.laugh) lines.push({ who: 'N', text: pickOne(pt ? CLOSERS_PT : CLOSERS), laugh: true });
        console.log(`joke (${item.cat}${j.online ? ', from the internet' : ''}): ${lines.map((l) => l.who + ': ' + l.text).join(' / ')}`);
        if (!s.voice) return this.begin(item, j, lines, null, now);
        this.preparing = item;
        const late = new Promise((r) => setTimeout(() => r(null), 20000).unref());   // a voice that hangs: the joke is told without it (and never holds a stopped app)
        Promise.race([Promise.resolve().then(() => this.say(lines.map((l) => ({ text: l.text, type: s['voice' + l.who], accent: s['accent' + l.who] })), (s.jokesLang === 'pt' && /^en/i.test(s.voiceLang) ? 'pt' : s.voiceLang), s.voiceEngine, s.piperDir)), late])   // Portuguese jokes: a Portuguese voice
            .catch((e) => { console.log('voice:', e.message); return null; })
            .then((voices) => {
                if (voices && !voices.some(Boolean) && !this.warnedVoice) { this.warnedVoice = true; console.log('voice: this computer has no voice to say the jokes (on Linux install espeak-ng)'); }
                this.preparing = null;
                this.begin(item, j, lines, voices, Date.now());
            });
    }

    /** the scene: every line with its start and length (long enough for its text and its voice), then the laugh */
    begin(item, j, lines, voices, now) {
        const s = this.s, box = this.lay.text, px = SPEEDS[s.speed] ?? 22, steps = [], parts = [];
        let t = 0.3;
        lines.forEach((l, i) => {
            const v = voices?.[i] ?? null, vs = v ? v.samples.length / v.rate : 0, L = new Line(plain(l.text), rgb(s['col' + l.who]), box, px, vs);   // the lights' font has no accents (the voice and the phones keep them)
            const secs = Math.max(l.laugh ? LAUGH : 0, L.secs, v ? vs + 0.35 : 0);
            const shapes = v ? mouthTrack(v.rate, v.samples) : null;
            steps.push({ who: l.who, text: l.text, line: L, t0: t, secs, laugh: !!l.laugh,
                say: l.laugh ? () => 'rest' : shapes ? (x) => shapes[Math.floor(x * FPS)] ?? 'rest' : speech(l.text, L.secs) });
            if (v) parts.push({ at: t, v });
            t += secs + (l.laugh ? 0 : GAP);
        });
        const clip = jokeClip(parts);
        this.cur = { ...item, t0: now, steps, total: t - (s.laugh ? 0 : GAP), online: !!j.online, end: Infinity };
        this.cur.end = now + this.cur.total * 1000;
        if (!clip) return;
        // the scene starts when the sound is heard (EZPlayer says how long it takes); at most 6 s of waiting for it
        const cur = this.cur;
        cur.t0 = now + 6000; cur.end = cur.t0 + cur.total * 1000;
        const go = (lead) => { if (cur.t0 > Date.now() + lead + 50 || cur.waiting !== false) { cur.waiting = false; cur.t0 = Date.now() + lead; cur.end = cur.t0 + cur.total * 1000; } };
        Promise.resolve().then(() => this.play(clip.samples, clip.rate, s.volume / 100, busFor(s.voiceBus, s.piHost, s.piKey), go))
            .then((how) => { if (!how) { console.log('voice: nothing could play the sound'); go(0); } })
            .catch((e) => { console.log('voice:', e.message); go(0); });
    }

    step(now) {
        const s = this.s;
        if (s.source === 'online') this.fetchOnline(now);
        if (this.cur && now >= this.cur.end) { this.cur = null; this.nextAt = now + BETWEEN; }
        if (!this.cur && s.everyMins > 0 && !this.queue.length && now >= this.nextAuto && this.ready) this.queue.push({ client: '', name: '', cat: 'any' });
        if (this.cur || this.preparing || !this.queue.length || now < this.nextAt || !this.ready) return;
        this.start(this.queue.shift(), now);
        this.nextAuto = now + Math.max(1, s.everyMins) * 60000;
    }

    /** keeps a few jokes from the internet ready; offline or refused: tried again later, the built-in list is used meanwhile */
    fetchOnline(now) {
        if (this.onlineLang !== this.s.jokesLang) { this.onlineLang = this.s.jokesLang; this.online = { christmas: [], general: [] }; this.fetchAt = {}; }   // another language: the jokes kept are not used
        for (const pool of ['christmas', 'general']) {
            if (pool === 'christmas' && !this.s.cats.includes('christmas')) continue;
            if (this.fetching[pool] || this.online[pool].length >= 4 || now < (this.fetchAt[pool] ?? 0)) continue;
            this.fetching[pool] = true;
            this.fetchAt[pool] = now + 60000;
            fetch(onlineUrl(pool, this.s.jokesLang), { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8000) })
                .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
                .then((body) => {
                    const got = fromOnline(body, pool === 'christmas' ? 'christmas' : 'silly').filter((j) => !this.seenOnline.has(j.q));
                    for (const j of got) this.seenOnline.add(j.q);
                    if (this.seenOnline.size > 1000) this.seenOnline = new Set([...this.seenOnline].slice(-500));
                    this.online[pool].push(...got);
                    this.online[pool] = this.online[pool].slice(-20);
                    if (!got.length) this.fetchAt[pool] = Date.now() + 10 * 60000;   // nothing new: not again for a while
                })
                .catch((e) => { this.fetchAt[pool] = Date.now() + 5 * 60000; console.log(`jokes from the internet: ${e.message}`); })
                .finally(() => { this.fetching[pool] = false; });
        }
    }

    /** the step being shown now and its time, or null */
    at(now) {
        const c = this.cur;
        if (!c) return null;
        const t = (now - c.t0) / 1000;
        let st = null;
        for (const x of c.steps) if (t >= x.t0) st = x;
        return st && t < st.t0 + st.secs ? { st, t: t - st.t0 } : { st: null, t };
    }

    frames(now) {
        const c = this.cur;
        if (!c || !this.matrix) return [];
        const s = this.s, here = this.at(now), st = here?.st, lt = here?.t ?? 0;
        const blink = Math.floor(now / 100) % 41 === 0;
        const shapeOf = (role) => (!st ? 'rest' : st.laugh ? laughShape(lt + (role === 'A' ? 0.1 : role === 'B' ? 0.05 : 0)) : st.who === role ? st.say(lt) : 'rest');
        const lit = (role) => !st || st.laugh || st.who === role;
        const out = [];
        // the matrix: the drawn characters and the line
        const g = this.matrix, w = g.w, h = g.h, b = new Uint8Array(w * h * 3);
        const put = (x, y, col) => { if (x >= 0 && y >= 0 && x < w && y < h) { const o = (y * w + x) * 3; b[o] = col[0]; b[o + 1] = col[1]; b[o + 2] = col[2]; } };
        for (const [role, f] of Object.entries(this.lay.faces)) {
            if (this.lay.solo && (!st || (st.who !== role && !st.laugh) || (st.laugh && role !== 'N'))) continue;   // a low matrix: only the speaker
            drawCharacter(put, f.cx, f.cy - (st && lit(role) && openOf(shapeOf(role)) > 0.6 ? 0.5 : 0), f.r, s['voice' + role], rgb(s['col' + role]), shapeOf(role), blink, lit(role) ? 1 : 0.4);
        }
        if (st) st.line.draw(put, lt);
        out.push({ geom: g, bytes: b });
        // the models of the show
        for (const role of ROLES) for (const p of this.roles[role]) out.push({ geom: p.geom, bytes: this.propFrame(p, role, shapeOf(role), lit(role), blink) });
        return out;
    }

    propFrame(p, role, shape, lit, blink) {
        const g = p.geom, col = rgb(this.s['col' + role]);
        if (p.kind === 'drawn') {   // a second matrix as a character: drawn big
            const b = new Uint8Array(g.w * g.h * 3), r = Math.min(g.w / 3.05, (g.h - 2) / 3.45);
            drawCharacter((x, y, c) => { if (x >= 0 && y >= 0 && x < g.w && y < g.h) b.set(c.map((v) => Math.min(255, v)), (y * g.w + x) * 3); }, (g.w - 1) / 2, g.h - 1 - r * 1.5, r, this.s['voice' + role], col, shape, blink, lit ? 1 : 0.4);
            return b;
        }
        const b = new Uint8Array(g.n * 3);
        if (p.kind === 'glow') {
            const k = lit ? 0.3 + 0.7 * openOf(shape) : 0.1;
            for (let i = 0; i < g.n; i++) b.set([col[0] * k, col[1] * k, col[2] * k], i * 3);
            return b;
        }
        // a singing model: its outline and eyes on, the mouth of the shape (the face's own colours when it has them)
        const parts = p.face.parts, k = lit ? 1 : 0.45;
        const paint = (key, def) => { for (const [nodes, cc] of parts[key] ?? []) { const c = cc ? rgb(cc) : def; for (const j of nodes) if (j < g.n) b.set([c[0] * k, c[1] * k, c[2] * k], j * 3); } };
        paint('FaceOutline', col);
        paint(blink && parts['Eyes-Closed'] ? 'Eyes-Closed' : 'Eyes-Open', [255, 255, 255]);
        const mouth = parts['Mouth-' + shape] ? 'Mouth-' + shape : shape !== 'rest' ? (parts['Mouth-AI'] ? 'Mouth-AI' : 'Mouth-O') : 'Mouth-rest';
        paint(mouth, [255, 60, 60]);
        return b;
    }

    /** when the app stops: the audio lease is given back at once (not after its 10 minutes) */
    close() { return closeAudio(); }

    message() {
        if (this.preparing) return 'Getting the joke ready…';
        if (!this.cur) return this.queue.length ? 'A joke is coming…' : 'Ask for a joke!';
        return '😂 Telling a joke…';
    }

    status() {
        const s = this.s, c = this.cur, now = Date.now();
        const told = c ? c.steps.filter((x) => now >= c.t0 + x.t0 * 1000) : [];   // only the lines already on the lights (not the punchline before its time)
        return {
            cats: s.pickCat ? this.cats() : [], waitSecs: s.waitSecs,
            names: { N: s.nameN, A: s.nameA, B: s.nameB }, cols: { N: s.colN, A: s.colA, B: s.colB },
            source: s.source === 'online' ? ONLINE_NAME : '',
            now: c ? { id: c.client, lines: told.map((x) => ({ w: x.who, t: x.text, laugh: !!x.laugh })) } : null,
            queue: [...(this.preparing ? [this.preparing.client] : []), ...this.queue.map((q) => q.client)],
            players: [],
        };
    }
}
