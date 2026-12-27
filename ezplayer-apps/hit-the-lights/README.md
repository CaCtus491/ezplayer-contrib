# Hit the Lights

*Made by Gregório Ribeiro (coristina).*

A reaction game on the show's own props. The host picks 3 to 12 props (models or groups: the big tree, the star, the
deer…), each with a colour. During a game one prop at a time lights up for a moment; the phone shows one big button per
prop, in the prop's colour and with its name, and the player taps the matching button while the prop is lit. The
moment gets shorter with every target. Look at the props, not at the phone: the phone never tells which one is lit.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). Open the instance's settings page (the gear on the Apps tile) on the home network so the models
and groups can be listed, add the props and Save. Settings are saved to the instance's private `settings` document and
re-read between games.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## How it is built

Plain Node (22+), no dependencies.
- `game.mjs`: the rules, the props' colours (`propColours`) and the optional matrix drawing, with nothing about the
  player's API;
- `props-player.mjs`: the part that talks to the player. It is `player.mjs` (the games' clock, phones, ending,
  statistics) joined with the way the props apps (`props/`, `play-the-lights/`, `multi.mjs`) light models: it reads
  the show's groups from the player (`/api/ezp/overlays/targets?groups=1`, as the settings page does), finds each model's pixels (`models.mjs`, the same file as in the props apps), and while a game is
  on holds an exclusive overlay lease on every model of the game's props, each filled with one colour (black between
  targets). With a matrix chosen it also holds a lease on the matrix for the score. All leases are closed between games
  (and while a duel waits for its second phone), so the props go back to the sequence;
- `player.mjs` is kept as in every game app (its helpers are used; its `run` is not);
- `main.mjs`: starts the two together; `page/` is the phones' page and `config/` the settings page.

## Configure

- **Props**, one a line: `icon name | models or groups, separated by commas | colour`. The colour is optional: a word
  (green, gold, blue, white, pink, cyan, purple, orange, lime, red, magenta, ice, violet, yellow) or `rrggbb`; without
  one the props get green, gold, blue, white, pink… in turn. Tap a model or group in the list under the box to add it
  (on an empty line it makes a whole prop line). 3 to 12 props, up to 64 models each; a prop none of whose models is in
  the show is left out, and with fewer than 3 the phones say the game is not configured.
- **How long a target stays lit at the start** (2000 ms) and **the shortest it gets** (700 ms): each target is 7 %
  shorter than the one before.
- **Misses allowed** (3).
- **⚠️ Bad targets** (off): about one target in five strobes red instead; tapping anything during it is a miss, letting
  it pass gives 5 points.
- **⚔️ Duels** (on): two phones play the same targets.
- **Longest game** (3 minutes) and **seconds of result** (8).
- **A matrix for the score** (optional): the score (two in a duel) and the misses, the lit target as a block of its
  colour with a bar for the time left, a red strobe with a cross for a bad target, the 3-2-1 and the result. Any matrix
  of at least 8 x 8; on a projector or a screen it is drawn with more pixels. A missing matrix is only logged.
- **🧍 Body sensor** (optional): the address of the body sensor (`body-sensor/`: an ESP32 with an HLK-LD2450 radar),
  the width of the play area, where it starts and ends (metres from the sensor) and whether the sensor faces the players
  (on: their left is its right), the same fields as in Catch the presents. Empty: no sensor, the phones play with the
  buttons only.
- The **🎉 When someone wins or loses** section.
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## Play

Type a name, pick **Alone** or **Duel**, and tap **New game**. For 3 seconds the props light up one by one in their
colours (learn who is who), then the targets start. Tap the lit prop's button: a hit scores 10 to 100 points, more the
faster it is, and the prop flashes white. A wrong button, a tap with nothing lit, or a target let go dark costs a miss
(the props flash red and the phone buzzes). A tap up to a quarter of a second after the prop goes dark still counts,
for the phone's message to arrive. The keys 1 to 9, 0, - and = tap the props in order on a computer.

Alone, the game ends at the misses allowed (game over) or when the time is up (a win); a score above the day's best is
a new record. In a duel the second phone taps **Join the duel**; both play the same targets and the first right tap
scores. A wrong tap costs that player a miss and locks them out of that target, a target nobody hits costs nothing. The
first player out of misses loses; at the end of the time the higher score wins.

Only one game at a time; other phones see the score and can start the next game when it ends.

### 🧍 Run to the prop (body sensor)

With a body sensor set and answering, the phone shows **Play with: 👆 Buttons / 🧍 Run to the prop** (only for **Alone**;
a duel is always played with the buttons). With **Run to the prop** the props are zones: in the order of the settings'
list they split the sensor's play area (its width) into equal strips, the first prop the leftmost and the last the
rightmost as the players see them, so list the props in the order they stand across the yard. The person nearest the
middle when the game starts is the player (one at a time); the sensor then follows them.

When a prop lights up, run and stand in front of its zone: being there for 0.3 s in time is a hit, and the reaction
time is when you got there. When the time is up, standing in another zone (or out of the sensor's sight) is a miss.
A bad target (red strobe): still standing in its zone when it ends is a miss, being elsewhere gives 5 points. A target
stays lit 1 s plus twice the time set for the buttons (2 s gives 5 s, 0.7 s gives 2.4 s), and never lights the zone you
already stand in. The phone shows the props as a map with the zone you stand in outlined; its buttons do nothing. Nobody
in sight for 20 s, or the sensor silent for 5 s, ends the game (not counted). If the sensor is not answering when the
game starts the phone says "The body sensor is not answering: play with the buttons."

`props-player.mjs` calls `game.sense(now)` every frame, just before `game.step(now)`: it polls the sensor (every 50 ms
during a body game, once a second otherwise so the phones know whether it answers) and keeps the player's zone.

## Events

The page sends `new` (`name`, `mode`: `solo` or `duel`, `control`: `tap` or `body`), `join` (`name`), `tap` (`i`: the prop, `game`), `quit`.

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

**In this game:** alone, a new best score (since the app started) is a record; playing until the time is up is a win;
running out of misses is a loss. In a duel the winner wins (a draw does nothing). Stopping or leaving does nothing.

## Changes

- **Version 1:** first version: 3 to 12 props with their colours, targets that get shorter, misses, bad targets, duels,
  an optional matrix for the score, the ending, and 🧍 run to the prop with the body sensor (props as zones across the
  play area).
- **Version 2:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame
  rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the
  settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are
  ignored); a waiting player whose page is closed is taken out when the player says the page is gone (the phones no
  longer say "here" every 5 s); the show's groups come from the player (`/api/ezp/overlays/targets?groups=1`) instead of
  the xLights layout file; the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 3:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
