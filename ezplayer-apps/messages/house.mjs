// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * "Along the house", the part that talks to EZPlayer: it reads where every pixel of the house's icicle and outline
 * models is (targets?detail=nodes) and keeps one overlay lease per model (the app library's lease: exclusive, replace,
 * with the app token, like the props apps' multi.mjs) while the house shows something, closed again as soon as it shows nothing, so the models
 * go back to the show. It runs on its own clock, one for each house place, next to the matrix places (places.mjs).
 *
 * The game gives housePlan(now) -> null (the house is free) or { s (settings), draw(scene, now) -> what Scene.frame
 * takes }. The frame rate is the player's (its defaults for apps). Without the player's app library (EZP_APP_LIB, the
 * tests) nothing is started; setTargets() gives the pixels directly.
 */

import { pathToFileURL } from 'node:url';
import { buildRibbon, Scene } from './ribbon.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const within = (ms) => AbortSignal.timeout(ms);   // no request may hang the house's lights
const until = (p, ms, late) => Promise.race([p, new Promise((r) => setTimeout(r, ms, late).unref())]);   // (the wait never keeps the app running)

/** model names from a settings box: one a line or separated by commas, each once */
export const namesOf = (text) => [...new Set(String(text ?? '').split(/[\n,]/).map((x) => x.trim()).filter(Boolean))].slice(0, 32);

export class House {
    constructor(game) {
        this.game = game;
        this.targets = new Map();   // model -> { n, world, at } as read from the player
        this.key = ''; this.rib = null; this.scene = null; this.problems = []; this.info = '';
        this.leases = new Map(); this.failed = new Map();
        this.quit = false; this.started = false; this.loading = null;
    }

    get ready() { return !!(this.rib && this.rib.W); }

    /** the ribbon for these settings (built again when the models or how they are read change) */
    ribbonFor(s) {
        const ice = namesOf(s.house), out = namesOf(s.outlines);
        const key = JSON.stringify([ice, out, s.houseOrder, s.sides, s.reverse, s.letterRows]);
        if (key === this.key && this.rib) return this.rib;
        const miss = [...ice, ...out].filter((m) => !this.targets.has(m));
        // while pixels are read, the ribbon of the same models (a missing one read again) keeps going
        if (miss.length) { if (!this.loading) this.loading = this.load(miss).finally(() => { this.loading = null; }); return key === this.builtKey ? this.rib : null; }
        this.key = key; this.builtKey = key;
        const get = (names) => names.filter((m) => this.targets.get(m)?.n).map((m) => ({ name: m, ...this.targets.get(m) }));
        const problems = [...ice, ...out].filter((m) => this.targets.get(m)?.problem).map((m) => this.targets.get(m).problem);
        this.rib = ice.length ? buildRibbon(get(ice), get(out), { order: s.houseOrder, sides: s.sides, reverse: s.reverse, rows: s.letterRows }) : null;
        this.problems = [...problems, ...(this.rib?.problems ?? [])];
        this.info = !ice.length ? 'No icicle models chosen yet.' : this.rib.W ? this.rib.info : 'No drops found in the icicle models.';
        if (this.problems.length) this.info += ' Problems: ' + this.problems.join('; ');
        this.scene = this.rib && this.rib.W ? new Scene(this.rib) : null;
        this.game.houseChanged?.();
        return this.rib;
    }

    /** the pixels of some models; a model that is missing is tried again after a minute */
    async load(names) {
        const base = (process.env.EZP_API_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
        for (const m of names) {
            try {
                const r = await fetch(`${base}/api/ezp/overlays/targets?model=${encodeURIComponent(m)}&detail=nodes`, { signal: within(20000) });
                if (!r.ok) throw new Error(`HTTP ${r.status}`);
                const t = ((await r.json()).targets ?? []).find((x) => (x.target ?? x.model) === m);
                if (!t) this.targets.set(m, { n: 0, problem: `${m} is not in the show` });
                else this.targets.set(m, { n: t.nodeCount ?? 0, world: t.nodes?.world ?? [], problem: t.nodeCount ? '' : `${m} has no pixels` });
            } catch (e) { this.targets.set(m, { n: 0, problem: `${m}: ${e.message}` }); }
            this.targets.get(m).at = Date.now();
        }
        this.key = '';   // built again with what arrived
    }

    /** the tests: the pixels of the models, { name: { n, world } } */
    setTargets(t) { for (const [m, v] of Object.entries(t)) this.targets.set(m, { ...v, problem: v.n ? '' : `${m} has no pixels` }); this.key = ''; }

    /** what every model shows now (null: the house is free), for the tests and for the loop */
    frames(now) {
        const plan = this.game.housePlan?.(now);
        if (!plan) return null;
        const rib = this.ribbonFor(plan.s);
        if (!rib || !rib.W || !this.scene) return null;
        const bytes = this.scene.frame(plan.draw(this.scene, now));
        return rib.maps.map((m, i) => ({ model: m.name, n: m.n, bytes: bytes[i], ch: bytes[i].length === m.n * 4 ? 4 : 3 }));
    }

    start(name) {
        if (this.started || !process.env.EZP_APP_TOKEN || !process.env.EZP_APP_LIB) return;
        this.started = true;
        void (async () => {
            this.lib = await import(pathToFileURL(process.env.EZP_APP_LIB).href);   // the same module player.mjs uses
            this.lib.onStop(() => { this.quit = true; });
            await this.loop(name);
        })().catch((e) => console.log(`house: ${e?.stack ?? e}`));
    }
    /** a house place removed or changed in the settings: its leases are closed and its loop ends */
    stop() { this.quit = true; }

    async loop(name) {
        const lib = this.lib;
        const open = async (model, ch) => {
            // exclusive, blend replace, with the app token: a model another app is using is refused with that app's name
            const l = await until(lib.lease({ target: model, format: 'nodes', ...(ch === 4 ? { channels: 4 } : {}), name: `${name}: ${model}`, ttlMs: 8000 }), 8000, null);
            if (!l) throw new Error('the player did not answer');
            return Object.assign(l, { ch, rgba: ch === 4 && l.info.channels === 4, fails: 0 });
        };
        const close = async (l) => { if (!l.lost) await until(l.close(), 3000); };
        const closeAll = async () => { const ls = [...this.leases.values()]; this.leases.clear(); await Promise.all(ls.map(close)); };
        while (!this.quit) {
            const t0 = Date.now();
            try {   // one bad frame must not stop the house: the leases are opened again
                const list = this.frames(t0) ?? [];
                const seen = new Set();
                await Promise.all(list.map(async ({ model, bytes, ch }) => {
                    seen.add(model);
                    let l = this.leases.get(model);
                    if (l && l.ch !== ch) { this.leases.delete(model); await close(l); l = null; }   // the setting changed: opened again with the other channels
                    if (!l) {
                        if (t0 - (this.failed.get(model) ?? 0) < 5000) return;
                        try { l = await open(model, ch); this.leases.set(model, l); console.log(`House lease ${l.info.id} on ${model}`); if (this.problems.some((p) => p.startsWith(`${model} could not be lit`))) this.key = ''; }   // lit again: its problem goes at the next build
                        catch (e) {
                            this.failed.set(model, t0); console.log(`Could not light ${model}: ${e.message}`);
                            // told on the settings page (another app holds the model, or the player refused it): not dark in silence
                            const why = `${model} could not be lit: ${e.message}`;
                            if (!this.problems.includes(why)) { this.problems.push(why); this.info += (this.info.includes(' Problems: ') ? '; ' : ' Problems: ') + why; }
                            return;
                        }
                    }
                    const out = l.payload, lc = l.rgba ? 4 : 3;
                    out.fill(0);
                    if (ch === lc) out.set(bytes.subarray(0, Math.min(bytes.length, out.length)));
                    else for (let i = 0, j = 0; j + 2 < out.length && i + 2 < bytes.length; i += ch, j += lc) { out[j] = bytes[i]; out[j + 1] = bytes[i + 1]; out[j + 2] = bytes[i + 2]; }
                    const r = await until(l.send(), 3000, null);   // false: refused (the lease is gone); null: no answer
                    if (r) l.fails = 0;
                    else if (r === false || ++l.fails >= 3) {   // refused, or no answer three times: opened again in 5 s
                        this.leases.delete(model); console.log(`House lease on ${model} lost (${r === false ? 'refused' : 'no answer'}); opening it again`);
                        this.failed.set(model, Date.now()); void close(l);   // given back at once, so opening it again is not refused by itself
                    }
                }));
                for (const [m, l] of this.leases) if (!seen.has(m)) { this.leases.delete(m); await close(l); }   // free models go back to the show
                // the models of a missing model are read again after a minute
                for (const [m, t] of this.targets) if (t.problem && Date.now() - t.at > 60000) { this.targets.delete(m); this.key = ''; }
            } catch (e) {
                console.log(`house: ${e?.stack ?? e}`);
                await closeAll();
                await sleep(1000);
            }
            await sleep(this.leases.size ? Math.max(5, 1000 / this.lib.defaults.fps - (Date.now() - t0)) : 150);
        }
        await closeAll();
    }
}
