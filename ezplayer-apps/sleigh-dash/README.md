# Sleigh Dash

*Made by Gregório Ribeiro (coristina).*

An endless sleigh race on a matrix of the show: a snowy road scrolls down the matrix (the sleigh drives up) and the
sleigh at the bottom changes lane with the phone's big ◀ ▶ buttons (or a swipe, or the arrow keys) to dodge trees,
snowmen and rocks and to grab the presents. It can also be steered by tilting the phone, or by walking left and right
in front of the lights with the optional body sensor. Alone, or two phones with two sleighs in the same race.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). The player creates an instance and gives it a token. Open the instance's settings page (the
gear on the Apps tile) on the home network so the models can be listed, pick the matrix and Save. Settings are saved
to the instance's private `settings` document and re-read between games.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## How it is built

Plain Node (22+), no dependencies, built like the other ShowPlay games.
- `game.mjs`: the rules and the drawing, with nothing about the player's API;
- `theme.mjs` and `pictures.mjs`: the season (empty for Christmas; the theme packs put their
  vehicle, obstacles, prize, scenery colours and words there) and the little pictures drawn for each;
- `sensor.mjs`: the body sensor (the same file in every game that can use it);
- `player.mjs`: the part that talks to the player, the same in every ShowPlay game app (settings, the matrix, the
  phones' events, the overlay lease while a game is on, released between games, and the app's status);
- `main.mjs`: starts the two together; `page/` is the phones' page and `config/` the settings page (both built
  from `_src/`).

The road is cut into 3 to 7 lanes from the matrix's size (a lane about a fifth of the height wide; a wide matrix keeps
snowy fields with pines going by at the sides). Everything moves in lanes and fractions of the road's height, so a
race feels the same on a 9 x 12 matrix, a tall thin one or a 400 x 300 projector: the time an obstacle takes to cross
the road is the speed. On a projector or a screen the sprites get soft edges.

## Configure

- **Matrix**: any model at least 9 x 12 pixels, portrait or landscape.
- **Speed** (slow, normal, fast; it rises slowly during a race, to its fastest after 2½ minutes), **lives** for each
  sleigh (3), **longest race** (4 minutes) and **seconds of result** (8).
- **Two players**: let a friend join from a second phone (on by default), and the **seconds to wait** for them (30;
  then the first sleigh races alone).
- **Colours**: sleigh 1 (red), sleigh 2 (blue), the trees and the presents. Snowmen are white, rocks blue-grey.
- **Body sensor (optional)**: the address of an ESP32 with an HLK-LD2450 radar (see `body-sensor/`; empty = no
  sensor), the width of the play area and where it starts and ends (metres from the sensor), and whether the sensor
  faces the players (their left is its right; on by default).
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## Play

Type a name, pick **Alone** or **With a friend** and tap **New race**. With a friend, the race waits: a second phone
taps **Join the race** (or the first taps **Start without a friend**). The sleighs blink for 3 seconds, then the road
starts moving.

- **Play with** (on the phone, before New race or Join; shown only when there is more than one way):
  - 👆 **Finger** (the default): ◀ ▶ move one lane (or a swipe, or the arrow keys).
  - 📱 **Tilt**: the way the phone is held when the race starts is the middle; tilting it left or right (about 22
    degrees to the edge of the road) points at a lane and the sleigh slides there, one lane at a time. The lane follows
    the tilt angle, rather than each tilt past a threshold moving one lane: the sleigh is always where the phone
    points, so a jump across two or three lanes is one quick tilt and the player never loses count of the steps, and
    holding the phone still keeps the sleigh still. A position must go 30 % of a lane past a lane's edge to change it,
    so a phone held right on an edge does not flicker. Needs a phone with a motion sensor and the page in https (an
    iPhone asks once).
  - 🧍 **Body** (only when the body sensor is set and answering): where the player stands across the play area is
    the lane, with the same 30 % stickiness. Alone, the person nearest the middle plays. Two body players: the person
    on the left drives the left sleigh (player 1, who starts on the left) and the one on the right the right sleigh;
    when the sensor sees only one of them, that person moves the sleigh nearest to them. If the sensor is not
    answering, New race or Join with Body is refused with "The body sensor is not answering: play with the finger or
    tilt."
- Two sleighs never share a lane (the other sleigh blocks the way), whatever they play with.
- A tree, a snowman or a rock costs a life; the sleigh then blinks for 1.6 s and cannot crash again meanwhile.
  The lives show as dots along the top of the matrix (player 1 from the left, player 2 from the right).
- Every row of obstacles leaves a way through: one free lane for each sleigh, which moves at most one lane a row.
- Points: 10 for each road's height of distance, 25 for a present.
- Alone: the race ends when the lives run out (a loss) or at the longest race time (a win). With two sleighs: a
  sleigh with no lives left is out and the other races on; when both are out (or the time is up) the higher score
  wins. A player who stops leaves the race to the other.

Only one race at a time; other phones watch the scores and can start the next one when it ends. Between races the
matrix goes back to the show.

## Events

The page sends `new` (`name`, `mode`: `one` or `two`, `control`: `finger`, `tilt` or `body`), `join` (`name`,
`control`), `start` (race without the friend), `move` (`d`: -1 left, 1 right), `go` (`x`: 0 to 1 across the road, from
a tilting phone, at most about 8 a second), `quit`, and `here` while waiting. The status tells the phones each
player's `ctl`, the number of `lanes` and the body `sensor` (`on`, `ok`, `n` people seen).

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

**In this game:** a new best score (since the app started) is a win with its own words; alone, lasting to the end of the time is a win and crashing out is a loss; with two sleighs the higher score wins (a draw does nothing). Stopping does nothing.

## Changes

- **Version 1:** the first version: an endless sleigh race with lanes cut from the matrix's size, obstacles, presents,
  lives and a rising speed, alone or two phones in one race, and the shared ShowPlay parts (🎉 when someone wins or
  loses, 📽️ projector or screen, 📊 statistics, 🌐 access), and three ways to steer: 👆 finger, 📱 tilt and 🧍 the
  body sensor.
- **Version 2:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame
  rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the
  settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are
  ignored); a waiting player whose page is closed is taken out when the player says the page is gone (the phones no
  longer say "here" every 5 s); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 3:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
