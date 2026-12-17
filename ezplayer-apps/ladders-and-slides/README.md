# Ladders and Slides

*Made by Gregório Ribeiro (coristina).*

A Christmas race over a winding board on a matrix of the show, played from phones: 2 to 4 players roll the dice
in turn, their tokens hop square by square along the path, candy-cane ladders lift them up and icy slides drop them
down, and the first token on the last square (the twinkling star) wins. The computer fills the empty seats, so one
visitor alone can race the computer. Anyone else who opens the page watches the game.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). The player creates an instance and gives it a token. Open the instance's settings page (the
gear on the Apps tile) on the home network so the models can be listed, pick the matrix and Save. Settings are saved
to the instance's private `settings` document and re-read between games.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## How it is built

Plain Node (22+), no dependencies, built like the other ShowPlay game apps.
- `game.mjs`: the rules, the boards and the drawing, with nothing about the player's API;
- `player.mjs`: the part that talks to the player, the same in every ShowPlay game app (settings, the matrix, the
  phones' events, the overlay lease while a game is on, released between games, and the app's status);
- `main.mjs`: starts the two together; `page/` is the phones' page and `config/` the settings page (built from
  `_src/`).

## The boards

Three original boards, each with its own fixed set of ladders and slides: **Long** 10 x 10 = 100 squares (8 ladders,
9 slides), **Medium** 8 x 8 = 64 (6 and 6) and **Short** 6 x 6 = 36 (4 and 4). Square 1 is at the bottom left and the
path winds row by row (left to right, then right to left) up to the last square at the top. Every token starts on
square 1.

On the lights the board is drawn as big as fits, centred: dark blue and purple squares (with a thin black grid when
they are 4 pixels or more), slides as pale-to-deep blue bands of ice, ladders as two rails striped red and green with
white rungs (one striped line on small squares), the last square twinkling gold. Tokens share a square side by side;
on squares under 4 pixels they take turns blinking. The token whose turn it is pulses; a rolled token hops square by
square, then climbs or slides along the line. A strip on top (when there is room) shows the colour of whose turn it
is. "Fits the matrix" picks 100 squares when each gets 2 pixels or more, else 64 or 36, and 100 squares of one pixel
each on a 10 x 10 matrix (the smallest). On a projector or a screen (📽️ setting) edges are drawn smooth.

## Configure

- **Matrix**: any model at least 10 x 10 pixels.
- **Board**: fits the matrix, long, medium or short. It is the board the phones offer first; the phone that opens a
  game can pick another.
- **Most players** in a game (2 to 4) and **computer players fill the empty seats** (on by default; off, a game needs
  two phones).
- **Exact roll to finish**: a roll that goes past the last square bounces back the rest of the way (off: any roll that
  reaches it wins).
- **A 6 rolls again** (at most 3 rolls in a row).
- **Colours** of players 1 to 4.
- **Seconds to roll** (20): then the dice roll by themselves; a player who misses two turns in a row is taken over by
  the computer. **Seconds to wait for players** (45) and **of party at the end** (8).
- **How the matrix is seen** and **When someone wins or loses**, as in the other games.
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## Play

Type a name, pick the board and how many players (or **Me vs CPU**), and tap **New game**. Friends tap **Join the
game** on their phones; the game starts when the seats are full, when the opener taps **Start now**, or when the wait
is over, with the computer in the empty seats. On your turn tap the big **🎲 Roll** button (or press Space); the
phone shows the dice and a small copy of the board, the squares of everyone and what happened. At the end the winner's
token blinks on the star and the matrix turns into a party in the winner's colour, then goes back to the show.

**📱 Shake to roll:** on a phone with motion sensors and a page opened over https, a small **📱 Shake to roll** switch
appears under the Roll button. Switch it on (an iPhone asks for the motion permission on that tap) and on your turn a
clear shake of the phone (two hard jolts within a moment) rolls the dice, once per turn. The 🎲 Roll button and Space
keep working too; the phone sends the same `roll` message either way.

Only one game at a time; while it is on, other phones watch and can start the next one when it ends. **Leave the
game** hands your token to the computer; when every phone has left, the game ends with no winner.

## Events

The page sends `new` (`seats` 1-4, `board` auto/10/8/6, `name`), `join` (`name`), `start`, `roll` (`game`, `n`),
`quit`, and `here` while it waits for players.

## When someone wins or loses

A section of the settings, **🎉 When someone wins or loses**, all off by default (a sound, the words said out loud
and/or written across the lights, the show inputs for the Show effects app), the same as in Four in a Row; its README explains
each part. The words can use `{winner}`, `{colour}` and `{score}` (the rolls the winner took).

**In this game:** a win is a person reaching the star first (a token the computer took over still counts for its
person); a loss is a computer player winning. A game everyone left does nothing.

## Changes

- **Version 1:** the first version: 2 to 4 phones and computer players, three original boards (100, 64 and 36
  squares), exact finish and roll-again-on-6 rules, turn timer with auto-rolls, 📱 shake to roll as well as the
  Roll button, the template's ending, statistics, projector and access settings.
- **Version 2:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame
  rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the
  settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are
  ignored); a waiting player whose page is closed is taken out when the player says the page is gone (the phones no
  longer say "here" every 5 s); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 3:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
