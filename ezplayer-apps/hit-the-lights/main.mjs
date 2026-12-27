// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

// Hit the Lights, as an EZPlayer app: the game is in game.mjs, the talking to the player (props and matrix) in props-player.mjs.
import { run } from './props-player.mjs';
import { Game, cleanSettings, minSize, parseProps } from './game.mjs';

run({ name: 'hit-the-lights', Game, cleanSettings, minSize, parseProps }).catch((e) => {
    console.error(e);
    process.exit(1);
});
