// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * The moving heads of the show, as Light sabres drives them: EZPlayer gives an xLights DMX moving head as a model of one
 * node per DMX channel (16 channels: 16 nodes, a node's first byte is the channel's value). The app writes the channels
 * holds on an RGBA lease: every channel (those it steers, the host's fixed values, 0 for the rest, so the sequence cannot
 * change the focus or the frost mid turn) except the channels left to the show (the lamp, by default: the show can turn
 * it off at the end of the night, mid turn too), alpha 0 there.
 *
 * What each head has comes from the player (GET /api/ezp/moving-heads: pan / tilt motors, colour wheel, dimmer,
 * shutter) and from the layout (xlights_rgbeffects.xml: the channels' names, for the gobo and the prism). Models that sit
 * on a head's channels too (a "Single Color" line on "@MH1:1", "@MH2:1"... as some layouts have to sequence the heads by
 * hand) are found as well: the app writes them with the same values, or the later model would win on those channels.
 *
 * Positions are 16-bit DMX values (0..65535: coarse * 256 + fine) of the pan and tilt channels, not degrees: the limits
 * are found by aiming the real head (the settings page's aim tool), so no fixture's way of counting degrees matters.
 */

import { xmlAttr as attr } from './models.mjs';

const within = (ms) => AbortSignal.timeout(ms);

/** a name for a wheel colour, from its hue */
export function colourName(hex) {
    const h = String(hex).replace('#', '').toLowerCase();
    const r = parseInt(h.slice(0, 2), 16) / 255, g = parseInt(h.slice(2, 4), 16) / 255, b = parseInt(h.slice(4, 6), 16) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), s = mx ? (mx - mn) / mx : 0;
    if (s < 0.2) return mx > 0.85 ? 'White' : 'Silver';
    let hue = 0;
    if (mx === r) hue = ((g - b) / (mx - mn) + 6) % 6; else if (mx === g) hue = (b - r) / (mx - mn) + 2; else hue = (r - g) / (mx - mn) + 4;
    hue *= 60;
    const pale = s < 0.55 && mx > 0.8 ? 'Pale ' : mx < 0.7 ? 'Dark ' : '';
    const n = hue < 15 || hue >= 340 ? (pale === 'Pale ' ? 'Pink' : 'Red') : hue < 40 ? 'Orange' : hue < 70 ? 'Yellow' : hue < 160 ? 'Green'
        : hue < 200 ? 'Cyan' : hue < 255 ? 'Blue' : hue < 290 ? 'Purple' : 'Magenta';
    return n === 'Pink' ? n : pale + n;
}

/** the channels' names of each DMX model in the layout: model -> ['Pan', 'Tilt', ...] (1-based channel = index + 1) */
export function channelNames(xml) {
    const out = new Map();
    for (const m of xml.matchAll(/<model\b[^>]*>/g)) {
        const tag = m[0], name = attr(tag, 'name');
        if (!name || !/^Dmx/i.test(attr(tag, 'DisplayAs') ?? '')) continue;
        out.set(name, String(attr(tag, 'NodeNames') ?? '').split(',').map((x) => x.trim()));
    }
    return out;
}

/**
 * models that sit on the heads' channels: [{ model, n, at: [{ head, ch } or null per node] }]. A single-colour model
 * (one channel a node) starting at "@HEAD:ch": one string = consecutive channels; several strings (advanced) = each
 * string its own start, NodesPerString nodes each. Anything else (an RGB model on a head) is a problem, not driven.
 */
export function overlaps(xml, heads) {
    const out = [], problems = [], hs = new Set(heads);
    const ref = (v) => { const m = /^@(.+):(\d+)$/.exec(String(v ?? '').trim()); return m && hs.has(m[1]) ? { head: m[1], ch: +m[2] } : null; };
    for (const m of xml.matchAll(/<model\b[^>]*>/g)) {
        const tag = m[0], name = attr(tag, 'name');
        if (!name || hs.has(name)) continue;
        const start = ref(attr(tag, 'StartChannel'));
        const strings = [...tag.matchAll(/\sString(\d+)="([^"]*)"/g)].map((x) => [+x[1], ref(x[2])]).sort((a, b) => a[0] - b[0]);
        if (!start && !strings.some(([, r]) => r)) continue;
        if (!/single color|single colour/i.test(attr(tag, 'StringType') ?? '')) { problems.push(`${name} sits on a moving head's channels but is not a single-colour model: not driven`); continue; }
        const at = [];
        if (attr(tag, 'Advanced') === '1' && strings.length) {
            const per = Math.max(1, +(attr(tag, 'NodesPerString') ?? 1) || 1);
            for (const [, r] of strings) for (let k = 0; k < per; k++) at.push(r ? { head: r.head, ch: r.ch + k } : null);
        } else {
            const n = Math.max(1, (+(attr(tag, 'parm1') ?? 1) || 1) * (+(attr(tag, 'parm2') ?? 1) || 1));
            for (let k = 0; k < n; k++) at.push({ head: start.head, ch: start.ch + k });
        }
        out.push({ model: name, n: at.length, at });
    }
    return { list: out, problems };
}

/** the moving heads of the show, from the player: [{ name, n, pan, tilt, wheel, dimmer, shutter, names }] */
export async function readHeads(base, xml = '') {
    const r = await fetch(`${base}/api/ezp/moving-heads`, { signal: within(10000) });
    if (!r.ok) throw new Error(`moving heads: HTTP ${r.status}`);
    const list = await r.json(), names = xml ? channelNames(xml) : new Map();
    return (Array.isArray(list) ? list : list.movingHeads ?? []).filter((h) => h && h.definition).map((h) => {
        const d = h.definition, c = d.color ?? {};
        const wheel = c.colorType === 'ColorWheel' && c.colorWheelChannel ? { ch: c.colorWheelChannel, colours: (c.colorWheelEntries ?? []).map((e) => ({ hex: String(e.color ?? '#ffffff').replace('#', '').toLowerCase(), v: e.dmxValue | 0 })) } : null;
        const rgb = c.redChannel && c.greenChannel && c.blueChannel ? { r: c.redChannel, g: c.greenChannel, b: c.blueChannel, w: c.whiteChannel || 0 } : null;
        const nn = names.get(h.name) ?? [];
        const find = (re) => { const i = nn.findIndex((x) => re.test(x)); return i >= 0 ? i + 1 : 0; };
        return {
            name: h.name, n: h.numChannels ?? d.numChannels ?? 0,
            pan: { c: d.panMotor?.channelCoarse || 0, f: d.panMotor?.channelFine || 0, rom: d.panMotor?.rangeOfMotion || 540 },
            tilt: { c: d.tiltMotor?.channelCoarse || 0, f: d.tiltMotor?.channelFine || 0, rom: d.tiltMotor?.rangeOfMotion || 270 },
            wheel, rgb, dimmer: d.dimmer?.channel || 0, shutter: d.shutter?.channel ? { ch: d.shutter.channel } : null,
            gobo: find(/^gobo$|^gobo ?wheel$|^gobo ?1$/i), prism: find(/^prism( ?1)?$/i), names: nn,
        };
    }).filter((h) => h.n > 0 && h.pan.c && h.tilt.c);
}

/**
 * the channel values of one head now: { ch: value } (1-based channels; every channel but those left to the show).
 * o = { pan, tilt (0..65535), colour: { hex, v } (the wheel's value, or an RGB colour), dim (0..1), strobe, gobo (value), prism, fixed: { ch: value }, test: { ch, v } }
 */
export function channelsOf(h, o, s) {
    const v = {};
    for (let ch = 1; ch <= h.n; ch++) v[ch] = 0;   // held: the sequence does not change the focus, frost... mid turn
    const put16 = (m, x) => { const p = Math.max(0, Math.min(65535, Math.round(x))); v[m.c] = p >> 8; if (m.f) v[m.f] = p & 255; };
    for (const [ch, val] of Object.entries(o.fixed ?? {})) v[ch] = val;
    put16(h.pan, o.pan); put16(h.tilt, o.tilt);
    const dim = Math.max(0, Math.min(1, o.dim));
    if (h.dimmer) v[h.dimmer] = Math.round(255 * dim);
    if (h.shutter) v[h.shutter.ch] = dim <= 0 ? 0 : o.strobe ? s.strobeVal : s.shutterOpen;   // not the layout's "on" value: it can be a strobe speed (125 flashed; the show's sequences hold 255)
    if (h.wheel && o.colour) v[h.wheel.ch] = o.colour.v;
    if (h.rgb && o.colour) {
        const hx = o.colour.hex, k = h.dimmer ? 1 : dim;
        v[h.rgb.r] = Math.round(parseInt(hx.slice(0, 2), 16) * k); v[h.rgb.g] = Math.round(parseInt(hx.slice(2, 4), 16) * k); v[h.rgb.b] = Math.round(parseInt(hx.slice(4, 6), 16) * k);
        if (h.rgb.w) v[h.rgb.w] = 0;
    }
    if (h.gobo && s.goboOn) v[h.gobo] = o.gobo ?? 0;
    if (h.prism && s.prismOn) v[h.prism] = o.prism ? s.prismVal : 0;
    for (const ch of showChannels(h, s.showChannels)) delete v[ch];   // left to the show (the lamp)
    if (o.test) v[o.test.ch] = o.test.v;   // the aim tool's "Try a channel": any channel, the lamp too
    return v;
}

/** "Lamp, 6" -> the head's channels left to the show: names (as in the layout) or numbers */
export function showChannels(h, text) {
    const out = new Set();
    for (const w of String(text ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean)) {
        if (/^\d+$/.test(w)) { if (+w >= 1 && +w <= h.n) out.add(+w); continue; }
        (h.names ?? []).forEach((nm, i) => { if (nm.toLowerCase() === w) out.add(i + 1); });
    }
    return out;
}

/** the RGBA bytes of a model of n one-channel nodes: node i shows chAt(i) (a value, or undefined: alpha 0) */
export function rgbaOf(n, chAt) {
    const out = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
        const x = chAt(i);
        if (x === undefined) continue;
        const b = Math.max(0, Math.min(255, x | 0));
        out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = b; out[i * 4 + 3] = 255;
    }
    return out;
}

/** "13=128, 5=0" -> { 13: 128, 5: 0 } (channels 1..512, values 0..255) */
export function fixedOf(text) {
    const out = {};
    for (const m of String(text ?? '').matchAll(/(\d+)\s*=\s*(\d+)/g)) { const c = +m[1], val = +m[2]; if (c >= 1 && c <= 512 && val >= 0 && val <= 255) out[c] = val; }
    return out;
}

/** "Open = 0 \n Star = 16" -> [['Open', 0], ['Star', 16]] (up to 16) */
export function gobosOf(text) {
    const out = [];
    for (const line of String(text ?? '').split('\n')) {
        const m = /^\s*(.{1,20}?)\s*=\s*(\d{1,3})\s*$/.exec(line);
        if (m && +m[2] <= 255) out.push([m[1].replace(/[<>]/g, ''), +m[2]]);
        if (out.length >= 16) break;
    }
    return out;
}
