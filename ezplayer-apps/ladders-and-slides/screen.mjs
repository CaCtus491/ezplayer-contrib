// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * A projector or a screen instead of LEDs. EZPlayer's Virtual Matrix shows a model as a picture: full screen on a display
 * of the player computer (a projector or a TV over HDMI), in a window for LED panel software, or at a link in a browser.
 * The app's "Display" setting says how its matrix is seen:
 *   auto    (the default) a screen when the player says something is showing that model as a picture right now
 *           (GET /api/ezp/matrix/status, asked every few seconds), else LEDs;
 *   lights  always LEDs;   screen  always a projector or a screen.
 * On a screen the app draws with more pixels (up to SCREEN_PIXELS instead of its LED limit) and globalThis.ezpScreen
 * is set, which lights.mjs and the games read to draw smooth letters and pictures instead of square blocks.
 */

export const DISPLAYS = [['auto', 'Auto (a projector or screen when the Virtual Matrix shows it)'], ['lights', 'LED lights'], ['screen', 'Projector or screen']];
export const SCREEN_PIXELS = 250000;   // e.g. 640 x 360; a 480 x 270 projector model is drawn whole
export const cleanDisplay = (v) => (DISPLAYS.some(([k]) => k === v) ? v : 'auto');

const base = (process.env.EZP_API_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
let shown = new Set();   // the models something shows as a picture now (lower case)
let timer = null;
async function ask() {
    try {
        const res = await fetch(`${base}/api/ezp/matrix/status`, { signal: AbortSignal.timeout(3000) });
        if (res.ok) shown = new Set(((await res.json()).readers ?? []).map((r) => String(r.model ?? '').toLowerCase()));
        else if (res.status === 404) shown = new Set();   // an EZPlayer older than 0.7: no Virtual Matrix
    } catch { /* the player is not reachable: what was known stays */ }
}
function watch() {
    if (timer) return;
    void ask();
    timer = setInterval(ask, 5000);
    timer.unref?.();   // never keeps the app running
}

/** the settings as read: their "display" kept for the app (the games' own cleaning leaves it out) */
export function withDisplay(raw) {
    globalThis.ezpDisplay = cleanDisplay(raw && typeof raw === 'object' ? raw.display : undefined);
    return raw;
}

/** is this model seen on a projector or a screen? */
export function isScreen(model) {
    const d = globalThis.ezpDisplay ?? 'auto';
    if (d === 'screen') return true;
    if (d === 'lights') return false;
    watch();
    return shown.has(String(model ?? '').toLowerCase());
}

/** the most pixels to draw this model with (normal: the app's limit for LEDs); sets globalThis.ezpScreen */
export function gridMax(model, normal) {
    const s = isScreen(model);
    globalThis.ezpScreen = s;
    return s ? Math.max(normal, SCREEN_PIXELS) : normal;
}
