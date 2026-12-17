# 🖼️ Photo wall

*Made by Gregório Ribeiro (coristina).*

Visitors read a QR code, take a photo on their phone and it joins a **wall of everyone's photos** on a matrix or an LED
screen: a grid of photos sliding the way you pick, looping through all of them and growing as more come in, with
Christmas frames, a frame round the whole wall and, if you like, a rosette with a star in the middle. A new photo is
shown big for a few seconds first. The photos are kept until the day you set (the end of Christmas, say).

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). Open the instance's settings page (the gear on the Apps tile) on the home network so the
models can be listed, pick the matrix or screen and Save. Then **print the QR code** from the bottom of the settings
page and put it up by the screen.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## On the phone

1. **📸 Take a selfie** or **🖼️ Pick a photo**.
2. **Zoom in on your face** with the slider, **Mirror** it, and tick that the photo may be shown on the wall.
3. **Put it on the wall!** It comes up big for a few seconds, then slides with the others (or waits for the host's
   approval, when that is on).

## It fits the screen by itself

Every size is **automatic**: the photos fill the height of the matrix or screen exactly (about 36 pixels each; one big
row on a small matrix), the detail each photo keeps follows the screen (48, 64 or 96 pixels a side: 96 on an LED screen
of P5 or P4 panels, so a photo shown big stays sharp), and so do the frames, the space between the photos (1 pixel on
LEDs, a little more on a big screen) and the QR code.
The wall uses the screen's full resolution, up to about 640 x 384.

## Configure

- **✅ Approve each photo first** (off: photos go on the wall at once). Waiting photos show at the bottom of the
  settings page with ✅ and 🗑️; every photo on the wall is there too: tap one to delete it, or **Delete all the photos**.
- **The way the photos slide** (left, right, up, down) and **speed**, the colour between them, and a **look** (natural,
  vivid, black and white, old photo).
- **🧩 Layout:** a grid of photos sliding; rows going opposite ways; a big photo (changing every few seconds) with the
  others sliding beside it; or the photos going round the edge like a picture frame, with the season's picture big in the
  middle.
- **🎄 A frame round the whole wall** and **a frame round each photo**: 💡 Christmas lights twinkling, 🍬 candy cane,
  ✨ gold shining, 🌿 holly, ❄️ snow and sparkles, one colour, or none.
- **⭐ A picture in the middle**: the season's own picture (a Christmas tree here; fireworks, two hearts, a dove, a painted
  egg, a pumpkin, a turkey, a carnival mask, a heart, a birthday cake or balloons in the theme packs), any of those, a
  rosette with a star (a stained-glass window turning slowly), a glowing star or a snowflake, and its size.
- **🔍 A new photo big** for a few seconds (on), in its frame.
- **When the wall is on**: always (the matrix is the wall's while the app runs), or for a while after each new photo.
- **🔳 The QR code**: the address it opens (empty: this player's visitors' page, for phones on the home network; for
  phones outside it, the show's cloud page), and whether it is also shown in a corner of the wall (needs at least about
  40 pixels of height).
- **📦 Keeping the photos**: until a day (the day after, they are deleted and the wall closes), the detail kept, the most
  photos kept (up to 1500 at 48, 900 at 64, 400 at 96: the app's 16 MB), what happens when it is full (the oldest goes,
  or no more are taken), how long each phone waits and the most photos from one phone.

## Privacy

- The camera picture **never leaves the phone**: the phone makes a small square of it (48, 64 or 96 squares a side)
  and sends only that, after the visitor ticks that it may be shown.
- The photos are kept in the instance's private documents on the show's computer, until the day you set or until you
  delete them; nothing goes anywhere else.
- Photos of people are shown in public: put up a small sign by the code, use **Approve each photo first** when you are
  not watching the wall, and delete any photo you do not want there.

## How it is built

Plain Node (22+), no dependencies, like the other ShowPlay apps: `game.mjs` (the photos, keeping them, the wall, the
frames and the picture in the middle), `qr.mjs` (a small QR code maker, also used by the settings page), `player.mjs`
(talking to EZPlayer; this copy also gives the app its own documents, reads the settings page's commands and re-reads
the settings while the wall is on), `_src/host.mjs` (the settings page's photos panel and the QR code to print).
The photos are kept compressed in documents of 100 ("wall-0", "wall-1"…) with "wall-meta"; the settings page writes
its commands in "wall-cmd".

## Changes

- **Version 1:** the first version.
- **Version 2:** the QR code printed from the settings page opens the address typed under "The QR code" (it always took this player's own visitors' page); in "round the edge" a photo size typed bigger than the matrix allows is made smaller, so the photos and the picture in the middle always show (it stayed black).
- **Version 3:** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 4:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone; switching to a bigger matrix (a projector) no longer deletes photos: the room is counted in the bytes the photos take.
- **Version 5:** The shared player and phone page are ready for the "here" heartbeat of the games that wait for players (nothing changes in how this app works).
- **Version 6:** 📸 sharper photos and no more cut heads. Each photo is kept at the matrix's own size (automatic: its height, up to 192 x 192; e.g. 80 x 80 on a 200 x 84 matrix, where it was 64 x 64 blown up), sent from the phone in parts and squeezed (an event is at most 64 KB). On the phone the visitor frames the photo: drag it to move it, pinch or the slider to zoom, "🙂 Fill the square", or "🖼️ Whole photo": a photo taken upright is shown whole, the sides filled with a blurred copy of it, so the top of the head and the chin are not cut. The settings offer 128, 160 and 192 too (fewer photos fit). Photos taken before are kept and shown as they were.
- **Version 7:** 🔦 a new layout, **Automatic** (the new default): on a matrix much wider than high, like a garage matrix of 200 x 84, a big photo at the matrix's full height (changing every few seconds) with the others beside it, where a grid made each photo only about 36 pixels; on a squarer matrix the grid sliding, as before. A wall already set up keeps the layout it had.
- **Version 8:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 9:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); every size follows the matrix or screen: the photos, the space between them, the wall's width, the frames and the QR code (those settings are gone); the matrix and the model fields of the settings page use the player's model picker.
- **Version 10:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
