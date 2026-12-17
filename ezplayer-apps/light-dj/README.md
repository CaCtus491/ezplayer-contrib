# 🎧 Light DJ

*Made by Gregório Ribeiro (coristina).*

One visitor at a time "turns on the decks" and plays the show's real models like a DJ from their phone, while the
music plays. A turn is short (45 seconds); the others wait in a line on their phones, which show the line and a
countdown to their turn. At the end of a turn the lights give a short applause (confetti in the palette) and the next
DJ starts. While nobody plays, the models play the show.

## The deck

The phone becomes a DJ deck:

| Pad | What it does |
|---|---|
| ⚡ Strobe | flashes on the beat (never more than the safety allows) over a low glow |
| ➡️ Sweep | a band of colour runs left to right across all the models, once a bar |
| 🎨 Wash | the whole rig in the colour, drifting slowly through the palette |
| ✨ Sparkle | twinkles all over, more with more intensity |
| 🏃 Chase | segments step along each model on the beat |
| 💓 Pulse | everything hits on each beat and fades |
| 🌈 Rainbow | a rainbow rolling across the house with the tempo |
| 💥 Drop | a blackout with a rising glow, then a big flash on the next half bar |

- a **colour row**: the 6 colours of the settings, or 🎨 all of them mixed;
- the **intensity** slider: brighter or softer; below a third the effects go at half speed, above three quarters at
  double speed;
- a **sweep strip**: a finger slid along it moves a band of colour across the models;
- **🥁 Tap tempo**: 4 taps (up to 8) on the beat set the tempo for the turn;
- **📱 Moves** (when the settings allow it and the phone has a motion sensor): shake = a drop (a big flash on
  everything), tilt left / right = the sweep, tilt forward / back = the intensity. On an iPhone the visitor allows
  Motion once; phones only give the sensor to a page opened in https (the show's cloud link);
- **🧍 Body** (when the body sensor answers): moving left / right in front of the lights sweeps the colour, a quick
  step towards the lights is a drop.

Everything follows the beat: a flash lands on the next quarter beat, a drop on the next half bar. EZPlayer does not
tell apps the tempo or the position of the song playing (the apps read only the overlays, audio, matrix and app
APIs), so the beat is the **BPM setting** (120), which the DJ can change with tap tempo.

The models are lit together, left to right as in the layout (EZPlayer's overlay targets with `across`): a sweep
crosses the whole house. A matrix (optional) shows a spectrum of what the DJ does: one bar a column, in the colours
and moves of the pad, with falling peaks, the sweep as a tall band, flashes and the drop's blackout.

## Safety

- **Never more than 3 flashes a second** (the setting can make it 2 or 1), counted over every DJ, whatever is pressed,
  shaken or stepped: a flash that would come too soon is left out.
- **Strobes off**: every flash becomes a soft swell (at least 0.7 s apart) and the Strobe pad only pulses gently.
- The host can stop a DJ: the settings page has **⏭ Next DJ** (the turn ends at once, the next in line starts) and
  **⏹ Stop the DJ and clear the line** (the models go back to the show).

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at
this folder (the one holding `ezapp.json`). The player creates an instance and gives it a token. Open the instance's
settings page (the gear on the Apps tile) on the home network, so the models can be listed, pick the models, and Save.
Settings are saved to the instance's private `settings` document and re-read every few seconds.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## Settings

- **Models to play**: lines of `icon name | models or groups`, as in the props app; tap the show's models and groups
  under the box. Up to 128 models. **A matrix** (optional) for the spectrum; **how the matrix is seen**.
- **Seconds of a turn** (20 to 90, 45), **most in line** (20), **seconds of applause** (4). A phone whose page is
  closed (or locked) leaves the line, or passes its turn on, within about 20 s: the player tells the app.
- **Pads on the phone** (all 8), the **6 colours** (Christmas: red, green, white, gold, ice blue, purple), **beats a
  minute** (120), **tap tempo** on or off.
- **Safety**: flashes and strobes on or off, **most flashes a second** (1 to 3).
- **Ways to play**: 📱 shake, 📱 tilt, 🧍 the body sensor (each on or off; the pads always work), and the body
  sensor's address and play area.
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## How it is built

Plain Node (22+), no dependencies.
- `game.mjs`: the game: the turns and the line, the deck, the beat, the effects of every pixel, the safety, the
  matrix's spectrum (`render`), the host's buttons (`onLive`); no player API;
- `turns.mjs`: the line and the turn on the decks (the same in every app where phones take turns);
- `app.mjs`: the game on the show's models: where each pixel is (`models.mjs`, as the props app), and the frames;
- `multi.mjs`: the part that talks to the player, the same as in the props apps: settings, the phones' events, one
  exclusive overlay lease per model while a turn is on (closed when the decks are free), the status, and the private
  `host` document the settings page's buttons write;
- `sensor.mjs`: the body sensor (as in Statues); `theme.mjs`: the theme (see its header for the keys: the name, the
  pads' labels and emojis, the default palette, the words);
- `page/` is the phones' page and `config/` the settings page (`_src/host_buttons.mjs` adds the host's buttons after
  each build).

## Events

The page sends `dj` with `a`: `join` (`name`), `leave`, `here` (every 4 s while it plays or waits), and for the DJ
`pad` (`k`), `col` (`c`: -1 all, 0-5), `int` (`v` 0-1), `sweep` (`x` 0-1), `tilt` (`x`, `y`), `shake`, `bpm`
(`bpm`, at the last tap), `way` (`pads` or `body`).

## Left out

The body sensor (a radar) sees where people stand, not their arms: "arms up" cannot be seen, so a quick step towards
the lights is the drop.

## Changes

- **Version 1:** the first version: a DJ turn on the show's models with 8 pads, colours, intensity, a sweep strip, tap
  tempo, shake and tilt, the body sensor, a spectrum on an optional matrix, the strobe safety and the host's buttons.
- **Version 2:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame
  rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the
  settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are
  ignored); the **away seconds** setting is gone: a DJ or a phone in line whose page is closed (or locked) leaves within
  about 20 s, the player tells the app (`turns.mjs`, the same in every app where phones take turns); the show's groups
  come from the player (`/api/ezp/overlays/targets?groups=1`) instead of the xLights layout file; the matrix and the
  model fields of the settings page use the player's model picker.
- **Version 3:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
