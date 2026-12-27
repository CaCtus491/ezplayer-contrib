// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * The places of Messages on the lights: a matrix (one model) or the house (icicle and outline models), each with its own
 * name, emoji and what it accepts. Settings of version 8 and before (where: matrix / house / both, target, the house
 * fields) become places here, when they are read, so an old instance goes on as before without being saved again.
 *
 * Nothing is imported: the settings page includes this file as it is (_src/places.mjs puts it in config/index.html), so
 * the page and the app clean and check the places the same way.
 */

export const MAX_PLACES = 8;
export const KINDS = ['text', 'gif', 'fx', 'draw'];
/** how the house looks: the defaults of a new house place (a theme pack gives its own two colours) */
export const HOUSE_DEFAULTS = { house: '', outlines: '', houseOrder: 'pos', sides: 'along', reverse: false, letterRows: 'common', letters: 'alt', caps: false,
    col1: 'ff2a2a', col2: '39d353', houseBg: 'snow', bgColor: 'ffd9a0', bgDim: 35, between: 'show', houseSpeed: 8, houseTimes: 1, span: 'house', fadeDrops: 10 };
const ONE_OF = { houseOrder: ['list', 'pos'], sides: ['along', 'street'], letters: ['alt', 'one', 'rainbow'], houseBg: ['snow', 'twinkle', 'rainbow', 'steady', 'none'], between: ['show', 'bg', 'rainbow'], span: ['house', 'text'] };
const int = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v))) : d);
const colour = (v, d) => { const c = String(v ?? '').replace(/^#/, '').toLowerCase(); return /^[0-9a-f]{6}$/.test(c) ? c : d; };

/** model names from a settings box: one a line or separated by commas, each once */
export const namesOf = (text) => [...new Set(String(text ?? '').split(/[\n,]/).map((x) => x.trim()).filter(Boolean))].slice(0, 32);

/** a name for visitors from a model's name: "MainMatrix" -> "Main matrix", "P10_panel" -> "P10 panel" */
export function niceName(model) {
    const w = String(model ?? '').replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\s+/g, ' ').trim().slice(0, 24);
    return w ? w[0].toUpperCase() + w.slice(1).replace(/\b([A-Z])([a-z]+)/g, (_, a, b) => a.toLowerCase() + b) : '';
}

/** the house's settings (also those of the settings page's test, which are not saved) */
export function cleanHouse(raw, d = HOUSE_DEFAULTS) {
    const s = {};
    for (const k of Object.keys(HOUSE_DEFAULTS)) s[k] = d[k] ?? HOUSE_DEFAULTS[k];
    if (!raw || typeof raw !== 'object') return s;
    for (const [k, list] of Object.entries(ONE_OF)) if (list.includes(raw[k])) s[k] = raw[k];
    for (const k of ['house', 'outlines']) if (typeof raw[k] === 'string') s[k] = namesOf(raw[k]).join(', ');
    for (const k of ['reverse', 'caps']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    const lr = String(raw.letterRows ?? '');
    if (lr === 'common' || lr === 'shortest') s.letterRows = lr; else if (/^\d+$/.test(lr) && +lr >= 3 && +lr <= 12) s.letterRows = +lr;
    for (const k of ['col1', 'col2', 'bgColor']) s[k] = colour(raw[k], s[k]);
    s.bgDim = int(raw.bgDim, 0, 100, s.bgDim);
    s.houseSpeed = int(raw.houseSpeed, 2, 30, s.houseSpeed);
    s.houseTimes = int(raw.houseTimes, 1, 5, s.houseTimes);
    s.fadeDrops = int(raw.fadeDrops, 1, 40, s.fadeDrops);
    return s;
}

/** every model a place uses (a matrix: its model; the house: its icicle and outline models) */
export const modelsOf = (p) => (p.kind === 'house' ? [...namesOf(p.house), ...namesOf(p.outlines)] : p.model ? [p.model] : []);

/** one place as the settings give it */
export function cleanPlace(raw, i = 0, house = HOUSE_DEFAULTS) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const kind = r.kind === 'house' ? 'house' : 'matrix';
    const p = { id: /^[\w-]{1,16}$/.test(r.id ?? '') && r.id !== 'all' ? r.id : 'p' + (i + 1), kind };   // "all" is Everywhere
    const accepts = Array.isArray(r.accepts) ? r.accepts : KINDS;
    if (kind === 'house') Object.assign(p, cleanHouse(r, house), { accepts: accepts.includes('text') ? ['text'] : [] });   // the house shows messages only
    else Object.assign(p, { model: typeof r.model === 'string' ? r.model.trim().slice(0, 200) : '', accepts: KINDS.filter((k) => accepts.includes(k)) });
    const e = [...String(r.emoji ?? '').replace(/[\s<>&"'\w]/g, '')].slice(0, 4).join('');
    p.emoji = e || (kind === 'house' ? '🏠' : '🟦');
    const nm = (x) => String(x ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);   // v26: a name made from the model is cleaned the same way
    p.name = nm(r.name) || nm(kind === 'house' ? 'The house' : niceName(p.model)) || 'Matrix ' + (i + 1);
    return p;
}

/** the places of version 8 and before: where = matrix / house / both, the matrix in target, the house's fields */
export function oldPlaces(raw, house = HOUSE_DEFAULTS) {
    const where = ['matrix', 'house', 'both'].includes(raw.where) ? raw.where : 'matrix';
    const model = typeof raw.target === 'string' ? raw.target.trim() : '';
    const m = { id: 'matrix', kind: 'matrix', model, accepts: KINDS.filter((k) => raw[k] !== false) };
    const h = { ...raw, id: 'house', kind: 'house', accepts: raw.text === false ? [] : ['text'], name: '', emoji: '' };
    const list = where === 'matrix' ? [m] : where === 'house' ? [h] : [m, h];
    // "both at once" showed each message on the matrix and along the house: "Everywhere" does that now
    return { places: list.map((p, i) => cleanPlace(p, i, house)), everywhere: where === 'both' };
}

/** the places of the settings (old settings become places), each checked: a place with a problem is not run */
export function cleanPlaces(raw, house = HOUSE_DEFAULTS) {
    let out = { places: [], everywhere: false };
    if (raw && typeof raw === 'object') {
        if (Array.isArray(raw.places)) out = { places: raw.places.slice(0, MAX_PLACES).map((p, i) => cleanPlace(p, i, house)), everywhere: raw.everywhere === true };
        else if (raw.where || raw.target || raw.house) out = oldPlaces(raw, house);
    }
    const ids = new Set();
    for (const [i, p] of out.places.entries()) { if (ids.has(p.id)) p.id = p.id.slice(0, 12) + '-' + (i + 1); ids.add(p.id); }
    for (const [p, why] of checkPlaces(out.places)) p.problem = why;
    return out;
}

/** [place, why] for each place that cannot run: no model, or a model already used (by another place, or twice) */
export function checkPlaces(places) {
    const used = new Map(), bad = [];
    for (const p of places) {
        const ms = modelsOf(p);
        if (!ms.length || (p.kind === 'house' && !namesOf(p.house).length)) { bad.push([p, p.kind === 'house' ? 'No icicle models chosen.' : 'No model chosen.']); continue; }
        const dup = ms.find((m, i) => used.has(m) || ms.indexOf(m) !== i);
        if (dup) { bad.push([p, `"${dup}" is already used by ${used.has(dup) ? used.get(dup) : 'this place'}: two places cannot share a model.`]); continue; }
        for (const m of ms) used.set(m, p.name);
    }
    return bad;
}
