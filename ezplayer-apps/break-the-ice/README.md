# Break the Ice

*Made by Gregório Ribeiro (coristina).*

A winter brick-breaker for one player on a matrix of the show: rows of ice blocks at the top, a sled at the bottom and
a snowball bouncing between them. The phone steers the sled (a finger, tilting the phone, or the body sensor); break every block to reach the next wall of ice.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). The player creates an instance and gives it a token. Open the instance's settings page (the
gear on the Apps tile) on the home network so the models can be listed, pick the matrix and Save. Settings are saved
to the instance's private `settings` document and re-read between games.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## How it is built

Plain Node (22+), no dependencies.
- `game.mjs`: the rules, the physics and the drawing, with nothing about the player's API;
- `sensor.mjs`: the optional body sensor (the same file as in Catch the presents, Pong and the other games that move);
- `player.mjs`: the part that talks to the player, the same in every ShowPlay game app (settings, the matrix, the
  phones' events, the overlay lease while a game is on, released between games, and the app's status);
- `main.mjs`: starts the two together; `page/` is the phones' page and `config/` the settings page (built from `_src/`).

The snowball moves in virtual time with sub-pixel positions, in small steps (never more than 0.4 of a field pixel)
and one axis at a time, so even at the fastest levels it never passes through a block or the sled. On a big matrix,
a projector or a screen the field is drawn with bigger "field pixels" and the snowball is a round, soft-edged ball at
its exact place.

## Configure

- **Matrix**: any model at least 12 x 12 pixels; the field fills the matrix, and the rows of ice blocks follow its
  height (5 on a 64 x 32 matrix, 2 to 10).
- **Snowball speed** (slow, normal, fast; each level is 10% faster, up to 1.8 times), **lives** (3), **golden presents with
  bonuses** (on).
- **Longest game** (5 minutes) and **seconds of result** (8).
- **Colours** of the ice, the thick ice, the sled and the snowball.
- **Body sensor** (optional, see Ways to play).

## Play

Type a name and tap **New game**; the snowball blinks on the sled for 3 seconds, then flies up. Move the sled with the
big **◀ / ▶** buttons (hold them), by sliding a finger on the strip (the sled follows the finger), or with the arrow
keys. Where the snowball lands on the sled sets its angle: the middle sends it straight up, the ends send it off to the
side (up to 60 degrees).

- Light ice breaks with one hit (10 points); dark, thick ice needs two (5 + 25).
- Golden presents (15 points) drop a bonus: catch it with the sled for a **wider sled** (15 s), a **slow ball** (10 s),
  **extra snowballs** or an **extra life**.
- Miss the snowball (all of them, with extra balls) and a life is gone; the next one waits on the sled for 1.5 s.
- Break every block: 50 points times the level, and a new wall of ice (a frozen lake, a snowflake, a fir tree,
  garlands, an igloo, then again with more thick ice), faster.

The game ends when the lives run out or the time is up. Only one game at a time; while it is on, other phones see the
score and can start the next game when it ends. Between games the matrix goes back to the show.

## Ways to play

Before **New game** the phone asks **Play with** (only when there is more than one way):
- **👆 Finger** (the default): the ◀ / ▶ buttons, the slider strip or the arrow keys, as described above;
- **📱 Tilt**: tilting the phone left and right moves the sled (the strip shows where it is). The way the phone is held
  at the start is the middle. It needs a phone with a motion sensor and the page opened in **https** (browsers keep the
  motion sensor from plain http pages); on an iPhone the visitor allows it once when tapping New game. When it cannot
  work, the choice is not shown;
- **🧍 Body**: with the body sensor (an ESP32 with an HLK-LD2450 radar, see `body-sensor/`): the sled follows the person
  left and right in front of the lights (the person nearest the middle of the play area plays). Shown only when the
  sensor is set up and answers; if it stops answering, a game with the body is refused with "The body sensor is not
  answering: play with the finger or tilt."

Body sensor settings (section **Body sensor**): its address (for example `192.168.1.80` or `showplay-sensor.local`;
empty = no sensor), the width of the play area (3 m), where it starts and ends (0.5 m to 4 m from the sensor) and
whether the sensor faces the players (on: their left is its right). `sensor.mjs` reads it 20 times a second during a
game played with the body, and once a second otherwise, so the phones know it answers.

## Events

The page sends `new` (`name`, `control`: `finger`, `tilt` or `body`), `hold` (`d`: -1 left, 0 stop, 1 right), `go` (`x`: where the sled should go, 0 to 1,
at most about 12 a second, from the slider or from tilting the phone; the app allows 20 a second from one phone), `quit`.
The status carries `ctl` (how the game is played) and `sensor` (`on`, `ok`, `n`: people seen).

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

**In this game:** a new best score (since the app started) is a win with its own words; playing until the time is up is a win; running out of snowballs is a loss. Stopping does nothing.

## Changes

- **Version 1:** the first version.
- **Version 2:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); the rows of ice follow the matrix's height (the **Rows** setting is gone); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 3:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
