/**
 * The "Access" setting (🌐 Where visitors can use it), shared by every app: "both" (the default), "lan" (only phones on
 * the show's own network) or "cloud" (only through the show's page on the internet). EZPlayer stamps each event with
 * where it came from (source "lan" or "cloud"); an event from where the app is closed is dropped. Events that do not
 * come from a phone (a show input, a card) always go through.
 * The setting is read from the instance's private "settings" document every 5 seconds, and told to the phones in the
 * public document "access" ({ mode }), so the page can say where to open it instead of sending into nothing.
 * Started on import from the process's own environment (nothing happens in the tests, which have none).
 */
export const ACCESS = ['both', 'lan', 'cloud'];
let mode = 'both';
let told = null;

/** where visitors can use the app now: 'both', 'lan' or 'cloud' */
export const accessMode = () => mode;

/** whether an event may go to the game: not one from the network the app is closed to */
export function accessOk(ev, m = mode) {
    const src = ev?.source;
    return !((m === 'lan' && src === 'cloud') || (m === 'cloud' && src === 'lan'));
}

const base = process.env.EZP_API_URL, instance = process.env.EZP_APP_INSTANCE, token = process.env.EZP_APP_TOKEN;
if (base && instance && token && typeof fetch === 'function') {
    const url = (p) => `${base}/api/ezp/apps/${encodeURIComponent(instance)}${p}`;
    const headers = { 'x-ezp-app-token': token };
    const check = async () => {
        try {
            const r = await fetch(url('/data/private/settings'), { headers, cache: 'no-store' });
            if (r.ok || r.status === 404) {
                const raw = r.ok ? await r.json().catch(() => null) : null;
                mode = raw && ACCESS.includes(raw.access) ? raw.access : 'both';
            }
        } catch { /* the player is busy: keep what was known */ }
        if (mode !== told) {
            try {
                const r = await fetch(url('/data/public/access'), { method: 'PUT', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ mode }) });
                if (r.ok) told = mode;
            } catch { /* told at the next check */ }
        }
    };
    void check();
    const t = setInterval(check, 5000);
    t.unref?.();
}
