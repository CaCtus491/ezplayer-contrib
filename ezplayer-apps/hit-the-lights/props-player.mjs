// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * The part of Hit the Lights that talks to EZPlayer: player.mjs (the games' clock, phones, ending, statistics) joined
 * with the way multi.mjs lights props. It reads the settings and the show's groups (from the player's
 * overlay targets), finds where the props' models are (models.mjs), takes the phones'
 * events, runs the game and, while a game is on, holds an overlay lease on every model of the game's props (each lit in
 * one colour from game.propColours(now), black between targets) and, when the host picked one, on a matrix for the
 * score (game.render). All leases are closed between games, so the props and the matrix go back to the show.
 * The matrix is optional: a missing or too small matrix is only logged, the game is played on the props.
 *
 * The game (game.mjs) is a player.mjs game plus: parseProps(text, groups) -> [{ n, e, col, models }],
 * game.groups, game.setAvailable([bool per prop]) and game.propColours(now) -> [{ models, rgb }], and optionally
 * game.sense(now), called every frame just before game.step(now) (the body sensor: it polls it and follows the player).
 *
 * It uses the player's app library (EZP_APP_LIB, written by the player) for the settings, the events and who is there,
 * the leases (exclusive, blend replace, with the app token), the status and the documents; the frame rate is the
 * player's (its defaults for apps).
 */

import { pathToFileURL } from 'node:url';
import { retire } from './retired.mjs';
import { Ending } from './ending.mjs';
import { machinesOff } from './machine.mjs';
import { statsReporter } from './stats.mjs';
import { withDisplay, gridMax } from './screen.mjs';
import { geomsFor, showGroups } from './models.mjs';

const MAX_GRID_PIXELS = 40000;
const NOTICE_MS = 5000;
const IDLE_MS = 250;
const MIN_PROPS = 3;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// no request to the player may hang the game (the wait never keeps the app running)
const within = (p, ms, late) => Promise.race([p, new Promise((r) => setTimeout(r, ms, late).unref())]);

export async function run({ name, Game, cleanSettings, minSize, parseProps }) {
    if (!process.env.EZP_APP_LIB) {
        console.error('EZP_APP_LIB is not set: this app is started by EZPlayer, which gives it its app library');
        process.exit(1);
    }
    const lib = await import(pathToFileURL(process.env.EZP_APP_LIB).href);
    const base = lib.base;
    let saved = false;   // a settings document was saved (an empty one is the same as none)
    const settingsDoc = lib.settings((raw) => { saved = Object.keys(raw).length > 0; return cleanSettings(withDisplay(retire(raw))); });

    // ---- the settings, the show's groups, where the props' pixels are, the optional matrix
    let groups = {};
    let geomOf = new Map(), geomKey = '', geomAt = 0, geomMissing = false, propOk = [];
    let matrixWarned = '';
    async function findTarget(model) {
        const t = await within(lib.target(model), 5000, undefined);
        if (t === undefined) throw new Error('no answer');
        return t;
    }
    async function matrixOf(model) {
        const warn = (why) => { if (matrixWarned !== why) { matrixWarned = why; console.log(`matrix: ${why} (the game is played on the props only)`); } return null; };
        if (!model) return null;
        let t;
        try { t = await findTarget(model); } catch (e) { return warn(`could not read "${model}": ${e.message}`); }
        if (!t) return warn(`"${model}" is not in the show`);
        const format = t.width ? 'grid' : t.buffer ? 'buffer' : 'grid';
        let w = t.width ?? t.buffer?.width, h = t.height ?? t.buffer?.height;
        if (!(w >= minSize.w && h >= minSize.h)) return warn(`"${model}" is smaller than ${minSize.w} x ${minSize.h}`);
        const gmax = gridMax(model, MAX_GRID_PIXELS);
        if (w * h > gmax) { const k = Math.sqrt(gmax / (w * h)); w = Math.max(minSize.w, Math.round(w * k)); h = Math.max(minSize.h, Math.round(h * k)); }
        matrixWarned = '';
        return { name: t.target ?? t.model, width: w, height: h, format };
    }
    async function loadConfig(now) {
        const g = await showGroups(base);   // the show's groups, from the player (no answer: the last ones are kept)
        if (g) groups = g;
        const settings = await within(settingsDoc.refresh(), 6000, null);   // the player's defaults (the frame rate) are read again with them
        if (!settings) throw new Error('no answer');
        if (settingsDoc.error) throw new Error(settingsDoc.error.replace(/^Player not reachable: /, ''));
        if (!saved) return { error: 'Not configured yet: open the app settings and pick 3 to 12 props.' };
        const props = parseProps(settings.props, groups);
        if (props.length < MIN_PROPS) return { error: 'Not configured yet: the host must pick 3 to 12 props in the app settings.' };
        // the pixels are read again when the props' models change, and every minute while one was missing
        const key = JSON.stringify(props.map((p) => p.models));
        if (key !== geomKey || (geomMissing && now - geomAt > 60000)) {
            const map = new Map(), ok = [], problems = [];
            for (const p of props) {
                const r = await geomsFor(base, p.models.filter((m) => !map.has(m)), false);
                for (const g of r.geoms) map.set(g.model, g);
                problems.push(...r.problems.map((x) => `${p.n}: ${x}`));
                ok.push(p.models.some((m) => map.has(m)));
            }
            geomOf = map; geomKey = key; geomAt = now; geomMissing = problems.length > 0; propOk = ok;
            if (problems.length) console.log('problems:', problems.join('; '));
        }
        if (propOk.filter(Boolean).length < MIN_PROPS) return { error: 'Fewer than 3 of the props have models in the show: check the app settings.' };
        return { settings, matrix: await matrixOf(settings.target) };
    }

    // ---- the leases: the matrix (one) and the props (one per model), the library's (exclusive, blend replace, app token)
    async function openLease(opts, ttlMs) {
        const l = await within(lib.lease({ ...opts, ttlMs }), 8000, null);
        if (!l) throw new Error('the player did not answer');
        return l;
    }
    const closeLease = async (l) => { if (l && !l.lost) await within(l.close(), 3000); };
    const putFrame = (l) => within(l.send(), 3000, null);   // true, false (refused: the lease is gone) or null (no answer)

    const leases = new Map();   // model -> the lease, with fails and idleSince
    const failed = new Map();   // model -> when its lease last failed to open
    async function sendProps(list) {
        const now = Date.now(), seen = new Set(), jobs = [];
        for (const { models, rgb } of list) for (const m of models) {
            const g = geomOf.get(m);
            if (!g || seen.has(m)) continue;
            seen.add(m); jobs.push([g, rgb]);
        }
        await Promise.all(jobs.map(async ([g, rgb]) => {
            let l = leases.get(g.model);
            if (!l) {
                if (quit || now - (failed.get(g.model) ?? 0) < 5000) return;
                try {
                    const opts = g.fmt === 'grid' ? { target: g.model, format: 'grid', width: g.w, height: g.h } : { target: g.model, format: 'nodes' };
                    l = Object.assign(await openLease({ ...opts, name: `${name}: ${g.model}` }, 8000), { fails: 0, idleSince: 0 });
                    leases.set(g.model, l);
                    console.log(`Lease ${l.info.id} on ${g.model}`);
                } catch (e) { failed.set(g.model, now); console.log(`Could not light ${g.model}: ${e.message}`); return; }
            }
            l.idleSince = 0;
            const out = l.payload, [r0, g0, b0] = rgb;
            for (let i = 0; i + 2 < out.length; i += 3) { out[i] = r0; out[i + 1] = g0; out[i + 2] = b0; }
            const r = await putFrame(l);
            if (r) l.fails = 0;
            else if (r === false || ++l.fails >= 3) {
                leases.delete(g.model); console.log(`Lease on ${g.model} lost (${r === false ? 'refused' : 'no answer'}); opening it again`);
                if (r === false) failed.set(g.model, now); else void closeLease(l);
            }
        }));
        for (const [m, l] of leases) {   // a model the game no longer lights goes back to the show
            if (seen.has(m)) continue;
            if (!l.idleSince) l.idleSince = now;
            if (now - l.idleSince > 400 || !list.length) { leases.delete(m); await closeLease(l); }
        }
    }
    const closeAll = async () => { for (const [m, l] of leases) { leases.delete(m); await closeLease(l); } };

    // ---- the phones
    let quit = false;
    lib.onStop(() => { quit = true; });

    let config = null, configError = 'Starting up', lastConfigCheck = -Infinity;
    let game = new Game(cleanSettings(null));
    const ending = new Ending();
    game.ending = ending;
    let endPhase = game.phase;
    let matrix = null;   // the matrix lease while a game is on
    const notices = new Map();
    const note = (client, text) => { if (client && text) notices.set(client, { text, at: Date.now() }); };
    const stats = statsReporter();
    const usesSeen = {};

    // a duel waiting for its second phone (Game.heartbeat): the first phone, whose page has closed (the player says so),
    // leaves (as player.mjs)
    lib.presence.onLeave((who) => {
        if (!Game.heartbeat || !['waiting', 'lobby'].includes(game.phase) || !Array.isArray(game.players)) return;
        const id = who?.client;
        if (typeof id !== 'string' || !game.players.some((p) => p && typeof p === 'object' && p.id === id)) return;
        try { note(id, game.handle(id, { type: 'quit' }, Date.now()) || 'You were away, so you left the game.'); } catch (e) { console.log(`away: ${e.message}`); }
    });
    void lib.presence.load();
    // a game with a line of phones or turns (turns.mjs) hears who comes and goes: a phone whose page has closed leaves
    // the line, or passes its turn on, at once
    const presenceTo = (state) => (who) => {
        if (typeof who?.client !== 'string' || !who.client) return;
        try { game.presence?.(who.client, state, Date.now()); } catch (e) { console.log(`presence: ${e.message}`); }
    };
    lib.presence.onJoin(presenceTo('here'));
    lib.presence.onLeave(presenceTo('gone'));
    const handleEvent = (ev) => {
        const d = ev?.data;
        if (!d || typeof d !== 'object') return;
        if (d.type === 'ezp.presence' || d.type === 'here') return;   // who is there (lib.presence); 'here' from an older page
        const client = typeof ev.client === 'string' && ev.client ? ev.client : null;
        if (!client) return;
        if ((Game.startTypes ?? ['new']).includes(d.type) && !config) return note(client, configError);
        note(client, game.handle(client, d, Date.now()));
    };
    lib.events(handleEvent);   // events queued before this process started are stale: skipped
    const publishStatus = (status) => within(lib.publishStatus(status, { minIntervalMs: 0, heartbeatMs: 0 }), 3000);

    let lastJson = '', lastAt = 0, lastPhase = '', matrixFailedAt = 0, frameFails = 0;
    while (!quit) {
      try {
        const now = Date.now();
        if (game.phase === 'idle' && now - lastConfigCheck > 5000) {   // settings are re-read between games
            lastConfigCheck = now;
            try {
                const c = await loadConfig(now);
                config = c.settings ? c : null;
                configError = c.error ?? '';
                if (config) {
                    game.s = config.settings; game.groups = groups; game.setAvailable(propOk);
                    if (config.matrix) game.size?.(config.matrix.width, config.matrix.height);
                }
            } catch (e) { config = null; configError = `Player not reachable: ${e.message}`; }
        }

        const active = game.phase !== 'idle';
        const lightsOff = (t) => (game.lights?.(t) ?? 1) <= 0 && !(matrix && ending.busy());
        // the matrix, when there is one: opened while a game is on (a refusal only leaves the game without it)
        if (active && !lightsOff(now) && !matrix && config?.matrix && !quit && now - matrixFailedAt > 10000) {
            try {
                const t = config.matrix;
                matrix = await openLease({ target: t.name, format: t.format, width: t.width, height: t.height, name }, 10000);
                frameFails = 0;
                console.log(`Lease ${matrix.info.id} on ${t.name} (${matrix.width} x ${matrix.height})`);
                game.size?.(matrix.width, matrix.height);
            } catch (e) { matrixFailedAt = now; console.log(`Could not open the matrix: ${e.message}`); }
        }

        game.sense?.(Date.now());   // the body sensor (sensor.mjs): polled with the game's clock, fast only while a body game is on
        game.step(Date.now());
        for (const [w, n] of Object.entries(game.usesBy ?? {})) { const add = n - (usesSeen[w] ?? 0); if (add > 0) { stats.use(add, w === '_' ? '' : w); usesSeen[w] = n; } }
        if (game.phase !== endPhase) {
            endPhase = game.phase;
            if (endPhase === 'over') {
                try { stats.game(game.statResult()); } catch (e) { console.log('stats:', e.message); }
                try { const o = game.outcome(); if (o) ending.fire(game.s, o.kind, o.vars); } catch (e) { console.log('ending:', e.message); }
            }
        }
        if (!matrix) ending.banner = null;   // the words are written on the matrix only

        const t1 = Date.now(), off = game.phase === 'idle' || lightsOff(t1);
        const fade = matrix && ending.busy() ? 1 : Math.max(0, Math.min(1, game.lights?.(t1) ?? 1));   // fading out at the end
        await sendProps(off ? [] : game.propColours(t1).map((p) => (fade < 1 ? { ...p, rgb: p.rgb.map((c) => c * fade) } : p)));
        if (matrix) {
            if (off) {
                const l = matrix;
                matrix = null; ending.banner = null;
                await closeLease(l);
            } else {
                matrix.payload.fill(0);
                game.render(matrix.payload, matrix.width, matrix.height, t1);
                ending.draw(matrix.payload, matrix.width, matrix.height, t1);
                if (fade < 1) for (let i = 0; i < matrix.payload.length; i++) matrix.payload[i] = matrix.payload[i] * fade;
                if (await putFrame(matrix)) frameFails = 0;
                else if (++frameFails >= 3) {
                    console.log('Matrix frames refused: opening the lease again');
                    const l = matrix;
                    matrix = null; matrixFailedAt = Date.now() - 7000;   // tried again in 3 s
                    await closeLease(l);
                }
            }
        }

        for (const [c, n] of notices) if (now - n.at > NOTICE_MS) notices.delete(c);
        const status = {
            ...game.status(),
            phase: config || game.phase !== 'idle' ? game.phase : 'unconfigured',
            message: !config && game.phase === 'idle' ? configError : game.message(),
            notices: Object.fromEntries([...notices].map(([c, n]) => [c, n.text])),
        };
        const json = JSON.stringify(status);
        if ((json !== lastJson && (now - lastAt >= (game.statusMs ?? 0) || status.phase !== lastPhase)) || now - lastAt > 2000) {
            lastJson = json; lastAt = now; lastPhase = status.phase;
            await publishStatus(status);
        }
        await sleep(active || leases.size || matrix ? Math.max(5, 1000 / lib.defaults.fps - (Date.now() - now)) : IDLE_MS);
      } catch (e) {
        console.log(`error: ${e?.stack ?? e}`);
        try { game.reset(); } catch { /* nothing more to do */ }
        await closeAll();
        if (matrix) { const l = matrix; matrix = null; await closeLease(l); }
        await sleep(1000);
      }
    }

    await machinesOff();
    await closeAll();
    await closeLease(matrix);
    await publishStatus({ phase: 'idle', players: [], message: 'App stopped', notices: {} });
}
