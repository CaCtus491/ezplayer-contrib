# Building the ShowPlay apps

EZPlayer installs an app folder as it is, so every app folder holds all of its files, including the ones many apps
share and the built pages. Those copies are **made by the build** from one source each; never edit them in an app
folder. `build.mjs` is plain Node (20 or newer) with no dependencies.

## Layout

```
ezplayer-apps/
  build.mjs                 the build
  _shared/                  each shared file, once
    audio.mjs, lights.mjs, screen.mjs, stats.mjs, ...    a file with one version
    player/game.mjs, player/simple.mjs, ...              a file with several versions: <name>/<version>
    page/tricks.js, ...                                  _src page parts shared by a family of apps
    shell/page.html, shell/config.html                   the visitors' page and the settings page every app is built in
  <app>/
    _src/build.json         what the app takes from _shared (and whether its pages are built)
    _src/config.json        title, icon, settings fields of the settings page
    _src/page.css, page.html, page.js    the app's part of the visitors' page
    page/index.html, config/index.html   built
    player.mjs, screen.mjs, ...          copied from _shared (see build.json) or the app's own
```

`_src/build.json`:

```json
{
 "shared": [
  {"from": "player/game.mjs", "to": "player.mjs"},
  {"from": "screen.mjs", "to": "screen.mjs"}
 ]
}
```

`from` is under `_shared/`, `to` is in the app folder. `"pages": false` means the build does not make the app's
pages; they stay as committed (no app uses it now).
A file the app does not list is its own: when an app needs a change nobody else should get, give it its own copy and
take the line out of its `build.json`.

## The pages

- `page/index.html` = `_shared/shell/page.html` with the app's title and icon, `_src/page.css`, `_src/page.html` and
  `_src/page.js`. A line `//@include cards.mjs` in `page.js` puts that file of the app there, without its
  `import`/`export` words, so the phone runs the same code as the app.
- `config/index.html` = `_shared/shell/config.html` with the fields of `_src/config.json`. `afterBuild` in
  `config.json` names a script (relative to `ezplayer-apps`) that finishes an app's pages; it gets the app folder.
  host-panel's (`_src/make_panel.mjs`) makes its whole panel from `_src/panel.html` and `_src/catalog.json` (the
  themes and the ids of the apps the theme of the night switches: add a new app's id there).
- A page whose `//@include` file is not in the app folder is kept as committed (only its settings page is built).

## Changing a shared file

1. Edit the file in `_shared/` (never a copy in an app folder).
2. `node build.mjs` copies it into every app that takes it and rebuilds their pages.
3. Commit `_shared/` and the changed app folders together, and raise the `version` in `ezapp.json` of each app whose
   files changed, so players see the update.

`node build.mjs --list` shows which apps take each shared file.

## Commands

```
node build.mjs                  build every app
node build.mjs snake chess      build these apps
node build.mjs --check [apps]   build into a temporary copy and compare; exit 1 if anything differs
node build.mjs --list           which apps take each file of _shared
```

`--check` changes nothing. It fails when a copy was edited in an app folder instead of in `_shared/`, or when a
shared file or a `_src` file was changed without running the build. Run it before a pull request (or in CI).
