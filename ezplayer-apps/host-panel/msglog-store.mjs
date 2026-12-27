// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * The host panel's messages log: every request a visitor sent to an app that keeps a log (messages: a message, a
 * picture, an effect, a drawing), shown or refused, kept in the panel's private document "msglog", newest last.
 *
 * msglog = { v: 1, entries: [{ at, app, inst, phone, via, what, text, place, ok, result, drawing? }] }
 */

export const MAX_LOG = 2000;

export function emptyLog() { return { v: 1, entries: [] }; }

/** a log read back: anything broken is dropped, so a bad document never stops the panel */
export function cleanLog(o) {
    if (!o || typeof o !== 'object' || o.v !== 1 || !Array.isArray(o.entries)) return emptyLog();
    return { v: 1, entries: o.entries.filter((e) => e && typeof e === 'object' && Number.isFinite(e.at)).slice(-MAX_LOG) };
}

const str = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, '').slice(0, n);
const appOk = (s) => typeof s === 'string' && /^[a-z0-9][a-z0-9-]{0,39}$/.test(s);

/**
 * adds one log event an app sent ({ type: 'stat', kind: 'log', app, inst, at, phone, via, what, text, place, ok, result,
 * drawing? }). The time is when the app saw it (it may arrive late, after the panel was stopped), unless that is far off
 * the panel's own clock. Returns true when it was added.
 */
export function addLog(log, d, receivedAt = Date.now()) {
    if (!d || d.type !== 'stat' || d.kind !== 'log' || !appOk(d.app)) return false;
    const at = Number.isFinite(d.at) && d.at <= receivedAt + 60_000 && d.at >= receivedAt - 86_400_000 ? d.at : receivedAt;
    const e = { at, app: d.app, inst: str(d.inst, 64), phone: str(d.phone, 64), via: d.via === 'cloud' ? 'cloud' : 'lan',
        what: str(d.what, 24), text: str(d.text, 120), place: str(d.place, 40), ok: !!d.ok, result: str(d.result, 160) };
    const g = d.drawing;
    if (g && typeof g === 'object' && Number.isInteger(g.w) && Number.isInteger(g.h) && typeof g.px === 'string'
        && g.w * g.h === g.px.length && g.px.length <= 4096 && /^[0-9]*$/.test(g.px) && Array.isArray(g.pal))
        e.drawing = { w: g.w, h: g.h, px: g.px, pal: g.pal.slice(0, 16).map((c) => (/^[0-9a-f]{6}$/i.test(c) ? c : '000000')) };
    log.entries.push(e);
    if (log.entries.length > MAX_LOG) log.entries.splice(0, log.entries.length - MAX_LOG);
    return true;
}
