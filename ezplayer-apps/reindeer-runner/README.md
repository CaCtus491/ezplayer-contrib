# Reindeer Runner

*Made by Gregório Ribeiro (coristina).*

A running game on a matrix of the show, seen from the side, made with children in mind: a brown reindeer with a glowing
red nose runs from left to right over the snowy roofs, and the world scrolls towards it, a little faster as the run goes
on. Presents, snowmen and chimneys are **jumped over**; icicles, fir branches and garlands hanging low are **ducked
under**; a long row of presents or a fence needs a **double jump** (a second jump in the air). Golden bells float in the
air: pick them up for points. Snow drifts and far rooftops slide by in the back.

**Score** = the distance run (10 points a lane height) + 20 points a bell. One bump or three (a setting) end the run.
The phones show the best score of the night (a night runs from the evening to after midnight) and the record (kept
across nights, with its name).

One runner at a time, with a **waiting line**: a phone that taps while someone runs gets in line, sees its place, and
its turn comes by itself. Or **two runners race side by side** on two lanes (the top and the bottom half of the matrix),
on the same course: a bump stops a runner for half a second, so the one with fewer bumps gets ahead; the higher score
wins.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). The player creates an instance and gives it a token. Open the instance's settings page (the
gear on the Apps tile) on the home network so the models can be listed, pick the matrix and Save. Settings are saved
to the instance's private `settings` document and re-read between games.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## Configure

- **Matrix**: any model at least 20 x 10 pixels (two lanes need 20 pixels of height). A lane is at most half as high as
  the matrix is wide, so there is always room to see what comes; on a tall matrix the lane stands at the bottom.
- **Difficulty**: **Little kids** (slow, long floaty jumps, small things, nothing that needs a double jump, more bells),
  **Normal**, **Hard** (fast, more to duck under and to double-jump). Every level speeds up slowly (over 2 to 3 minutes)
  up to its top speed.
- **Bumps**: three bumps end the run (the default) or one. After a bump the reindeer stops a moment and blinks, safe.
- **🏃🏃 Two can race side by side** (on by default) and the **seconds to wait for a friend** (30; nobody joins: the run
  starts alone).
- **A waiting line** (on): off, a busy game tells the phone to wait.
- **📱 Phones can play with their motion** and **🧍 Visitors can play with their body** (both on): which ways are
  offered on the phones. The big **JUMP** and **DUCK** buttons always work.
- **Colours** of the reindeer, the second reindeer (a race), its nose, the presents and chimneys, the icicles and
  garlands, the bells; **snowflakes** and **far rooftops** on or off.
- **Longest run** (5 minutes: still running then is a win) and **seconds of result** (8).
- **📽️ How the matrix is seen** (LED lights, a projector or a screen, or Auto): on a big matrix or a screen the
  reindeer is drawn with more detail (an 8 x 6 picture instead of 4 x 3).

## Play

Type a name, pick **Alone** or **Race a friend**, and tap **New game** (or **Get in line** while someone runs). Alone,
the reindeer waits on the roof until the first jump: there is no hurry (30 seconds with no jump and the turn goes to the
next in line). A race starts with a 3-second countdown once the friend taps **Join the race** on their phone.

### Ways to play

Before **New game** the phone asks **Play with** (shown only when there is more than one choice; kept on the phone):
- **👆 Tap** (the default): tap **JUMP!** to jump, tap it again in the air for a double jump; hold **DUCK** to duck, or
  swipe down on the page for a short duck. On a computer: space (or up) jumps, down ducks.
- **📱 Motion**: flick the phone up (or give it a shake) to jump; tilt it forward (its top away from you) by about 25
  degrees to duck, as long as it stays tilted. The way the phone is held when the turn starts is "upright". The buttons
  still work. It needs a phone with a motion sensor and the page opened in **https**; on an iPhone the visitor allows it
  once (asked when Motion or New game is tapped).
- **🧍 Body**: with the body sensor (an ESP32 with an HLK-LD2450 radar, see `body-sensor/`), shown only when it is set up
  and answers. The phone only starts and stops the run (its buttons still work for a helping hand). In a race, the person
  on the left runs the top lane, the one on the right the bottom lane. Two ways, picked on the phone:
  - **👣 Steps**: a quick step towards the lights is a jump (the distance getting 20 cm smaller within 0.45 s), a quick
    second one in the air a double jump; standing a step back (25 cm farther than where you usually stand, followed
    slowly) is ducking. Coming back from ducking is not a jump.
  - **🦘 Hops**: a jump on the spot is a jump, seen as the radar's distance wobbling by 10 cm within 0.45 s and coming
    back; ducking is still a step back.

  The radar sees only across and the distance, not height, so a crouch cannot be told from standing: ducking with the
  body is always a step back, and a real jump is only seen through the small wobble it makes (try it with your radar;
  👣 Steps is the dependable way).

A body game cannot start when the sensor is not answering ("The body sensor is not answering: play with a tap or the
phone."); a body turn from the line whose sensor stopped answering is played with taps.

Body sensor settings (section **Body sensor (optional)**): its address, the width of the play area (3 m), where it starts
and ends (0.5 m to 4 m from the sensor) and whether the sensor faces the players. `sensor.mjs` (the same file as in the
other games) reads it 20 times a second during a body game and once a second otherwise, so the phones know it answers.

### The waiting line

Up to 12 phones. A phone in line shows "You are number N in line" and a **Leave the line** button; a phone whose page
is closed (or locked) leaves the line within about 20 seconds (the player tells the app). When a run ends (after the result), the first in
line starts by itself (its phone buzzes: "Your turn!"). A phone that asked to race starts a race waiting for a friend.

## How it is built

Plain Node (22+), no dependencies, the same parts as every ShowPlay game app:
- `game.mjs`: the rules and the drawing, with nothing about the player's API;
- `player.mjs`: the part that talks to the player (settings, the matrix, the phones' events, the overlay lease while a
  game is on, released between games, and the app's status);
- `main.mjs`: starts the two together; `page/` is the phones' page and `config/` the settings page (both built from
  `_src/`);
- `theme.mjs`: everything that changes with the season (empty here: Christmas);
- `turns.mjs`: the waiting line (the same in every app where phones take turns).

The world is measured in lane heights (a lane is 1 high, its bottom tenth the ground), so the game plays the same on any
matrix. The runner's shape for bumps is its small picture (4 x 3 cells of a tenth of a lane standing, 5 x 2 ducking;
the antlers never count), a little smaller than drawn so a graze is forgiven. One jump goes 0.32 high; low things are
lower than that, long things are as long as about three quarters of a jump at the speed they were made for (one jump
never clears them, a double jump does), hanging things end 0.24 above the ground (standing bumps them, ducking passes).
Between two things there is always room to land and jump again. The physics runs in virtual time in fixed 10 ms steps; a
jump is applied the moment it reaches the app, and a jump just before landing is done on landing.

## Events

The page sends `new` (`name`, `control`: `tap`, `motion` or `body`, `body`: `step` or `hop`, `mode`: `one` or `two`;
while someone runs it puts the phone in line), `join`, `start` (a race starts alone), `jump`, `duck` (`on`: true / false;
`ms`: a short duck), `leave` (the line), `quit`. The status carries `players` (score,
bells, lives, out, ducking), `line`, `two`, `ways`, `best`, `record` and `sensor`.

## When someone wins or loses

A section of the settings, **🎉 When someone wins or loses**, all off by default: a sound (built in or your own WAV
files, on the show's speakers or the computer), the words said out loud or written across the lights,
and the show inputs for the Show effects app (bubbles, fog, snow…); the same as in the other games (see flying-reindeer's README).

**In this game:** a new record or best of the night is a win with its own words; winning a race, or still running when
the longest run is up, is a win; the last bump of a run alone is a loss. Stopping (or nobody jumping) does nothing.

## Theme packs

Everything that changes with the season is in `theme.mjs` (empty here: the Christmas reindeer, presents, snowmen,
chimneys, icicles, fir branches, garlands, bells, rooftops and snow): the runner's name, emoji and pictures, the colours,
which kinds of things are in the way (low, long and high, from a list that also has pumpkins, rocks, logs and spider
webs), what is picked up (bells, stars, hearts, coins, candy), what drifts in the back, the words and the phone's
buttons. The rules, settings and ways to play stay the same.

## Changes

- **Version 1:** the first version: running, jumping, double jumps and ducking, bells, three difficulties, one or three
  bumps, the best of the night and the record, a waiting line, two runners racing on two lanes, colours, snow and
  rooftops, the projector or screen mode and the 🎉 ending; ways to play: 👆 tap, 📱 the phone's motion (flick to
  jump, tilt to duck) and 🧍 the body sensor (steps or hops).
- **Version 2:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame
  rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the
  settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are
  ignored); a phone in line whose page is closed (or locked) leaves the line within about 20 s, the player tells the
  app, instead of the page saying "still here" every 5 s (`turns.mjs`, the same in every app where phones take turns);
  the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 3:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
