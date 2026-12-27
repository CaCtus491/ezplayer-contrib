// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Messages on the lights: visitors send a message (their own words or one of the show's), a picture, an effect of the
 * season, or a drawing, and each is shown in turn. A word filter, a wait between requests per phone and a queue.
 * Several places at once, each with its own queue: matrices (places.mjs keeps each one's lease) and the house, where
 * messages scroll along the icicle models following the roofline, over snow (house.mjs keeps the house's leases,
 * ribbon.mjs finds the drops and draws them). setup.mjs cleans the places (and turns old settings into places).
 */

import { num, hsv } from './player.mjs';
import { fontOf, styleOf, FONTS, STYLES } from './fonts.mjs';
import fs from 'node:fs';
import { Text, Fx, Anim, FX_LIST, FX_NAMES, PAL, hexRgb, plain, isBad, setBadExtra } from './lights.mjs';
import { readGif } from './gif.mjs';
import { aiVerdict, AI_URL, AI_MODEL, AI_PROMPT } from './ai.mjs';
import { THEME } from './theme.mjs';
import { House } from './house.mjs';
import { MatrixLights } from './places.mjs';
import { layoutText, letterColours } from './ribbon.mjs';
import { HOUSE_DEFAULTS, cleanHouse as cleanHouseOf, cleanPlaces, modelsOf } from './setup.mjs';

/** the pictures: the GIFs of the ShowPlay page, in page/gifs (served with the phones' page) */
const GIF_DIR = new URL('./page/gifs/', import.meta.url);
const GIF_THEMES = { Halloween: 'hw', Christmas: 'xm', Celebrations: 'ev' };
let PACK = [];
try { PACK = JSON.parse(fs.readFileSync(new URL('pack.json', GIF_DIR), 'utf8')).filter((g) => /^[\w-]+\.gif$/.test(g.f) && fs.existsSync(new URL(g.f, GIF_DIR))); }
catch (e) { console.log('pictures:', e.message); }
const gifCache = new Map();
function gifOf(f) {
    if (!gifCache.has(f)) { if (gifCache.size > 40) gifCache.clear(); gifCache.set(f, readGif(fs.readFileSync(new URL(f, GIF_DIR)))); }
    return gifCache.get(f);
}

export const minSize = { w: 8, h: 5 };
// what a phone is told when its message is refused (the word filter or the AI), and when the AI gave no answer: settings
const REJECT_MSG = 'That message cannot be shown.';
const AI_BUSY_MSG = 'That message cannot be checked right now. Try again later.';
const DEFAULTS = { target: '', theme: THEME.fx ?? 'xm', free: true, presets: THEME.presets ?? 'Merry Christmas!\nHappy holidays!\nHo ho ho!\nLet it snow!', badWords: '',
    textSecs: 15, fxSecs: 15, drawSecs: 15, gifSecs: 10, waitSecs: 20, queueMax: 10, gifAll: false,
    rejectMsg: REJECT_MSG, aiBusyMsg: AI_BUSY_MSG,
    fonts: FONTS.map(([k]) => k), styles: STYLES.map(([k]) => k),   // the letters visitors may pick
    aiCheck: false, aiUrl: AI_URL, aiKey: '', aiModel: AI_MODEL, aiPrompt: AI_PROMPT, aiSecs: 8, aiFail: 'refuse' };
// a new house place: the theme's two first colours for the letters
const HOUSE = { ...HOUSE_DEFAULTS, col1: THEME.cols?.[0] ?? HOUSE_DEFAULTS.col1, col2: THEME.cols?.[1] ?? HOUSE_DEFAULTS.col2 };
export const cleanHouse = (raw, d = HOUSE) => cleanHouseOf(raw, d);
const WHAT = { text: 'message', fx: 'effect', gif: 'picture', draw: 'drawing' };

export function cleanSettings(raw) {
    const s = { ...DEFAULTS, ...cleanPlaces(raw, HOUSE) };   // { places, everywhere }: version 8's settings become places here
    s.target = ''; s.noMatrix = true;   // player.mjs opens no lease: each place keeps its own (places.mjs, house.mjs)
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.theme === 'string' && Object.hasOwn(FX_LIST, raw.theme)) s.theme = raw.theme;
    for (const k of ['free', 'gifAll']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    if (typeof raw.presets === 'string') s.presets = raw.presets.slice(0, 2000);
    if (typeof raw.badWords === 'string') s.badWords = raw.badWords.slice(0, 3000);
    setBadExtra(s.badWords);   // the show's own blocked words, on top of the built-in Portuguese and English list
    for (const [k, lo, hi] of [['textSecs', 5, 120], ['fxSecs', 5, 120], ['drawSecs', 5, 120], ['gifSecs', 3, 120], ['waitSecs', 0, 600], ['queueMax', 1, 50]]) s[k] = num(raw[k], lo, hi, s[k]);
    // the AI check (ai.mjs): visitors' own messages are judged by an AI after the word filter
    // the fonts and styles visitors may pick (none ticked: the first one, Classic / Normal)
    for (const [k, list] of [['fonts', FONTS], ['styles', STYLES]]) if (Array.isArray(raw[k])) { const ok = list.map(([v]) => v).filter((v) => raw[k].includes(v)); s[k] = ok.length ? ok : [list[0][0]]; }
    for (const k of ['rejectMsg', 'aiBusyMsg']) if (typeof raw[k] === 'string' && raw[k].trim()) s[k] = raw[k].replace(/\s+/g, ' ').trim().slice(0, 200);
    if (typeof raw.aiCheck === 'boolean') s.aiCheck = raw.aiCheck;
    if (typeof raw.aiUrl === 'string' && /^https?:\/\/\S+$/.test(raw.aiUrl.trim())) s.aiUrl = raw.aiUrl.trim();
    if (typeof raw.aiKey === 'string') s.aiKey = raw.aiKey.trim().slice(0, 300);
    if (typeof raw.aiModel === 'string' && /^[\w.:@/-]{1,100}$/.test(raw.aiModel.trim())) s.aiModel = raw.aiModel.trim();
    if (typeof raw.aiPrompt === 'string' && raw.aiPrompt.trim()) s.aiPrompt = raw.aiPrompt.slice(0, 8000);
    s.aiSecs = num(raw.aiSecs, 2, 30, s.aiSecs);
    if (raw.aiFail === 'refuse' || raw.aiFail === 'allow') s.aiFail = raw.aiFail;
    return s;
}

/** the pictures visitors can pick: the ones of the theme, or all of them */
export const gifsOf = (s) => PACK.filter((g) => s.gifAll || GIF_THEMES[g.t] === s.theme);

/** an animated picture, as big as fits on the matrix (keeping its shape), in the middle, looping */
class GifAnim extends Anim {
    constructor(w, h, gif) {
        super(w, h);
        this.g = gif; this.total = gif.frames.reduce((a, f) => a + f.ms, 0);
        const k = Math.min(w / gif.w, h / gif.h);
        this.dw = Math.max(1, Math.floor(gif.w * k)); this.dh = Math.max(1, Math.floor(gif.h * k));
        this.ox = Math.floor((w - this.dw) / 2); this.oy = Math.floor((h - this.dh) / 2);
    }
    frame(t) {
        let ms = (t * 1000) % this.total, f = this.g.frames[0];
        for (const x of this.g.frames) { if (ms < x.ms) { f = x; break; } ms -= x.ms; }
        const { w, dw, dh, ox, oy, g } = this;
        this.buf.fill(0);
        for (let y = 0; y < dh; y++) {
            const sy = Math.floor(y * g.h / dh);
            for (let x = 0; x < dw; x++) {
                const si = (sy * g.w + Math.floor(x * g.w / dw)) * 3, o = ((oy + y) * w + ox + x) * 3;
                this.buf[o] = f.rgb[si]; this.buf[o + 1] = f.rgb[si + 1]; this.buf[o + 2] = f.rgb[si + 2];
            }
        }
        return this.buf;
    }
}

export const presetsOf = (s) => s.presets.split('\n').map((x) => plain(x).replace(/\s+/g, ' ').trim().slice(0, 40)).filter((x) => x && !isBad(x)).slice(0, 20);

/** a drawing made on the phone (colour indexes of PAL), stretched to the matrix */
class Drawing extends Anim {
    constructor(w, h, dw, dh, px) {
        super(w, h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const v = +px[Math.floor(y * dh / h) * dw + Math.floor(x * dw / w)];
            if (v) this.px(x, y, hexRgb(PAL[v]));
        }
    }
}

const KINDS = ['text', 'gif', 'fx', 'draw'];
/** handle()'s answer while the AI judges a message: what the phone is told for now (its page shows "checking" too) */
export const CHECKING = 'Checking your message…';
// a matrix place is made again when its model changes; a house place follows its models by itself (house.mjs)
const placeKey = (c) => (c.kind === 'house' ? 'house' : 'matrix:' + modelsOf(c).join());

/** one place: its settings, its queue, what it shows now, and what lights it (a matrix lease, or the house's leases) */
class Place {
    constructor(game, cfg) {
        this.game = game; this.cfg = cfg; this.id = cfg.id; this.kind = cfg.kind; this.key = placeKey(cfg);
        this.queue = []; this.cur = null; this.w = 32; this.h = 16; this.refused = ''; this.refusedAt = 0;
        if (this.kind === 'house') this.house = new House({ housePlan: (now) => game.housePlan(this, now), get s() { return game.s; } });
        else {
            this.mx = new MatrixLights(cfg.model, minSize, {
                showing: () => !!this.cur,
                render: (out, w, h, now) => this.render(out, w, h, now),
                size: (w, h) => { this.w = w; this.h = h; },
                problem: (t) => { if (t) game.drop(this, `${this.cfg.name} is not available right now.`); },
                refused: (why) => { this.refused = why; this.refusedAt = Date.now(); game.drop(this, `Could not show it on ${this.cfg.name}: ${why}`); },
            });
        }
    }
    start(name) { (this.house ?? this.mx).start(name); }
    stop() { (this.house ?? this.mx).stop(); }
    /** why this place takes no request now ('' = it does) */
    whyNot() {
        if (this.house) return this.house.ready ? '' : `${this.cfg.name} is not ready yet. Try again in a moment.`;
        return this.mx.state === 'problem' ? `${this.cfg.name} is not available right now.` : '';
    }
    /** what the owner sees on the settings page: the model missing, a lease refused (for 30 s), the house's problems */
    problem() {
        if (this.house) return this.house.problems.join('; ');
        return this.mx.problem || (Date.now() - this.refusedAt < 30000 ? `Could not light it: ${this.refused}` : '');
    }
    render(out, w, h, now) {
        const it = this.cur;
        if (!it?.anim) return;
        if (it.anim.w !== w || it.anim.h !== h) { this.w = w; this.h = h; it.anim = this.game.make(this, it); }
        out.set(it.anim.frame((now - it.t0) / 1000));
    }
}

export class Game {
    static startTypes = KINDS;
    static settingsAnyTime = true;   // player.mjs reads the settings again while places show something too
    live = 'houseTest';   // the settings page's "Show a test on the house" (read twice a second by player.mjs)

    constructor(s) {
        this.places = []; this.phase = 'idle'; this.players = [];
        this.byPhone = new Map(); this.n = 0; this.usesBy = {};
        this.checking = new Map();   // phone -> a message the AI is judging (ai.mjs); it goes in line, or not, when the answer comes
        this.verdicts = new Map();   // the AI's answers by the words, so the same message sent again is not asked again
        this.logTo = null;           // player.mjs: (client, via, entry) adds a line to the host panel's log
        this.test = null; this.testN = null; this.sweep0 = Date.now();
        this.notify = null;   // player.mjs: (client, text) tells one phone why its request was dropped
        this.s = s;
    }
    get s() { return this._s; }
    /** new settings (player.mjs gives them every few seconds): the places follow, each keeping its queue */
    set s(v) { this._s = v; this.sync(); }

    sync() {
        const old = new Map(this.places.map((p) => [p.id, p])), list = [];
        for (const c of this._s.places ?? []) {
            if (c.problem) continue;   // no model, or a model another place uses: shown in the status, not run
            let p = old.get(c.id);
            if (p && p.key === placeKey(c)) { p.cfg = c; old.delete(c.id); }
            else {
                const was = p;
                p = new Place(this, c);
                if (was) { old.delete(c.id); was.stop(); if (was.kind === p.kind) p.queue = was.queue; }   // the requests waiting stay in line
                p.start('messages');
            }
            list.push(p);
        }
        for (const p of old.values()) { p.stop(); this.drop(p, `${p.cfg.name} is not in the show any more.`); }
        this.places = list;
        if (this.test && !this.test.temp && !list.includes(this.test.place)) this.test = null;
        // a test on a place not saved yet ends when the place is saved: two houses must not fight over the same models
        if (this.test?.temp && list.some((p) => p.kind === 'house' && p.id === this.test.place.id)) this.endTest();
    }

    place(id) { return this.places.find((p) => p.id === id) ?? null; }

    /** a place's requests dropped (its model is missing, or its lease refused): their phones are told */
    drop(p, why) {
        for (const it of [p.cur, ...p.queue]) if (it) this.notify?.(it.client, why);
        p.queue = []; p.cur = null;
    }

    drawSize(p) {      // the phone draws at most 32 squares a side, keeping the matrix's shape
        const k = Math.min(1, 32 / Math.max(p.w, p.h));
        return [Math.max(4, Math.round(p.w * k)), Math.max(4, Math.round(p.h * k))];
    }

    reset() { for (const p of this.places) { p.queue = []; p.cur = null; } this.phase = 'idle'; }

    handle(client, d, now, via = 'lan') {
        const kind = d.type;
        if (!KINDS.includes(kind)) return '';
        if (!this.places.length) return 'Not set up yet. Try again later.';
        // where: one place, or "all" (Everywhere: a message in every place that takes messages, each in its own line)
        let targets;
        if (d.place === 'all') {
            if (!this.s.everywhere || kind !== 'text') return 'That is switched off right now.';
            targets = this.places.filter((p) => p.cfg.accepts.includes('text') && !p.whyNot());
            if (!targets.length) return 'No place can show a message right now. Try again in a moment.';
        } else {
            // a page of an older version sends no place: the first place that takes it
            const p = d.place == null ? (this.places.find((x) => x.cfg.accepts.includes(kind)) ?? this.places[0]) : this.place(d.place);
            if (!p) return 'That place is not in the show any more. Pick another one.';
            if (!p.cfg.accepts.includes(kind)) return 'That is switched off right now.';
            const why = p.whyNot();
            if (why) return why;
            targets = [p];
        }
        const last = this.byPhone.get(client) ?? 0;   // one wait for the phone, whatever the place
        const left = Math.ceil((last + this.s.waitSecs * 1000 - now) / 1000);
        if (left > 0) return `You can send another in ${left} s.`;
        const open = targets.filter((p) => p.queue.length < this.s.queueMax);
        if (!open.length) return 'The lights are busy. Try again in a moment.';
        let item;
        if (kind === 'text') {
            const t = plain(String(d.text ?? '')).replace(/\s+/g, ' ').trim().slice(0, 40);
            if (!t) return 'Write a message first.';
            if (!this.s.free && !presetsOf(this.s).includes(t)) return 'Pick one of the messages.';
            if (isBad(t)) return this.s.rejectMsg;
            const c = Number.isInteger(d.color) && d.color >= 1 && d.color < PAL.length ? d.color : 1;
            item = { kind, label: t, text: t, color: PAL[c], font: this.s.fonts.includes(d.font) ? fontOf(d.font) : this.s.fonts[0], style: this.s.styles.includes(d.style) ? styleOf(d.style) : this.s.styles[0] };   // the visitor's letters (fonts.mjs)
        } else if (kind === 'fx') {
            if (!FX_LIST[this.s.theme].some(([k]) => k === d.fx)) return 'Pick one of the effects.';
            item = { kind, label: FX_NAMES[d.fx], fx: d.fx };
        } else if (kind === 'gif') {
            const g = gifsOf(this.s).find((x) => x.f === d.f);
            if (!g) return 'Pick one of the pictures.';
            try { gifOf(g.f); } catch (e) { return 'That picture cannot be shown.'; }
            item = { kind, label: g.n, f: g.f };
        } else {
            const [dw, dh] = this.drawSize(open[0]);
            const px = String(d.px ?? '');
            if (d.w !== dw || d.h !== dh || px.length !== dw * dh || !/^[0-8]+$/.test(px)) return 'The drawing did not arrive right. Try again.';
            if (!/[1-8]/.test(px)) return 'Draw something first.';
            item = { kind, label: 'a drawing', dw, dh, px };
        }
        item.client = client;
        this.byPhone.set(client, now);   // the phone's wait starts now, also while the AI looks at it
        if (this.byPhone.size > 2000) for (const [k, v] of this.byPhone) if (now - v > 3600000) this.byPhone.delete(k);
        // a visitor's own words (not one of the show's ready messages) can go to the AI first; it answers later
        if (kind === 'text' && this.s.aiCheck && !presetsOf(this.s).includes(item.text)) {
            this.check(client, item, targets.map((p) => p.id), via, this.logEntry(d, ''));
            return CHECKING;
        }
        this.enqueue(item, open);
        return '';
    }

    /** a request that passed every check goes in line in each place given (counted once for the statistics) */
    enqueue(item, open) {
        item.n = ++this.n;
        for (const p of open) p.queue.push({ ...item });
        this.usesBy[WHAT[item.kind]] = (this.usesBy[WHAT[item.kind]] ?? 0) + 1;   // for the statistics: once, wherever it shows
    }

    /**
     * the AI check of one message (ai.mjs): while it runs the phone sees "checking" (status().checking); then the message
     * goes in line in the places still there with room, or the phone is told it cannot be shown. The host panel's log
     * gets the line now, with the AI's reason (the phone only gets the plain answer).
     */
    check(client, item, placeIds, via, entry) {
        const key = item.text.toLowerCase();
        this.checking.set(client, { at: Date.now(), text: item.text });
        const known = this.verdicts.get(key);
        const ask = known ? Promise.resolve({ ...known, cached: true }) : aiVerdict(this.s, item.text).then((v) => {
            this.verdicts.set(key, v);
            if (this.verdicts.size > 500) this.verdicts.delete(this.verdicts.keys().next().value);
            return v;
        });
        ask.then((v) => ({ ...v, failed: '' }), (e) => ({ ok: this.s.aiFail === 'allow', reason: '', failed: e.name === 'TimeoutError' ? 'no answer in time' : e.message }))
            .then((v) => {
                this.checking.delete(client);
                let why = '', result;
                const ai = v.failed ? `AI check failed (${v.failed})` : `AI${v.cached ? ' (as before)' : ''}: ${v.reason || (v.ok ? 'OK' : 'not OK')}`;
                if (!v.ok) {
                    why = v.failed ? this.s.aiBusyMsg : this.s.rejectMsg;
                    result = v.failed ? `${ai}; refused` : ai;
                } else {
                    const open = placeIds.map((id) => this.place(id)).filter((p) => p && !p.whyNot() && p.queue.length < this.s.queueMax);
                    if (!open.length) { why = 'The lights are busy. Try again in a moment.'; result = `${ai}; then ${why}`; }
                    else { this.enqueue(item, open); result = `Queued for the lights · ${ai}${v.failed ? '; shown on the word filter alone' : ''}`; }
                }
                if (why) this.notify?.(client, why);
                this.logTo?.(client, via, { ...entry, ok: !why, result });
            })
            .catch((e) => console.log(`AI check: ${e.message}`));
    }

    /**
     * one line of the host panel's messages log (player.mjs sends it with the phone and how it came): what a phone asked
     * for, where, and what happened to it (why: handle()'s answer, '' when it went in line). The words are the ones the
     * visitor typed, before the filter, so the host sees what was blocked too.
     */
    logEntry(d, why) {
        const kind = d?.type;
        if (!KINDS.includes(kind) || why === CHECKING) return null;   // a message the AI is judging is logged when it answers
        const place = d.place === 'all' ? 'Everywhere' : d.place == null ? '' : (this.place(d.place)?.cfg.name ?? String(d.place));
        const text = kind === 'text' ? String(d.text ?? '').replace(/\s+/g, ' ').trim()
            : kind === 'fx' ? (FX_NAMES[d.fx] ?? String(d.fx ?? ''))
            : kind === 'gif' ? (PACK.find((g) => g.f === d.f)?.n ?? String(d.f ?? '')) : '';
        const px = kind === 'draw' && typeof d.px === 'string' && /^[0-8]{1,4096}$/.test(d.px) && Number.isInteger(d.w) && Number.isInteger(d.h) && d.w * d.h === d.px.length ? d.px : '';
        const result = !why ? 'Queued for the lights' : kind === 'text' && why === this.s.rejectMsg ? 'Blocked by the word filter' : why;
        return { what: WHAT[kind], text, place, ok: !why, result,
            ...(px ? { drawing: { w: d.w, h: d.h, px, pal: PAL } } : {}) };
    }

    next(p, now) {
        const it = p.queue.shift();
        if (!it) { p.cur = null; return; }
        const s = this.s;
        let secs;
        if (p.house) {   // along the house a message goes from one end to the other (N times)
            it.house = this.houseText(p, it.text, p.cfg, it);
            secs = it.house ? it.house.secs : 1;
        } else {
            it.anim = this.make(p, it);
            secs = it.kind === 'text' ? Math.max(s.textSecs, it.anim.seconds()) : it.kind === 'fx' ? s.fxSecs : it.kind === 'gif' ? s.gifSecs : s.drawSecs;
        }
        it.t0 = now; it.until = now + secs * 1000;
        p.cur = it;
    }

    make(p, it) {
        const { w, h } = p;
        return it.kind === 'text' ? new Text(w, h, it.text, hexRgb(it.color), { font: it.font, style: it.style }) : it.kind === 'fx' ? new Fx(w, h, it.fx) : it.kind === 'gif' ? new GifAnim(w, h, gifOf(it.f)) : new Drawing(w, h, it.dw, it.dh, it.px);
    }

    step(now) {
        if (this.test && now >= this.test.until) this.endTest();
        for (const p of this.places) {   // every place on its own: a long message along the house holds up no matrix
            if (p.house && this.test?.place !== p) p.house.ribbonFor(p.cfg);   // the house's pixels are read before the first message
            if (p.cur && now < p.cur.until) continue;
            if (p.cur || p.queue.length) this.next(p, now);
        }
        this.phase = this.places.some((p) => p.cur) ? 'showing' : 'idle';
    }

    // ---- along the house
    /** a text laid out for a house place: its columns, where its rows start, one pass and the whole time */
    houseText(p, text, s, lt = {}) {   // lt: the visitor's letters { font, style }
        const rib = p.house.ribbonFor(s);
        if (!rib || !rib.W) return null;
        const lay = layoutText(s.caps ? String(text).toUpperCase() : text, rib.rows, { font: lt.font, style: lt.style }), pass = rib.W + lay.cols.length;
        return { lay, top: Math.max(0, Math.floor((rib.rows - lay.h) / 2)), pass, secs: pass / s.houseSpeed * s.houseTimes };
    }

    /** what a house place shows now: null = nothing (its models go back to the show) */
    housePlan(p, now) {
        const T = this.test;
        if (T && T.place === p && now < T.until) return { s: T.s, draw: (sc, n) => this.drawTest(p, sc, T, n) };
        const s = p.cfg, cur = p.cur;
        if (cur?.house && now < cur.t0 + cur.house.secs * 1000) return { s, draw: (sc, n) => this.drawText(s, cur.house, (n - cur.t0) / 1000, cur.color, n) };
        if (s.between === 'show') return null;
        return { s, draw: (sc, n) => this.drawBg(s, n) };
    }

    drawBg(s, now) {
        const ph = ((now - this.sweep0) / 1000) % 12;   // "rainbow": a sweep along the house every 12 seconds, 4 seconds long
        return { t: now / 1000, bg: s.houseBg, bgColor: hexRgb(s.bgColor), dim: 1, sweep: s.between === 'rainbow' && ph < 4 ? ph / 4 : null };
    }

    drawText(s, h, t, color, now) {
        const pos = (t * s.houseSpeed) % h.pass;   // from the right end to the left end, again for each pass
        const x0 = Math.round(h.pass - h.lay.cols.length - pos);   // the text's first column (as Scene.frame puts it)
        return { t: now / 1000, bg: s.houseBg, bgColor: hexRgb(s.bgColor), dim: s.bgDim / 100,
            text: { lay: h.lay, top: h.top, pos, colour: letterColours(s.letters, hexRgb(s.col1), hexRgb(s.col2), hexRgb(color ?? s.col1)) },
            // only the drops near the text: the rest of the house keeps the show (RGBA leases, house.mjs)
            window: s.span === 'text' ? { from: x0, to: x0 + h.lay.cols.length - 1, fade: s.fadeDrops } : null };
    }

    /** the settings page's test: each model in its own colour with its number for 4 s (the order, and that all are there), then a sample text */
    drawTest(p, scene, T, now) {
        const t = (now - T.t0) / 1000, rib = scene.rib;
        if (t < 4) {
            const flash = rib.maps.map((m, i) => hsv(i / Math.max(3, rib.maps.length) * 0.85, 1, 1));
            const digits = rib.order.map((name, i) => {
                const lay = layoutText(String(i + 1), rib.rows), idx = rib.cols.map((c, k) => (c.model === name || (c.more ?? []).some((o) => o.model === name) ? k : -1)).filter((k) => k >= 0);
                return { lay, top: Math.max(0, Math.floor((rib.rows - lay.h) / 2)), at: Math.round((idx[0] + idx[idx.length - 1]) / 2 - lay.cols.length / 2), colour: [255, 255, 255] };
            });
            return { t: now / 1000, bg: 'none', bgColor: [0, 0, 0], dim: 0, flash, digits };
        }
        if (!T.h || T.rows !== rib.rows || T.W !== rib.W) { T.h = this.houseText(p, T.text, T.s); T.rows = rib.rows; T.W = rib.W; T.at = t; }
        if (!T.h) return { t: now / 1000, bg: 'none', bgColor: [0, 0, 0], dim: 0 };
        return this.drawText(T.s, T.h, t - T.at, T.s.col1, now);
    }

    /** the live document of the settings page: { n, secs, place, settings } (n changes at each press; secs 0 stops; place:
     *  the house place tested, with the settings on the page; a place not saved yet gets a house of its own for the test).
     *  A document left from before the app started is not shown again: the first read is only remembered (404 counts as a read). */
    onLive(o, now) {
        const n = o && typeof o === 'object' ? o.n : 'none';
        if (n === this.testN) return;
        const first = this.testN === null;
        this.testN = n;
        if (first || n === 'none') return;
        const secs = Math.max(0, Math.min(300, +o.secs || 0));
        this.endTest();
        if (!secs) return;
        const id = typeof o.place === 'string' ? o.place : null;
        let p = this.places.find((x) => x.kind === 'house' && (id === null || x.id === id)) ?? null, temp = false;
        const s = cleanHouse(o.settings, p ? p.cfg : HOUSE);
        if (!p) { p = new Place(this, { id: id ?? 'test', kind: 'house', name: 'The house', emoji: '🏠', accepts: [], ...s }); p.start('messages'); temp = true; }
        this.test = { place: p, temp, t0: now, until: now + secs * 1000, s, text: 'TEST 1 2 3  ' + (presetsOf(this.s)[0] ?? '') };
    }
    endTest() { if (this.test?.temp) this.test.place.stop(); this.test = null; }

    message() {
        if (!this.places.length) {
            const bad = (this.s.places ?? []).find((c) => c.problem);
            return bad ? `${bad.name}: ${bad.problem}` : 'Not set up yet: add a place in the app settings.';
        }
        const on = this.places.filter((p) => p.cur);
        if (!on.length) {
            const acc = new Set(this.places.flatMap((p) => p.cfg.accepts));
            const w = KINDS.filter((k) => acc.has(k)).map((k) => (k === 'fx' ? 'an ' : 'a ') + WHAT[k]);
            return w.length ? `Send ${w.length > 1 ? w.slice(0, -1).join(', ') + ' or ' + w.at(-1) : w[0]} to the lights!` : 'Nothing can be sent right now.';
        }
        if (this.places.length === 1) return `On the lights now: ${on[0].cur.label}`;
        return 'On the lights now: ' + on.map((p) => `${p.cfg.emoji} ${p.cur.label}`).join(' · ');
    }

    status() {
        const s = this.s, now = Date.now(), T = this.test, gifs = gifsOf(s);
        const places = this.places.map((p) => {
            const a = p.cfg.accepts, cur = p.cur;
            return { id: p.id, name: p.cfg.name, emoji: p.cfg.emoji, kind: p.kind,
                allow: { text: a.includes('text'), fx: a.includes('fx'), draw: a.includes('draw'), gif: a.includes('gif') && gifs.length > 0 },
                drawSize: p.house ? null : this.drawSize(p), ready: !p.whyNot(), problem: p.problem(), info: p.house ? p.house.info : '',
                now: cur ? { kind: cur.kind, label: cur.kind === 'draw' ? 'a drawing' : cur.label, id: cur.client, until: cur.until } : null,
                queue: p.queue.map((q) => ({ id: q.client, kind: q.kind })) };
        });
        const texts = places.filter((p) => p.allow.text && p.ready).length;
        return { theme: s.theme, fx: FX_LIST[s.theme], free: s.free, presets: presetsOf(s), colors: PAL, waitSecs: s.waitSecs, fonts: FONTS.filter(([k]) => s.fonts.includes(k)), styles: STYLES.filter(([k]) => s.styles.includes(k)),
            places, everywhere: !!s.everywhere && texts > 1, checking: [...this.checking.keys()],
            off: (s.places ?? []).filter((c) => c.problem).map((c) => ({ id: c.id, name: c.name, emoji: c.emoji, problem: c.problem })),   // not run
            gifs: places.some((p) => p.allow.gif) ? gifs.map((g) => [g.f, g.n]) : [], players: [],
            houseTest: T ? Math.max(0, Math.ceil((T.until - now) / 1000)) : 0, testPlace: T ? T.place.id : '', testInfo: T ? T.place.house.info : '' };
    }
}
