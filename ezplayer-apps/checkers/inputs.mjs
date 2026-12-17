// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Show inputs out: a ShowPlay app tells the show what just happened (someone won, a game ended, a visitor asked for
 * snow) by posting to EZPlayer's show inputs, POST /api/ezp/inputs/<source>/<name> { value }, with its app token, so
 * the Apps card names this instance as the sender. Another app (Show effects: bubbles, fog, snow…) takes it when the
 * owner maps it to one of its inputs on the Apps card. The source is this instance's name; nothing listening is fine.
 *
 *   postInput('win', { winner: 'Ann', colour: 'Red', score: 12 })   // never throws; resolves to how many got it, or -1
 */

const NAME_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;   // the player's rule for a source and a name
let warned = false;

/** this instance's name as a source word (lower-case letters, digits and dashes) */
export function inputSource() {
    const s = String(process.env.EZP_APP_INSTANCE ?? process.env.EZP_APP_ID ?? 'app').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
    return NAME_RE.test(s) ? s : 'app';
}

/** posts one show input; the value goes with what app and instance it came from */
export async function postInput(name, value = {}) {
    const base = (process.env.EZP_API_URL ?? '').replace(/\/$/, '');
    if (!base || !NAME_RE.test(name)) return -1;
    const v = value && typeof value === 'object' && !Array.isArray(value) ? { app: process.env.EZP_APP_ID ?? '', game: inputSource(), ...value } : value;
    try {
        const res = await fetch(`${base}/api/ezp/inputs/${inputSource()}/${name}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', ...(process.env.EZP_APP_TOKEN ? { 'x-ezp-app-token': process.env.EZP_APP_TOKEN } : {}) },
            body: JSON.stringify({ value: v }),
            signal: AbortSignal.timeout(3000),
        });
        const o = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(o.error ?? 'HTTP ' + res.status);
        return Number(o.delivered ?? 0);
    } catch (e) {
        if (!warned) { warned = true; console.log(`show input "${name}" could not be posted: ${e.message}`); }
        return -1;
    }
}
