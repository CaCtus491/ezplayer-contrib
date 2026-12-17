# Sing

*Made by Gregório Ribeiro (coristina).*

Visitors record a song on their phone (up to 10 seconds), pick who sings it and send it. The recording plays on the
show's speakers through EZPlayer while the chosen one "sings" it:

| Who | How it sings |
|---|---|
| A **singing model** (a model with a face in xLights: pumpkins, trees, skulls, bulbs…) | it moves its mouth with the voice, with its outline and eyes on, and blinks now and then |
| A **prop** | it glows with the voice, brighter when it is louder, its colour turning slowly |
| A **matrix** | it shows a drawn face whose mouth opens with the voice |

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
  `detail=nodes`), the 12 prop effects and 11 palettes of ShowPlay, and the show's groups (read from
  `xlights_rgbeffects.xml` in the show folder);
- `multi.mjs`: the part that talks to the player, the same in every ShowPlay app that lights props: settings, the
  phones' events, one overlay lease per model while it is lit (closed as soon as it is free, so the model goes back
  to the sequence), and the app's status, with `notices` for the phone a refusal is meant for;
- `main.mjs` starts the two together; `page/` is the phones' page and `config/` the settings page.

Props are written one a line, `icon name | models or groups, separated by commas | across`. The settings page lists
the show's models and groups (👥) under the box; tapping one adds it where the cursor is. A group adds all its models.
Pixel models get a `nodes` lease, matrices and trees a `grid` lease.

**Phones only allow the microphone on a secure page**, so visitors must open the app through the show's cloud link
(https), not the home network address (http). The page says so when it is opened the other way.

The recording is mono, 16-bit, 11 kHz (about 22 KB a second). An event can hold 64 KB, so the phone sends it in parts
of 45 KB; the app puts them together, works out the mouth 20 times a second from the loudness and the kind of sound
(quiet = rest, hissy = E, louder = AI, loud and round = O) and plays it through EZPlayer's audio injection, starting
the lights when the sound is heard.

The singing models come from `xlights_rgbeffects.xml` in the show folder: faces of the "node range" type with mouth
shapes. When a model has several, the one that defines the most parts is used, with its own colours when it has them.

## Configure

- **The singing models of the show** on or off; **props** that glow (optional); **a matrix** with a drawn face
  (optional); **leave out** (model names, one a line).
- **Where the song plays**: EZPlayer's immediate bus (the show's speakers at once), its main bus (mixed with the show's
  music, heard by listeners too, about 0.8 s later) or this computer's own speaker. **Volume**.
- **Mouth timing**: more if the mouth moves before the voice.
- **Longest recording** (10 s), **each phone waits** (20 s), **most songs waiting** (6).

## Events

The page sends `sing` (`a`: `part`, `id`, `n`, `of`, `s`: who sings, `rate`, `d`: base64 PCM) and `cancel`.

## Left out of the original

Approval of recordings by the crew, and the cube side as a singer (any matrix can be one here).

## Changes

- **Version 7:** 📊 statistics: each use by a visitor is reported to the host panel, which keeps them night by night (the most used apps of the night).

- **Version 6:** bug fixes: no request to EZPlayer can freeze the singing any more (each has a time limit, and the lease is opened again when frames are refused), and an error in one frame starts the game again instead of stopping the app; the audio lease is given back when the app stops; a Raspberry Pi that does not answer holds the sounds for at most 30 s. The overlay leases stay exclusive (PR #21).

- **Version 5:** the overlay leases are **exclusive** again, with the app token, as PR #21 made them (a later upload had undone it: "Could not light …: overlay: mode must be 'exclusive' or 'layer'"). A model another app is using is refused with that app's name.

- **Version 4:** 🔈 sounds can also play on **a Raspberry Pi on the network** running the ShowPlay speaker (see `pi-speaker/`): pick it in "Where it plays" and put in the Pi's IP address (and its key, if you set one). If the Pi does not answer, the sound plays on this computer.

- **Version 2:** a group made of submodels lights only those submodels (before, it lit the whole models they belong to).

- **Version 3:** on the settings page, tapping a group or model on an empty line makes a whole prop line, with an icon and a name guessed from it; tapping more adds them to that prop, and **➕ New prop** starts the next one.
- **Version 8:** a custom model drawn as a grid (a garage door, a panel) can now be picked as the matrix: it counts when its pixels fill at least half of its render buffer, and its frames go through that buffer so the picture follows the layout (the idea of PR #41).
- **Version 9:** 🔍 from a deep test of every app: a song the app refuses (a wait, a full line) keeps the recording on the phone to send again (it was thrown away); a prop or group named like a built-in no longer breaks the setup.
- **Version 10:** a game or use while the host panel is stopped is no longer lost: the app keeps up to 50 reports and sends them as soon as a host panel runs (as long as this app keeps running).
- **Version 11:** simpler settings: the settings page shows the few that matter first (the rest under ⚙️ More settings), the "🎉 When someone wins or loses" block folds away and shows each detail only when it applies, and the settings that only narrowed what visitors already choose on the phone are gone (the phone offers everything; a value saved before is ignored); the frames per second are the app's own.
- **Version 12:** 🔍 from a deep test of every app: the settings page shows a saved value of the wrong type as the default, and saving keeps a 0 where the minimum is below 0.
- **Version 13:** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 14:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone.
- **Version 15:** The shared player and phone page are ready for the "here" heartbeat of the games that wait for players (nothing changes in how this app works).
- **Version 16:** A model with a very big grid (a matrix or a custom model over 40,000 pixels) is shrunk to the pixel limit again: the limit had stopped working with the projector update, so such a model was drawn at full size, slowly.
- **Version 17:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 18:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); the show's groups come from the player (`/api/ezp/overlays/targets?groups=1`) instead of the xLights layout file (only the singing faces' mouths are still read from it); the matrix and the model fields of the settings page use the player's model picker. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old Raspberry Pi settings are ignored.
- **Version 19:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
