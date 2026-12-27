# Play the lights

*Made by Gregório Ribeiro (coristina).*

Every model of the chosen props becomes a key on the phone, like a keyboard. One visitor plays at a time, for a turn of
30 seconds; the others wait in line. A tapped key flashes its model, a held key keeps it lit, several fingers play
several keys, and a finger slid across the keys plays them in turn. Let go and the model fades back to the show.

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
- `turns.mjs`: the player and the line (the same in every app where phones take turns);
- `main.mjs` starts the two together; `page/` is the phones' page and `config/` the settings page.

Props are written one a line, `icon name | models or groups, separated by commas | across`. The settings page lists
the show's models and groups (👥) under the box; tapping one adds it where the cursor is. A group adds all its models.
Pixel models get a `nodes` lease, matrices and trees a `grid` lease.

## Configure

- **Props to play**: each model is one key (up to 48). Make a prop from a group (all the snowflakes) and each snowflake
  is its own key. **Order of the keys**: left to right as in the layout, or as listed.
- **How a key lights its model**: plain colours or one of the moving effects; **rainbow keyboard** (each key its own
  colour; the visitor can also pick one colour for all).
- **Seconds of a turn** (30), **the turn passes on** after 10 s without a tap, **most in line** (20). A phone whose page
  is closed leaves the line, or passes its turn on, within about 20 s (the player tells the app).
- **A tap lights for** (0.5 s), **attack** and **release** (fade in / out).
- On a computer, the keys 1–0, Q–P, A–L and Z–M play the first 36 keys.

## Events

The page sends `play` with `a`: `join`, `leave`, `down` / `up` (`k`: the keys, `c`: the colour, optional) or `tap`.

## Left out of the original

Nothing. (In ShowPlay a key was only a tap, because of the relay's delay; here a key can be held.)

## Changes

- **Version 6:** 📊 statistics: each use by a visitor is reported to the host panel, which keeps them night by night (the most used apps of the night).

- **Version 5:** bug fixes: no request to EZPlayer can freeze the lights any more (each has a time limit, and the lease is opened again when frames are refused), and an error in one frame starts the game again instead of stopping the app; a phone that locks with a finger on a key does not hold it for long, and the next player starts with no keys held. The overlay leases stay exclusive (PR #21).

- **Version 4:** the overlay leases are **exclusive** again, with the app token, as PR #21 made them (a later upload had undone it: "Could not light …: overlay: mode must be 'exclusive' or 'layer'"). A model another app is using is refused with that app's name.

- **Version 2:** a group made of submodels lights only those submodels (before, it lit the whole models they belong to).

- **Version 3:** on the settings page, tapping a group or model on an empty line makes a whole prop line, with an icon and a name guessed from it (🌈 for arches, 🍭 for canes, 🎄 for trees…), which you can change; tapping more adds them to that prop, and **➕ New prop** starts the next one. A new instance starts with no props (the example Wings and Arches are gone, so there is no "not in the show" problem).
- **Version 7:** a custom model drawn as a grid (a garage door, a panel) can now be picked as the matrix: it counts when its pixels fill at least half of its render buffer, and its frames go through that buffer so the picture follows the layout (the idea of PR #41).
- **Version 8:** 🔍 from a deep test of every app: a prop or group named like a built-in (constructor, toString) no longer breaks the setup, and a very big model no longer overflows; a hand-edited setting with a built-in name (toString, constructor) is ignored instead of breaking the game.
- **Version 9:** a game or use while the host panel is stopped is no longer lost: the app keeps up to 50 reports and sends them as soon as a host panel runs (as long as this app keeps running).
- **Version 10:** simpler settings: the settings page shows the few that matter first (the rest under ⚙️ More settings), the "🎉 When someone wins or loses" block folds away and shows each detail only when it applies, and the settings that only narrowed what visitors already choose on the phone are gone (the phone offers everything; a value saved before is ignored); the frames per second are the app's own.
- **Version 11:** 🔍 from a deep test of every app: the settings page shows a saved value of the wrong type as the default, and saving keeps a 0 where the minimum is below 0.
- **Version 12:** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 13:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone.
- **Version 14:** The shared player and phone page are ready for the "here" heartbeat of the games that wait for players (nothing changes in how this app works).
- **Version 15:** A model with a very big grid (a matrix or a custom model over 40,000 pixels) is shrunk to the pixel limit again: the limit had stopped working with the projector update, so such a model was drawn at full size, slowly.
- **Version 16:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 17:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); a phone whose page is closed leaves the line, or passes its turn on, within about 20 s, the player tells the app (`turns.mjs`, the same in every app where phones take turns); the show's groups come from the player (`/api/ezp/overlays/targets?groups=1`) instead of the xLights layout file; the matrix and the model fields of the settings page use the player's model picker.
- **Version 18:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
