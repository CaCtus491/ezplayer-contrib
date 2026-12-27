// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

// Draw & Guess, as an EZPlayer app: the game is in game.mjs, the drawing in ink.mjs, the words and the guesses in
// words.mjs, what only one phone may read in seal.mjs, the talking to the player in player.mjs. The host's buttons on the
// settings page (skip, clear, remove a player, stop) come through the instance's private "host" document, read here.
import { run } from './player.mjs';
import { Game, cleanSettings, minSize } from './game.mjs';

const { default: lib } = await import('./ezp.mjs');
let asking = false;
setInterval(async () => {
    const g = Game.current;
    if (asking || !g || g.phase === 'idle') return;
    asking = true;
    try { g.hostOps(await lib.docs.get('private', 'host'), Date.now()); } catch { /* asked again in a second */ }
    asking = false;
}, 1000).unref();

run({ name: 'draw-and-guess', Game, cleanSettings, minSize }).catch((e) => {
    console.error(e);
    process.exit(1);
});
