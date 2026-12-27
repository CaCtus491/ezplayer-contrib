// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Statistics: every app tells the host panel what happened (a game played, with its players and scores; a visitor
 * using an app), and the panel keeps them night by night. An app sends an event to each running host-panel instance
 * (any app with id "host-panel" or "<pack>-host-panel"), found with the player's own list of instances. Nothing here
 * can slow or stop an app: a missing panel, a refused or slow request is simply skipped.
 *
 *   import { statsReporter } from './stats.mjs';
 *   const stats = statsReporter();
 *   stats.game({ players: [{ name: 'Ana', score: 12 }], winner: 'Ana', cpuWon: false });
 *   stats.use(1, 'message');
 *   stats.log({ phone, via: 'lan', what: 'message', text: 'Hi!', place: 'Garage', ok: true, result: 'Queued' });
 */

const BASE = (process.env.EZP_API_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
const APP = process.env.EZP_APP_ID ?? '', INSTANCE = process.env.EZP_APP_INSTANCE ?? '';
const isPanel = (id) => id === 'host-panel' || /^[a-z0-9]+-host-panel$/.test(String(id));
const within = (ms) => AbortSignal.timeout(ms);
const clip = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, '').slice(0, n);

export function statsReporter() {
    let panels = [], foundAt = 0, finding = null;
    const find = async () => {
        if (Date.now() - foundAt < (panels.length ? 60_000 : 15_000)) return panels;   // no panel yet: looked for again sooner
        if (!finding) finding = (async () => {
            try {
                const r = await fetch(`${BASE}/api/ezp/apps`, { signal: within(3000) });
                const o = r.ok ? await r.json() : null;
                panels = (o?.instances ?? []).filter((i) => isPanel(i.appId) && i.name !== INSTANCE && ['running', 'starting'].includes(i.state)).map((i) => i.name);
            } catch { panels = []; }
            foundAt = Date.now(); finding = null;
            return panels;
        })();
        return finding;
    };
    // reports no running panel took (none found, or refused): kept here and sent when a panel runs, so a game played while
    // the panel was stopped still counts (as long as this app keeps running); the oldest go past 50
    const waiting = [];
    let flushing = false, timer = null;
    const post = async (name, data) => {
        const r = await fetch(`${BASE}/api/ezp/apps/${encodeURIComponent(name)}/events`, {
            method: 'POST', headers: { 'content-type': 'application/json' }, signal: within(3000),
            body: JSON.stringify({ client: `app:${INSTANCE}`.slice(0, 64), data }),
        }).catch(() => null);
        return !!r?.ok;
    };
    const flush = async () => {
        if (flushing || !waiting.length) return;
        flushing = true;
        try {
            const names = await find();
            if (names.length) while (waiting.length) {
                const data = waiting[0];
                let took = false;
                for (const name of names) if (await post(name, data)) took = true;
                if (!took) { foundAt = 0; break; }   // refused (the panel stopped): look for panels again next time
                waiting.shift();
            }
        } finally { flushing = false; }
        if (waiting.length && !timer) { timer = setTimeout(() => { timer = null; void flush(); }, 20_000); timer.unref?.(); }
    };
    // each kind keeps its own share of the waiting list, so a busy log never pushes out the games and uses
    const CAP = { game: 50, use: 50, log: 200 };
    const send = (data) => {
        if (!APP || isPanel(APP)) return;
        waiting.push({ type: 'stat', app: APP, inst: INSTANCE, at: Date.now(), ...data });
        const same = waiting.filter((w) => w.kind === data.kind);
        if (same.length > (CAP[data.kind] ?? 50)) waiting.splice(waiting.indexOf(same[0]), 1);
        void flush();
    };
    return {
        /** a game played: players [{ name, score? }] (people only), winner (a name, or ''), cpuWon, score (the game's own best number) */
        game(r) {
            if (!r || typeof r !== 'object') return;   // a game nobody played, or that was stopped
            const players = (Array.isArray(r.players) ? r.players : []).slice(0, 12)
                .map((p) => ({ name: clip(p?.name, 24), ...(Number.isFinite(p?.score) ? { score: Math.round(p.score) } : {}) }));
            send({ kind: 'game', players, winner: clip(r.winner, 40), cpuWon: !!r.cpuWon, ...(r.what ? { what: clip(r.what, 24) } : {}) });
        },
        /** visitors used an app n times (a message, a decoration, a photo…); what: which part of it, optional */
        use(n = 1, what = '') { if (n > 0) send({ kind: 'use', n: Math.min(1000, Math.round(n)), ...(what ? { what: clip(what, 24) } : {}) }); },
        /**
         * one request from a visitor, for the host panel's log: phone (the page's client id), via ('lan' or 'cloud'),
         * what (message, picture, effect, drawing), text (what they sent: the words, the picture's or effect's name),
         * place (where they asked for it), ok, result (shown, or why not, as the phone was told), drawing ({ w, h, px, pal })
         */
        log(e) {
            if (!e || typeof e !== 'object') return;
            const d = e.drawing && typeof e.drawing.px === 'string' && e.drawing.px.length <= 4096 ? { w: e.drawing.w | 0, h: e.drawing.h | 0, px: e.drawing.px, pal: (e.drawing.pal ?? []).slice(0, 16).map((c) => clip(c, 9)) } : null;
            send({ kind: 'log', phone: clip(e.phone, 64), via: e.via === 'cloud' ? 'cloud' : 'lan', what: clip(e.what, 24), text: clip(e.text, 120),
                place: clip(e.place, 40), ok: !!e.ok, result: clip(e.result, 160), ...(d ? { drawing: d } : {}) });
        },
    };
}
