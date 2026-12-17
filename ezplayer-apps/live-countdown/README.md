# ⏱️ Live countdown

*Made by Gregório Ribeiro (coristina).*

A big countdown on a matrix of the show to a moment: midnight, Christmas, the couple's entrance, cutting the cake, the
show's finale. From a few minutes before, the matrix shows the time left; the last ten seconds are one huge number
that pulses; at zero there is a celebration (fireworks and a message scrolling), a fanfare, and if you like the words
said out loud and the show inputs `win` and `end` for the Show effects app (confetti, fog). Between times the show plays as usual. The visitors' page counts down
with the lights, to the second.

## What visitors do

They open the page and watch: the same countdown as the lights (the page uses the player's clock, so it matches the
matrix even when the phone's clock is wrong), the words under it ("to Christmas!"), the moment itself, and the
message at zero. There is nothing to type.

## The moment

- **A date and time**: on the clock of the player computer. With the date empty, the theme's own day, the next one
  (Christmas: 25 December; New Year: 1 January; Easter and Carnival are worked out each year; Thanksgiving is the
  fourth Thursday of November). Wedding, baptism and birthday have no day of their own: pick one. With the time empty,
  the theme's time (usually midnight).
- **Every day at the time**: for a show's finale each night. A celebration that runs past midnight finishes first.
- **Only when I press Start**: the settings page has **▶ Start**, **⏸ Stop** and **↺ Reset**. Start counts down the
  minutes set above it (10) from the moment it is pressed; Stop holds the time left (the lights go back to the
  show), Start goes on from there, Reset forgets it. Start also works in the other two ways: it goes first until it
  reaches zero or Reset. A show button can press Start: the app has the show input **start** (map it on the Apps card).

Dates are made with the computer's local calendar and the time left is counted in real milliseconds, so a change to
or from summer time between now and the moment does not move it by an hour. A restart of the app keeps a started
countdown, and an old Start/Stop/Reset is not done again.

## Settings

- **Matrix** (at least 17 x 5 pixels).
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).
- **Show the countdown on the lights from … minutes before** (10), or **all the time** (the show does not play on
  that matrix while it shows); **seconds of celebration** (30).
- **Words under the countdown** (empty: the theme's, e.g. "to Christmas!"): they scroll under the clock, or, on a
  matrix too low for both, take turns with the clock every 30 seconds.
- **The message at zero** (empty: the theme's greeting, e.g. "Merry Christmas!") and **the effect** (the theme's own,
  fireworks, colour bursts, rainbow, twinkling stars, plasma, ripples).
- **Colours**: the theme's (the clock in one, the words in another), or your own.
- **Say the last ten seconds out loud**: "10, 9 … 1" in the computer's voice, in the voice language and on the speakers
  of the "At zero" section. The numbers are made two minutes before as one sound, a number each second, started a
  moment early so they keep time with the lights. On Linux install espeak-ng.
- **At zero**: the shared ending of the ShowPlay games: a sound (the built-in fanfare by default, or your own WAV),
  where it plays (the show's speakers, the show's music or this computer), the words said out loud
  (`{winner}` is the message at zero), the words written across the lights once more, and the show inputs `win` and `end`: map them to the Show effects app on the Apps card for a machine (confetti,
  bubbles, fog).

Settings are read while the countdown is not on the lights: a change made while it is showing counts after the
celebration.

## On the lights

H:MM:SS (or days and hours: `3d 04:12`), then M:SS, then the last ten seconds as one number as big as the matrix,
bright at the start of each second. A narrow matrix drops the seconds before the minutes (`1h23`). The digits use a
3 x 5 or a 5 x 7 font, scaled up by whole pixels to the biggest that fits. The matrix is only taken while the
countdown shows and during the celebration.

## How it is built

`game.mjs` (the moment, the drawing), `voice.mjs` (the spoken numbers), `theme.mjs` (the season: day, time, words,
colours, effect); `player.mjs`, `lights.mjs`, `ending.mjs`, `audio.mjs`, `inputs.mjs` are the shared ShowPlay files.
`player.mjs` has the live-document hook (the app reads the private `timer` document twice a second) and lets show
inputs through (they have no phone). The status gives the phones `target` (the moment, in ms of the player's clock),
`paused`, `partyUntil`, `when`, `label`, `greeting`, `emoji`, `colour`, `colour2`.

The settings page is built like the others, then the Start / Stop / Reset
buttons are added by `node live-countdown/_src/timer_buttons.mjs` (each pack version: `node <its folder>/_src/timer_buttons.mjs`).
Without that step the page shows a plain box in their place and only the show input starts a countdown.

## Changes

- **Version 2:** 📊 statistics: each use by a visitor is reported to the host panel, which keeps them night by night (the most used apps of the night).

- **Version 1:** first version.
- **Version 3:** a custom model drawn as a grid (a garage door, a panel) can now be picked as the matrix: it counts when its pixels fill at least half of its render buffer, and its frames go through that buffer so the picture follows the layout (the idea of PR #41).
- **Version 4:** 🔍 from a deep test of every app: the owner's changes (date, label, always) apply while it counts (they waited until the countdown was idle, for days); the word filter catches a symbol inside a word (f.ck, sh-t), v for u and words cut in 3 to 5 pieces, and no longer blocks normal words that contain a blocked one (the name Dick, Scunthorpe, shitake, pussycat).
- **Version 5:** an impossible date (31 February, month 13) is not taken: it no longer rolls over to another day.
- **Version 6:** a game or use while the host panel is stopped is no longer lost: the app keeps up to 50 reports and sends them as soon as a host panel runs (as long as this app keeps running).
- **Version 7:** simpler settings: the settings page shows the few that matter first (the rest under ⚙️ More settings), the "🎉 When someone wins or loses" block folds away and shows each detail only when it applies, and the settings that only narrowed what visitors already choose on the phone are gone (the phone offers everything; a value saved before is ignored); the frames per second are the app's own.
- **Version 8:** 🔍 from a deep test of every app: a saved countdown more than 400 days away is ignored on restart, and a character the clock font lacks is skipped instead of stopping the drawing. A player name that is not text is ignored instead of stalling the game. The ending's number settings take only real numbers (true, false or a list give the default). The word filter reads look-alike letters (fullwidth, Cyrillic, Greek) as Latin and blocks a few more misspellings. The settings page shows a saved value of the wrong type as the default, and saving keeps a 0 where the minimum is below 0.
- **Version 9:** the words said out loud (When someone wins or loses) use the newer Windows voices too: the voice of the language set (for example Microsoft Helia for Portuguese, "pt", or any voice added in Windows Settings, Time & language, Speech); before, only the older desktop voices were found, so Portuguese words were said by the English voice.
- **Version 10:** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 11:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone.
- **Version 12:** The shared player and phone page are ready for the "here" heartbeat of the games that wait for players (nothing changes in how this app works).
- **Version 13:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 14:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the app now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 15:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
