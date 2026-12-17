// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Tic-tac-toe, as an EZPlayer app.
 *
 * A phone starts a game against the computer (easy, normal or hard) or against a friend, whose phone joins from the
 * same page. Moves arrive as app events; this program checks them, plays the computer's moves, runs the turn timer,
 * paints the board on a matrix of the show through an overlay lease while a game is on, and publishes the game as
 * the app's status for every phone to draw (players and anyone watching). Between games the lease is released so
 * the show has its lights back.
 *
 * The rules and the drawing are in game.mjs; this file only talks to the player, through the player's app library
 * (EZP_APP_LIB): the settings (the instance's private data key "settings"), the events and who is there, the lease
 * (exclusive, blend replace, with the app token), the status. The frame rate is the player's (its defaults for apps).
 */

import { pathToFileURL } from 'node:url';
import { retire } from './retired.mjs';
import { Game, cleanSettings, render } from './game.mjs';
import { Ending } from './ending.mjs';
import { statsReporter } from './stats.mjs';
import { withDisplay, gridMax } from './screen.mjs';

if (!process.env.EZP_APP_LIB) {
    console.error('EZP_APP_LIB is not set: this app is started by EZPlayer, which gives it its app library');
    process.exit(1);
}
const lib = await import(pathToFileURL(process.env.EZP_APP_LIB).href);
const settingsDoc = lib.settings((raw) => cleanSettings(withDisplay(retire(raw))));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// no request to the player may hang the app (the wait never keeps the app running)
const within = (p, ms, late) => Promise.race([p, new Promise((r) => setTimeout(r, ms, late).unref())]);
const MAX_GRID_PIXELS = 40000;
const NOTICE_MS = 5000;
const IDLE_MS = 250;

// ---- Player API: settings, targets, leases, status ----

async function loadConfig() {
    const settings = await settingsDoc.refresh();   // the player's defaults (the frame rate) are read again with them
    if (settingsDoc.error) return { error: settingsDoc.error };
    if (!settings.target) return { error: 'Not set up yet: open the app settings and pick a matrix.' };
    const t = await lib.target(settings.target);
    if (!t) return { error: `"${settings.target}" is not in the show any more; check the app settings.` };
    // a matrix model has a grid; a custom model drawn as a grid (a garage door, a panel) has only a render buffer, and its
    // frames go through that buffer so the picture follows the layout (as the shared player.mjs, PR #41)
    const format = t.width ? 'grid' : t.buffer ? 'buffer' : 'grid';
    let w = t.width ?? t.buffer?.width, h = t.height ?? t.buffer?.height;
    if (!(w >= 6 && h >= 6)) return { error: `"${settings.target}" is not a matrix (it needs at least 6 x 6 pixels).` };
    const gmax = gridMax(settings.target, MAX_GRID_PIXELS);   // more pixels on a projector or a screen (screen.mjs)
    if (w * h > gmax) {
        const k = Math.sqrt(gmax / (w * h));
        w = Math.max(6, Math.round(w * k));   // never below the game's own minimum (a very long, thin matrix), as the shared player.mjs
        h = Math.max(6, Math.round(h * k));
    }
    return { settings, target: { name: t.target ?? t.model, width: w, height: h, format } };
}

async function openLease(t) {
    // The app token puts the instance title on the lease, so a refused game names who has the matrix.
    const l = await within(lib.lease({ target: t.name, format: t.format ?? 'grid', width: t.width, height: t.height, name: 'tic-tac-toe', ttlMs: 10_000 }), 8000, null);
    if (!l) throw new Error('the player did not answer');
    return l;
}

async function closeLease(lease) {
    if (lease && !lease.lost) await within(lease.close(), 3000);
}

/** -> true when the player took the frame */
const putFrame = (lease) => within(lease.send(), 3000, false);

const publishStatus = (status) => within(lib.publishStatus(status, { minIntervalMs: 0, heartbeatMs: 0 }), 3000);

// ---- Main ----

async function main() {
    let quit = false;
    lib.onStop(() => { quit = true; });

    let config = null;
    let configError = 'Starting up';
    let lastConfigCheck = -Infinity;
    let game = new Game(cleanSettings(null));
    let lease = null, frameFails = 0, leaseFailedAt = 0;   // frames refused in a row; when opening the lease last failed
    let pending = null;              // { client, data } of a phone asking for a new game; the main loop opens it
    const notices = new Map();       // client -> { text, at }: why a request was refused, for that phone only
    const note = (client, text) => { if (client && text) notices.set(client, { text, at: Date.now() }); };

    // a player waiting for a friend whose page has closed (the player says so: a page not heard from for a while is gone)
    // is taken out as if they had pressed Leave
    lib.presence.onLeave((who) => {
        const id = who?.client;
        if (game.phase !== 'waiting' || typeof id !== 'string' || id === 'cpu' || !game.players.some((p) => p && p.id === id)) return;
        game.quit(id, Date.now()); note(id, 'You were away, so you left the game.');
    });
    void lib.presence.load();

    const handleEvent = (ev) => {
        const d = ev?.data;
        if (!d || typeof d !== 'object') return;
        if (d.type === 'ezp.presence' || d.type === 'here') return;   // who is there (lib.presence); 'here' from an older page
        const client = typeof ev.client === 'string' && ev.client ? ev.client : null;
        if (!client) return;
        const now = Date.now();
        if (d.type === 'new') {
            if (game.phase === 'waiting' || game.phase === 'playing') note(client, 'A game is already on. Wait for it to end.');
            else if (!pending) pending = { client, data: d };
            else if (pending.client !== client) note(client, 'Someone else is starting a game.');
        } else if (d.type === 'join') note(client, game.join(client, d, now));
        else if (d.type === 'move') note(client, game.move(client, d.cell, d.game, now, d.n));
        else if (d.type === 'quit') game.quit(client, now);
    };

    lib.events(handleEvent);   // events queued before this process started are stale: skipped

    let lastJson = '';
    let lastAt = 0;
    const ending = new Ending();   // a sound, the words and the show inputs when someone wins or loses
    const stats = statsReporter();   // each game played, for the host panel's statistics
    let endPhase = game.phase;
    while (!quit) {
        const now = Date.now();
        if (game.phase === 'idle' && now - lastConfigCheck > 5000) {   // settings are re-read between games
            lastConfigCheck = now;
            try {
                const c = await within(loadConfig(), 8000, { error: 'Player not reachable: no answer' });
                config = c.settings ? c : null;
                configError = c.error ?? '';
                if (config) game.s = config.settings;
            } catch (e) {
                config = null;
                configError = `Player not reachable: ${e.message}`;
            }
        }

        if (pending) {
            const { client, data } = pending;
            pending = null;
            if (!config) note(client, configError);
            else {
                const why = game.open(client, data, now);
                if (why) note(client, why);
                else if (!lease && !quit) {
                    try {
                        const t = config.target;
                        lease = await openLease(t);
                        frameFails = 0;
                        console.log(`Lease ${lease.info.id} on ${t.name} (${lease.width} x ${lease.height})`);
                    } catch (e) {
                        game.reset();
                        note(client, `Could not start: ${e.message}`);
                        console.log(`Could not open the lease: ${e.message}`);
                        lastConfigCheck = -Infinity;
                    }
                }
            }
        }

        // a game that is over can give the lights back before its phones stop showing the result (game.lights(now) is 0)
        const lightsOff = (now) => (game.lights?.(now) ?? 1) <= 0 && !ending.busy();
        // the lease was lost during a game (frames refused): opened again, at most every 3 s
        if (!lease && config && !quit && game.phase !== 'idle' && !lightsOff(now) && now - leaseFailedAt > 3000) {
            try {
                const t = config.target;
                lease = await openLease(t);
                frameFails = 0;
                console.log(`Lease ${lease.info.id} on ${t.name} opened again`);
            } catch (e) { leaseFailedAt = Date.now(); console.log(`Could not open the lease again: ${e.message}`); }
        }

        game.step(now);
        if (game.phase !== endPhase) {
            endPhase = game.phase;
            if (endPhase === 'finished') { try { stats.game(game.statResult()); } catch (e) { console.log('stats:', e.message); } }
            if (endPhase === 'finished') { try { const o = game.outcome(); if (o) ending.fire(game.s, o.kind, o.vars); else ending.over(); } catch (e) { console.log('ending:', e.message); } }
        }

        if (lease) {
            if (game.phase === 'idle' || lightsOff(Date.now())) {
                const l = lease;
                lease = null;
                await closeLease(l);
            } else {
                render(lease.payload, lease.width, lease.height, game, game.s, now);
                ending.draw(lease.payload, lease.width, lease.height, now);
                const k = ending.busy() ? 1 : Math.max(0, Math.min(1, game.lights?.(Date.now()) ?? 1));   // fading out at the end
                if (k < 1) for (let i = 0; i < lease.payload.length; i++) lease.payload[i] = lease.payload[i] * k;
                if (await putFrame(lease)) frameFails = 0;
                else if (++frameFails >= 3) {   // the lease is gone (the player restarted): opened again in 3 s
                    console.log('Frames refused: opening the lease again');
                    const l = lease;
                    lease = null;
                    leaseFailedAt = Date.now();
                    await closeLease(l);
                }
            }
        }

        for (const [c, n] of notices) if (now - n.at > NOTICE_MS) notices.delete(c);
        const s = game.s;
        const status = {
            phase: config || game.phase !== 'idle' ? game.phase : 'unconfigured',
            game: game.id,
            mode: game.mode,
            level: game.level,
            board: game.board,
            turn: game.turn,
            players: game.players.map((p) => ({ id: p.id, name: p.name, mark: p.mark })),
            turnEndsAt: game.turnEndsAt,
            waitEndsAt: game.waitEndsAt,
            winner: game.winner,
            line: game.line,
            message: !config && game.phase === 'idle' ? configError : game.message(),
            notices: Object.fromEntries([...notices].map(([c, n]) => [c, n.text])),
            colors: { X: s.colorX, O: s.colorO },
            cpu: s.cpu,
            friend: s.friend,
            levels: s.levels,
            turnSecs: s.turnSecs,
        };
        const json = JSON.stringify(status);
        if (json !== lastJson || now - lastAt > 2000) {
            lastJson = json;
            lastAt = now;
            await publishStatus(status);
        }
        await sleep(lease ? Math.max(5, 1000 / lib.defaults.fps - (Date.now() - now)) : IDLE_MS);
    }

    await closeLease(lease);
    await publishStatus({ phase: 'idle', game: 0, board: '.........', players: [], message: 'App stopped', notices: {} });
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});
