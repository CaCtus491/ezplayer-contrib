// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Show inputs out: a ShowPlay app tells the show what just happened (someone won, a game ended, a visitor asked for
 * snow) by posting to EZPlayer's show inputs, POST /api/ezp/inputs/<source>/<name> { value }, with its app token, so
 * the Apps card names this instance as the sender. Another app (Show effects: bubbles, fog, snow…) takes it when the
 * owner maps it to one of its inputs on the Apps card. The source is this instance's name; nothing listening is fine.
 *
 *   postInput('win', { winner: 'Ann', colour: 'Red', score: 12 })   // never throws; resolves to how many got it, or -1
 *
 * Compatibility mode (an EZPlayer from before the apps framework that has no show inputs: the route answers 404): the
 * input goes straight to the apps that take inputs as an event, { type: 'input', input, source, name, value, key }. Such
 * an app (Show effects) writes a random key to inputs.key in its own data folder when it starts on such a player (a
 * folder no page serves); only a program on this computer can read it, so a visitor's page cannot fake an input.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const NAME_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;   // the player's rule for a source and a name
const KEY_FILE = 'inputs.key';
let warned = false;
let noInputsRoute = false;   // an older player: inputs go as events (above)

/** this instance's name as a source word (lower-case letters, digits and dashes) */
export function inputSource() {
    const s = String(process.env.EZP_APP_INSTANCE ?? process.env.EZP_APP_ID ?? 'app').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
    return NAME_RE.test(s) ? s : 'app';
}

/** posts one show input; the value goes with what app and instance it came from */
export async function postInput(name, value = {}) {
    const base = (process.env.EZP_API_URL ?? '').replace(/\/$/, '');
    if (!base || !NAME_RE.test(name)) return -1;
    const v = value && typeof value === 'object' && !Array.isArray(value) ? { app: process.env.EZP_APP_ID ?? '', game: inputSource(), ...value } : value;
    if (noInputsRoute) return postAsEvents(base, name, v);
    try {
        const res = await fetch(`${base}/api/ezp/inputs/${inputSource()}/${name}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', ...(process.env.EZP_APP_TOKEN ? { 'x-ezp-app-token': process.env.EZP_APP_TOKEN } : {}) },
            body: JSON.stringify({ value: v }),
            signal: AbortSignal.timeout(3000),
        });
        if (res.status === 404) { noInputsRoute = true; return postAsEvents(base, name, v); }
        const o = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(o.error ?? 'HTTP ' + res.status);
        return Number(o.delivered ?? 0);
    } catch (e) {
        if (!warned) { warned = true; console.log(`show input "${name}" could not be posted: ${e.message}`); }
        return -1;
    }
}

// ---- compatibility mode (players without show inputs) ----

/** the instances of this show that take inputs as events: { instance: key }, from their inputs.key files */
function inputTakers() {
    const mine = process.env.EZP_APP_DATA_DIR;
    const dir = mine ? path.dirname(mine) : process.env.EZP_SHOW_FOLDER ? path.join(process.env.EZP_SHOW_FOLDER, 'apps-data') : '';
    const out = {};
    let names = [];
    try { names = fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { return out; }
    for (const inst of names) {
        if (!NAME_RE.test(inst) || inst === process.env.EZP_APP_INSTANCE) continue;
        try { const k = fs.readFileSync(path.join(dir, inst, KEY_FILE), 'utf8').trim(); if (k) out[inst] = k; } catch { /* takes no inputs */ }
    }
    return out;
}

/** the input as an event to each app that takes inputs, with its key; resolves to how many took it */
async function postAsEvents(base, name, value) {
    const source = inputSource();
    let n = 0;
    for (const [inst, key] of Object.entries(inputTakers())) {
        try {
            const res = await fetch(`${base}/api/ezp/apps/${inst}/events`, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ client: `input:${source}`, data: { type: 'input', input: name, source, name, value, key } }),
                signal: AbortSignal.timeout(3000),
            });
            if (res.ok) n++;
        } catch { /* that app is not running */ }
    }
    return n;
}

/** an app that takes inputs, started on a player without show inputs: a new key in its data folder (removed on stop) */
export function openInputKey(dataDir) {
    if (!dataDir) return '';
    const key = crypto.randomBytes(24).toString('hex');
    const file = path.join(dataDir, KEY_FILE);
    try {
        fs.mkdirSync(dataDir, { recursive: true });
        fs.writeFileSync(file, key, { mode: 0o600 });
    } catch (e) { console.log(`inputs.key could not be written: ${e.message}`); return ''; }
    const drop = () => { try { if (fs.readFileSync(file, 'utf8') === key) fs.unlinkSync(file); } catch { /* gone */ } };
    process.once('exit', drop);
    return key;
}

/**
 * an event as the app takes it: an input sent as an event (above) with the right key becomes a show input (source
 * "input:<sender>"); any key is taken off, so a wrong or missing one leaves a visitor's event that no input rule takes
 */
export function keyedInput(ev, key) {
    const d = ev?.data;
    if (!d || typeof d !== 'object' || !('key' in d)) return ev;
    const { key: given, ...data } = d;
    const a = Buffer.from(typeof given === 'string' ? given : ''), b = Buffer.from(key || '');
    const ok = b.length > 0 && a.length === b.length && ev.source === 'lan' && d.type === 'input' && NAME_RE.test(String(d.source ?? ''))
        && crypto.timingSafeEqual(a, b);
    return { ...ev, data, ...(ok ? { source: `input:${d.source}` } : {}) };
}
