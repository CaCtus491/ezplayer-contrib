// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

// Present Stack, as an EZPlayer app: the rules are in rules.mjs, the game and its lights in game.mjs, the talking to the
// player in player.mjs. The game gets the player's app library too, for the second matrix of a versus game.
import { run } from './player.mjs';
import { Game, cleanSettings, minSize } from './game.mjs';

const { default: lib } = await import('./ezp.mjs');
Game.lib = lib;
lib.onStop(() => { for (const l of Game.seconds) { try { void Promise.resolve(l.close()).catch(() => {}); } catch { /* gone */ } } Game.seconds.clear(); });

run({ name: 'present-stack', Game, cleanSettings, minSize }).catch((e) => {
    console.error(e);
    process.exit(1);
});
