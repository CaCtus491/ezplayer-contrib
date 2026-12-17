// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

// Show effects, as an EZPlayer app: the rules and the machines are in effects.mjs, how a machine is reached in
// machine.mjs. This part reads the settings, takes the show inputs, the owner's Test button and publishes the status.
import { Effects, cleanSettings } from './effects.mjs';
import { openInputKey, keyedInput } from './inputs.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// no request to the player may hang the app
const within = (p, ms, late) => Promise.race([p, new Promise((r) => setTimeout(r, ms, late).unref())]);

async function main() {
    const { default: lib, compat } = await import('./ezp.mjs');   // the player's app library (on an older player, the bundled copy)
    // a player without show inputs (404): the other apps send them as events with the key only they can read (inputs.mjs)
    const inputKey = compat ? openInputKey(lib.dataDir) : '';
    const fx = new Effects();
    const settings = lib.settings(cleanSettings);
    settings.onChange((s) => { fx.s = s; });
    await within(settings.start(), 5000);
    fx.s = settings.value;
    fx.log(`started; inputs: win, lose, record, end, snow, trigger (${compat ? 'this player has no show inputs: the games send them straight here' : 'map them on the Apps card'})`);

    lib.events((ev) => { fx.handle(keyedInput(ev, inputKey)); });

    // the owner's Test button writes the private document "test" { m, n }; a new n runs machine m for a moment
    let testN = null;
    const readTest = async () => {
        const t = await within(lib.docs.get('private', 'test').catch(() => null), 3000, null);
        if (!t || typeof t !== 'object') { testN ??= 0; return; }
        if (testN === null) { testN = t.n; return; }   // a press from before this start is not run again
        if (t.n !== testN) { testN = t.n; if (Number.isInteger(t.m)) fx.test(t.m); }
    };

    let quit = false;
    lib.onStop(() => { quit = true; });
    let lastTest = 0;
    while (!quit) {
        const now = Date.now();
        try {
            fx.step(now);
            if (now - lastTest >= 1000) { lastTest = now; await readTest(); }
            await within(lib.publishStatus(fx.status(now), { heartbeatMs: 2000, minIntervalMs: 250 }), 3000);
        } catch (e) { console.log(`error: ${e?.stack ?? e}`); }
        await sleep(250);
    }
    await within(fx.stop(), 3500);   // a machine never stays on when the app stops
    await within(lib.publishStatus({ phase: 'idle', players: [], machines: [], message: 'App stopped' }, { minIntervalMs: 0 }), 1000);
    process.exit(0);
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});
