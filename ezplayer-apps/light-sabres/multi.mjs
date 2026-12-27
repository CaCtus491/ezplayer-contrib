// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * The part of a ShowPlay app that lights props (real models of the show) which talks to EZPlayer, the same in every such
 * app: it reads the settings and the show's groups, takes the phones' events, opens an overlay lease on each model the
 * app lights (closed again as soon as the model is free, so the model goes back to the sequence) and publishes the
 * app's status. The same idea as player.mjs, for many models at once instead of one matrix.
 *
 * An app (app.mjs) gives: cleanSettings(raw), and a class with
 *   static startTypes      the events refused while the app is not set up
 *   ready                  true when the app is set up (set by prepare)
 *   prepare(ctx)           (async) called when the settings change: ctx = { base, groups }; reads where the pixels are
 *   handle(client, data, now) -> '' or a note for that phone
 *   step(now)              moves time on
 *   frames(now)            -> [{ geom, bytes }]: what to send now (no entries: every model is free)
 *   status(), message()    for the phones; statusMs: least time between two statuses (default 0)
 *   saveState(), restore() optional, kept in the instance's private "state" document
 *   presence(client, state, now) optional: a visitor page came (here) or closed (gone), from the player
 *
 * Light sabres' own copy of _shared/multi.mjs (so not in its build.json), which also takes:
 *   docs                   private documents read with the settings and given to cleanSettings under their own names (the
 *                          moving heads' limits, written by the settings page's aim tool)
 *   geoms with ch: 4       sent on RGBA leases (alpha 0: the show's own value)
 *   liveMs                 how often the live document is read (default 500)
 *   leaseFailed(model, why) a lease that did not open
 *
 * It uses the player's app library (EZP_APP_LIB, written by the player) for the settings, the events, the leases, the
 * status and the documents; the frame rate is the player's (its defaults for apps).
 */

import { retire } from './retired.mjs';
import { showGroups } from './models.mjs';
import { statsReporter } from './stats.mjs';
import { withDisplay } from './screen.mjs';

const IDLE_MS = 100;
const NOTICE_MS = 6000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// no request to the player may hang the app: a stalled player would freeze the lights and the phones
const within = (p, ms, late) => Promise.race([p, new Promise((r) => setTimeout(r, ms, late).unref())]);   // (the wait never keeps the app running)

export async function run({ name, App, cleanSettings, docs = [] }) {
    const lib = (await import('./ezp.mjs')).default;   // the player's app library (on an older player, the bundled copy)
    const base = lib.base;
    let saved = false;   // a settings document was saved (an empty one is the same as none)
    const extra = {};    // the documents of their own, as last read
    const settings = lib.settings((raw) => { saved = Object.keys(raw).length > 0; return cleanSettings({ ...withDisplay(retire(raw)), ...extra }); });
    const publishStatus = (status) => within(lib.publishStatus(status, { minIntervalMs: 0, heartbeatMs: 0 }), 3000);

    let quit = false;
    lib.onStop(() => { quit = true; });

    let app = new App(cleanSettings(null));
    let settingsJson = '', groups = {}, lastCheck = -Infinity, preparedAt = 0, configError = 'Starting up';
    const notices = new Map();
    const note = (client, text) => { if (client && text) notices.set(client, { text, at: Date.now() }); };
    const stats = statsReporter();   // what visitors did, for the host panel's statistics
    const usesSeen = {};

    // ---- settings and the show's groups
    async function checkSettings(now) {
        lastCheck = now;
        const g = await showGroups(base);   // the show's groups, from the player (no answer: the last ones are kept)
        if (g) groups = g;
        for (const d of docs) {   // (null: there is none yet; no answer or an error: tried again, the last settings stay)
            const v = await within(lib.docs.get('private', d), 5000, undefined);
            if (v === undefined) throw new Error(`${d}: no answer`);
            extra[d] = v;
        }
        const s = await within(settings.refresh(), 6000, null);   // the player's defaults (the frame rate) are read again with them
        if (!s) throw new Error('no answer');
        if (settings.error) throw new Error(settings.error.replace(/^Player not reachable: /, ''));
        if (!saved) { configError = 'Not set up yet: open the app settings.'; return; }
        const j = JSON.stringify(s);
        // read the pixels again when the settings change, and every minute while something was missing
        if (j === settingsJson && !(app.problems?.length && now - preparedAt > 60000)) { app.s = s; return; }
        settingsJson = j; preparedAt = now;
        app.s = s;
        try { await app.prepare({ base, groups }); configError = app.ready ? '' : app.notReady ?? 'Not set up yet: open the app settings.'; }
        catch (e) { configError = `Could not read the show: ${e.message}`; settingsJson = ''; app.ready = false; }   // tried again in 5 s, not only when the settings change
        if (app.problems?.length) console.log('problems:', app.problems.join('; '));
    }

    // ---- the phones
    const handleEvent = (ev) => {
        const d = ev?.data;
        if (!d || typeof d !== 'object') return;
        if (d.type === 'ezp.presence') return;   // who is there (lib.presence)
        const client = typeof ev.client === 'string' && ev.client ? ev.client : null;
        if (!client) return;
        if ((App.startTypes ?? []).includes(d.type) && !app.ready) return note(client, configError || 'Not ready yet.');
        note(client, app.handle(client, d, Date.now(), ev));
    };
    // a game with a line of phones or turns (turns.mjs) hears who comes and goes: a phone whose page has closed leaves
    // the line, or passes its turn on, at once
    const presenceTo = (state) => (who) => {
        if (typeof who?.client !== 'string' || !who.client) return;
        try { app.presence?.(who.client, state, Date.now()); } catch (e) { console.log(`presence: ${e.message}`); }
    };
    lib.presence.onJoin(presenceTo('here'));
    lib.presence.onLeave(presenceTo('gone'));
    lib.events(handleEvent);   // events queued before this process started are stale: skipped

    // ---- the leases: one per model while the app lights it (the library's lease: exclusive, blend replace, with the
    // app token, so a model another app is using is refused with that app's name)
    const leases = new Map();   // model -> the lease, with fmt, w, h, n, fails, idleSince
    async function openLease(g) {
        const opts = g.fmt === 'grid' ? { format: 'grid', width: g.w, height: g.h } : { format: 'nodes', ...(g.ch === 4 ? { channels: 4 } : {}) };
        const l = await within(lib.lease({ target: g.model, ...opts, name: `${name}: ${g.model}`, ttlMs: 8000 }), 8000, null);
        if (!l) throw new Error('the player did not answer');
        // an RGBA lease the player made RGB, or a model of another size: the bytes would land on the wrong channels, so none is sent
        if (g.ch === 4 && l.payload.length !== g.n * 4) { await closeLease(l); throw new Error(`expected ${g.n} channels with alpha, the player gave ${l.payload.length} bytes`); }
        return Object.assign(l, { fmt: g.fmt, w: g.w, h: g.h, n: g.n, ch: g.ch ?? 3, fails: 0 });
    }
    const closeLease = async (l) => { if (!l.lost) await within(l.close(), 3000); };
    const failed = new Map();   // model -> time a lease last failed to open
    async function send(list) {
        const now = Date.now(), seen = new Set();
        await Promise.all(list.map(async ({ geom: g, bytes }) => {
            seen.add(g.model);
            let l = leases.get(g.model);
            if (l && (l.fmt !== g.fmt || l.w !== g.w || l.h !== g.h || l.n !== g.n || l.ch !== (g.ch ?? 3))) { leases.delete(g.model); await closeLease(l); l = null; }
            if (!l) {
                if (quit || now - (failed.get(g.model) ?? 0) < 5000) return;
                try { l = await openLease(g); leases.set(g.model, l); console.log(`Lease ${l.info.id} on ${g.model}`); }
                catch (e) { failed.set(g.model, now); console.log(`Could not light ${g.model}: ${e.message}`); app.leaseFailed?.(g.model, e.message); return; }
            }
            l.idleSince = 0;
            const out = l.payload;
            out.fill(0);
            out.set(bytes.subarray(0, Math.min(bytes.length, out.length)));
            const r = await within(l.send(), 3000, null);   // false: refused (the lease is gone); null: no answer
            if (r) l.fails = 0;
            else if (r === false || ++l.fails >= 3) {   // refused, or no answer three times: the lease is opened again
                leases.delete(g.model); console.log(`Lease on ${g.model} lost (${r === false ? 'refused' : 'no answer'}); opening it again`);
                if (r === false) failed.set(g.model, now); else void closeLease(l);
            }
        }));
        for (const [m, l] of leases) {   // a model nobody lights any more goes back to the show (after a moment, so a key let go fades out cleanly)
            if (seen.has(m)) continue;
            if (!l.idleSince) l.idleSince = now;
            if (now - l.idleSince > 400) { leases.delete(m); await closeLease(l); }
        }
    }

    // ---- state kept across restarts
    // Nothing is saved until the saved state has been read (or there is none yet) and the app is set up (the tree
    // puts the saved decorations on its spots only then): otherwise empty decorations would be written over the saved ones.
    let savedJson = '', savedAt = 0, stateReady = false, stateTriedAt = -Infinity;
    const loadState = async (now) => {
        stateTriedAt = now;
        try {
            const st = await within(lib.docs.get('private', 'state'), 5000, undefined);
            if (st === undefined) throw new Error('no answer');
            if (st !== null) { app.restore?.(st); savedJson = JSON.stringify(st); }
            stateReady = true;
        } catch (e) { console.log(`state: ${e.message}`); }
    };
    if (app.saveState) await loadState(Date.now());
    const saveState = async (now, force = false) => {
        if (!stateReady) { if (now - stateTriedAt > 10_000) await loadState(now); return; }
        if (!app.ready) return;
        const j = JSON.stringify(app.saveState());
        if (j === savedJson || (!force && now - savedAt < 2000)) return;
        savedAt = now;
        if (await within(lib.docs.put('private', 'state', j, 'application/json').catch(() => false), 5000, false)) savedJson = j;
    };

    let lastJson = '', lastAt = 0, lastPhase = '', liveAt = 0;
    while (!quit) {
      try {   // an error in one frame must not stop the app (the models would stay as they were)
        const now = Date.now();
        if (now - lastCheck > 5000) {
            try { await checkSettings(now); }
            catch (e) { configError = `Player not reachable: ${e.message}`; }
        }
        if (app.live && now - liveAt > (app.liveMs ?? 500)) {   // a document the settings page changes live (the tree's front while it is being set)
            liveAt = now;
            try { const v = await within(lib.docs.get('private', app.live), 2000, undefined); if (v !== undefined) app.onLive?.(v, now); }   // null: there is none
            catch { /* tried again in a moment */ }
        }
        app.step(now);
        for (const [w, n] of Object.entries(app.usesBy ?? {})) { const add = n - (usesSeen[w] ?? 0); if (add > 0) { stats.use(add, w === '_' ? '' : w); usesSeen[w] = n; } }
        const list = app.ready ? app.frames(now) : [];
        await send(list);
        if (app.saveState) await saveState(now);

        for (const [c, n] of notices) if (now - n.at > NOTICE_MS) notices.delete(c);
        const phase = !app.ready ? 'unconfigured' : list.length ? 'showing' : 'idle';
        const status = { ...app.status(), phase, message: app.ready ? app.message() : configError, notices: Object.fromEntries([...notices].map(([c, n]) => [c, n.text])) };
        const json = JSON.stringify(status);
        if ((json !== lastJson && (now - lastAt >= (app.statusMs ?? 0) || phase !== lastPhase)) || now - lastAt > 2000) {
            lastJson = json; lastAt = now; lastPhase = phase;
            await publishStatus(status);
        }
        await sleep(leases.size || list.length ? Math.max(5, 1000 / lib.defaults.fps - (Date.now() - now)) : IDLE_MS);
      } catch (e) {
        console.log(`error: ${e?.stack ?? e}`);
        for (const [m, l] of leases) { leases.delete(m); await closeLease(l); }   // the models go back to the show
        settingsJson = '';   // and the app is set up again
        await sleep(1000);
      }
    }
    if (app.saveState) await saveState(Date.now(), true);
    for (const l of leases.values()) await closeLease(l);
    await app.close?.();   // anything else the app holds (the song's audio lease)
    await publishStatus({ phase: 'idle', message: 'App stopped', notices: {} });
}
