# Photo in pixels

*Made by Gregório Ribeiro (coristina).*

Visitors take a selfie (or pick a photo) on their phone and see it on a matrix of the show **in pixels**, in a frame
of the season, after a "3, 2, 1, flash!". One photo after another; in between, the show plays.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). Open the instance's settings page (the gear on the Apps tile) on the home network so the
models can be listed, pick the matrix and Save.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## On the phone

1. **📸 Take a selfie** (opens the front camera) or **🖼️ Pick a photo** from the phone.
2. The phone cuts the photo to the matrix's shape and shows it **as the lights will**: big round dots.
   **Zoom in on your face** with the slider, **Mirror** it, pick a **frame** and a **look**.
3. **Show it on the lights!** The phone says when it is next, and when it is on.

## Privacy

- The camera picture **never leaves the phone**: the phone shrinks it to the squares the matrix has (at most 40 a
  side, e.g. 26 x 26 on a 32 x 32 matrix) and sends only those few hundred coloured squares.
- **Nothing is saved**: the app keeps a photo in memory while it waits and while it is on the lights, then forgets it.
- Photos of people are shown in public: put up a small sign, and switch the app off when you are not there.

## Configure

- **Matrix**: any model at least 8 x 8; 32 x 32 or bigger shows faces best.
- **Frames**: Snowflakes, Hearts, Stars, Santa, Rainbow (a theme pack has its own), and whether visitors may pick
  **no frame** (then the photo goes to the edges).
- **Looks**: Natural colours (a little brighter and more colourful, as LEDs look pale), Pop art (few, bright colours),
  Black and white, Old photo (warm).
- **"3, 2, 1" and a flash** before each photo (on), **seconds a photo stays** (12), **each phone waits** before
  another photo (60 s), **most photos waiting** (6).
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## How it is built

Plain Node (22+), no dependencies, like the other ShowPlay apps: `game.mjs` (the photos, the frames, the drawing),
`player.mjs` (the talking to the player: settings, the matrix, the phones' events, the overlay lease only while a
photo is on), `main.mjs` (starts the two). The frames are the same as fun's photo frame.

## Changes

- **Version 4:** 📊 statistics: each use by a visitor is reported to the host panel, which keeps them night by night (the most used apps of the night).

- **Version 3:** bug fixes: no request to EZPlayer can freeze the game any more (each has a time limit, and the lease is opened again when frames are refused), and an error in one frame starts the game again instead of stopping the app; the word filter no longer blocks normal sentences ("as", "às", "kkkkk", "Nigeria"…) and catches "f*ck", "sh|t", "fu ck"; a photo that is too big is refused before it is read. The overlay leases stay exclusive (PR #21).

- **Version 2:** the overlay leases are **exclusive**, with the app token, like the other apps (PR #21); without it EZPlayer refused them ("overlay: mode must be 'exclusive' or 'layer'").

- **Version 1:** the first version.
- **Version 5:** a custom model drawn as a grid (a garage door, a panel) can now be picked as the matrix: it counts when its pixels fill at least half of its render buffer, and its frames go through that buffer so the picture follows the layout (the idea of PR #41).
- **Version 6:** 🔍 from a deep test of every app: the word filter catches a symbol inside a word (f.ck, sh-t), v for u and words cut in 3 to 5 pieces, and no longer blocks normal words that contain a blocked one (the name Dick, Scunthorpe, shitake, pussycat).
- **Version 7:** a game or use while the host panel is stopped is no longer lost: the app keeps up to 50 reports and sends them as soon as a host panel runs (as long as this app keeps running).
- **Version 8:** simpler settings: the settings page shows the few that matter first (the rest under ⚙️ More settings), the "🎉 When someone wins or loses" block folds away and shows each detail only when it applies, and the settings that only narrowed what visitors already choose on the phone are gone (the phone offers everything; a value saved before is ignored); the frames per second are the app's own.
- **Version 9:** 🔍 from a deep test of every app: a player name that is not text is ignored instead of stalling the game. The word filter reads look-alike letters (fullwidth, Cyrillic, Greek) as Latin and blocks a few more misspellings. The settings page shows a saved value of the wrong type as the default, and saving keeps a 0 where the minimum is below 0.
- **Version 10:** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 11:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone.
- **Version 12:** The shared player and phone page are ready for the "here" heartbeat of the games that wait for players (nothing changes in how this app works).
- **Version 13:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 14:** 📸 sharper photos and real frames: the phone now sends the photo with as many squares as the inside of the frame has (up to 192 a side; it was at most 40), so faces are much clearer on a big matrix. On a frame 4 squares thick or more, the frames are drawn with real shapes (snowflakes, hearts, stars, holly in Santa's corners, and the theme packs' leaves, flowers, pumpkins, sparkles, confetti) instead of a pattern of single squares that looked like noise on a big matrix, and the phone's preview shows the frame picked, just as the lights will.
- **Version 15:** 🖼️ frames of 2 or 3 squares (a matrix of about 18 to 35 squares on its short side) are a band with little motifs (crosses, little hearts, sparkles) instead of a pattern of single squares that looked like noise; Santa and the rainbow keep their own look. On the phone, **Whole photo** shows the whole photo (nothing cut off) on a blurred copy of itself; it is picked by itself for a photo of a very different shape from the lights (an upright selfie on a wide matrix), and the zoom starts at 1 so foreheads and chins are no longer cut.
- **Version 16:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); the matrix and the model fields of the settings page use the player's model picker.
- **Version 17:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
- **Version 18:** ☝️ drag the photo on the preview to choose the part that goes on the lights, and pinch with two fingers to zoom (the slider follows). Before, the zoom always went to the middle of the photo, so a face off to one side could not be zoomed in on. Mirror is followed (the photo moves with the finger), and nothing can be dragged with **Whole photo** ticked. As before, only the small picture leaves the phone.
