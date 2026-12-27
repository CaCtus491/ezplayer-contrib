// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Makes the host panel's settings page: config/index.html = _src/panel.html with the app's title and icon (from
 * _src/config.json), its accent colour and theme of the night (from theme.mjs), the themes and the ids of the ShowPlay
 * apps the theme of the night switches (from _src/catalog.json), with the 📽️ projector screen: _src/projector.css,
 * _src/projector.js, and the app's qr.mjs (a copy of photo-wall's) and projview.mjs, each in a block of its own with its
 * "export " words removed. The build (build.mjs, which names this script in _src/config.json's afterBuild) writes a
 * field form into config/index.html first and gives this script the app folder; this replaces it and removes the
 * page/ folder the build makes (no visitors' page here). The built config/index.html is complete: nothing needs
 * building to use the app.
 *
 *   node ezplayer-apps/build.mjs host-panel                     the usual way
 *   node ezplayer-apps/host-panel/_src/make_panel.mjs [folder]  only this step, for this app or another copy of it
 *
 * _src/catalog.json: { "themes": [{ key, name, emoji, colour, cols, back, greeting }, ...] (the first is Christmas),
 *                      "prefixes": [the theme keys a theme-pack app's id starts with, "<key>-"],
 *                      "showplay": [the ids of every ShowPlay app that belongs to a theme, theme-pack versions included] }
 * Add a new ShowPlay app's id to "showplay" (and build) so the theme of the night switches it too; an app that is part
 * of no theme (host-panel, agenda, show-effects) stays out of it and is never touched.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SELF = path.join(HERE, '..');
const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function makePanel(appDir, src) {
    const catalog = JSON.parse(read(path.join(appDir, '_src', 'catalog.json')));
    const themes = catalog.themes ?? [], byKey = new Map(themes.map((t) => [t.key, t]));
    const { THEME } = await import(pathToFileURL(path.join(appDir, 'theme.mjs')).href + `?t=${Date.now()}`);
    const cfg = JSON.parse(read(path.join(appDir, '_src', 'config.json')));
    const key = byKey.has(THEME.key) ? THEME.key : 'christmas';
    const data = { theme: key, themes, prefixes: catalog.prefixes ?? [], showplay: catalog.showplay ?? [] };
    const accent = /^[0-9a-f]{6}$/i.test(THEME.colour ?? '') ? THEME.colour : byKey.get(key)?.colour ?? 'ffc83c';
    // a module put into the page in a block of its own: what it exports becomes NAME.x, nothing else leaks into the page
    const lib = (name, file, names) => `const ${name} = (() => {\n${read(path.join(SELF, file)).replace(/^export /gm, '')}\nreturn { ${names.join(', ')} };\n})();`;
    const libs = [lib('QR', 'qr.mjs', ['qrCode']), lib('PV', 'projview.mjs', ['viewOf', 'activity', 'cleanProjector'])].join('\n');
    const html = read(src)
        .replaceAll('@TITLE@', esc(cfg.title ?? 'Host panel'))
        .replaceAll('@ICON@', esc(cfg.icon ?? '🎛️'))
        .replaceAll('@ACCENT@', accent)
        .replace('/*@DATA@*/', () => `const DATA = ${JSON.stringify(data)};`)
        .replace('/*@LIBS@*/', () => libs)
        .replace('/*@PROJCSS@*/', () => read(path.join(SELF, '_src', 'projector.css')).trimEnd())
        .replace('/*@PROJJS@*/', () => read(path.join(SELF, '_src', 'projector.js')).trimEnd());
    fs.mkdirSync(path.join(appDir, 'config'), { recursive: true });
    fs.writeFileSync(path.join(appDir, 'config', 'index.html'), html);
    fs.rmSync(path.join(appDir, 'page'), { recursive: true, force: true });
}

const appDir = process.argv[2] ? path.resolve(process.argv[2]) : SELF;
await makePanel(appDir, path.join(SELF, '_src', 'panel.html'));
