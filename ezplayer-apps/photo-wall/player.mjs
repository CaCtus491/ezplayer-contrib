// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * The part of a ShowPlay game that talks to EZPlayer, the same in every game app: it reads the settings, finds the
 * matrix, takes the phones' events, runs the game clock, paints the game into an overlay lease while a game is on
 * (released between games, so the show has its lights back) and publishes the game as the app's status.
 *
 * A game (game.mjs) gives: cleanSettings(raw) with at least { target }, minSize { w, h }, and a class with phase
 * ('idle' when nothing is on), handle(client, data, now) -> '' or why not (for that phone only), step(now),
 * render(out, w, h, now), status() and message().
 *
 * Photo wall's copy also gives the game its own documents (game.attach({ get, put, del }) once at the start and
 * game.flush(now) in the loop: the photos are kept in several documents), reads the settings page's commands
 * (game.live / game.onLive, like the raffle) and re-reads the settings while the wall is on (game.liveSettings).
 *
 * It uses the player's app library (EZP_APP_LIB, written by the player): the settings (the instance's private data key
 * "settings"), the events and who is there, the lease, the status and the documents. The frame rate is the player's
 * (its defaults for apps), not a setting of the game.
 */

import { pathToFileURL } from 'node:url';
import { retire } from './retired.mjs';
import { statsReporter } from './stats.mjs';
import { withDisplay, gridMax } from './screen.mjs';

const MAX_GRID_PIXELS = 250000;   // the photo wall: up to a big LED screen (e.g. 640 x 384 of P5 panels); the games keep 40000
const NOTICE_MS = 5000;
const IDLE_MS = 250;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// no request to the player may hang the game: a stalled player would freeze the lights and the phones
const within = (p, ms, late) => Promise.race([p, new Promise((r) => setTimeout(r, ms, late).unref())]);   // (the wait never keeps the app running)

export async function run({ name, Game, cleanSettings, minSize }) {
    if (!process.env.EZP_APP_LIB) {
        console.error('EZP_APP_LIB is not set: this app is started by EZPlayer, which gives it its app library');
        process.exit(1);
    }
    const lib = await import(pathToFileURL(process.env.EZP_APP_LIB).href);
    const settings = lib.settings((raw) => cleanSettings(withDisplay(retire(raw))));

    async function loadConfig() {
        const s = await settings.refresh();   // the player's defaults (the frame rate) are read again with them
        if (settings.error) return { error: settings.error };
        if (!s.target) return { error: 'Not set up yet: open the app settings and pick a matrix.' };
        const t = await lib.target(s.target);
        if (!t) return { error: `"${s.target}" is not in the show any more; check the app settings.` };
        // A matrix model has a grid; a custom model drawn as a grid (a garage door, a panel) has only a render
        // buffer, and its frames go through that buffer so the picture follows the layout, not the wiring.
        const format = t.width ? 'grid' : t.buffer ? 'buffer' : 'grid';
        let w = t.width ?? t.buffer?.width, h = t.height ?? t.buffer?.height;
        if (!(w >= minSize.w && h >= minSize.h)) return { error: `"${s.target}" is too small (it needs at least ${minSize.w} x ${minSize.h} pixels).` };
        const gmax = gridMax(s.target, MAX_GRID_PIXELS);   // more pixels on a projector or a screen (screen.mjs)
        if (w * h > gmax) {
            const k = Math.sqrt(gmax / (w * h));
            w = Math.max(minSize.w, Math.round(w * k));   // never below the game's own minimum (a very long, thin matrix)
            h = Math.max(minSize.h, Math.round(h * k));
        }
        return { settings: s, target: { name: t.target ?? t.model, width: w, height: h, format } };
    }

    // exclusive, blend replace, with the app token (the library's lease): a refused game names who has the matrix
    const openLease = (t) => lib.lease({ target: t.name, format: t.format ?? 'grid', width: t.width, height: t.height, name, ttlMs: 10_000 });
    const closeLease = async (l) => { if (l && !l.lost) await within(l.close(), 3000); };
    // the phones get the status when it changes (game.statusMs apart at most) and every 2 s
    const publishStatus = (status) => within(lib.publishStatus(status, { minIntervalMs: 0, heartbeatMs: 0 }), 3000);

    let quit = false;
    lib.onStop(() => { quit = true; });

    let config = null;
    let configError = 'Starting up';
    let lastConfigCheck = -Infinity;
    let game = new Game(cleanSettings(null));
    let lease = null;
    const notices = new Map();
    const note = (client, text) => { if (client && text) notices.set(client, { text, at: Date.now() }); };
    const stats = statsReporter();   // what happened, for the host panel's statistics
    const usesSeen = {};

    // a game that waits for players (Game.heartbeat) takes out a waiting player whose page has closed (the player says
    // so: a page not heard from for a while is gone), as if they had pressed Leave, so a game is not kept waiting
    lib.presence.onLeave((who) => {
        if (!Game.heartbeat || !['waiting', 'lobby'].includes(game.phase) || !Array.isArray(game.players)) return;
        const id = who?.client;
        if (typeof id !== 'string' || /^(cpu|body)/.test(id)) return;   // the computer, the body sensor's people
        if (!game.players.some((p) => p && typeof p === 'object' && p.id === id)) return;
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

    // a game that keeps something across restarts (the tree's baubles) has saveState() and restore(saved): kept in the
    // instance's private "state" document, which a reinstall of the app keeps too
    // Nothing is saved until the saved state has been read (or there is none yet): a player that was not ready at
    // start must not get an empty book or tree written over the saved one.
    // the game's own private documents (the photos): JSON in and out; get gives null when there is none
    const docUrl = (key) => lib.url('/data/private/' + encodeURIComponent(key));
    const docs = {
        async get(key) {
            const r = await fetch(docUrl(key), { headers: lib.auth, signal: AbortSignal.timeout(10000) });
            if (r.status === 404) return null;
            if (!r.ok) throw new Error(`${key}: HTTP ${r.status}`);
            return r.json();
        },
        async put(key, value) {
            const r = await fetch(docUrl(key), { method: 'PUT', headers: { ...lib.auth, 'content-type': 'application/json' }, body: JSON.stringify(value), signal: AbortSignal.timeout(15000) });
            if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(`${key}: ${e.error ?? 'HTTP ' + r.status}`); }
        },
        async del(key) {
            const r = await fetch(docUrl(key), { method: 'DELETE', headers: lib.auth, signal: AbortSignal.timeout(10000) });
            if (!r.ok && r.status !== 404) throw new Error(`${key}: HTTP ${r.status}`);
        },
    };
    if (game.attach) await game.attach(docs);

    let savedJson = '';
    let savedAt = 0;
    let stateReady = false;
    let stateTriedAt = -Infinity;
    const loadState = async (now) => {
        stateTriedAt = now;
        try {
            const st = await within(lib.docs.get('private', 'state'), 5000, undefined);
            if (st === undefined) throw new Error('no answer');
            if (st !== null) { game.restore?.(st); savedJson = JSON.stringify(st); }
            stateReady = true;
        } catch (e) { console.log(`state: ${e.message}`); }
    };
    if (game.saveState) await loadState(Date.now());
    const saveState = async (now) => {
        if (!stateReady) { if (now - stateTriedAt > 10_000) await loadState(now); return; }
        const j = JSON.stringify(game.saveState());
        if (j === savedJson || now - savedAt < 2000) return;
        savedAt = now;
        if (await within(lib.docs.put('private', 'state', j, 'application/json').catch(() => false), 5000, false)) savedJson = j;
    };

    let lastJson = '';
    let lastAt = 0;
    let lastPhase = '';
    let leaseFailedAt = 0;
    let frameFails = 0;
    let liveAt = 0;
    while (!quit) {
      try {   // one bad frame or game step must not stop the app: the game starts again
        const now = Date.now();
        if ((game.phase === 'idle' || game.liveSettings) && now - lastConfigCheck > 5000) {   // settings are re-read between games (the wall: always)
            lastConfigCheck = now;
            try {
                const c = await within(loadConfig(), 8000, { error: 'Player not reachable: no answer' });
                config = c.settings ? c : null;
                configError = c.error ?? '';
                if (config) { game.s = config.settings; game.size?.(config.target.width, config.target.height); }
                // another matrix (or another size) picked while the wall is on: the lease is opened again on it
                if (lease && (!config || config.target.name !== lease.target || config.target.width !== lease.width || config.target.height !== lease.height)) {
                    const l = lease; lease = null; await closeLease(l);
                }
            } catch (e) {
                config = null;
                configError = `Player not reachable: ${e.message}`;
            }
        }

        if (game.phase !== 'idle' && !lease && config && !quit && now - leaseFailedAt > 3000) {
            try {
                const t = config.target;
                lease = await within(openLease(t), 8000, null);
                if (!lease) throw new Error('the player did not answer');
                frameFails = 0;
                console.log(`Lease ${lease.info.id} on ${t.name} (${lease.width} x ${lease.height})`);
                game.size?.(lease.width, lease.height);
            } catch (e) {
                leaseFailedAt = now;
                console.log(`Could not open the lease: ${e.message}`);
                for (const p of game.players ?? []) note(p.id, `Could not start: ${e.message}`);
                game.reset();
                lastConfigCheck = -Infinity;
            }
        }

        if (game.live && now - liveAt > 500) {   // a document the settings page writes for the app at once (approve, delete)
            liveAt = now;
            try {
                const v = await within(lib.docs.get('private', game.live), 2000, undefined);
                if (v !== undefined) game.onLive?.(v, now);   // null: there is none
            } catch { /* tried again in a moment */ }
        }

        game.step(Date.now());
        if (game.flush) await game.flush(now);
        // visitors' uses the app counted (game.usesBy: { what: total }), sent to the host panel as they grow
        for (const [w, n] of Object.entries(game.usesBy ?? {})) { const add = n - (usesSeen[w] ?? 0); if (add > 0) { stats.use(add, w === '_' ? '' : w); usesSeen[w] = n; } }
        if (game.saveState) await saveState(now);

        if (lease) {
            if (game.phase === 'idle') {
                const l = lease;
                lease = null;
                await closeLease(l);
            } else {
                lease.payload.fill(0);
                game.render(lease.payload, lease.width, lease.height, Date.now());
                if (await within(lease.send(), 3000, false)) frameFails = 0;
                else if (++frameFails >= 3) {   // the lease is gone (the player restarted, or it expired while the player stalled): opened again
                    console.log('Frames refused: opening the lease again');
                    const l = lease;
                    lease = null;
                    leaseFailedAt = Date.now();   // not again at once: the next try is in 3 s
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
        // real-time games change every frame: the phones get them a few times a second (at once when the phase changes)
        if ((json !== lastJson && (now - lastAt >= (game.statusMs ?? 0) || status.phase !== lastPhase)) || now - lastAt > 2000) {
            lastJson = json;
            lastAt = now;
            lastPhase = status.phase;
            await publishStatus(status);
        }
        await sleep(lease ? Math.max(5, 1000 / lib.defaults.fps - (Date.now() - now)) : IDLE_MS);
      } catch (e) {
        console.log(`error: ${e?.stack ?? e}`);
        try { game.reset(); } catch { /* nothing more to do */ }
        await sleep(1000);
      }
    }

    if (game.saveState && stateReady) { savedAt = 0; await saveState(Date.now()); }
    if (game.flush) await game.flush(Date.now(), true);
    await closeLease(lease);
    await publishStatus({ phase: 'idle', players: [], message: 'App stopped', notices: {} });
}

// ---- small helpers the games share ----

export const hexRgb = (h) => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];

export function hsv(h, s, v) {
    const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
    return [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][((i % 6) + 6) % 6].map((x) => x * 255);
}

/** a pixel setter for a w x h RGB frame */
export function painter(out, w, h) {
    return (x, y, c, k = 1) => {
        x = Math.floor(x); y = Math.floor(y);
        if (x < 0 || y < 0 || x >= w || y >= h) return;
        const o = (y * w + x) * 3;
        out[o] = Math.min(255, c[0] * k);
        out[o + 1] = Math.min(255, c[1] * k);
        out[o + 2] = Math.min(255, c[2] * k);
    };
}

export const cleanName = (name, d) => (typeof name === 'string' ? name : '').replace(/[^\p{L}\p{N} '.-]/gu, '').trim().slice(0, 16) || d;

export function num(v, lo, hi, d) {
    return typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v))) : d;
}

export function hex(v, d) {
    const c = String(v ?? '').replace(/^#/, '').toLowerCase();
    return /^[0-9a-f]{6}$/.test(c) ? c : d;
}

export const pick = (list) => list[Math.floor(Math.random() * list.length)];
