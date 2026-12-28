// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Light sabres: each visitor takes one of the show's moving heads (one nobody else holds), picks a colour and steers
 * its beam with their phone, tilting it or with a finger on a pad, for a turn of a few seconds; others wait in line for
 * a head. A head only moves inside the box the host set for it with the settings page's aim tool (so no beam reaches
 * the neighbours' windows); a head without a box is not offered. Or (mode 'sky') the pad is the sky seen from above:
 * straight up in the middle, leaning as far as the host allows, the same in every direction. Strobe, gobo and prism can be switched on for visitors.
 * Between turns the heads go back to the show. heads.mjs has how a head is written; multi.mjs talks to the player.
 *
 * A wand can take the heads too, through two show inputs (the Apps card maps them): `takeover` { models?, colour?, secs? }
 * (from the Spells app when a spell hits the heads) takes those heads, or all of them, in one colour for a few seconds,
 * ending any visitor's turn on them; while it lasts they all point the way the wand points, `pose` { yaw, pitch, on }
 * (from UWB Wand or the Wand Simulator): parallel beams, steered as the sky from above, never leaning past the most lean
 * and never outside a head's box when it has one. Poses are kept per sender, and a takeover that names its `source`
 * (the wand that cast the spell) follows that wand only: a simulator page left open keeps sending its last pose.
 */

import { num } from './multi-helpers.mjs';
import { showXml } from './models.mjs';
import { readHeads, overlaps, channelsOf, rgbaOf, fixedOf, gobosOf, colourName, aimSky } from './heads.mjs';

const DEFAULTS = {
    heads: '', turnSecs: 60, idleSecs: 20, waitSecs: 10, queueMax: 5, dim: 100, follow: 6, shutterOpen: 255,
    strobeOn: false, strobeVal: 200, goboOn: false, gobos: 'Open = 0', prismOn: false, prismVal: 128, fixed: '', showChannels: 'Lamp',
    mode: 'box', maxLean: 45, turnBy: 0, limits: {},
};
const AIM_MS = 3000;   // the aim tool: the head goes back when the settings page has said nothing for this long
const FADE_MS = 500;
const POSE_STALE_MS = 2000;   // a wand not heard from for this long: the heads it holds stay where they point

/** the limits of the heads: { MH1: { left, right, top, bottom } } (16-bit pan / tilt values; all four, or none) */
export function cleanLimits(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object') return out;
    for (const [k, v] of Object.entries(raw).slice(0, 64)) {
        if (!v || typeof v !== 'object') continue;
        const box = {};
        for (const e of ['left', 'right', 'top', 'bottom']) if (Number.isInteger(v[e]) && v[e] >= 0 && v[e] <= 65535) box[e] = v[e];
        if (Object.keys(box).length === 4) out[String(k).slice(0, 200)] = box;
    }
    return out;
}

export function cleanSettings(raw) {
    const s = { ...DEFAULTS, limits: {} };
    if (!raw || typeof raw !== 'object') return s;
    for (const [k, lo, hi] of [['turnSecs', 10, 600], ['idleSecs', 5, 120], ['waitSecs', 0, 600], ['queueMax', 0, 20], ['dim', 10, 100], ['follow', 1, 20], ['shutterOpen', 0, 255], ['strobeVal', 0, 255], ['prismVal', 0, 255], ['maxLean', 5, 80], ['turnBy', -180, 180]]) s[k] = Math.round(num(raw[k], lo, hi, s[k]));
    for (const k of ['heads', 'gobos', 'fixed', 'showChannels']) if (typeof raw[k] === 'string') s[k] = raw[k].slice(0, 3000);
    for (const k of ['strobeOn', 'goboOn', 'prismOn']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    if (raw.mode === 'sky') s.mode = 'sky';
    s.limits = cleanLimits(raw.limits);
    return s;
}

/** the heads the settings name: "name | model" or "model" a line; empty: every moving head of the show */
function chosen(text, all) {
    const out = [];
    for (const line of String(text ?? '').split('\n')) {
        const p = line.split('|').map((x) => x.trim());
        const model = p.length > 1 ? p[1] : p[0], name = p.length > 1 ? p[0] : '';
        const h = all.find((x) => x.name === model);
        if (h && !out.some((o) => o.h === h)) out.push({ h, n: (name || model).slice(0, 24) });
    }
    return out.length || String(text ?? '').trim() ? out : all.map((h, i) => ({ h, n: `Beam ${i + 1}` }));
}

const lerp = (a, b, t) => a + (b - a) * t;

export class App {
    static startTypes = ['take'];
    live = 'aim';   // the settings page's aim tool (multi.mjs reads it every liveMs)
    statusMs = 150;   // (while aiming the status changes at every frame)
    get liveMs() { return this.aim ? 100 : 500; }   // the head follows the aim tool closely

    constructor(s) {
        this.s = s; this.ready = false; this.heads = []; this.over = []; this.problems = [];
        this.turns = new Map();   // head name -> { client, until, last, x, y, colour, gobo, prism, strobe, t0, end }
        this.queues = new Map();  // head name -> [{ client, colour }]
        this.pos = new Map();     // head name -> { pan, tilt } where it points now (it follows the goal smoothly)
        this.by = new Map();      // client -> when their last turn ended (the wait)
        this.aim = null; this.aimN = -1; this.aimAt = 0;
        this.usesBy = {}; this.last = 0; this.notes = new Map();
        this.wands = new Map(); // each sender's last pose: source -> { yaw, pitch, on, at }
        this.takeover = null;   // a wand holding heads: { heads: Set of names, colour hex, source, t0, until, end }
    }

    async prepare({ base }) {
        const xml = showXml(), all = await readHeads(base, xml);
        const list = chosen(this.s.heads, all);
        this.heads = list.map(({ h, n }, i) => ({ ...h, label: n, i }));
        const o = overlaps(xml, this.heads.map((h) => h.name));
        this.over = o.list; this.problems = [...o.problems];
        const names = new Set(this.heads.map((h) => h.name));
        for (const k of [...this.turns.keys()]) if (!names.has(k)) this.turns.delete(k);
        for (const h of this.heads) if (!this.queues.has(h.name)) this.queues.set(h.name, []);
        this.ready = this.heads.length > 0;
        if (this.s.mode === 'sky') for (const h of this.heads) if (!h.sky) this.problems.push(`${h.name}: the layout does not say how it points, so it cannot be steered as the sky from above`);
        this.notReady = all.length ? 'None of the moving heads named in the settings is in the show.' : 'The show has no moving heads.';
    }

    leaseFailed(model, why) { const t = [...this.turns.values()].find((x) => x.head === model); if (t) this.note(t.client, `That light cannot be lit now: ${why}`); }

    /** a note for one phone, kept in the status for 6 s (the turn ended, the host took the light) */
    note(client, text) { this.notes.set(client, { text, at: Date.now() }); }
    head(name) { return this.heads.find((h) => h.name === name); }
    box(h) { return this.s.limits[h.name] ?? null; }
    aiming(h) { return !!this.aim && this.aim.heads.includes(h.name); }
    wandHas(h) { return !!this.takeover && this.takeover.heads.has(h.name); }
    /** the pose the heads follow: the takeover's wand, or (when it named none) whichever sender spoke last; null when stale */
    followed(now) {
        let p = null;
        if (this.takeover?.source) p = this.wands.get(this.takeover.source) ?? null;
        else for (const w of this.wands.values()) if (!p || w.at > p.at) p = w;
        return p && now - p.at < POSE_STALE_MS ? p : null;
    }
    set(h) { return this.s.mode === 'sky' ? !!h.sky : !!this.box(h); }   // it is known where it may point
    playable(h) { return this.set(h) && !this.aiming(h) && !this.wandHas(h); }
    colourOf(h, k) {   // the visitor's colour: an index into the head's wheel (or the RGB colours)
        const cs = this.coloursOf(h);
        return cs[Number.isInteger(k) && k >= 0 && k < cs.length ? k : 0];
    }
    coloursOf(h) {
        if (h.wheel) { const seen = new Set(); return h.wheel.colours.filter((c) => !seen.has(c.hex) && seen.add(c.hex)); }
        return ['ffffff', 'ff0000', 'ff8000', 'ffff00', '00ff00', '00ffff', '0000ff', 'ff00ff'].map((hex) => ({ hex, v: 0 }));
    }
    holding(client) { for (const [k, t] of this.turns) if (t.client === client && !t.end) return k; return null; }
    waitingFor(client) { for (const [k, q] of this.queues) if (q.some((x) => x.client === client)) return k; return null; }

    /** the head's wheel colour nearest an RGB colour ("#ffffff"), or the colour itself on an RGB head */
    nearestColour(h, hex) {
        const want = /^#?[0-9a-f]{6}$/i.test(String(hex ?? '')) ? String(hex).replace('#', '').toLowerCase() : 'ffffff';
        if (!h.wheel) return { hex: want, v: 0 };
        const rgb = (x) => [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)), w = rgb(want);
        let best = null, far = Infinity;
        for (const c of this.coloursOf(h)) { const d = rgb(c.hex).reduce((a, v, i) => a + (v - w[i]) ** 2, 0); if (d < far) { far = d; best = c; } }
        return best ?? { hex: want, v: 0 };
    }

    /** a show input: the wand's pose, or a takeover (the Spells app saying a spell hit the heads) */
    input(name, v, now, from = '') {
        if (!v || typeof v !== 'object') return;
        if (name === 'pose') {
            if (typeof v.yaw !== 'number' || !Number.isFinite(v.yaw) || typeof v.pitch !== 'number' || !Number.isFinite(v.pitch)) return;
            this.wands.set(from, { yaw: v.yaw, pitch: Math.max(-90, Math.min(90, v.pitch)), on: v.on !== false, at: now });
            return;
        }
        if (name !== 'takeover') return;
        const named = Array.isArray(v.models) ? v.models.filter((m) => typeof m === 'string') : [];
        // a head the layout does not say how it points cannot follow a direction
        const heads = this.heads.filter((h) => h.sky && (!named.length || named.includes(h.name)));
        if (!heads.length) { console.log(`takeover: none of ${named.join(', ') || 'the heads'} can follow the wand (the layout does not say how they point)`); return; }
        for (const h of heads) {
            const t = this.turns.get(h.name);
            if (t && !t.end) this.endTurn(h.name, now, 'A wand has taken the lights for a moment. Sorry!');
            if (!this.pos.has(h.name)) this.pos.set(h.name, { pan: 32768, tilt: -h.sky.tilt.zero / h.sky.tilt.per });
        }
        const secs = Math.round(num(v.secs, 1, 600, 15));
        const held = this.takeover && !this.takeover.end ? this.takeover : null;   // a second spell during one: longer, the new colour
        const source = typeof v.source === 'string' && v.source ? v.source : null;   // the wand that cast it: the heads follow it only
        this.takeover = { heads: new Set([...(held?.heads ?? []), ...heads.map((h) => h.name)]), colour: typeof v.colour === 'string' ? v.colour : '#ffffff', source, t0: held?.t0 ?? now, until: now + secs * 1000, end: 0 };
        this.usesBy.wand = (this.usesBy.wand ?? 0) + 1;
        console.log(`takeover: ${[...this.takeover.heads].join(', ')} for ${secs} s`);
    }

    handle(client, d, now) {
        if (d.type === 'input') { this.input(d.input, d.value, now, typeof d.source === 'string' ? d.source : client); return ''; }
        const s = this.s, mine = this.holding(client);
        if (d.type === 'aimAt' || d.type === 'fx' || d.type === 'leave') {
            if (d.type === 'leave') {
                for (const q of this.queues.values()) { const i = q.findIndex((x) => x.client === client); if (i >= 0) q.splice(i, 1); }
                if (mine) this.endTurn(mine, now);
                return '';
            }
            if (!mine) return '';
            const t = this.turns.get(mine);
            t.last = now;
            if (d.type === 'aimAt') {
                if (typeof d.x === 'number' && Number.isFinite(d.x)) t.x = Math.max(0, Math.min(1, d.x));
                if (typeof d.y === 'number' && Number.isFinite(d.y)) t.y = Math.max(0, Math.min(1, d.y));
            } else {
                const h = this.head(mine);
                if (Number.isInteger(d.c)) t.colour = this.colourOf(h, d.c);
                if (typeof d.strobe === 'boolean' && s.strobeOn) t.strobe = d.strobe;
                if (typeof d.prism === 'boolean' && s.prismOn) t.prism = d.prism;
                if (Number.isInteger(d.gobo) && s.goboOn) { const g = gobosOf(s.gobos)[d.gobo]; if (g) t.gobo = g[1]; }
            }
            return '';
        }
        if (d.type !== 'take') return '';
        const h = this.head(String(d.h ?? ''));
        if (!h) return 'That light is not in the show any more.';
        if (!this.playable(h)) return this.aiming(h) ? 'The host is setting up that light. Try another one!' : this.wandHas(h) ? 'A wand has that light for a moment. Try again soon!' : 'That light is not ready yet.';
        if (mine) return mine === h.name ? '' : 'You already have a light: let it go first.';
        const left = Math.ceil(((this.by.get(client) ?? -Infinity) + s.waitSecs * 1000 - now) / 1000);
        if (left > 0) return `You can take another light in ${left} s.`;
        const colour = this.colourOf(h, d.c);
        for (const q of this.queues.values()) { const i = q.findIndex((x) => x.client === client); if (i >= 0) q.splice(i, 1); }   // one line at a time
        const t = this.turns.get(h.name);
        if (t && !t.end) {
            const q = this.queues.get(h.name);
            if (q.length >= s.queueMax) return s.queueMax ? 'Too many waiting for that light. Try another one!' : 'That light is taken. Try another one!';
            q.push({ client, colour });
            return '';
        }
        this.start(h, client, colour, now);
        return '';
    }

    start(h, client, colour, now) {
        const b = this.box(h);
        if (this.s.mode === 'sky') { if (!this.pos.has(h.name)) this.pos.set(h.name, { pan: 32768, tilt: -h.sky.tilt.zero / h.sky.tilt.per }); }
        else if (!this.pos.has(h.name)) this.pos.set(h.name, { pan: lerp(b.left, b.right, 0.5), tilt: lerp(b.top, b.bottom, 0.5) });
        this.turns.set(h.name, { head: h.name, client, colour, t0: now, until: now + this.s.turnSecs * 1000, last: now, x: 0.5, y: 0.5, strobe: false, prism: false, gobo: gobosOf(this.s.gobos)[0]?.[1] ?? 0, end: 0 });
        this.usesBy.sabre = (this.usesBy.sabre ?? 0) + 1;
    }

    endTurn(name, now, why = '') {
        const t = this.turns.get(name);
        if (!t || t.end) return;
        t.end = now; t.strobe = false;   // the beam fades out, then the head goes back to the show (or to the next visitor)
        this.by.set(t.client, now);
        if (why) this.note(t.client, why);
        if (this.by.size > 500) for (const [c, at] of this.by) if (now - at > this.s.waitSecs * 1000) this.by.delete(c);
    }

    /** a visitor's page closed: their light goes to the next in line, and they leave the line */
    presence(client, state, now) {
        if (state !== 'gone') return;
        for (const q of this.queues.values()) { const i = q.findIndex((x) => x.client === client); if (i >= 0) q.splice(i, 1); }
        const mine = this.holding(client);
        if (mine) this.endTurn(mine, now);
    }

    /** the settings page's aim tool: { n, head, heads?, pan, tilt, c } (n changes each second while the page is aiming);
     *  heads: the heads aimed together (the same pan and tilt, the edges set on them all at once), head among them */
    onLive(o, now) {
        if (!o || typeof o !== 'object' || typeof o.head !== 'string' || !Number.isInteger(o.n)) { if (this.aim && now - this.aimAt > AIM_MS) this.aim = null; return; }
        if (o.n !== this.aimN) { this.aimN = o.n; this.aimAt = now; }
        if (now - this.aimAt > AIM_MS || o.stop) { this.aim = null; return; }
        const h = this.head(o.head);
        if (!h) { this.aim = null; return; }
        if (!Number.isInteger(o.pan) || !Number.isInteger(o.tilt)) return;   // a position that is not one: the head stays where it is (never 0)
        const hs = [h, ...(Array.isArray(o.heads) ? o.heads : []).map((n) => this.head(n)).filter((x) => x && x !== h)];
        for (const x of hs) {
            const t = this.turns.get(x.name);
            if (t && !t.end) this.endTurn(x.name, now, 'The host is setting up this light: your turn ended. Sorry!');
            const q = this.queues.get(x.name) ?? [];
            for (const y of q.splice(0)) this.note(y.client, 'The host is setting up that light: pick another one.');
        }
        this.aim = { head: h.name, heads: [...new Set(hs.map((x) => x.name))], pan: Math.max(0, Math.min(65535, o.pan)), tilt: Math.max(0, Math.min(65535, o.tilt)), c: o.c | 0, test: o.test && Number.isInteger(o.test.ch) && Number.isInteger(o.test.v) ? o.test : null };
    }

    step(now) {
        const w = this.takeover;
        if (w && !w.end && now >= w.until) w.end = now;   // the beams fade out, then the heads go back to the show and the visitors
        if (w && w.end && now - w.end > FADE_MS) {
            this.takeover = null;
            for (const name of w.heads) {   // the next in line takes a head at once
                const h = this.head(name), q = this.queues.get(name) ?? [], nx = q.shift();
                if (h && nx && !this.turns.has(name) && this.playable(h)) this.start(h, nx.client, nx.colour, now);
            }
        }
        for (const [name, t] of this.turns) {
            if (!t.end && now >= t.until) this.endTurn(name, now, 'Your time is up: thanks for playing!');
            else if (!t.end && now - t.last > this.s.idleSecs * 1000) this.endTurn(name, now, 'Your turn ended: your light stood still too long.');
            if (t.end && now - t.end > FADE_MS) {   // the next in line takes it, at once, from where it points
                this.turns.delete(name);
                const h = this.head(name), q = this.queues.get(name) ?? [];
                const nx = q.shift();
                if (h && nx && this.playable(h)) this.start(h, nx.client, nx.colour, now);
            }
        }
        for (const [c, n] of this.notes) if (now - n.at > 6000) this.notes.delete(c);
    }

    frames(now) {
        const dt = Math.min(0.2, Math.max(0, (now - (this.last || now)) / 1000));
        this.last = now;
        const s = this.s, fixed = fixedOf(s.fixed), vals = new Map(), out = [];
        for (const h of this.heads) {
            let o = null;
            if (this.aiming(h)) {   // the host aiming: the head goes straight there, white (or the colour tried)
                this.pos.set(h.name, { pan: this.aim.pan, tilt: this.aim.tilt });
                o = { pan: this.aim.pan, tilt: this.aim.tilt, colour: this.colourOf(h, this.aim.c), dim: 0.6, fixed, test: this.aim.test };
            } else if (this.wandHas(h)) {   // a wand holds it: the beam points the way the wand points, as the sky from above
                const w = this.takeover, k = 1 - Math.exp(-s.follow * dt);
                let p = { x: 0, y: 0, ...this.pos.get(h.name) };
                const pose = this.followed(now);
                if (pose) {   // yaw 0 faces the show (the top of the pad), pitch up; leaning past the most lean is not allowed
                    const r = Math.min(Math.max(0, 90 - pose.pitch), s.maxLean) / s.maxLean, a = pose.yaw * Math.PI / 180;
                    p.x += (Math.sin(a) * r - p.x) * k; p.y += (Math.cos(a) * r - p.y) * k;
                }
                Object.assign(p, aimSky(h.sky, Math.atan2(p.x, -p.y) * 180 / Math.PI - s.turnBy, Math.hypot(p.x, p.y) * s.maxLean, p));
                const b = this.box(h);
                if (b) {   // a box the host set still holds
                    p.pan = Math.min(Math.max(p.pan, Math.min(b.left, b.right)), Math.max(b.left, b.right));
                    p.tilt = Math.min(Math.max(p.tilt, Math.min(b.top, b.bottom)), Math.max(b.top, b.bottom));
                }
                this.pos.set(h.name, p);
                const fade = w.end ? Math.max(0, 1 - (now - w.end) / FADE_MS) : Math.min(1, (now - w.t0) / FADE_MS);
                o = { pan: p.pan, tilt: p.tilt, colour: this.nearestColour(h, w.colour), dim: (s.dim / 100) * fade, strobe: false, gobo: gobosOf(s.gobos)[0]?.[1] ?? 0, prism: false, fixed };
            } else {
                const t = this.turns.get(h.name), b = this.box(h);
                if (!t || !this.set(h)) continue;
                const k = 1 - Math.exp(-s.follow * dt);   // follows the phone smoothly
                let p = this.pos.get(h.name);
                if (s.mode === 'sky') {   // the pad from above: right is right, the top is away from the street
                    let x = t.x * 2 - 1, y = 1 - t.y * 2;
                    const far = Math.max(1, Math.hypot(x, y));   // never further than the most lean
                    x /= far; y /= far;
                    p = { x: 0, y: 0, ...p };
                    p.x += (x - p.x) * k; p.y += (y - p.y) * k;   // the beam moves straight to its goal, not the motors
                    Object.assign(p, aimSky(h.sky, Math.atan2(p.x, -p.y) * 180 / Math.PI - s.turnBy, Math.hypot(p.x, p.y) * s.maxLean, p));
                } else {
                    const goal = { pan: lerp(b.left, b.right, t.x), tilt: lerp(b.top, b.bottom, t.y) };
                    p ??= goal;
                    p.pan += (goal.pan - p.pan) * k; p.tilt += (goal.tilt - p.tilt) * k;
                    // never outside the box, whatever happened before (a box made smaller while a turn goes on)
                    p.pan = Math.min(Math.max(p.pan, Math.min(b.left, b.right)), Math.max(b.left, b.right));
                    p.tilt = Math.min(Math.max(p.tilt, Math.min(b.top, b.bottom)), Math.max(b.top, b.bottom));
                }
                this.pos.set(h.name, p);
                const fade = t.end ? Math.max(0, 1 - (now - t.end) / FADE_MS) : Math.min(1, (now - t.t0) / FADE_MS);
                o = { pan: p.pan, tilt: p.tilt, colour: t.colour, dim: (s.dim / 100) * fade, strobe: t.strobe, gobo: t.gobo, prism: t.prism, fixed };
            }
            const v = channelsOf(h, o, s);
            vals.set(h.name, v);
            out.push({ geom: { model: h.name, fmt: 'nodes', n: h.n, ch: 4 }, bytes: rgbaOf(h.n, (i) => v[i + 1]) });
        }
        // the models on the same channels: the same values (only for the heads the app holds now)
        for (const m of this.over) {
            if (!m.at.some((a) => a && vals.get(a.head)?.[a.ch] !== undefined)) continue;   // nothing of ours on it: left to the show
            out.push({ geom: { model: m.model, fmt: 'nodes', n: m.n, ch: 4 }, bytes: rgbaOf(m.n, (i) => { const a = m.at[i]; return a ? vals.get(a.head)?.[a.ch] : undefined; }) });
        }
        return out;
    }

    message() {
        if (this.takeover && !this.takeover.end) return 'A wand has taken the lights!';
        const on = [...this.turns.values()].filter((t) => !t.end).length;
        if (!this.heads.some((h) => this.set(h))) return 'The lights are not set up yet: the host sets where each one may point.';
        return on ? `${on} light${on > 1 ? 's' : ''} in the sky. Take one!` : 'Take a light and draw in the sky!';
    }

    status() {
        const s = this.s, now = Date.now();
        const notes = Object.fromEntries([...this.notes].map(([c, n]) => [c, n.text]));
        return {
            heads: this.heads.map((h) => {
                const t = this.turns.get(h.name);
                return { id: h.name, n: h.label, ok: this.playable(h), setup: this.aiming(h),
                    now: t && !t.end ? { id: t.client, left: Math.max(0, Math.ceil((t.until - now) / 1000)), until: t.until } : null,
                    queue: (this.queues.get(h.name) ?? []).map((x) => x.client),
                    colours: this.coloursOf(h).map((c) => [c.hex, colourName(c.hex)]) };
            }),
            turnSecs: s.turnSecs, idleSecs: s.idleSecs, sky: s.mode === 'sky' ? s.maxLean : 0,   // the most lean, in degrees (0: the pad is the head's box)
            aiming: this.aim ? { head: this.aim.head, heads: this.aim.heads, pan: this.aim.pan, tilt: this.aim.tilt } : null,   // the settings page's aim tool sees the head follow
            strobe: s.strobeOn, prism: s.prismOn, gobos: s.goboOn ? gobosOf(s.gobos).map(([n]) => n) : [],
            wand: this.takeover && !this.takeover.end ? { heads: [...this.takeover.heads], left: Math.max(0, Math.ceil((this.takeover.until - now) / 1000)) } : null,
            notes,
        };
    }
}
