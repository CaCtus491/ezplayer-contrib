# Guestbook

*Made by Gregório Ribeiro (coristina).*

Visitors leave their **name and a short note** from their phone. A new note scrolls across a matrix of the show at
once, and every few minutes the book is **read**: its title, then the latest notes, one after another. In between,
the show plays. The phones' page shows the latest notes too.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). Open the instance's settings page on the home network, pick the matrix and Save.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## On the phone

Write your **name**, a **note** (up to 40 letters, or tap one of the ready notes) and pick a **colour**, then
**Sign the book!** The note goes on the lights straight away (when that is on), and stays in the book.

## Keeping it clean

- Names and notes go through the **word filter** (a built-in Portuguese and English list, plus your own words).
- The filter also applies to the notes **already in the book**: add a word or a name to **Extra blocked words** and
  the notes with it disappear from the lights and from the phones.
- **Visitors may write their own note** can be switched off: then they only pick one of your ready notes.
- Each phone waits before writing again (120 s).

## The book

- Kept in the instance's private `state` document, so it survives a restart of the app or of the computer.
- **Most notes kept** (300): the oldest go first.
- **Book number**: change it (e.g. from 1 to 2 at the start of a season) to start a new, empty book.

## Configure

- **Matrix**: any model at least 8 x 5.
- **Title** shown before reading the book ("Our guestbook"; empty: no title) and its colour.
- **Show each new note at once** (on), **read the book every … minutes** (5; 0: never), **how many of the latest
  notes are read** (5).
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## How it is built

Plain Node (22+), no dependencies: `game.mjs` (the book, the filter, the reading), `player.mjs` (the talking to the
player; the lease is only open while something is on the lights), `main.mjs`.

## Changes

- **Version 14:** bug fix: a note's words are only taken when the phone sends text (a phone sending something else no longer puts "[object Object]" or "NaN" in the book).

- **Version 4:** 📊 statistics: each use by a visitor is reported to the host panel, which keeps them night by night (the most used apps of the night).

- **Version 3:** bug fixes: no request to EZPlayer can freeze the game any more (each has a time limit, and the lease is opened again when frames are refused), and an error in one frame starts the game again instead of stopping the app; the word filter no longer blocks normal sentences ("as", "às", "kkkkk", "Nigeria"…) and catches "f*ck", "sh|t", "fu ck"; the book is never overwritten with an empty one when the player was not ready at start; faster: the book is not filtered again every frame. The overlay leases stay exclusive (PR #21).

- **Version 2:** the overlay leases are **exclusive**, with the app token, like the other apps (PR #21); without it EZPlayer refused them ("overlay: mode must be 'exclusive' or 'layer'").

- **Version 1:** the first version.
- **Version 5:** a custom model drawn as a grid (a garage door, a panel) can now be picked as the matrix: it counts when its pixels fill at least half of its render buffer, and its frames go through that buffer so the picture follows the layout (the idea of PR #41).
- **Version 6:** 🔍 from a deep test of every app: notes signed before the saved book was read are kept (they were lost); a ready note with two spaces in a row can be sent; the word filter catches a symbol inside a word (f.ck, sh-t), v for u and words cut in 3 to 5 pieces, and no longer blocks normal words that contain a blocked one (the name Dick, Scunthorpe, shitake, pussycat).
- **Version 7:** a game or use while the host panel is stopped is no longer lost: the app keeps up to 50 reports and sends them as soon as a host panel runs (as long as this app keeps running).
- **Version 8:** simpler settings: the settings page shows the few that matter first (the rest under ⚙️ More settings), the "🎉 When someone wins or loses" block folds away and shows each detail only when it applies, and the settings that only narrowed what visitors already choose on the phone are gone (the phone offers everything; a value saved before is ignored); the frames per second are the app's own.
- **Version 9:** 🔍 from a deep test of every app: a player name that is not text is ignored instead of stalling the game. The word filter reads look-alike letters (fullwidth, Cyrillic, Greek) as Latin and blocks a few more misspellings. The settings page shows a saved value of the wrong type as the default, and saving keeps a 0 where the minimum is below 0.
- **Version 10:** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 11:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone; notes signed while the player was starting are kept as the newest.
- **Version 12:** The shared player and phone page are ready for the "here" heartbeat of the games that wait for players (nothing changes in how this app works).
- **Version 13:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 15:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); the matrix and the model fields of the settings page use the player's model picker.
- **Version 16:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
