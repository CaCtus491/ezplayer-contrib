// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Beat Catcher's ear: the show's music as EZPlayer analyses it (EZPlayer 0.7.0-dev.6 and newer), and which song plays.
 *
 * `ws://<player>/api/ezp/audio/analysis` says { type: 'hello', serverNow } once, then one frame per block of the show's
 * audio: { type: 'analysis', playAt (the player's clock), level, peak, bands[8], onset }. The frames come a little before
 * their sound is heard. The app library's audio() hands out only the frame playing now (and drops the frames between
 * two calls, onsets with them), so the app listens itself: every frame is kept, with `at` on this computer's clock.
 *
 * `GET /api/fppd/status` (the FPP-compatible status) says which sequence plays: { current_sequence, status_name }.
 */

const KEEP_MS = 4000;
// Connected but no frames: EZPlayer 0.7.0-dev.6 can go quiet when its playback restarts (fixed after it), and starts
// afresh for a new listener. So the app hangs up and calls again: after 2 s, then less and less often (30 s at most,
// as there are no frames either while the show plays nothing). A frame puts the wait back to 2 s.
const DEAF_MS = 2000, DEAF_MAX_MS = 30000;

export function makeEar(base) {
    let ws = null, wanted = false, retry = 1000, offset = 0, timer = null;
    let watch = null, aliveAt = 0, deafMs = DEAF_MS;
    const ear = {
        state: 'off',            // off, connecting, active (the player said hello), unavailable (no WebSocket here)
        everActive: false,
        frames: [],              // the last few seconds of frames, oldest first: { at, level, peak, bands, onset }
        lastFrameAt: 0,          // when the last frame arrived (this clock)
        loudAt: 0,               // the time (at) of the last frame with some sound in it
        onFrame: null,           // (frame) for each frame as it arrives
        start() {
            if (wanted) return;
            wanted = true; retry = 1000; deafMs = DEAF_MS;
            watch = setInterval(checkDeaf, 250); watch.unref?.();
            connect();
        },
        stop() {
            wanted = false;
            clearTimeout(timer); timer = null;
            clearInterval(watch); watch = null;
            if (ws) { try { ws.close(); } catch { /* closing */ } }
            ws = null; ear.frames = []; ear.state = 'off';
        },
        /** frames are arriving and some of them have sound */
        hearing(now = Date.now()) { return ear.state === 'active' && now - ear.lastFrameAt < 1500 && now - ear.loudAt < 2500; },
        /** the frame playing at `now` (the latest one whose time has come), or null */
        frameAt(now = Date.now()) {
            const f = ear.frames;
            for (let i = f.length - 1; i >= 0; i--) if (f[i].at <= now) return now - f[i].at < 500 ? f[i] : null;
            return null;
        },
        /** which sequence the show plays now: { seq, playing } or null (no answer) */
        async song() {
            try {
                const r = await fetch(base + '/api/fppd/status', { signal: AbortSignal.timeout(1500) });
                if (!r.ok) return null;
                const j = await r.json();
                const seq = typeof j?.current_sequence === 'string' && j.current_sequence ? j.current_sequence : typeof j?.current_song === 'string' ? j.current_song : '';
                return { seq, playing: j?.status_name === 'playing' };
            } catch { return null; }
        },
    };
    function checkDeaf() {
        if (!ws || ws.readyState !== 1 || !aliveAt || Date.now() - aliveAt < deafMs) return;
        deafMs = Math.min(deafMs * 2, DEAF_MAX_MS);
        aliveAt = 0;
        try { ws.close(); } catch { /* closing */ }   // onclose calls again
    }
    function connect() {
        if (!wanted || ws) return;
        if (typeof WebSocket !== 'function') { ear.state = 'unavailable'; return; }
        ear.state = 'connecting';
        try { ws = new WebSocket(base.replace(/^http/, 'ws') + '/api/ezp/audio/analysis'); } catch { ws = null; ear.state = 'unavailable'; return; }
        const me = ws;
        ws.onmessage = (ev) => {
            if (ws !== me) return;
            let m;
            try { m = JSON.parse(typeof ev.data === 'string' ? ev.data : String(ev.data)); } catch { return; }
            if (m?.type === 'hello' && Number.isFinite(m.serverNow)) {
                offset = m.serverNow - Date.now(); ear.state = 'active'; ear.everActive = true; retry = 1000; aliveAt = Date.now();
            } else if (m?.type === 'analysis' && Number.isFinite(m.playAt) && Array.isArray(m.bands)) {
                const f = { at: m.playAt - offset, level: Number(m.level) || 0, peak: Number(m.peak) || 0, bands: m.bands.slice(0, 8).map((x) => Math.max(0, Math.min(1, Number(x) || 0))), onset: m.onset === true };
                const now = Date.now();
                ear.lastFrameAt = now; aliveAt = now; deafMs = DEAF_MS;
                if (ear.state !== 'active') { ear.state = 'active'; ear.everActive = true; }
                if (f.level >= 0.01) ear.loudAt = Math.max(ear.loudAt, Math.min(f.at, now));
                ear.frames.push(f);
                while (ear.frames.length && now - ear.frames[0].at > KEEP_MS) ear.frames.shift();
                if (ear.frames.length > 400) ear.frames.splice(0, ear.frames.length - 400);
                try { ear.onFrame?.(f); } catch (e) { console.log(`ear: ${e.message}`); }
            }
        };
        ws.onclose = () => {
            if (ws !== me) return;
            ws = null; ear.frames = [];
            if (!wanted) return;
            ear.state = 'connecting';
            timer = setTimeout(connect, retry);
            timer.unref?.();
            retry = Math.min(retry * 2, 15000);
        };
        ws.onerror = () => { try { me.close(); } catch { /* closing */ } };
    }
    return ear;
}
