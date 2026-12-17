// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * The build of the ShowPlay apps (plain Node 20+, no dependencies). See BUILDING.md.
 *
 *   node build.mjs                  build every app
 *   node build.mjs snake chess      build these apps
 *   node build.mjs --check [apps]   build into a temporary copy and fail if any app's files differ from what is committed
 *   node build.mjs --list           which apps use each file of _shared
 *
 * For each app folder (one with _src/):
 *   1. the files it takes from _shared are copied in, as its _src/build.json says:
 *        { "shared": [ {"from": "player/game.mjs", "to": "player.mjs"}, ... ],   from: under _shared/, to: in the app
 *          "pages": false }                                                      optional: the pages are not built here
 *   2. page/index.html   = _shared/shell/page.html + _src/page.css, _src/page.html and _src/page.js
 *      config/index.html = _shared/shell/config.html + the settings fields of _src/config.json
 * The built files stay committed in each app folder, because EZPlayer installs an app folder as it is.
 *
 * _src/config.json: { title, icon, min: [w, h], target: 'required' | 'optional' | 'none', targetLabel, intro, fields,
 *                     basic: [field ids shown at first; the rest under "More settings"],
 *                     anyModel: n (optional: besides the matrices, any model with at least n pixels can be the target),
 *                     afterBuild: 'raffle/_src/host.mjs' (optional: a script, relative to this folder, run with the app
 *                     folder after the pages are built, for settings pages that need more than the shared fields) }
 * The target and every "models" field with "single" use the player's model picker (_picker.js; a single field may add
 * "submodels": true); the other "models" fields (prop lines) list the show's models and groups as buttons.
 * A line "//@include file.mjs" in page.js is replaced by that file of the app with its "export " words and imports removed.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

export const ROOT = path.dirname(fileURLToPath(import.meta.url));
const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// JSON written like the other settings pages: ", " and ": " between the parts
const fmt = (v) => (Array.isArray(v) ? '[' + v.map(fmt).join(', ') + ']'
    : v && typeof v === 'object' ? '{' + Object.entries(v).map(([k, x]) => JSON.stringify(k) + ': ' + fmt(x)).join(', ') + '}' : JSON.stringify(v));
const fill = (s, marks) => Object.entries(marks).reduce((t, [k, v]) => t.split(`@@${k}@@`).join(v), s);
// never copied, compared or read by the build: the user's own settings files, and folders that are not the app's
const skipped = (name) => name.startsWith('showplay_config') || name === 'node_modules' || name === '.git';

/** the app folders under root: every folder with _src/ whose name does not start with "_" or "." */
export function appDirs(root = ROOT) {
    return fs.readdirSync(root, { withFileTypes: true })
        .filter((e) => e.isDirectory() && !e.name.startsWith('_') && !e.name.startsWith('.') && fs.existsSync(path.join(root, e.name, '_src')))
        .map((e) => e.name).sort();
}

/** an app's _src/build.json, or the empty one */
export function buildInfo(dir) {
    const f = path.join(dir, '_src', 'build.json');
    const info = fs.existsSync(f) ? JSON.parse(read(f)) : {};
    return { shared: info.shared ?? [], pages: info.pages !== false };
}

/** step 1: copies the files the app takes from _shared (byte for byte, line endings kept) */
export function copyShared(dir, root = ROOT) {
    for (const { from, to } of buildInfo(dir).shared) {
        const src = path.join(root, '_shared', from), dst = path.join(dir, to);
        if (!fs.existsSync(src)) throw new Error(`${path.basename(dir)}: _shared/${from} does not exist`);
        if (path.relative(dir, dst).startsWith('..')) throw new Error(`${path.basename(dir)}: ${to} is outside the app`);
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.copyFileSync(src, dst);
    }
}

function includes(js, dir) {
    return js.replace(/^[ \t]*\/\/@include(?:-app)? ([\w.-]+)\s*$/gm, (_, f) => read(path.join(dir, f)).replace(/^export \{[^}]*\};?[ \t]*$/gm, '').replace(/^export /gm, '').replace(/^import .*$/gm, ''));
}

/** step 2: the visitors' page and the settings page from _src (skipped when build.json says "pages": false, unless force) */
export function buildPages(dir, { root = ROOT, force = false, quiet = false } = {}) {
    const src = (f) => path.join(dir, '_src', f);
    if (!fs.existsSync(src('config.json'))) return;
    if (!force && !buildInfo(dir).pages) return;
    const cfg = JSON.parse(read(src('config.json')));
    const title = cfg.title, icon = cfg.icon ?? '';

    // a page whose included file is not here (pong, catch-the-presents, space-invaders: control.js) keeps its built page;
    // only the settings page is made again
    const missing = [...read(src('page.js')).matchAll(/^[ \t]*\/\/@include(?:-app)? ([\w.-]+)\s*$/gm)].map((m) => m[1]).filter((f) => !fs.existsSync(path.join(dir, f)));
    if (missing.length && fs.existsSync(path.join(dir, 'page/index.html'))) {
        if (!quiet) console.warn(`${path.basename(dir)}: ${missing.join(', ')} not here, the visitors' page is kept as built`);
    } else {
        const page = fill(read(path.join(root, '_shared/shell/page.html')), {
            TITLE: esc(title), ICON: esc(icon),
            PAGE_CSS: fs.existsSync(src('page.css')) ? read(src('page.css')).trim() : '',
            PAGE_HTML: read(src('page.html')).trim(),
            PAGE_JS: includes(read(src('page.js')).trimEnd(), dir),
        });
        fs.mkdirSync(path.join(dir, 'page'), { recursive: true });
        fs.writeFileSync(path.join(dir, 'page/index.html'), page);
    }

    const min = cfg.min ?? [4, 4], target = cfg.target ?? 'required';
    const c = fill(read(path.join(root, '_shared/shell/config.html')), {
        TITLE: esc(title), ICON: esc(icon), INTRO: esc(cfg.intro ?? ''), TARGET_LABEL: esc(cfg.targetLabel ?? 'The matrix'),
    })
        .replace(/const MIN = \{[^}]*\};/, () => `const MIN = { w: ${min[0]}, h: ${min[1]} };`)
        .replace(/^(\s*const FIELDS = ).*;$/m, (_, a) => a + fmt(cfg.fields ?? []) + ';')
        .replace(/const TARGET = "[a-z]+";/, () => `const TARGET = "${target}";`)
        .replace(/const ANY_NODES = \d+;/, () => `const ANY_NODES = ${Math.max(0, Math.round(Number(cfg.anyModel) || 0))};`)
        .replace(/const BASIC =[^;]*;/, () => `const BASIC = ${Array.isArray(cfg.basic) ? fmt(cfg.basic) : 'null'};`);   // the settings shown at first; the rest under ⚙️ More settings
    fs.mkdirSync(path.join(dir, 'config'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'config/index.html'), c);
    // an app whose settings page needs more than the shared fields (buttons for the host, a whole panel) names a script,
    // relative to this folder, that finishes the built pages; it gets the app folder
    if (cfg.afterBuild) execFileSync(process.execPath, [path.join(root, cfg.afterBuild), dir], { stdio: quiet ? 'pipe' : 'inherit' });
}

/** both steps for one app folder */
export function buildApp(dir, opts = {}) {
    copyShared(dir, opts.root ?? ROOT);
    buildPages(dir, opts);
}

// ---- --check: the build made in a temporary copy, compared with the files as they are
function files(dir, rel = '', out = []) {
    for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
        if (skipped(e.name)) continue;
        const r = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory()) files(dir, r, out); else out.push(r);
    }
    return out;
}

function check(apps) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ezp-build-check-'));
    const copy = path.join(tmp, 'ezplayer-apps');
    const filter = (f) => !skipped(path.basename(f));
    const bad = [];
    try {
        fs.cpSync(path.join(ROOT, '_shared'), path.join(copy, '_shared'), { recursive: true, filter });
        for (const a of apps) fs.cpSync(path.join(ROOT, a), path.join(copy, a), { recursive: true, filter });
        for (const a of apps) {
            try { buildApp(path.join(copy, a), { root: copy, quiet: true }); } catch (e) { bad.push(`${a}: the build failed: ${e.message}`); continue; }
            const was = files(path.join(ROOT, a)), now = files(path.join(copy, a));
            for (const f of now) {
                if (!was.includes(f)) bad.push(`${a}/${f}: made by the build, not committed`);
                else if (!fs.readFileSync(path.join(ROOT, a, f)).equals(fs.readFileSync(path.join(copy, a, f)))) bad.push(`${a}/${f}: differs from the build`);
            }
            for (const f of was) if (!now.includes(f)) bad.push(`${a}/${f}: removed by the build`);
        }
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
    return bad;
}

/** _shared file -> the apps that take it */
export function usage(root = ROOT) {
    const use = new Map(files(path.join(root, '_shared')).filter((f) => !f.startsWith('shell/')).map((f) => [f, []]));
    for (const a of appDirs(root)) for (const { from } of buildInfo(path.join(root, a)).shared) {
        if (!use.has(from)) use.set(from, []);
        use.get(from).push(a);
    }
    return use;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const args = process.argv.slice(2), flags = args.filter((a) => a.startsWith('--')), names = args.filter((a) => !a.startsWith('--'));
    const known = appDirs();
    for (const n of names) if (!known.includes(n)) { console.error(`no app folder with _src/: ${n}`); process.exit(2); }
    const apps = names.length ? names : known;
    if (flags.includes('--list')) {
        for (const [f, users] of usage()) console.log(`${f}  (${users.length}) ${users.join(' ') || '-- not used by any app'}`);
    } else if (flags.includes('--check')) {
        const bad = check(apps);
        const unused = [...usage()].filter(([, u]) => !u.length).map(([f]) => f);
        for (const f of unused) console.warn(`warning: _shared/${f} is not used by any app`);
        if (bad.length) {
            for (const b of bad) console.error(b);
            console.error(`\n${bad.length} file(s) differ from the build: run "node build.mjs" and commit the result`);
            process.exit(1);
        }
        console.log(`ok: ${apps.length} apps are as the build makes them`);
    } else if (flags.length) {
        console.error(`unknown option ${flags.join(' ')}`); process.exit(2);
    } else {
        for (const a of apps) buildApp(path.join(ROOT, a));
        console.log(`built ${apps.length} apps`);
    }
}
