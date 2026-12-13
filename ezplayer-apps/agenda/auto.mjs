// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * 🤖 The automatic mode of Agenda (a "show scheduler"): instead of fixed times only, Agenda picks which app of a
 * rotation is on, by the time of night and how busy the street is. Shared by the process (main.mjs), the settings page
 * (inlined by _src/config.mjs, its "import" and "export" words removed) and the tests. Uses the rules of plan.mjs.
 *
 * Settings, Agenda's private document "auto" (cleanAuto; a missing document is the mode off, so older settings behave
 * exactly as before):
 *   { v: 1, on: false,
 *     minOn: 10,   keep each app on for at least this many minutes (1..240)
 *     maxOn: 30,   switch to the next app after this many minutes (0 = never; else at least minOn); while people are
 *                  playing it waits up to AUTO_GRACE more minutes for them to finish
 *     idle: 3,     nobody playing the app for this many minutes: the next app (0 = never)
 *     busy: 4,     this many phones playing (all apps together) or more is busy: group games first (0 = never)
 *     quiet: { on: false, from: '23:00', to: '17:00' },   no app of the rotation in these hours (may cross midnight)
 *     apps: { <instance>: { w: 1..10, group: false, from: '' | 'HH:MM', to: '' | 'HH:MM', min: 0..100 } } }
 *   An instance listed in apps is in the rotation: w its weight (how often it is picked), group "good for groups",
 *   from/to "only between" (may cross midnight), min "only when at least this many phones".
 *
 * What it keeps between ticks, Agenda's private document "autoState" (cleanAutoState):
 *   { cur, since, idle, credit: {name: n}, set: {name: bool}, before: {name: bool}, last: {name: ms} }
 *   cur the app it has on and since when, idle since when nobody plays it, credit the weighted turns (smooth weighted
 *   round robin: each pick adds every app's weight to its credit, the highest is picked and pays the total), set what it
 *   last set each app to (to see a switch made by hand), before what each app was before it first switched it (given
 *   back when the mode is turned off or the app leaves the rotation), last when each app was last left.
 *
 * Fixed times win: while an app that is NOT in the rotation is on and has its OWN times (not "follows the default", not
 * "always") and they say now, the rotation apps are all off. The rotation only fills the free time. Agenda itself and
 * the host panel never count and are never in the rotation.
 */
import { onAt, effective, toMin, hhmm, inRange } from './plan.mjs';

export const AUTO_GRACE = 5;   // minutes a "switch after" waits while someone is playing
const AU_NAME = /^[\w.-]{1,80}$/;
const auInt = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d);
const auTime = (v) => { const m = typeof v === 'string' ? toMin(v) : NaN; return m >= 0 && m <= 1440 ? hhmm(m) : ''; };
const auObj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const auOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

// "only between from and to" (minutes of the day), crossing midnight when to < from; from === to is no rule
export function inWindow(minute, from, to) {
    const a = toMin(from), b = toMin(to);
    if (!(a >= 0) || !(b >= 0) || a === b || (a === 0 && b === 1440)) return true;
    return a < b ? minute >= a && minute < b : minute >= a || minute < b;
}
// Agenda and the host panel: never in the rotation, never "fixed times"
export const isHelper = (i) => typeof i?.appId === 'string' && /(^|-)(agenda|host-panel)$/.test(i.appId);

export function cleanAuto(raw) {
    const r = auObj(raw), q = auObj(r.quiet), apps = Object.create(null);
    const minOn = auInt(r.minOn, 1, 240, 10);
    let maxOn = auInt(r.maxOn, 0, 480, 30);
    if (maxOn && maxOn < minOn) maxOn = minOn;
    let n = 0;
    for (const [name, a0] of Object.entries(auObj(r.apps))) {
        if (!AU_NAME.test(name) || n >= 200) continue;
        const a = auObj(a0);
        let from = auTime(a.from), to = auTime(a.to);
        if (!from || !to || from === to || from === '24:00') from = to = '';
        apps[name] = { w: auInt(a.w, 1, 10, 1), group: a.group === true, from, to, min: auInt(a.min, 0, 100, 0) };
        n++;
    }
    let qf = auTime(q.from), qt = auTime(q.to);
    if (!qf || !qt || qf === '24:00') { qf = '23:00'; qt = '17:00'; }
    return { v: 1, on: r.on === true, minOn, maxOn, idle: auInt(r.idle, 0, 120, 3), busy: auInt(r.busy, 0, 100, 4),
        quiet: { on: q.on === true && qf !== qt, from: qf, to: qt }, apps };
}

export function cleanAutoState(raw) {
    const r = auObj(raw);
    const ms = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e14 ? Math.floor(v) : null);
    const map = (o, f) => {
        const out = Object.create(null);
        let n = 0;
        for (const [k, v] of Object.entries(auObj(o))) { if (n >= 400 || !AU_NAME.test(k)) continue; const x = f(v); if (x !== null) { out[k] = x; n++; } }
        return out;
    };
    const cur = typeof r.cur === 'string' && AU_NAME.test(r.cur) ? r.cur : null;
    return { cur, since: cur ? ms(r.since) ?? 0 : null, idle: cur ? ms(r.idle) : null,
        credit: map(r.credit, (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-1000, Math.min(1000, Math.round(v))) : null)),
        set: map(r.set, (v) => (typeof v === 'boolean' ? v : null)), before: map(r.before, (v) => (typeof v === 'boolean' ? v : null)),
        last: map(r.last, ms) };
}

/**
 * The choice. cfg: the "auto" document, ctx: { instances, defaultSchedule, dates (plan.dates), self, players: { name: n } }
 * (players: phones playing each running app now, from the apps' own statuses), st: the "autoState" document,
 * now: a Date (the local time of the player computer).
 * Returns { on, want (the app to have on, or null), set: { name: bool } (what every rotation app must be), st (the new
 * state), why, next: { at, name, why } | null, phones, busy, blocked }. Apps in st.before but not in set are let go.
 */
export function autoDecide(cfgRaw, ctx, stRaw, now) {
    const cfg = cleanAuto(cfgRaw), st = cleanAutoState(stRaw);
    const c = auObj(ctx), t = now.getTime(), day = now.getDay(), minute = now.getHours() * 60 + now.getMinutes();
    const md = String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    const byName = new Map();
    for (const i of Array.isArray(c.instances) ? c.instances : []) if (i && typeof i.name === 'string' && !byName.has(i.name)) byName.set(i.name, i);
    const pl = auObj(c.players), dates = auObj(c.dates);
    const players = (n) => { const v = auOwn(pl, n) ? pl[n] : 0; return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(1000, Math.floor(v)) : 0; };
    let phones = 0;
    for (const n of byName.keys()) if (n !== c.self) phones += players(n);
    const busy = cfg.busy > 0 && phones >= cfg.busy;
    const titleOf = (n) => { const i = byName.get(n); return typeof i?.title === 'string' && i.title ? i.title.slice(0, 80) : n; };
    const out = (want, why, next, blocked = '') => ({ on: cfg.on, want, set: Object.fromEntries(rot.map((n) => [n, n === want])), st, why, next, phones, busy, blocked });
    const rot = cfg.on ? Object.keys(cfg.apps).filter((n) => n !== c.self && byName.has(n) && !isHelper(byName.get(n))) : [];
    for (const k of Object.keys(st.credit)) if (!rot.includes(k)) delete st.credit[k];
    if (!cfg.on) { st.cur = st.since = st.idle = null; return out(null, 'The automatic mode is off.', null); }

    // what keeps an app from playing now: hard (dates, not installed, its player times) and soft (its own rules)
    const hard = (n) => {
        const i = byName.get(n), d = auOwn(dates, n) ? dates[n] : null;
        if (i.state === 'missing') return 'not installed';
        if (d && typeof d.from === 'string' && typeof d.to === 'string' && !inRange(md, d.from, d.to)) return 'outside its dates';
        if (!onAt(effective(i, c.defaultSchedule), day, minute)) return 'outside its times';
        return '';
    };
    const soft = (n) => {
        const a = cfg.apps[n];
        if (a.from && !inWindow(minute, a.from, a.to)) return `only ${a.from}–${a.to}`;
        if (a.min > phones) return `needs ${a.min} phones`;
        return '';
    };
    const ok = rot.filter((n) => !hard(n) && !soft(n));
    const quietEnd = () => { const e = toMin(cfg.quiet.to); return atMinute(now, e); };

    // a switch made by hand (the host panel, the Apps card): an app it had off now on is the host's pick; the app it had
    // on now off is skipped
    const handOn = rot.find((n) => st.set[n] === false && byName.get(n).enabled === true && !hard(n));
    const handOff = st.cur && st.set[st.cur] === true && byName.get(st.cur)?.enabled === false;

    // quiet hours and fixed times win
    if (cfg.quiet.on && inWindow(minute, cfg.quiet.from, cfg.quiet.to)) {
        st.cur = st.since = st.idle = null;
        return out(null, `Quiet hours until ${cfg.quiet.to}: no app of the rotation.`, { at: quietEnd(), name: pickPreview(null), why: 'the quiet hours end' }, 'quiet');
    }
    const fixed = [...byName.values()].find((i) => i.name !== c.self && !auOwn(cfg.apps, i.name) && !isHelper(i) && i.enabled === true
        && i.state !== 'missing' && Array.isArray(i.schedule) && i.schedule.length && onAt(i.schedule, day, minute));
    if (fixed) {
        st.cur = st.since = st.idle = null;
        return out(null, `${titleOf(fixed.name)} has its own times now (fixed times win): the rotation waits.`, { at: fixedEnd(fixed.schedule, now), name: pickPreview(null), why: `${titleOf(fixed.name)}'s times end` }, 'fixed');
    }

    function pickPreview(skip) { return pick(skip, false); }
    // smooth weighted round robin over the apps that may play (busy: the group games among them first), never `skip`
    // (the app being left): every app's credit grows by its weight, the highest is picked and pays the total, so over a
    // night each app gets turns in proportion to its weight. keep = false: only a preview
    function pick(skip, keep) {
        let pool = ok;
        if (busy && pool.some((n) => cfg.apps[n].group)) pool = pool.filter((n) => cfg.apps[n].group);
        if (!pool.some((n) => n !== skip)) return null;
        const credit = keep ? st.credit : Object.assign(Object.create(null), st.credit);
        let total = 0, best = null;
        for (const n of pool) {
            total += cfg.apps[n].w;
            credit[n] = (auOwn(credit, n) ? credit[n] : 0) + cfg.apps[n].w;
        }
        for (const n of pool) {
            if (n === skip) continue;
            if (best === null || credit[n] > credit[best]
                || (credit[n] === credit[best] && ((st.last[n] ?? 0) < (st.last[best] ?? 0) || ((st.last[n] ?? 0) === (st.last[best] ?? 0) && n < best)))) best = n;
        }
        credit[best] -= total;
        for (const n of pool) credit[n] = Math.max(-1000, Math.min(1000, credit[n]));
        return best;
    }
    const start = (n, why) => {
        if (st.cur && st.cur !== n) st.last[st.cur] = t;
        st.cur = n; st.since = t; st.idle = t;   // nobody yet: "nobody playing" counts from the start
        return why;
    };
    const nextOf = (n) => {
        // when the current app will be left, as far as can be told now
        const a = cfg.apps[n], since = st.since ?? t, minEnd = since + cfg.minOn * 60000;
        const ev = [];
        if (cfg.idle && st.idle !== null) ev.push([Math.max(minEnd, st.idle + cfg.idle * 60000), `nobody played it for ${cfg.idle} min`]);
        if (cfg.maxOn) ev.push([Math.max(minEnd, since + cfg.maxOn * 60000), `it was on for ${cfg.maxOn} min`]);
        if (a.from) ev.push([Math.max(minEnd, atMinute(now, toMin(a.to))), `its hours end (${a.to})`]);
        if (cfg.quiet.on) ev.push([atMinute(now, toMin(cfg.quiet.from)), `the quiet hours start (${cfg.quiet.from})`]);
        if (!ev.length) return null;
        ev.sort((x, y) => x[0] - y[0]);
        return { at: ev[0][0], name: pickPreview(n), why: ev[0][1] };
    };

    let why = '';
    if (handOn) why = start(handOn, `${titleOf(handOn)} was switched on by hand: it is the current app.`);
    else if (handOff) { const left = st.cur; st.last[left] = t; st.cur = null; why = `${titleOf(left)} was switched off by hand: skipped.`; }
    else if (st.cur && (!rot.includes(st.cur) || hard(st.cur))) {
        const left = st.cur, r = rot.includes(left) ? hard(left) : 'left the rotation';
        st.last[left] = t; st.cur = null; why = `${titleOf(left)}: ${r}.`;
    }

    if (st.cur && !handOn) {
        const n = st.cur, p = players(n);
        if (st.since === null || st.since > t) st.since = t;
        if (p > 0) st.idle = null; else if (st.idle === null) st.idle = t;
        const on = t - st.since, a = cfg.apps[n];
        let leave = '';
        if (on < cfg.minOn * 60000) leave = '';
        else if (soft(n)) leave = `${titleOf(n)}: ${soft(n)}`;
        else if (cfg.idle && st.idle !== null && t - st.idle >= cfg.idle * 60000) leave = `nobody played ${titleOf(n)} for ${cfg.idle} min`;
        else if (busy && !a.group && ok.some((x) => x !== n && cfg.apps[x].group)) leave = `busy street (${phones} phones): a group game instead of ${titleOf(n)}`;
        else if (cfg.maxOn && on >= cfg.maxOn * 60000 && !(p > 0 && on < (cfg.maxOn + AUTO_GRACE) * 60000)) leave = `${titleOf(n)} was on for ${cfg.maxOn} min`;
        if (leave) {
            const nx = pick(n, true);
            if (nx) why = start(nx, `${titleOf(nx)} now: ${leave}.`);
            else why = `${titleOf(n)} stays on (${leave}), as no other app of the rotation may play now.`;
        } else {
            const m = Math.floor(on / 60000);
            why = on < cfg.minOn * 60000 ? `${titleOf(n)} is on (${m} of at least ${cfg.minOn} min).`
                : cfg.maxOn && on >= cfg.maxOn * 60000 ? `${titleOf(n)} is on: ${p} playing, it waits for them (up to ${AUTO_GRACE} min).`
                : `${titleOf(n)} is on (${m} min, ${p} playing).`;
        }
    } else if (!st.cur) {
        const nx = pick(null, true);
        if (nx) why = start(nx, (why ? why + ' ' : '') + `${titleOf(nx)} now` + (busy && cfg.apps[nx].group ? ` (busy: ${phones} phones, a group game).` : '.'));
        else {
            const r = rot.map((n) => `${titleOf(n)}: ${hard(n) || soft(n)}`).join('; ');
            return out(null, (why ? why + ' ' : '') + (rot.length ? `No app of the rotation may play now (${r}).` : 'No app is in the rotation.'), null, 'none');
        }
    }
    return out(st.cur, why, nextOf(st.cur));
}

// the next time of day `minute` (today, or tomorrow when it has passed), as ms
function atMinute(now, minute) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, Math.max(0, Math.min(1440, minute || 0)));
    return d.getTime() > now.getTime() ? d.getTime() : new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, Math.max(0, Math.min(1440, minute || 0))).getTime();
}
// when a fixed schedule stops saying "now" (looked for minute by minute, up to a day)
function fixedEnd(schedule, now) {
    const base = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes());
    for (let k = 1; k <= 1440; k++) {
        const d = new Date(base.getTime() + k * 60000);
        if (!onAt(schedule, d.getDay(), d.getHours() * 60 + d.getMinutes())) return d.getTime();
    }
    return null;
}
