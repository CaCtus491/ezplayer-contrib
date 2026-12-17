# Statues

*Made by Gregório Ribeiro (coristina).*

Musical statues with the lights. While the matrix is **green** everybody dances; when it turns **red** everybody
freezes. Whoever moves during the red light is out. The last one standing wins, or everyone still in after the last
round. Nobody knows when the light will change: the green and red lights last a random time each.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). The player creates an instance and gives it a token. Open the instance's settings page (the
gear on the Apps tile) on the home network so the models can be listed, pick the matrix and Save. Settings are saved
to the instance's private `settings` document and re-read between games.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## How it is built

Plain Node (22+), no dependencies, built like the other ShowPlay game apps:
- `game.mjs`: the rules and the drawing, with nothing about the player's API;
- `player.mjs`: the part that talks to the player, the same in every ShowPlay game app (settings, the matrix, the
  phones' events, the overlay lease while a game is on, released between games, and the app's status);
- `sensor.mjs`: the body sensor, the same as in pong and catch-the-presents; `beat.mjs`: the music of the green light;
- `theme.mjs`: the words and what falls in the back (a theme pack puts its own there);
- `main.mjs`: starts the two together; `page/` is the phones' page and `config/` the settings page (built from `_src/`).

## Ways to play

Each game is played one way, picked on the phone under **Play with** before **New game**:

- **🧍 Body sensor** (an ESP32 with an HLK-LD2450 radar, see `body-sensor/`): up to **3 people** stand in front of
  the lights; no phone is needed to play. One phone taps **New game**; the game starts after 12 seconds, or at once
  with **Start now**. The people the radar sees at that moment are the players, named **Left**, **Middle** and
  **Right** (as they stand), each with a marker on the lights. A short time after the light turns red (the grace
  time, 0.6 s), each one's place is taken; moving more than the sensitivity's distance from it puts that person out.
  The radar's own jitter (a few centimetres) is smoothed out, and a person the radar loses for a moment is not judged
  while unseen. Shown only when the sensor is set up and answers.
- **📱 Phone in my hand**: each player types a name and holds their phone while dancing (up to 8 players). One taps
  **New game**, friends tap **Join the game**, and the game starts when the join time ends or someone taps **Start
  now**. During the red light, after the grace time, each phone sends how much it moved (a level from 0 to 100, every
  300 ms); above the sensitivity's level the player is out. The phone's motion sensor needs a phone that has one and the page opened in
  **https** (browsers keep the motion sensor from plain http pages); on an iPhone the visitor allows Motion once,
  when tapping New game or Join. When it cannot work, the phone says so and does not join. A phone that sends nothing
  during two red lights in a row (the page was closed) is out.

When everyone left moves in the same red light, they all go on (nobody would be left otherwise).

## On the lights

The whole matrix is the light: green (pulsing with the beat) or red. Along the bottom, one block per player in their
colour, crossed out (and flashing white for a moment) when out. During the red light a bar along the top shows how
long to hold still; the green light's length stays a secret unless **Show how long the go light lasts** is ticked.
While the light is green, something falls in the back (snow; each theme pack its own: confetti, petals, bats, leaves,
stars or bubbles). At the end the winners' colours sparkle and the greeting scrolls across.

## Configure

- **Matrix**: any model at least 8 x 6 pixels.
- **The lights**: the colours of the go and stop lights (green and red), something falling in the back, showing how
  long the go light lasts.
- **Ways to play**: the body sensor and/or the phone (if both are off, the phone is used); **how still players must
  be**: a little wobble is fine (40 cm with the body sensor, level 35 with the phone), normal (25 cm, level 20) or very
  still (14 cm, level 10); **seconds to freeze** after the light turns red (0.6).
- **The game**: the go light's shortest and longest time (3 to 8 s), the stop light's (3 to 6 s), **rounds** (8),
  **seconds for phones to join** (30), **seconds of result** (8).
- **🎵 A beat while the light is green**, ending with a buzz when it turns red (made by the app, no files), and its
  **beats a minute** (120). It plays where the ending's sounds play, at their volume (section below).
- **Body sensor**: its address, the width of the play area and where it starts and ends, and whether it faces the
  players, as in pong.
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## When someone wins or loses

The section **🎉 When someone wins or loses**, the same as in the other games (a sound, the words said out loud and/or
written across the lights, the show inputs for the Show effects app). **In this game:** a win is one or more players still in at
the end (`{winner}` is their names, `{colour}` the first one's colour, `{score}` the rounds played); a loss is nobody
left (everyone moved, or the one player of a game alone moved). A game stopped, or that everyone left, does nothing.

## Events

The page sends `new` (`control`: `body` or `phone`, `name`), `join` (`name`), `start`, `quit`, and with the phone
`move` (`level` 0-100, `cue`: the red light it was measured in) every 300 ms during the red light; `moved` counts as
level 100.

## Changes

- **Version 2:** 📊 statistics: each game played (its players, the winner and the scores) is reported to the host panel, which keeps them night by night.

- **Version 1:** first version.
- **Version 3:** a custom model drawn as a grid (a garage door, a panel) can now be picked as the matrix: it counts when its pixels fill at least half of its render buffer, and its frames go through that buffer so the picture follows the layout (the idea of PR #41).
- **Version 4:** 🔍 from a deep test of every app: in a body-sensor game still waiting, only its starter can cancel it; the grace time stays shorter than the shortest red light (nobody could be out); a page reloaded during a game listens to the motion sensor again (it sent 0 for ever); a hand-edited setting with a built-in name (toString, constructor) is ignored instead of breaking the game; the word filter catches a symbol inside a word (f.ck, sh-t), v for u and words cut in 3 to 5 pieces, and no longer blocks normal words that contain a blocked one (the name Dick, Scunthorpe, shitake, pussycat).
- **Version 5:** a game or use while the host panel is stopped is no longer lost: the app keeps up to 50 reports and sends them as soon as a host panel runs (as long as this app keeps running).
- **Version 6:** simpler settings: the settings page shows the few that matter first (the rest under ⚙️ More settings), the "🎉 When someone wins or loses" block folds away and shows each detail only when it applies, and the settings that only narrowed what visitors already choose on the phone are gone (the phone offers everything; a value saved before is ignored); the frames per second are the app's own.
- **Version 7:** 🔍 from a deep test of every app: "🧍 The body sensor" is a setting again (the last version left no way to play with the phone switched off); with the phone off and no sensor address, the phone is used. A player name that is not text is ignored instead of stalling the game. The ending's number settings take only real numbers (true, false or a list give the default). The word filter reads look-alike letters (fullwidth, Cyrillic, Greek) as Latin and blocks a few more misspellings. The settings page shows a saved value of the wrong type as the default, and saving keeps a 0 where the minimum is below 0.
- **Version 8:** the end of a game no longer covers the show: a game stopped, or that nobody played to the end, gives the lights back to the show at once (before, it stayed for the party seconds); a real end's party fades out in its last second. The phones still show the result.
- **Version 9:** the words said out loud (When someone wins or loses) use the newer Windows voices too: the voice of the language set (for example Microsoft Helia for Portuguese, "pt", or any voice added in Windows Settings, Time & language, Speech); before, only the older desktop voices were found, so Portuguese words were said by the English voice.
- **Version 10:** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 11:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone; "Nobody is in front of the lights" clears after 30 s.
- **Version 12:** 💓 a phone that opened a game and closed its page (or locked the phone) no longer keeps the game waiting: while the game waits for players, the page says "here" every 5 s, and a waiting player not heard from for 30 s is taken out as if they had pressed Leave (before, the game waited until the wait for a friend was over, up to 5 minutes).
- **Version 13:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 14:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); a waiting player whose page is closed is taken out when the player says the page is gone (the phones no longer say "here" every 5 s); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 15:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
