# Flying Reindeer

*Made by Gregório Ribeiro (coristina).*

A one-button game for one player on a matrix of the show, made with children in mind: a brown reindeer with a glowing
red nose flies across the matrix, gravity pulls it down, and every tap on the phone makes it hop up. Brick chimneys
(with a cap of snow) rise from the bottom and icicles hang from the top, with a gap between them; they scroll from
right to left. Fly through a gap for one point. Snowflakes drift in the back.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). The player creates an instance and gives it a token. Open the instance's settings page (the
gear on the Apps tile) on the home network so the models can be listed, pick the matrix and Save. Settings are saved
to the instance's private `settings` document and re-read between games.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## How it is built

Plain Node (22+), no dependencies, the same parts as every ShowPlay game app:
- `game.mjs`: the rules and the drawing, with nothing about the player's API;
- `player.mjs`: the part that talks to the player (settings, the matrix, the phones' events, the overlay lease while a
  game is on, released between games, and the app's status);
- `main.mjs`: starts the two together; `page/` is the phones' page and `config/` the settings page (both built from
  `_src/`).

The world is measured in matrix heights, so the game feels the same on any matrix: it is drawn on square cells (about
10 rows on LEDs, about 24 on a projector or a screen) as big as fits, centred. The physics runs in virtual time in
fixed 10 ms steps; a tap is applied the moment it reaches the app (no rewinding), so a slow phone only makes the hop a
little late, never doubled or lost.

## Configure

- **Matrix**: any model at least 12 x 10 pixels.
- **Difficulty**: **Little kids** (very big gaps, slow, gentle gravity, soft hops), **Normal**, **Hard** (small gaps,
  fast, strong gravity). The game speeds up a little with every point (less on Little kids).
- **Lives**: one (a bump ends the game) or three. After a bump the reindeer floats in the middle again, the obstacles
  near it are cleared, and the world waits for the next tap.
- **Colours** of the reindeer, its nose, the chimneys and the icicles; **snowflakes** on or off.
- **Longest game** (5 minutes: still flying then is a win) and **seconds of result** (8).
- **📽️ How the matrix is seen** (LED lights, a projector or a screen, or Auto).

## Play

Type a name and tap **New game**. The reindeer floats and bobs in the middle until the first tap: there is no hurry
(30 seconds with no tap and the game is let go). Then tap **FLY!** (the big button, anywhere on the page, or the space
bar / up arrow on a computer) to hop up; stop tapping and it sinks. The sky stops the reindeer without harm; the ground,
a chimney or an icicle is a bump. The phone shows the score, the lives and the best score of the day (with its name).

### Ways to play

Before **New game** the phone asks **Play with** (shown only when there is more than one choice; kept on the phone):
- **👆 Tap** (the default): as above.
- **📱 Flick**: hold the phone and flick it up quickly (or give it a shake): one flick is one hop. The phone feels its
  movement (`devicemotion`, gravity taken out, a fast turn of the wrist counts too); a hop needs a strong movement, then
  the phone must calm down and about 0.3 s must pass before the next, so the back-and-forth of one flick is one hop
  (the app also takes flaps from a flicking phone at most every 0.15 s). The screen does not count with Flick (unless
  the phone never feels any movement). It needs a phone with a motion sensor and the page opened in **https**; on an
  iPhone the visitor allows it once (asked when Flick or New game is tapped). When it cannot work, the choice is not shown.
- **🧍 Body**: with the body sensor (an ESP32 with an HLK-LD2450 radar, see `body-sensor/`), shown only when the sensor
  is set up and answers. The phone only starts and stops the game; the person nearest the middle of the play area
  flies, in one of two ways picked on the phone:
  - **👣 A step = a hop**: a quick step towards the lights is one hop: the person's distance to the radar getting at
    least 20 cm smaller within 0.45 s (counted from the farthest point of that time), then 0.35 s before the next.
    Stepping back costs nothing, so the rhythm is step in, step back, step in. The radar's distance (its y) is used
    because it is its steadiest reading: across (x) is worked out from an angle and wobbles more the farther away the
    person is, and a jump hardly changes either, so a step is what the radar really sees.
  - **↕️ Near = high**: no gravity while the person is seen: the reindeer flies as high as the person stands near
    (the start of the play area is the top, its end the bottom), gliding there smoothly. A step either way takes off,
    and flies again after a bump. Nobody seen for 0.6 s and the reindeer sinks as with no taps.

  A body game cannot start when the sensor is not answering: the phone is told "The body sensor is not answering: play
  with a tap or a flick."

Body sensor settings (section **Body sensor (optional)**): its address (for example `192.168.1.80` or
`showplay-sensor.local`), the width of the play area (3 m), where it starts and ends (0.5 m to 4 m from the sensor) and
whether the sensor faces the players. `sensor.mjs` (the same file as in the other games) reads it 20 times a second
during a body game and once a second otherwise, so the phones know it answers.

Only one game at a time; while it is on, other phones see it and can start the next one when it ends. Between games
the matrix goes back to the show.

## Events

The page sends `new` (`name`, `control`: `tap`, `flick` or `body`, and `body`: `step` or `height`), `flap`, `quit`.
The status carries `ctl`, `body` and `sensor` (`on`, `ok`, `n`: people seen).

## When someone wins or loses

A section of the settings, **🎉 When someone wins or loses**, all off by default. Tick **When someone wins** and/or
**When someone loses**, then the parts you want:

- **🔊 Sound:** built in (a short fanfare for a win, a sad "wah wah wah waaah" for a loss, made by the app, no files
  needed) or your own WAV files (one for a win, one for a loss, on the player computer). Volume, and where it plays:
  the show's speakers through EZPlayer (at once, or mixed with the show's music), or the computer's own speaker. Another
  computer can play the sound too, as an EZPlayer listener of that audio bus.
- **🗣️ Say the words out loud:** after the sound, the computer's own voice says the words (Windows and macOS have
  voices; on Linux or a Raspberry Pi install `espeak-ng`). **Voice language** picks a voice of that language when the
  computer has one (`en` by default; `pt` for Portuguese, for example Windows' "Helia" voice). No voice: only the sound.
- **🔤 Write the words across the lights:** the words scroll once over the end of the game, on a darker picture.
- **The words** can use `{winner}` (the player's name, or "The computer"), `{colour}` (the winner's colour as a word:
  Red, Blue…) and `{score}`. Write them in any language.
- **🫧 Machines** (bubbles, fog, snow, their lights…) are the **Show effects** app's. Whatever is ticked here, the
  game posts EZPlayer show inputs: `win`, `lose` and `end` (and `record` for a new best score), with the winner, their
  colour and the score. On the Apps card, map them to Show effects' inputs; its rules say which machine runs.

Every part works on its own: only the sound, only the words, or everything.

**In this game:** a new best score of the day is a win with its own words; still flying when the longest game is up
is a win; the last bump is a loss. Stopping (or nobody tapping) does nothing.

## Theme packs

Everything that changes with the season is in `theme.mjs` (empty here: the Christmas reindeer, chimneys, icicles and
snow): the flyer's name, emoji and picture, the colours, what rises from the bottom and hangs from the top, what drifts
in the back, the words and the phone's button. The 11 pack versions
(a rocket for New Year, a bat for Halloween, a bunny for Easter, a balloon for a birthday, an eagle for the 4th of
July…) only change this file; the rules, settings and ways to play stay the same.

## Changes

- **Version 1:** the first version: one-button flying, three difficulties, one or three lives, colours, snowflakes,
  the best score of the day, the projector or screen mode and the 🎉 ending; ways to play: 👆 tap, 📱 flick the phone
  and 🧍 the body sensor (a step towards the lights, or the height following how near the person stands).
- **Version 2:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame
  rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the
  settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are
  ignored); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 3:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
