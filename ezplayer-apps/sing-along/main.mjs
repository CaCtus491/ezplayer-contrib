// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

// Sing-Along Lyrics, as an EZPlayer app: the app is in app.mjs, the talking to the player in runner.mjs.
import { run } from './runner.mjs';
import { App, cleanSettings, minSize } from './app.mjs';

run({ name: 'sing-along', App, cleanSettings, minSize }).catch((e) => {
    console.error(e);
    process.exit(1);
});
