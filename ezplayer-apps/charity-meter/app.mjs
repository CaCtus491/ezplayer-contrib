// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Charity Meter on the show's real models: the meter (game.mjs) with what multi.mjs needs to light models. It reads
 * where each pixel of the host's models is (EZPlayer's overlay targets, as the props and light-dj apps do), with
 * across = true so the meter fills left to right over all the models together, and the optional matrix; multi.mjs
 * opens one lease per model while the meter shows and closes them all when it is off, so the models go back to the show.
 */

import { geomsFor, propsOf } from './models.mjs';
import { Game, cleanSettings, minSize } from './game.mjs';

export { cleanSettings };
const MAX_MODELS = 128;

export class App extends Game {
    constructor(s) {
        super(s);
        this.ready = false; this.problems = []; this.notReady = 'Not set up yet: pick the models or a matrix in the app settings.';
    }

    async prepare({ base, groups }) {
        const s = this.s, problems = [], models = [];
        for (const p of propsOf(s.props, groups)) for (const m of p.models) if (!models.includes(m) && m !== s.target) models.push(m);
        if (models.length > MAX_MODELS) problems.push(`only the first ${MAX_MODELS} models are lit`);
        const r = models.length ? await geomsFor(base, models.slice(0, MAX_MODELS), true) : { geoms: [], problems: [] };
        problems.push(...r.problems);
        let mat = null;
        if (s.target) {
            const m = await geomsFor(base, [s.target], false);
            const g = m.geoms[0];
            if (g?.fmt === 'grid' && g.w >= minSize.w && g.h >= minSize.h) mat = g;
            else problems.push(...(m.problems.length ? m.problems : [`${s.target}: not a matrix of at least ${minSize.w} x ${minSize.h}`]));
        }
        this.setRig(r.geoms);
        this.setMatrix(mat);
        this.problems = problems;
        this.ready = this.rig.length > 0 || !!this.mat;
        this.notReady = !models.length && !s.target ? 'Not set up yet: pick the models or a matrix in the app settings.' : 'None of the models is in the show: check the app settings.';
    }

    /** what to send now: every model of the rig and the matrix while the meter shows, nothing otherwise */
    frames(now) {
        if (this.stage === 'idle') return [];
        const c = this.ctx(now), out = this.rig.map((r, i) => ({ geom: r.g, bytes: this.modelBytes(i, now, c) }));
        if (this.mat) {
            const g = this.mat, bytes = new Uint8Array(g.w * g.h * 3);
            this.render(bytes, g.w, g.h, now);
            out.push({ geom: g, bytes });
        }
        return out;
    }
}
