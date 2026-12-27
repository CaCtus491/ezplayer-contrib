// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

// Beat Catcher, as an EZPlayer app: the game is in game.mjs (the notes in notes.mjs, the show's music in ear.mjs), the
// talking to the player in player.mjs.
import { run } from './player.mjs';
import { Game, cleanSettings, minSize } from './game.mjs';
import { makeEar } from './ear.mjs';

const { default: lib, compat } = await import('./ezp.mjs');
// an EZPlayer from before the apps framework has no audio analysis: the notes follow a steady beat there
Game.compat = compat;
Game.ear = compat ? null : makeEar(lib.base);
lib.onStop(() => Game.ear?.stop());   // an open socket would keep the app running

run({ name: 'beat-catcher', Game, cleanSettings, minSize }).catch((e) => {
    console.error(e);
    process.exit(1);
});
