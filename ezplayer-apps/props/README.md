# Props of the show

*Made by Gregório Ribeiro (coristina).*

Visitors light up real models of the show, such as a pair of wings, the bats or a row of arches, from their phone.
They pick a prop, one of 12 effects, a palette or their own colours, and a speed; a preview on the phone plays the
effect on a pair of wings. The effect plays on top of the sequence, and when it ends the models go back to the show.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at
this folder (the one holding `ezapp.json`). The player creates an instance and gives it a token. Open the instance's
settings page (the gear on the Apps tile) on the home network, so the models can be listed, and Save. Settings are
saved to the instance's private `settings` document and re-read every few seconds.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## How it is built

A port of the feature in ShowPlay to the EZPlayer app runtime. Plain Node (22+), no dependencies.
- `app.mjs`: the feature itself;
- `models.mjs`: props from the settings lines, where each pixel of a model is (EZPlayer's overlay targets with
  `detail=nodes`), the 12 prop effects and 11 palettes of ShowPlay, and the show's groups (from the
  player: `/api/ezp/overlays/targets?groups=1`);
- `multi.mjs`: the part that talks to the player, the same in every ShowPlay app that lights props: settings, the
  phones' events, one overlay lease per model while it is lit (closed as soon as it is free, so the model goes back
  to the sequence), and the app's status, with `notices` for the phone a refusal is meant for;
- `main.mjs` starts the two together; `page/` is the phones' page and `config/` the settings page.

Props are written one a line, `icon name | models or groups, separated by commas | across`. The settings page lists
the show's models and groups (👥) under the box; tapping one adds it where the cursor is. A group adds all its models.
Pixel models get a `nodes` lease, matrices and trees a `grid` lease.

## Configure

- **Props** (up to 12, 64 models each). Without `across` each model does the same, which suits a pair of wings; with
  it, one effect runs over all the models together, which suits a row of arches. A model whose name ends in Left / Right
  (or L / R) is a wing: the effects start from its body and the pair mirrors.
- **Effects** and **palettes** offered, and **my colours** (1 to 3 of 9 colours).
- **Seconds of each request** (20), **each phone waits** (20 s).
- **A request for a busy prop waits its turn** (off: it replaces the one showing) and **most waiting for one prop** (5).
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

| Effect | What it does |
|---|---|
| Flap | bands move out from the body while the whole wing beats |
| Colour wave | the palette flows out from the body |
| Rising | the palette climbs from bottom to top |
| Spin | the palette turns around the middle, mirrored on a pair |
| Breathe | the whole prop brightens and dims |
| Sparkle / Confetti | random pixels flash / pop in palette colours |
| Fire | flames rise from the bottom |
| Ripples | rings spread from the middle |
| Chase / Comet | segments / a head with a tail run along the wiring |
| Colours | the palette spread over the prop, drifting slowly |

## Events

The page sends `prop` (`i`: the prop, `fx`, `pal`: a palette or `mine`, `mine`: up to 3 colour numbers, `speed`: 0 slow,
1 normal, 2 fast).

## Left out of the original

Approval of requests by the crew (ShowPlay's control page). DMX lights cannot be props (as in ShowPlay).

## Changes

- **Version 6:** 📊 statistics: each use by a visitor is reported to the host panel, which keeps them night by night (the most used apps of the night).

- **Version 5:** bug fixes: no request to EZPlayer can freeze the props any more (each has a time limit, and the lease is opened again when frames are refused), and an error in one frame starts the game again instead of stopping the app; no crash when a missing model is back in the show. The overlay leases stay exclusive (PR #21).

- **Version 4:** the overlay leases are **exclusive** again, with the app token, as PR #21 made them (a later upload had undone it: "Could not light …: overlay: mode must be 'exclusive' or 'layer'"). A model another app is using is refused with that app's name.

- **Version 2:** a group made of submodels lights only those submodels (before, it lit the whole models they belong to).

- **Version 3:** on the settings page, tapping a group or model on an empty line makes a whole prop line, with an icon and a name guessed from it, which you can change; tapping more adds them to that prop, and **➕ New prop** starts the next one. A new instance starts with no props (the example Wings and Arches are gone).
- **Version 7:** a custom model drawn as a grid (a garage door, a panel) can now be picked as the matrix: it counts when its pixels fill at least half of its render buffer, and its frames go through that buffer so the picture follows the layout (the idea of PR #41).
- **Version 8:** 🔍 from a deep test of every app: a prop or group named like a built-in (constructor, toString) no longer breaks the setup, and a very big model no longer overflows.
- **Version 9:** a game or use while the host panel is stopped is no longer lost: the app keeps up to 50 reports and sends them as soon as a host panel runs (as long as this app keeps running).
- **Version 10:** simpler settings: the settings page shows the few that matter first (the rest under ⚙️ More settings), the "🎉 When someone wins or loses" block folds away and shows each detail only when it applies, and the settings that only narrowed what visitors already choose on the phone are gone (the phone offers everything; a value saved before is ignored); the frames per second are the app's own.
- **Version 11:** 🔍 from a deep test of every app: the settings page shows a saved value of the wrong type as the default, and saving keeps a 0 where the minimum is below 0.
- **Version 12:** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 13:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone.
- **Version 14:** The shared player and phone page are ready for the "here" heartbeat of the games that wait for players (nothing changes in how this app works).
- **Version 15:** 📸 photo mode: visitors light a prop for a photo with a still look that photographs well (angel glow, butterfly, rainbow, sunset, ice, gold or one of six flat colours, no blinking that a phone camera shows as stripes); the prop counts 3, 2, 1 with soft swells, then stays still for a few seconds (settings: on or off, the seconds, the brightness for photos, the count), and the phone shows the count.
- **Version 16:** a photo stays perfectly still when the app reads the show's models again (it did drift slowly), the phone says "Get ready" during the 3-2-1, a big matrix is again shrunk to the pixel limit (the limit had stopped working), and the empty "Choices for visitors" heading is gone from the settings.
- **Version 17:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 18:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); the show's groups come from the player (`/api/ezp/overlays/targets?groups=1`) instead of the xLights layout file; the matrix and the model fields of the settings page use the player's model picker.
- **Version 19:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
