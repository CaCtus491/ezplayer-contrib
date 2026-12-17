# Elf Maze

*Made by Gregório Ribeiro (coristina).*

A maze chase for one player on a matrix of the show: the phone's arrows (or a swipe, the arrow keys, tilting the phone
or steps in front of the body sensor) steer a green elf through a maze, eating the candy dots while snowmen chase it. A star melts the snowmen for a few seconds, and then
the elf can catch them.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). The player creates an instance and gives it a token. Open the instance's settings page (the
gear on the Apps tile) on the home network so the models can be listed, pick the matrix and Save. Settings are saved
to the instance's private `settings` document and re-read between games.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## How it is built

Plain Node (22+), no dependencies, the same parts as every ShowPlay game app.
- `game.mjs`: the rules, the mazes and the drawing, with nothing about the player's API;
- `player.mjs`: the part that talks to the player, the same in every ShowPlay game app (settings, the matrix, the
  phones' events, the overlay lease while a game is on, released between games, and the app's status);
- `main.mjs`: starts the two together; `page/` is the phones' page and `config/` the settings page (built from `_src/`).

The status carries `notices`: why a phone's last request was refused, keyed by its client id, so only that phone
shows it.

## The mazes

A new maze is made for every level, sized to the matrix: the left half is carved as a maze and mirrored, then every
dead end is opened (and a few more walls knocked out) so there are always loops to run round. In the middle is a snow
square where the snowmen start, and the middle row has a tunnel: run off one side to come back on the other. The maze
has as many tiles as fit, at most 31 on the longer side (worked out from the matrix's size and shape, no setting), so
a big matrix gets bigger tiles: from 3 pixels a tile the walls are drawn with lit edges, the candy as round drops, the
stars as stars, the elf with a red hat and the snowmen as two snowballs with a scarf. On a projector or a
screen the round shapes have smooth edges.

## Configure

- **Matrix**: any model at least 15 x 15 pixels.
- **Speed** (slow, normal, fast), **lives** (3), **snowmen chasing** (2 to 4).
- **Longest game** (5 minutes) and **seconds of result** (8).
- **The elf's colour** (green) and **the maze walls' colour** (red, dimmed on the lights).
- **Body sensor** (optional): its address (for example `192.168.1.80` or `showplay-sensor.local`), the width of the
  play area (3 m), where it starts and ends (0.5 m to 4 m from the sensor) and whether the sensor faces the players
  (on: their left is its right). `sensor.mjs` reads it 20 times a second during a game played with the body, and once
  a second otherwise, so the phones know it answers.

## Play

Type a name and tap **New game**; the elf blinks for 3 seconds at the bottom of the maze, then waits for the first
swipe. A turn is remembered until the elf can take it, so swipe just before a corner. Candy is 10 points and a star
50; while the snowmen are melted (blue, slower, running away; they blink white just before they freeze again) each one
caught is 200, 400, 800, 1600 points, and goes back to the snow square for a moment. All the candy eaten: the next
level, with a new maze, a bit faster, and shorter melting. Caught by a snowman: a life lost and everyone back to the
start; no lives left ends the game.

The snowmen each chase in their own way: **Flurry** (white, red scarf) goes straight for the elf, **Sleet** (ice blue,
orange scarf) heads for where the elf is going, **Drift** (pale blue, purple scarf) wanders and only sometimes turns
towards the elf, and **Frost** (light blue, pink scarf) goes round the maze's corners and chases when the elf comes
near. They leave the snow square one after another.

## Ways to play

Before **New game** the phone asks **Play with** (only when there is more than the finger to choose):
- **👆 Finger** (the default): the arrows, a swipe on the pad, or the arrow keys;
- **📱 Tilt**: tilting the phone clearly up (top away from you), down, left or right (more than about 18 degrees from
  how it was held when the game started) turns the elf that way, once per tilt; the same turn again needs the phone
  held level first (within about 9 degrees), and a tilt near a diagonal keeps the turn already sent, so a shaky hand
  sends no rush of turns. It needs a phone with a motion sensor and the page opened in **https**; on an iPhone the
  visitor allows it once. When it cannot work, the choice is not shown;
- **🧍 Body**: with the body sensor (an ESP32 with an HLK-LD2450 radar, see `body-sensor/`): a step of about 30 cm
  left or right turns the elf left or right, a step towards the lights turns it up and a step back turns it down. Shown
  only when the sensor is set up and answers; a game asked for with the body while the sensor does not answer is
  refused with "The body sensor is not answering: play with the finger or tilt."

Every turn, however it is given, is remembered until the elf can take it.

Only one game at a time; while it is on, other phones see the score and can start the next one when it ends. Between
games the matrix goes back to the show.

## Events

The page sends `new` (`name`, `control`: `finger`, `tilt` or `body`; missing means `finger`), `dir` (`d`: 0 up, 1 right, 2 down, 3 left), `quit`.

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

**In this game:** a new best score (since the app started) is a win with its own words; lasting to the end of the
longest game is a win; caught with no lives left is a loss. Stopping does nothing.

## Changes

- **Version 1:** the first version: mazes made for each level and sized to the matrix, four snowmen with their own ways
  of chasing, stars that melt them, levels, lives, three ways to play (👆 finger, 📱 tilt, 🧍 body sensor steps), and every shared part of the ShowPlay game apps (the ending, the
  projector or screen, statistics, access).
- **Version 2:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame
  rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the
  settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are
  ignored); the maze's size follows the matrix's size and shape (the **Maze size** setting is gone); the matrix and the
  model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 3:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
