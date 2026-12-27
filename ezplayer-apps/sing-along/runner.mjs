// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * The part of Sing-Along Lyrics that talks to EZPlayer: the settings, what the show plays (nowplaying.mjs, once a
 * second), the phones' events, the lyrics' public document, the status, and the overlay lease on the matrix (optional:
 * held only while the matrix shows a word or the idle glow, closed as soon as the show should have it back).
 *
 * The same idea as the shared player.mjs of the games, but the app needs no matrix to work (the phones are the main
 * thing) and has no games: it follows the show.
 */

import { retire } from './retired.mjs';
import { statsReporter } from './stats.mjs';
import { withDisplay, gridMax } from './screen.mjs';
import { nowPlaying } from './nowplaying.mjs';

const MAX_GRID_PIXELS = 40000;
const NOTICE_MS = 5000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// no request to the player may hang the app: a stalled player would freeze the lights and the phones
const within = (p, ms, late) => Promise.race([p, new Promise((r) => setTimeout(r, ms, late).unref())]);   // (the wait never keeps the app running)

export async function run({ name, App, cleanSettings, minSize }) {
    const lib = (await import('./ezp.mjs')).default;   // the player's app library (on an older player, the bundled copy)
    const settings = lib.settings((raw) => cleanSettings(withDisplay(retire(raw))));
    const np = nowPlaying(lib.base);
    const app = new App(cleanSettings(null), { showFolder: lib.showFolder ?? process.env.EZP_SHOW_FOLDER ?? '' });
    const stats = statsReporter();
    const usesSeen = {};

    let quit = false;
    lib.onStop(() => { quit = true; });

    // ---- the matrix (optional)
    let target = null, targetNote = '';
    async function loadTarget(s) {
        if (s.lights === 'off' || !s.target) return { target: null, note: '' };
        const t = await lib.target(s.target);
        if (!t) return { target: null, note: `"${s.target}" is not in the show any more; check the app settings.` };
        const format = t.width ? 'grid' : t.buffer ? 'buffer' : 'grid';
        let w = t.width ?? t.buffer?.width, h = t.height ?? t.buffer?.height;
        if (!(w >= minSize.w && h >= minSize.h)) return { target: null, note: `"${s.target}" is too small (it needs at least ${minSize.w} x ${minSize.h} pixels).` };
        const gmax = gridMax(s.target, MAX_GRID_PIXELS);   // more pixels on a projector or a screen (screen.mjs)
        if (w * h > gmax) {
            const k = Math.sqrt(gmax / (w * h));
            w = Math.max(minSize.w, Math.round(w * k)); h = Math.max(minSize.h, Math.round(h * k));
        }
        return { target: { name: t.target ?? t.model, width: w, height: h, format }, note: '' };
    }
    let lastConfig = -Infinity;
    async function checkSettings(now) {
        lastConfig = now;
        const s = await within(settings.refresh(), 6000, null);
        if (!s || settings.error) return;
        app.setSettings(s);
        try {
            const r = await within(loadTarget(s), 6000, { target, note: targetNote });
            const was = JSON.stringify(target);
            target = r.target; targetNote = r.note;
            if (was !== JSON.stringify(target) && lease) { const l = lease; lease = null; await closeLease(l); }
        } catch (e) { targetNote = `Could not read the matrix: ${e.message}`; }
    }

    // exclusive, blend replace, with the app token (the library's lease): a refused lease names who has the matrix
    let lease = null, leaseFailedAt = 0, frameFails = 0, offSince = 0;
    const openLease = (t) => lib.lease({ target: t.name, format: t.format ?? 'grid', width: t.width, height: t.height, name, ttlMs: 10_000 });
    async function closeLease(l) { if (l && !l.lost) await within(l.close(), 3000); }

    // ---- the phones
    const notices = new Map();
    lib.events((ev) => {
        const d = ev?.data;
        if (!d || typeof d !== 'object' || d.type === 'ezp.presence' || d.type === 'here') return;
        const client = typeof ev.client === 'string' && ev.client ? ev.client : null;
        if (!client) return;
        try {
            const n = app.handle(client, d, Date.now(), np.now());
            if (n) notices.set(client, { text: n, at: Date.now() });
        } catch (e) { console.log(`event: ${e.message}`); }
    });

    // ---- what the show plays: asked once a second, never waited for by the frames
    let polling = false, polledAt = 0;
    const pollNow = (now) => {
        if (polling || now - polledAt < 1000) return;
        polling = true; polledAt = now;
        np.poll().catch(() => false).finally(() => { polling = false; });
    };

    let docKey = '', docTriedAt = 0;
    let lastImportant = '', lastAt = 0, nextGap = 800;
    while (!quit) {
      try {   // one bad frame must not stop the app
        const now = Date.now();
        if (now - lastConfig > 5000) await checkSettings(now);
        pollNow(now);
        const cur = np.now(now);
        app.update(cur, now);

        // the lyrics' document, once per song (the phones read it when the status names a new key)
        const doc = app.doc();
        if (doc && doc.key !== docKey && now - docTriedAt > 2000) {
            docTriedAt = now;
            if (await within(lib.docs.put('public', 'lyrics', JSON.stringify(doc), 'application/json').catch(() => false), 5000, false)) docKey = doc.key;
        }

        // the matrix: leased only while it shows something; the show has it back otherwise
        const want = target ? app.wants(cur) : '';
        if (want) offSince = 0; else if (!offSince) offSince = now;
        if (want && !lease && now - leaseFailedAt > 3000 && !quit) {
            try {
                lease = await within(openLease(target), 8000, null);
                if (!lease) throw new Error('the player did not answer');
                frameFails = 0;
                console.log(`Lease ${lease.info.id} on ${target.name} (${lease.width} x ${lease.height})`);
            } catch (e) { leaseFailedAt = now; lease = null; console.log(`Could not open the lease: ${e.message}`); }
        }
        if (lease && !want && now - offSince > 300) { const l = lease; lease = null; await closeLease(l); }
        if (lease) {
            lease.payload.fill(0);
            app.render(lease.payload, lease.width, lease.height, np.now(Date.now()), Date.now());
            if (await within(lease.send(), 3000, false)) frameFails = 0;
            else if (++frameFails >= 3) {   // the lease is gone (the player restarted, or it expired): opened again in 3 s
                console.log('Frames refused: opening the lease again');
                const l = lease; lease = null; leaseFailedAt = Date.now();
                await closeLease(l);
            }
        }

        for (const [w, n] of Object.entries(app.usesBy)) { const add = n - (usesSeen[w] ?? 0); if (add > 0) { stats.use(add, w); usesSeen[w] = n; } }

        // the status: at once when something the phones show changes, and the song's place every second while it plays
        for (const [c, n] of notices) if (now - n.at > NOTICE_MS) notices.delete(c);
        const st = app.status(cur, now);
        if (targetNote) st.matrix = targetNote;
        st.notices = Object.fromEntries([...notices].map(([c, n]) => [c, n.text]));
        // (the song's place counts as a change only when it jumps: a pause, a seek, a new song; not as it runs on)
        const { pos, t, ...rest } = st;
        const important = JSON.stringify([rest, st.run ? Math.round((pos - t) / 200) : pos]);
        // (every 0.6 to 1 s while a song runs, 1.5 to 2.5 s otherwise, at random: a phone that polls the status sees it at many different ages, and keeps the freshest)
        if (important !== lastImportant || now - lastAt > (st.phase === 'song' && st.run ? 1 : 2.5) * nextGap) {
            lastImportant = important; lastAt = now; nextGap = 600 + Math.random() * 400;
            await within(lib.publishStatus(st, { minIntervalMs: 0, heartbeatMs: 0 }), 3000);
        }
        await sleep(lease ? Math.max(5, 1000 / lib.defaults.fps - (Date.now() - now)) : 100);
      } catch (e) {
        console.log(`error: ${e?.stack ?? e}`);
        await sleep(1000);
      }
    }
    await closeLease(lease);
    await within(lib.publishStatus({ phase: 'idle', players: [], message: 'App stopped', notices: {} }, { minIntervalMs: 0, heartbeatMs: 0 }), 3000);
}
