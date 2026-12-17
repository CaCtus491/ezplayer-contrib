// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Show effects: the machines of the show (bubbles, fog, snow, their lights…) driven by EZPlayer's show inputs.
 *
 * Other apps post what happened as show inputs (a game: win, lose, record, end; fun: snow, when a visitor asks) and a
 * board's button can post too (trigger). On the Apps card the owner maps those senders to this app's inputs; each one
 * arrives here as an event { type: 'input', input, source, name, value } from the source "input:<sender>". The rules
 * of the settings say which machine each input starts, in which mode, colour and for how long; the machine's own
 * settings say how it is reached (a web address, or DMX through EZPlayer, DDP, Art-Net or E1.31: machine.mjs), and
 * keep it safe: a rest between runs, the most runs a night, its hours, and the strobe only where it is allowed.
 *
 * Only events that really came from a show input count: a visitor's page cannot start a machine. The owner's settings
 * page has a Test button for each machine (the private document "test").
 */

import { runMachine, machinesOff, dmxValues, dmxFrame, machineModes, MachineLink, MACHINE_HOWS, MACHINE_COLOURS } from './machine.mjs';

export const MACHINES = 4;
export const RULES = 8;
export const INPUTS = ['win', 'lose', 'record', 'end', 'snow', 'trigger'];
const RULE_INPUTS = [...INPUTS, 'any'];
const DEFAULT_MODES = '🫧 Bubbles | 1=255, 3=200\n🌫️ Fog | 2=200, 3=150 | 8\n🎉 Everything | 1=255, 2=180, 3=220';
const RULE_DEFAULTS = [['win', true], ['snow', true], ['lose', false], ['end', false], ['trigger', false], ['record', false], ['any', false], ['any', false]];
// the colour words the games use for a winner (ending.mjs colourName), as red, green, blue
const WORDS = { red: [255, 40, 40], orange: [255, 130, 20], yellow: [255, 220, 50], green: [50, 210, 80], cyan: [40, 200, 230], blue: [40, 110, 255],
    purple: [150, 80, 255], pink: [255, 80, 200], white: [255, 255, 255], gold: [255, 180, 0] };
const LOG_LINES = 40;

/** the settings keys of machine i (1-based) and their defaults */
export function machineDefaults(i) {
    return {
        On: i === 1, Name: i === 1 ? 'Snow machine' : `Machine ${i}`, How: 'url', OnUrl: '', OffUrl: '', Host: '', Universe: 1, Model: '',
        Channels: '1=255', Multi: false, Modes: DEFAULT_MODES, Fixed: '', Lights: false,
        ChDim: 5, ChR: 6, ChG: 7, ChB: 8, ChA: 9, ChW: 0, ChMacro: 10, MacroVal: 200, ChSpeed: 12, SpeedVal: 128,
        StrobeOk: false, ChStrobe: 11, StrobeVal: 100, StrobeMax: 150,
        LightRun: 'colour', RunColour: 'ffffff', Idle: 'off', IdleColour: '402000',
        Secs: 5, Gap: 20, Night: 0, From: 0, To: 0,
    };
}
export function ruleDefaults(j) {
    const [input, on] = RULE_DEFAULTS[j - 1] ?? ['any', false];
    return { On: on, Input: input, From: '', Machine: 1, Mode: '', Secs: 0, Colour: 'input' };
}

const int = (v, lo, hi, d) => { const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? +v : NaN; return Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.round(n))) : d; };
const str = (v, d, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : d);
const bool = (v, d) => (typeof v === 'boolean' ? v : d);
const hex = (v, d) => (typeof v === 'string' && /^#?[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().replace('#', '').toLowerCase() : d);

/** the settings, checked: { machines: [...], rules: [...] } */
export function cleanSettings(raw) {
    const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const machines = [], rules = [];
    for (let i = 1; i <= MACHINES; i++) {
        const d = machineDefaults(i), g = (k) => r[`m${i}${k}`];
        const m = { n: i };
        m.on = bool(g('On'), d.On);
        m.name = str(g('Name'), d.Name, 40) || d.Name;
        m.how = MACHINE_HOWS.includes(g('How')) ? g('How') : d.How;
        for (const k of ['OnUrl', 'OffUrl']) { const v = str(g(k), ''); m[k === 'OnUrl' ? 'onUrl' : 'offUrl'] = /^https?:\/\/\S+$/.test(v) ? v : ''; }
        const host = str(g('Host'), '', 253); m.host = /^[\w.-]{1,253}$/.test(host) ? host : '';
        m.universe = int(g('Universe'), 0, 63999, d.Universe);
        m.model = str(g('Model'), '', 200);
        const ch = str(g('Channels'), d.Channels); m.channels = ch === '' || dmxValues(ch) ? ch : d.Channels;
        m.multi = bool(g('Multi'), d.Multi);
        m.modes = machineModes(typeof g('Modes') === 'string' ? g('Modes').slice(0, 1500) : d.Modes);
        const fx = str(g('Fixed'), ''); m.fixed = fx === '' || dmxValues(fx) ? fx : '';
        const L = bool(g('Lights'), d.Lights);
        const c = (k, hi = 512) => int(g(k), 0, hi, d[k]);
        m.lights = L ? { dim: c('ChDim'), r: c('ChR'), g: c('ChG'), b: c('ChB'), a: c('ChA'), w: c('ChW'), macro: c('ChMacro'), macroVal: c('MacroVal', 255),
            speed: c('ChSpeed'), speedVal: c('SpeedVal', 255), strobe: bool(g('StrobeOk'), d.StrobeOk) ? c('ChStrobe') : 0, strobeVal: c('StrobeVal', 255), strobeMax: c('StrobeMax', 255) } : null;
        m.runLight = ['off', 'colour', 'rainbow'].includes(g('LightRun')) ? g('LightRun') : d.LightRun;
        m.runColour = hex(g('RunColour'), d.RunColour);
        m.idle = ['off', 'colour'].includes(g('Idle')) ? g('Idle') : d.Idle;
        m.idleColour = hex(g('IdleColour'), d.IdleColour);
        m.secs = int(g('Secs'), 1, 120, d.Secs);
        m.gap = int(g('Gap'), 0, 3600, d.Gap);
        m.night = int(g('Night'), 0, 500, d.Night);
        m.from = int(g('From'), 0, 23, d.From);
        m.to = int(g('To'), 0, 24, d.To);
        machines.push(m);
    }
    for (let j = 1; j <= RULES; j++) {
        const d = ruleDefaults(j), g = (k) => r[`r${j}${k}`];
        const from = str(g('From'), '', 40).toLowerCase();
        rules.push({
            n: j, on: bool(g('On'), d.On), input: RULE_INPUTS.includes(g('Input')) ? g('Input') : d.Input,
            from: /^[a-z0-9][a-z0-9-]{0,39}$/.test(from) ? from : '', machine: int(g('Machine'), 1, MACHINES, d.Machine),
            mode: str(g('Mode'), '', 40), secs: int(g('Secs'), 0, 120, d.Secs),
            colour: ['input', 'machine', 'rainbow', ...MACHINE_COLOURS.map((x) => x[0])].includes(g('Colour')) ? g('Colour') : d.Colour,
        });
    }
    return { machines, rules };
}

/** '' when the machine can run, else why not */
export function whyNot(m) {
    if (!m.on) return 'not in use';
    if (m.how === 'url') return m.onUrl ? '' : 'no web address for on';
    if (m.multi ? !m.modes.length : !dmxValues(m.channels)) return m.multi ? 'no modes' : 'no DMX channels';
    if (m.how === 'ezp') return m.model ? '' : 'no model picked';
    return m.host ? '' : "no board's IP address";
}

/** the machine as dmxFrame() wants it */
const machineOf = (m) => ({ channels: m.channels, multi: m.multi, modes: m.modes, fixed: m.fixed, lights: m.lights,
    runLight: m.runLight, runColour: m.runColour, idle: m.idle, idleColour: m.idleColour });
const cfgOf = (m) => ({ how: m.how, on: m.onUrl, off: m.offUrl, host: m.host, universe: m.universe, model: m.model, channels: m.channels, name: m.name });
const plainName = (s) => String(s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** a show input's value as an object (a board's GET sends a string; JSON in a string is read) */
export function valueOf(v) {
    if (typeof v === 'string' && v.trim().startsWith('{')) { try { v = JSON.parse(v); } catch { /* a plain string */ } }
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
}

/** a colour from an input: a key the machine knows, 'rainbow', a word (Red, Blue…) or rrggbb -> { colour } or { rgb } */
export function colourOf(c, rainbow) {
    if (rainbow === true) return { colour: 'rainbow' };
    const k = String(c ?? '').trim().toLowerCase();
    if (!k) return {};
    if (k === 'rainbow' || MACHINE_COLOURS.some((x) => x[0] === k)) return { colour: k };
    if (WORDS[k]) return { rgb: WORDS[k] };
    if (/^#?[0-9a-f]{6}$/.test(k)) { const n = parseInt(k.replace('#', ''), 16); return { rgb: [(n >> 16) & 255, (n >> 8) & 255, n & 255] }; }
    return {};
}

export class Effects {
    constructor(log = (line) => console.log(line)) {
        this.s = cleanSettings({});
        this.out = log;
        this.lines = [];
        this.heard = {};
        this.st = Array.from({ length: MACHINES }, () => ({ busy: false, next: 0, runs: [], link: null, idleOn: null, idleSending: false, idleAt: 0, last: '', warned: false }));
    }
    log(text) {
        const t = new Date(), p2 = (n) => String(n).padStart(2, '0');
        const line = `${p2(t.getHours())}:${p2(t.getMinutes())}:${p2(t.getSeconds())} ${text}`;
        this.lines.push(line);
        if (this.lines.length > LOG_LINES) this.lines.shift();
        this.out(line);
    }
    link(i) {
        const st = this.st[i];
        st.link ??= new MachineLink((...a) => this.log(`${this.s.machines[i].name}: ${a.join(' ')}`));
        return st.link;
    }
    nightKey(now) { return new Date(now - 12 * 3600000).toDateString(); }   // a night runs from noon to noon
    open(m, now) {
        if (m.from === m.to) return true;
        const h = new Date(now).getHours();
        return m.from < m.to ? h >= m.from && h < m.to : h >= m.from || h < m.to;
    }
    runsTonight(i, now) { const k = this.nightKey(now); return this.st[i].runs.filter((r) => r === k).length; }

    /** an event from the player: only show inputs count (a visitor's page cannot start a machine) */
    handle(ev, now = Date.now()) {
        const d = ev?.data;
        if (!d || d.type !== 'input' || typeof d.input !== 'string') return 0;
        if (typeof ev.source === 'string' && ev.source !== `input:${d.source}`) return 0;
        if (!INPUTS.includes(d.input)) { this.log(`input "${d.input}" is not one of this app's (${INPUTS.join(', ')})`); return 0; }
        this.heard[d.input] = (this.heard[d.input] ?? 0) + 1;
        const v = valueOf(d.value), from = String(d.source ?? '').toLowerCase();
        const rules = this.s.rules.filter((r) => r.on && (r.input === d.input || (r.input === 'any' && d.input !== 'snow')) && (!r.from || r.from === from));
        const who = from + (v.winner ? ` (${v.winner})` : '');
        if (!rules.length) { this.log(`${d.input} from ${who}: no rule for it`); return 0; }
        let n = 0;
        const seen = new Set();
        for (const r of rules) {
            if (seen.has(r.machine)) continue;   // one run a machine for one input
            seen.add(r.machine);
            if (this.start(r.machine - 1, this.choice(r, v, d.input), `${d.input} from ${who}, rule ${r.n}`, now)) n++;
        }
        return n;
    }

    /** what a rule makes of an input: { mode, colour | rgb, strobe, secs } */
    choice(r, v, input) {
        const m = this.s.machines[r.machine - 1], c = { mode: 0, strobe: false };
        if (v.light === true) c.mode = -1;   // only the lights (fun: "Only the lights")
        else if (m.multi && m.modes.length) {
            const want = r.mode || (typeof v.modeName === 'string' ? v.modeName : '');
            const byName = want ? m.modes.findIndex((x) => plainName(x.name) === plainName(want)) : -1;
            if (byName >= 0) c.mode = byName;
            else if (r.mode && /^\d+$/.test(r.mode)) c.mode = Math.min(m.modes.length, Math.max(1, +r.mode)) - 1;
            else if (!r.mode && Number.isInteger(v.mode) && v.mode >= 0 && v.mode < m.modes.length) c.mode = v.mode;
        }
        if (r.colour === 'input') Object.assign(c, colourOf(v.colour, v.rainbow));
        else if (r.colour !== 'machine') c.colour = r.colour;
        c.strobe = v.strobe === true;
        c.secs = r.secs || 0;
        c.input = input;
        return c;
    }

    /** starts machine i (0-based) if it may run now; false (and why, in the log) if not. A test skips the limits. */
    start(i, choice, why, now = Date.now(), test = false) {
        const m = this.s.machines[i], st = this.st[i];
        const no = whyNot(m);
        const say = (t) => { this.log(`${m.name}: ${why}: ${t}`); st.last = t; return false; };
        if (no) return say(`not started (${no})`);
        if (st.busy) return say('not started (it is on already)');
        const light = choice.mode === -1;
        if (light && (m.how === 'url' || !m.lights)) return say('not started (it has no lights of its own)');
        if (!test && !light) {   // only the lights: allowed while the machine rests and out of hours, not counted
            if (!this.open(m, now)) return say(`not started (open from ${m.from}:00 to ${m.to}:00)`);
            if (now < st.next) return say(`not started (resting for ${Math.ceil((st.next - now) / 1000)} s more)`);
            if (m.night && this.runsTonight(i, now) >= m.night) return say(`not started (${m.night} runs tonight already)`);
        }
        const mode = m.multi && choice.mode >= 0 ? m.modes[choice.mode] : null;
        let secs = test ? Math.min(3, m.secs) : choice.secs || m.secs;
        if (mode?.secs) secs = Math.min(secs, mode.secs);
        if (!test && !light) {
            const k = this.nightKey(now);
            st.runs = st.runs.filter((r) => r === k).concat(k);
            st.next = now + (secs + m.gap) * 1000;
        }
        st.last = `${test ? 'test' : why}: on for ${secs} s${mode ? ' (' + mode.name + ')' : ''}${light ? ' (only the lights)' : ''}`;
        this.log(`${m.name}: ${st.last}`);
        void this.run(i, secs, choice);
        return true;
    }

    async run(i, secs, choice) {
        const m = this.s.machines[i], st = this.st[i], cfg = cfgOf(m);
        st.busy = true;
        try {
            if (m.how !== 'url') { cfg.values = dmxFrame(machineOf(m), choice); cfg.after = this.idleFrame(m); }
            await runMachine(cfg, secs, (...a) => this.log(`${m.name}: ${a.join(' ')}`), this.link(i));
            this.log(`${m.name}: off`);
        } catch (e) { this.log(`${m.name}: could not be switched on: ${e.message}`); st.last = 'failed: ' + e.message; }
        finally { st.busy = false; }
    }

    /** the owner's Test button: 3 s at most, in the first mode, past the rest, the nightly most and the hours */
    test(n, now = Date.now()) {
        const i = n - 1;
        if (!this.s.machines[i]) return false;
        return this.start(i, { mode: 0, strobe: false }, 'test', now, true);
    }

    /** the waiting colour, when the lights stay on between runs (DMX only) */
    idleFrame(m) {
        if (m.how === 'url' || !m.lights || m.idle !== 'colour' || whyNot(m)) return null;
        return dmxFrame(machineOf(m), { wait: true });
    }
    /** keeps each waiting colour alive (every 0.5 s), and switches it off when it is no longer wanted */
    step(now = Date.now()) {
        this.s.machines.forEach((m, i) => {
            const st = this.st[i];
            if (st.busy || st.idleSending || now - st.idleAt < 500) return;
            st.idleAt = now;
            let f = this.idleFrame(m);
            const cfg = cfgOf(m);
            if (f && st.idleOn && JSON.stringify(st.idleOn.cfg) !== JSON.stringify(cfg)) f = null;   // moved: the old one goes dark first
            if (!f && !st.idleOn) return;
            const link = this.link(i);
            st.idleSending = true;
            const job = f ? link.send(cfg, f).then(() => { st.idleOn = { cfg, n: f.length }; })
                : (async () => { const o = st.idleOn; st.idleOn = null; for (let k = 0; k < 3; k++) await link.send(o.cfg, new Uint8Array(o.n)).catch(() => undefined); await link.close(); })();
            job.catch((e) => { if (!st.warned) { st.warned = true; this.log(`${m.name}: the waiting colour could not be sent: ${e.message}`); } })
                .finally(() => { st.idleSending = false; });
        });
    }

    /** everything off, the leases given back (the app is stopping) */
    async stop() {
        await machinesOff((...a) => this.log(a.join(' ')));
        await Promise.all(this.st.map(async (st) => {
            if (st.idleOn && st.link) { const o = st.idleOn; st.idleOn = null; for (let k = 0; k < 2; k++) await st.link.send(o.cfg, new Uint8Array(o.n)).catch(() => undefined); }
            await st.link?.close().catch(() => undefined);
        }));
    }

    status(now = Date.now()) {
        const machines = this.s.machines.map((m, i) => {
            const st = this.st[i], no = whyNot(m), rest = Math.max(0, Math.ceil((st.next - now) / 1000));
            const left = m.night ? Math.max(0, m.night - this.runsTonight(i, now)) : null;
            const state = no ? (m.on ? 'not ready' : 'not in use') : st.busy ? 'on' : !this.open(m, now) ? 'closed' : rest ? 'resting' : left === 0 ? 'done tonight' : 'ready';
            return { n: m.n, name: m.name, on: m.on, how: m.how, state, why: no, rest, left, open: m.from === m.to ? '' : `${m.from}:00-${m.to}:00`,
                modes: m.multi ? m.modes.map((x) => x.name) : [], last: st.last };
        });
        const rules = this.s.rules.filter((r) => r.on).map((r) => `${r.input}${r.from ? ' from ' + r.from : ''} -> ${this.s.machines[r.machine - 1].name}`);
        return { phase: 'idle', players: [], machines, rules, heard: this.heard, log: this.lines.slice(-LOG_LINES),
            message: machines.filter((m) => m.on).map((m) => `${m.name}: ${m.state}`).join(' · ') || 'No machine in use' };
    }
}
