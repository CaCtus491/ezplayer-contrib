// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Props of the show: visitors light up real models (a pair of wings, the bats, a row of arches) from their phone, with
 * one of 12 effects, a palette or their own colours, and a speed. The effect plays on top of the sequence; when it
 * ends the models go back to the show. Each prop shows one request at a time; the others wait (or replace it).
 * 📸 Photo mode: a visitor picks a still look that photographs well (no blinking: a phone camera shows it as stripes or a
 * blur); the prop counts 3, 2, 1 with soft swells, then holds the look still for a few seconds for the photo.
 */

import { num } from './multi-helpers.mjs';
import { PALETTES, PROP_FX, FX_EMOJI, SPEEDS, MY_COLS, PropFx, coloursOf, propsOf, geomsFor } from './models.mjs';

const DEFAULTS = {
    props: '',
    secs: 20, waitSecs: 20, queue: true, queueMax: 5, fx: Object.keys(PROP_FX), pals: Object.keys(PALETTES), mine: true,
    photo: true, photoSecs: 12, photoBright: 85, photoCount: true,
};

/** 📸 the still looks of photo mode: soft colours that a phone camera takes well (one colour is written twice: a flat colour) */
export const PHOTO_LOOKS = {
    angel: ['👼 Angel glow', ['fff1d6', 'ffffff', 'ffd9a0']], butterfly: ['🦋 Butterfly', ['ff4fd8', 'a35cff', '2a7bff']],
    rainbow: ['🌈 Rainbow', PALETTES.rainbow[1]], sunset: ['🌅 Sunset', PALETTES.sunset[1]], ice: ['❄️ Ice', ['ffffff', '80e0ff', '2a7bff']],
    gold: ['✨ Gold', PALETTES.gold[1]], red: ['🔴 Red', ['ff1a1a', 'ff1a1a']], green: ['🟢 Green', ['10e040', '10e040']],
    blue: ['🔵 Blue', ['1a5cff', '1a5cff']], yellow: ['🟡 Yellow', ['ffd000', 'ffd000']], white: ['⚪ White', ['ffffff', 'ffffff']],
    purple: ['🟣 Purple', ['9b30ff', '9b30ff']],
};
const COUNT_MS = 3000;

export function cleanSettings(raw) {
    const s = { ...DEFAULTS, fx: [...DEFAULTS.fx], pals: [...DEFAULTS.pals] };
    if (!raw || typeof raw !== 'object') return s;
    for (const [k, lo, hi] of [['secs', 5, 120], ['waitSecs', 0, 600], ['queueMax', 1, 20], ['photoSecs', 5, 60], ['photoBright', 40, 100]]) s[k] = num(raw[k], lo, hi, s[k]);
    if (typeof raw.props === 'string') s.props = raw.props.slice(0, 6000);
    for (const k of ['queue', 'mine', 'photo', 'photoCount']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    if (Array.isArray(raw.fx)) { const f = Object.keys(PROP_FX).filter((k) => raw.fx.includes(k)); if (f.length) s.fx = f; }
    if (Array.isArray(raw.pals)) s.pals = Object.keys(PALETTES).filter((k) => raw.pals.includes(k));
    if (!s.pals.length && !s.mine) s.pals = ['rainbow'];
    return s;
}

export class App {
    static startTypes = ['prop'];

    constructor(s) {
        this.s = s; this.ready = false; this.props = []; this.geoms = []; this.problems = [];
        this.cur = []; this.queues = []; this.by = new Map(); this.last = 0;
        this.usesBy = {};   // effects sent, for the statistics (multi.mjs sends it)
    }

    async prepare({ base, groups }) {
        const props = propsOf(this.s.props, groups), geoms = [], problems = [];
        for (const p of props) {
            const r = await geomsFor(base, p.models, p.across);
            geoms.push(r.geoms);
            problems.push(...r.problems.map((x) => `${p.n}: ${x}`));
        }
        const same = JSON.stringify(props) === JSON.stringify(this.props);
        this.props = props; this.geoms = geoms; this.problems = problems;
        if (!same) { this.cur = props.map(() => null); this.queues = props.map(() => []); }
        // the running effects are made again on the new pixels (a model that was missing may be back)
        else this.cur = this.cur.map((c, i) => (c ? { ...c, eng: c.photo ? new PropFx(geoms[i], 'solid', c.cols, 0) : new PropFx(geoms[i], c.fx, c.cols, SPEEDS[c.speed]) } : null));   // (a photo stays still)
        this.ready = geoms.some((g) => g.length);
        this.notReady = !props.length ? 'Not set up yet: add a prop in the app settings.' : 'None of the props\' models is in the show: check the app settings.';
    }

    handle(client, d, now) {
        if (d.type !== 'prop' && d.type !== 'photo') return '';
        const s = this.s, i = d.i;
        if (!Number.isInteger(i) || !this.props[i] || !this.geoms[i].length) return 'That prop is not available.';
        let item;
        if (d.type === 'photo') {
            if (!s.photo) return 'Photo mode is switched off.';
            const look = typeof d.look === 'string' && Object.hasOwn(PHOTO_LOOKS, d.look) ? d.look : '';
            if (!look) return 'Pick a look.';
            item = { client, photo: look, cols: PHOTO_LOOKS[look][1], speed: 1, label: `📸 ${PHOTO_LOOKS[look][0].replace(/^\S+ /, '')} on ${this.props[i].n}` };
        } else {
            if (!s.fx.includes(d.fx)) return 'Pick an effect.';
            const mine = d.pal === 'mine';
            if (mine ? !s.mine : !s.pals.includes(d.pal)) return 'Pick colours.';
            const speed = [0, 1, 2].includes(d.speed) ? d.speed : 1;
            item = { client, fx: d.fx, cols: coloursOf(d.pal, d.mine), speed, label: `${PROP_FX[d.fx]} on ${this.props[i].n}` };
        }
        const left = Math.ceil(((this.by.get(client) ?? -Infinity) + s.waitSecs * 1000 - now) / 1000);
        if (left > 0) return `You can send another in ${left} s.`;
        const q = this.queues[i];
        if (s.queue && this.cur[i]) {
            if (q.some((x) => x.client === client)) return 'You are already in line for this prop.';
            if (q.length >= s.queueMax) return 'Too many waiting for this prop. Try another one!';
        }
        this.by.set(client, now);
        if (this.by.size > 500) for (const [c, at] of this.by) if (now - at > s.waitSecs * 1000) this.by.delete(c);
        const use = item.photo ? 'photo' : 'effect';
        this.usesBy[use] = (this.usesBy[use] ?? 0) + 1;
        if (s.queue) q.push(item); else { q.length = 0; q.push(item); if (this.cur[i]) this.cur[i].until = 0; }
        return '';
    }

    step(now) {
        for (let i = 0; i < this.props.length; i++) {
            if (this.cur[i] && now < this.cur[i].until) continue;
            const it = this.queues[i]?.shift();
            if (!it) { this.cur[i] = null; continue; }
            if (it.photo) {   // a still look (speed 0: nothing moves), after the count
                const count = this.s.photoCount ? COUNT_MS : 0;
                this.cur[i] = { ...it, t0: now, shotAt: now + count, until: now + count + this.s.photoSecs * 1000, eng: new PropFx(this.geoms[i], 'solid', it.cols, 0) };
            } else this.cur[i] = { ...it, t0: now, until: now + this.s.secs * 1000, eng: new PropFx(this.geoms[i], it.fx, it.cols, SPEEDS[it.speed]) };
        }
    }

    frames(now) {
        const dt = Math.min(0.2, Math.max(0, (now - (this.last || now)) / 1000)), out = new Map();
        this.last = now;
        this.cur.forEach((c, i) => {
            if (!c) return;
            const t = (now - c.t0) / 1000;
            let fade = Math.min(1, t / 0.4, (c.until - now) / 600);
            if (c.photo) {   // the count: a soft swell each second; then the look held still, a little dimmer for the camera
                const k = now < c.shotAt ? 0.3 + 0.45 * (1 - (((c.shotAt - now) / 1000) % 1 || 1) ** 2) : this.s.photoBright / 100;
                fade = Math.max(0, Math.min(fade, 1)) * k;
            }
            this.geoms[i].forEach((g, gi) => {
                const b = c.eng.frame(gi, t, dt);
                if (fade < 1) for (let k = 0; k < b.length; k++) b[k] = b[k] * Math.max(0, fade);
                out.set(g.model, { geom: g, bytes: b });   // a model in two props: the later prop wins
            });
        });
        return [...out.values()];
    }

    message() {
        const on = this.cur.filter(Boolean).length;
        return on ? `Lighting up now: ${this.cur.filter(Boolean).map((c) => c.label).join(', ')}` : 'Pick a prop, an effect and colours!';
    }

    status() {
        const s = this.s, now = Date.now();
        return {
            props: this.props.map((p, i) => ({ n: p.n, e: p.e, ok: this.geoms[i]?.length > 0,
                now: this.cur[i] ? { id: this.cur[i].client, left: Math.max(0, Math.ceil((this.cur[i].until - now) / 1000)), ...(this.cur[i].photo ? { photo: this.cur[i].photo, shotAt: this.cur[i].shotAt, until: this.cur[i].until } : {}) } : null,
                queue: (this.queues[i] ?? []).map((x) => x.client) })),
            fx: s.fx.map((k) => [k, PROP_FX[k], FX_EMOJI[k]]), pals: s.pals.map((k) => [k, PALETTES[k][0], PALETTES[k][1]]), mine: s.mine, myCols: MY_COLS,
            secs: s.secs, waitSecs: s.waitSecs, queueMode: s.queue,
            photo: s.photo ? { secs: s.photoSecs, count: s.photoCount, looks: Object.entries(PHOTO_LOOKS).map(([k, [n, c]]) => [k, n, c]) } : null,
        };
    }
}
