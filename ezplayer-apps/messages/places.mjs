// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * A matrix place of Messages on the lights, the part that talks to EZPlayer: it finds the model (its size), and keeps one
 * overlay lease on it (the app library's lease: exclusive, blend replace, with the app token) only while the place
 * shows something, closed as soon as its queue is empty so the model goes back to the show. Each matrix place runs on
 * its own clock, next to the house places (house.mjs) and to player.mjs (events, status, settings, statistics), so a
 * slow or refused model never holds up the others.
 *
 * The same rules as player.mjs: no request may hang (time limits), a lease that fails to open is tried again after 3 s,
 * frames refused 3 times in a row open the lease again (the player restarted, or the lease expired while it stalled).
 *
 * The game gives: showing() -> bool, render(out, w, h, now), size(w, h), problem(text) when the model is missing or too
 * small ('' when found again) and refused(why) when the lease is refused. The frame rate is the player's (its defaults
 * for apps). Without the player's app library (EZP_APP_LIB, the tests) nothing is started.
 */

import { pathToFileURL } from 'node:url';
import { gridMax } from './screen.mjs';

const MAX_GRID_PIXELS = 40000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// no request may hang the place (the wait never keeps the app running)
const within = (p, ms, late) => Promise.race([p, new Promise((r) => setTimeout(r, ms, late).unref())]);

export class MatrixLights {
    constructor(model, minSize, hooks) {
        this.model = model; this.minSize = minSize; this.hk = hooks;
        this.state = 'loading';   // 'loading' (not looked for yet), 'ok', 'problem' (missing, too small, player not reachable)
        this.problem = ''; this.lease = null; this.quit = false; this.started = false;
    }

    start(name) {
        if (this.started || !process.env.EZP_APP_TOKEN || !process.env.EZP_APP_LIB) return;
        this.started = true; this.name = name;
        void (async () => {
            this.lib = await import(pathToFileURL(process.env.EZP_APP_LIB).href);   // the same module player.mjs uses
            this.lib.onStop(() => { this.quit = true; });
            await this.loop();
        })().catch((e) => console.log(`${this.model}: ${e?.stack ?? e}`));
    }
    stop() { this.quit = true; }

    setProblem(state, text) { this.state = state; if (text !== this.problem) { this.problem = text; this.hk.problem(text); } }

    /** the model's size (scaled down when it has more pixels than a frame may carry) */
    async find() {
        const m = this.model, { w: mw, h: mh } = this.minSize;
        try {
            const t = await within(this.lib.target(m), 5000, undefined);
            if (t === undefined) throw new Error('no answer');
            if (!t) return this.setProblem('problem', `"${m}" is not in the show any more; check the app settings.`);
            // a custom model drawn as a grid (a garage door, a panel) has only a render buffer: its frames go through it
            this.format = t.width ? 'grid' : t.buffer ? 'buffer' : 'grid';
            let w = t.width ?? t.buffer?.width, h = t.height ?? t.buffer?.height;
            if (!(w >= mw && h >= mh)) return this.setProblem('problem', `"${m}" is too small (it needs at least ${mw} x ${mh} pixels).`);
            const gmax = gridMax(m, MAX_GRID_PIXELS);   // more pixels on a projector or a screen (screen.mjs)
            if (w * h > gmax) {
                const k = Math.sqrt(gmax / (w * h));
                w = Math.max(mw, Math.round(w * k)); h = Math.max(mh, Math.round(h * k));
            }
            this.gw = w; this.gh = h; this.hk.size(w, h);
            this.setProblem('ok', '');
        } catch (e) { this.setProblem('problem', `Player not reachable for "${m}": ${e.message}`); }
    }

    async loop() {
        const close = async (l) => { if (l && !l.lost) await within(l.close(), 3000); };
        let foundAt = -Infinity, failedAt = -Infinity, fails = 0;
        while (!this.quit) {
            const now = Date.now();
            try {   // one bad frame must not stop the place: the lease is opened again
                // the model is looked for at the start, again every 10 s while it is missing, and every 30 s while idle (the layout may change)
                if (!this.lease && now - foundAt > (this.state === 'ok' ? 30000 : 10000)) { foundAt = now; await this.find(); }
                const on = this.state === 'ok' && this.hk.showing();
                if (on && !this.lease && !this.quit && now - failedAt > 3000) {
                    try {
                        const l = await within(this.lib.lease({ target: this.model, format: this.format ?? 'grid', width: this.gw, height: this.gh, name: `${this.name}: ${this.model}`, ttlMs: 10_000 }), 8000, null);
                        if (!l) throw new Error('the player did not answer');
                        this.lease = l;
                        fails = 0;
                        console.log(`Lease ${l.info.id} on ${this.model} (${l.width} x ${l.height})`);
                        if (l.width && l.height) this.hk.size(l.width, l.height);
                    } catch (e) {
                        failedAt = now;
                        console.log(`Could not light ${this.model}: ${e.message}`);
                        this.hk.refused(e.message);   // the place's requests are dropped (their phones are told), like player.mjs
                    }
                }
                const l = this.lease;
                if (l && !on) { this.lease = null; await close(l); }
                else if (l) {
                    l.payload.fill(0);
                    this.hk.render(l.payload, l.width, l.height, Date.now());
                    if (await within(l.send(), 3000, false)) fails = 0;
                    else if (++fails >= 3) {   // the lease is gone: opened again in 3 s
                        console.log(`Frames refused on ${this.model}: opening the lease again`);
                        this.lease = null; failedAt = Date.now();
                        await close(l);
                    }
                }
            } catch (e) {
                console.log(`${this.model}: ${e?.stack ?? e}`);
                const l = this.lease; this.lease = null; await close(l);
                await sleep(1000);
            }
            await sleep(this.lease ? Math.max(5, 1000 / this.lib.defaults.fps - (Date.now() - now)) : 150);
        }
        const l = this.lease; this.lease = null; await close(l);
    }
}
