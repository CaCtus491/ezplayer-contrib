// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * The EZPlayer app library for a ShowPlay app: the player's own (EZP_APP_LIB, the file the player writes) when the player
 * gives one, as before. An EZPlayer from before the apps framework (0.7.0-dev.2 to dev.5) gives none; then the copy in
 * ezp-fallback.mjs is used, made for what those players offer (compatibility mode).
 *
 *   const { default: lib, compat } = await import('./ezp.mjs');   // compat: true when the bundled copy is in use
 */

import { pathToFileURL } from 'node:url';

let lib = null;
if (process.env.EZP_APP_LIB) {
    try {
        lib = await import(pathToFileURL(process.env.EZP_APP_LIB).href);
    } catch (e) {
        console.error(`the player's app library (EZP_APP_LIB) did not load: ${e.message}; using the bundled copy`);
    }
}
/** true on an EZPlayer from before the apps framework (the bundled copy of the library is in use) */
export const compat = !lib;
if (!lib) {
    lib = await import('./ezp-fallback.mjs');
    console.log('compatibility mode: this EZPlayer has no app library of its own, so the bundled copy is used');
}
export default lib;
