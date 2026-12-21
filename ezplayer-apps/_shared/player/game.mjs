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
 * It uses the player's app library (EZP_APP_LIB, written by the player): the settings (the instance's private data key
 * "settings"), the events and who is there, the lease, the status and the documents. The frame rate is the player's
 * (its defaults for apps), not a setting of the game.
 */

import { retire } from './retired.mjs';
import { Ending } from './ending.mjs';

import { statsReporter } from './stats.mjs';
import { withDisplay, gridMax } from './screen.mjs';

const MAX_GRID_PIXELS = 40000;
const NOTICE_MS = 5000;
const IDLE_MS = 250;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// no request to the player may hang the game: a stalled player would freeze the lights and the phones
const within = (p, ms, late) => Promise.race([p, new Promise((r) => setTimeout(r, ms, late).unref())]);   // (the wait never keeps the app running)

export async function run({ name, Game, cleanSettings, minSize }) {
    const lib = (await import('./ezp.mjs')).default;   // the player's app library (on an older player, the bundled copy)
    // edge: a thin line around the game, set apart from the show around it (off unless the owner ticks it)
    const settings = lib.settings((raw) => Object.assign(cleanSettings(withDisplay(retire(raw))), { edge: raw?.edge === true }));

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
    const ending = new Ending();   // a sound, the words and the show inputs when someone wins or loses (game.outcome())
    game.ending = ending;
    let endPhase = game.phase;
    let lease = null;
    const notices = new Map();
    const note = (client, text) => { if (client && text) notices.set(client, { text, at: Date.now() }); };
    const stats = statsReporter();   // what happened, for the host panel's statistics
    // while the words of the last game's ending are still going across the lights, no new game starts over them: a tap
    // that would start one is held and played when the words have finished, and the game stays as it ended
    const RESTING = ['idle', 'over', 'finished'];
    const endWordsOn = () => !!lease && ending.busy() && RESTING.includes(game.phase);
    let heldStarts = [];   // { client, d }: the taps on Start that came while the words were on
    const usesSeen = {};

    // a game that waits for players (Game.heartbeat) takes out a waiting player whose page has closed (the player says
    // so: a page not heard from for a while is gone), as if they had pressed Leave, so a game is not kept waiting
    lib.presence.onLeave((who) => {
        if (!Array.isArray(game.players)) return;
        const waiting = ['waiting', 'lobby'].includes(game.phase);
        if (waiting ? !Game.heartbeat : RESTING.includes(game.phase)) return;
        // a game being played also ends for a player whose page has closed (swiped away, browser shut), as if they
        // had pressed Quit, so the lights are not held for nobody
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
        const startType = (Game.startTypes ?? ['new']).includes(d.type);
        if (startType && !config) return note(client, configError);
        if (startType && endWordsOn()) {
            heldStarts = [...heldStarts.filter((h) => h.client !== client), { client, d }];
            return note(client, 'Your game starts when the words on the lights have finished.');
        }
        note(client, game.handle(client, d, Date.now()));
    };
    lib.events(handleEvent);   // events queued before this process started are stale: skipped

    // a game that keeps something across restarts (the tree's baubles) has saveState() and restore(saved): kept in the
    // instance's private "state" document, which a reinstall of the app keeps too
    // Nothing is saved until the saved state has been read (or there is none yet): a player that was not ready at
    // start must not get an empty book or tree written over the saved one.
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

    // the game's own size: the lease's, or 1 pixel less on each side when the edge is drawn around it
    const inside = (w, h) => (game.s?.edge && w > 2 + minSize.w && h > 2 + minSize.h ? [w - 2, h - 2] : [w, h]);
    let inner = null;   // the game's frame inside the edge
    let lastJson = '';
    let lastAt = 0;
    let lastPhase = '';
    let leaseFailedAt = 0;
    let frameFails = 0;
    while (!quit) {
      try {   // one bad frame or game step must not stop the app: the game starts again
        const now = Date.now();
        if (game.phase === 'idle' && now - lastConfigCheck > 5000) {   // settings are re-read between games
            lastConfigCheck = now;
            try {
                const c = await within(loadConfig(), 8000, { error: 'Player not reachable: no answer' });
                config = c.settings ? c : null;
                configError = c.error ?? '';
                if (config) { game.s = config.settings; game.size?.(...inside(config.target.width, config.target.height)); }
            } catch (e) {
                config = null;
                configError = `Player not reachable: ${e.message}`;
            }
        }

        // a game that is over can give the lights back before its phones stop showing the result (game.lights(now) is 0)
        const lightsOff = (now) => (game.lights?.(now) ?? 1) <= 0 && !ending.busy();
        if (game.phase !== 'idle' && !lightsOff(now) && !lease && config && !quit && now - leaseFailedAt > 3000) {
            try {
                const t = config.target;
                lease = await within(openLease(t), 8000, null);
                if (!lease) throw new Error('the player did not answer');
                frameFails = 0;
                console.log(`Lease ${lease.info.id} on ${t.name} (${lease.width} x ${lease.height})`);
                game.size?.(...inside(lease.width, lease.height));
            } catch (e) {
                leaseFailedAt = now;
                console.log(`Could not open the lease: ${e.message}`);
                for (const p of game.players ?? []) note(p.id, `Could not start: ${e.message}`);
                game.reset();
                lastConfigCheck = -Infinity;
            }
        }

        if (heldStarts.length && !endWordsOn()) {
            const held = heldStarts;
            heldStarts = [];
            for (const h of held) note(h.client, game.handle(h.client, h.d, Date.now()));
        }
        // the game waits as it ended while the words are on (a game with a line would start the next one in step())
        if (!endWordsOn()) game.step(Date.now());
        // visitors' uses the app counted (game.usesBy: { what: total }), sent to the host panel as they grow
        for (const [w, n] of Object.entries(game.usesBy ?? {})) { const add = n - (usesSeen[w] ?? 0); if (add > 0) { stats.use(add, w === '_' ? '' : w); usesSeen[w] = n; } }
        if (game.phase !== endPhase) {
            endPhase = game.phase;
            if (endPhase === 'finished' || endPhase === 'over') {   // a game played: for the statistics
                try { stats.game(game.statResult ? game.statResult() : basicResult(game)); } catch (e) { console.log('stats:', e.message); }
            }
            if ((endPhase === 'finished' || endPhase === 'over') && game.outcome) {
                try { const o = game.outcome(); if (o) ending.fire(game.s, o.kind, o.vars); else ending.over(); } catch (e) { console.log('ending:', e.message); }
            }
        }
        if (game.saveState) await saveState(now);

        if (lease) {
            if (game.phase === 'idle' || lightsOff(Date.now())) {
                const l = lease;
                lease = null;
                ending.banner = null;   // a banner cut short is not shown over the next game
                await closeLease(l);
            } else {
                lease.payload.fill(0);
                const [gw, gh] = inside(lease.width, lease.height);
                if (gw === lease.width) {
                    game.render(lease.payload, lease.width, lease.height, Date.now());
                    ending.draw(lease.payload, lease.width, lease.height, Date.now());
                } else {   // with the edge, the game is drawn inside it, so nothing of the game is under the line
                    if (!inner || inner.length !== gw * gh * 3) inner = new Uint8Array(gw * gh * 3);
                    inner.fill(0);
                    game.render(inner, gw, gh, Date.now());
                    ending.draw(inner, gw, gh, Date.now());
                    for (let y = 0; y < gh; y++) lease.payload.set(inner.subarray(y * gw * 3, (y + 1) * gw * 3), ((y + 1) * lease.width + 1) * 3);
                    drawEdge(lease.payload, lease.width, lease.height);
                }
                const k = ending.busy() ? 1 : Math.max(0, Math.min(1, game.lights?.(Date.now()) ?? 1));   // fading out at the end
                if (k < 1) for (let i = 0; i < lease.payload.length; i++) lease.payload[i] = lease.payload[i] * k;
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
    await closeLease(lease);
    await publishStatus({ phase: 'idle', players: [], message: 'App stopped', notices: {} });
}

// ---- small helpers the games share ----

/** a 1-pixel line around the frame in half-bright white (an RGB frame of w x h) */
function drawEdge(out, w, h) {
    if (out.length < w * h * 3) return;
    const set = (x, y) => { const o = (y * w + x) * 3; out[o] = 128; out[o + 1] = 128; out[o + 2] = 128; };
    for (let x = 0; x < w; x++) { set(x, 0); set(x, h - 1); }
    for (let y = 0; y < h; y++) { set(0, y); set(w - 1, y); }
}

/** a game's result for the statistics when it has no statResult(): its people, their score if it keeps one, and who won */
function basicResult(game) {
    const people = (game.players ?? []).filter((p) => p && p.id !== 'cpu' && !p.cpu);
    if (!people.length) return null;
    let o = null;
    try { o = game.outcome?.() ?? null; } catch { o = null; }
    return { players: people.map((p) => ({ name: p.name, score: typeof p.score === 'number' ? p.score : undefined })),
        winner: o?.kind === 'win' ? String(o.vars?.winner ?? '') : '', cpuWon: o?.kind === 'lose' };
}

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
