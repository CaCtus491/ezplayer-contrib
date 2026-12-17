# Slide the Picture

*Made by Gregório Ribeiro (coristina).*

A sliding picture puzzle on a matrix of the show. A Christmas picture is cut into **3 x 3, 4 x 4 or 5 x 5 tiles**, the
bottom right tile is taken out, and the others are shuffled. A visitor slides the tiles back from their phone, one
next to the gap at a time, until the picture is whole: then the missing tile drops into its place, the whole picture
shines, the lights celebrate with sparkles and a running chase round the edge, and the time and the number of moves
are written on the lights. The phones keep the **best time of the night** and the **record** (kept across nights),
for each size.

The shuffle is made only by legal moves from the finished picture, so every puzzle can be solved; it is never already
solved, and it is always at least a set distance from solved (the sum of how far each tile is from its place).

## The pictures

13 Christmas pictures, all drawn in code (shapes, not pixels), so each one is redrawn for the size of the board: a
16 x 16 corner of a small matrix, a 64 x 32 matrix or a projector. Each has a name:

🎄 The decorated tree · ⛄ The snowman · 🛷 The sleigh of presents · 🏠 The gingerbread house · 🕯️ The candle wreath ·
🧦 The stockings on the fireplace · 🏘️ The starry village · 🐧 The penguin family · 🦌 The reindeer in the snow ·
🎁 The pile of presents · 🔴 The shiny baubles · 🏡 The winter cabin · 🔔 The golden bells

A picture is drawn on a stage: its subject in a square standing at the bottom middle, its sky, ground, snow and stars
over the whole stage, so a wide board gets a wider scene instead of a stretched one (a board is at most twice as wide
as high). On LEDs every pixel is 2 x 2 samples (soft edges that keep a small picture readable); on a projector or a
screen (📽️ the display setting) 3 x 3, with more pixels, a little bevel on the tiles and smooth letters.

The app also has 13 pictures for other seasons, ready for theme packs: a glowing pumpkin, bats and the moon, painted
eggs, a spring bunny, a big heart, a birthday cake, fireworks, a stars and stripes pattern (no flag), tulips, wedding
bells, a dove of peace, a carnival mask and a harvest turkey.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). The player creates an instance and gives it a token. Open the instance's settings page (the
gear on the Apps tile) on the home network so the models can be listed, pick the matrix and Save. Settings are saved
to the instance's private `settings` document and re-read between games.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## Configure

- **Matrix**: any model at least 12 x 9 pixels. A tile needs at least 3 x 3 pixels, so only the sizes that fit are
  offered (a 12 x 9 matrix: only 3 x 3; 16 x 12: up to 4 x 4; 32 x 16 and more: all three).
- **🧩 Tiles**: the phone picks (the default), or always 3 x 3, 4 x 4 or 5 x 5. **How mixed up**: a little, normal or very.
- **🖼️ Pictures**: the phone picks from a gallery (small pictures of the allowed ones, and 🎲 a surprise), a random
  picture each game (never the same twice in a row), each picture in turn, or always the same picture. **Pictures
  that can come up**: untick the ones you do not want (nothing ticked: all of them).
- **💡 Hints** a game (3; 0 switches them off) and **👀 Peeks** a game (2; the finished picture for 3 seconds).
- **🔢 Numbers on the tiles** on the lights (off; a help: on the phones a switch always shows them) and **thin lines
  between the tiles** (on).
- **Playing together**: 🏁 **Race** and 🤝 **Team** (both on), the **seconds to wait for friends** (30), the team's
  **cooldown** (1 second), the **waiting line** (on), the **longest game** (5 minutes; a turn when taking turns), the
  **seconds of celebration** (10).
- **📱 Tilting** and **🧍 the body sensor** as ways to play (both on); the colours of the hint and of the celebration.
- **📽️ How the matrix is seen** (LED lights, a projector or a screen, or Auto), **🎉 When someone wins or loses**
  and the **body sensor** section: as in the other games.
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## Play

Type a name, pick **Alone**, **Race** or **Team**, the size and the picture (when the settings let the phone pick), and
tap **New game** (or **Get in line** while someone plays). The lights show the picture whole, the missing tile fades
away, and the tiles fly to their shuffled places; then the clock starts.

The phone shows the board as it is on the lights. **Tap a tile** next to the gap to slide it in; a tile further along
the gap's row or column slides the whole row up to the gap (one move for each tile). Or **swipe** on the board, use
the **arrow pad** under it (big buttons) or the **arrow keys**: the tile next to the gap moves the way of the arrow.
Tiles that can move have a light edge. **💡 Hint** makes the best next tile blink on the lights and on the phone for 3
seconds; **👀 Peek** shows the finished picture for 3 seconds; **🔢 Numbers** writes each tile's number on the phone's
board (tile 1 goes top left, then along the rows).

- **Alone**: one phone plays, the others wait in the **line** (up to 12; a phone whose page is closed leaves the line within
  about 20 seconds; when a game ends, the first in line starts by itself). A game ends when the picture
  is whole, when the longest game is over (time is up: a loss), or when the phone stops; nobody moving for 90 seconds
  ends it too.
- **🏁 Race**: 2 to 4 phones get the **same shuffle**, each on its own part of the matrix: side by side, one over the
  other, or a 2 x 2 grid (with 3 players the fourth place shows the picture to make), whichever gives the biggest
  boards; each board has a dot of its player's colour in its corner. The first to finish wins; at the time limit the
  one with the most tiles in place wins. If the matrix is too small for that many boards, they **take turns** on the
  whole matrix with the same shuffle, and the fastest wins (fewer moves for the same time). Someone leaving is taken
  out; the race goes on for the others.
- **🤝 Team**: up to 4 phones on **one board**, everybody moving any tile; after a move a phone waits a moment (the
  cooldown), so nobody plays alone and taps from two phones do not trip over each other. A tile someone else has just
  moved away from the gap is refused with a word. The tile just moved is outlined on the lights in the colour of the
  phone that moved it. *Why not a row or a colour of tiles for each phone?* Because then the game stalls whenever the
  tile that must move belongs to somebody else: one shared board with a short wait is easier to understand and keeps
  everybody busy. A team's time is a win but not a best of the night.

A race or a team starts with a **lobby**: the others tap **Join the game** on their phones; the first phone can tap
**Start now**, and the game starts by itself after the wait (alone, if nobody joined) or when 4 have joined.

### Ways to play

Before **New game** the phone asks **Play with** (only when there is more than one choice; kept on the phone):
- **👆 Tap** (the default): taps, swipes, the arrow pad, keys.
- **📱 Tilt**: tip the phone left, right, forward (top away from you) or back by about 20 degrees: the tile next to the
  gap slides that way; come back level (within 9 degrees) before the next one. The way the phone is held when the game
  starts is "level". Taps still work. It needs the page opened in **https**; on an iPhone the visitor allows it once.
- **🧍 Body**: with the body sensor (an ESP32 with an HLK-LD2450 radar, see `body-sensor/`), shown only when it is set up
  and answers. A step of an eighth of the play area (about 40 cm with the usual settings) left or right slides a tile left or right; a step towards the lights slides one
  up, a step back slides one down (`sensor.mjs`'s step turns, the same as the snake game's). In a race, each body
  player has their own part of the play area, left to right.

## How it is built

Plain Node (22+), no dependencies, the same parts as every ShowPlay game app:
- `game.mjs`: the rules and the drawing, with nothing about the player's API;
- `puzzle.mjs`: the puzzle: boards, legal moves, shuffles, solvability (counting tiles out of order, and on a 4 x 4 the
  gap's row), and the solver for the hints;
- `pictures.mjs`: the pictures (a small drawing engine of filled shapes, sampled for soft edges, and each picture's
  drawing); the same file is put into the phones' page, so the gallery and the phone's board are the same drawings;
- `player.mjs`: the part that talks to the player (settings, the matrix, the phones' events, the overlay lease while a
  game is on, released between games, and the app's status);
- `main.mjs` starts the two together; `page/` is the phones' page and `config/` the settings page (both built from
  `_src/`); `theme.mjs`: everything that changes with the season (empty here: Christmas); `turns.mjs`: the waiting line (the same
  in every app where phones take turns).

**Hints.** On a 3 x 3 board the hint is the first move of a shortest solution, from IDA* guided by the Manhattan
distance plus linear conflicts (the tests check every hint against a full table of all 181,440 boards: each one brings
the board exactly one move nearer). On 4 x 4 and 5 x 5 boards a weighted A* with the same guide finds a good (not the
shortest) way within a limit of work (about a tenth of a second at most); the way is kept while the player follows the
hints, and when nothing is found in time the hint follows the board's own history back to solved (with its loops cut
out), so following hints always ends with the picture whole.

**Status for the projector.** The status carries `title` (the picture's name), `players` (name, `score` = tiles in
place, `taps` = moves, `secs`, `done`, `out`, `colour`), `turn`, `line` (names), `winner`, `winners`, `best` (seconds)
and `bestName`, `lobbyEndsAt`, so the host panel's projector screen shows them as for the other games; and for the
phones `boards` (tiles, moves, hints and peeks left, the hint), `n`, `pic`, `aspect`, `gallery`, `sizes`, `record`,
`playAt`, `endsAt`, `ways` and `sensor`.

## Events

The page sends `new` (`name`, `mode`: `solo`, `race` or `team`, `size`: 3, 4 or 5, `pic`: a picture key or empty,
`control`: `tap`, `motion` or `body`; while someone plays it puts the phone in line), `join`, `start` (the first phone
in a lobby), `move` (`tile`: the tile's number from 0), `dir` (`up`, `down`, `left`, `right`), `hint`, `peek`, `still`
(in line, still here), `leave` (the line) and `quit`.

## When someone wins or loses

A section of the settings, **🎉 When someone wins or loses**, all off by default: a sound, the words said out loud or
written across the lights, and the show inputs for the Show effects app (bubbles, fog, snow…); the same as in the other games (see
flying-reindeer's README). **In this game:** a picture made whole is a win (the first in a race, the fastest when taking
turns, a team), with `{score}` the time; the best time of the night is a win with its own words; the time running out
alone is a loss. Stopping (or nobody moving) does nothing.

## Theme packs

Everything that changes with the season is in `theme.mjs` (empty here: Christmas). A pack names its own set of pictures
from the library by key (`pictures`), may rename them (`picNames`), and sets the emoji, the words between games, the
players' and the sparkles' colours and the ending's words; `theme.mjs`'s header lists every key and the pictures of the
library. A pack should also give the settings fields `pictures` and `fixedPicture` the same list. The rules, settings and ways to play stay the same.

## Changes

- **Version 1:** the first version: 3 x 3, 4 x 4 and 5 x 5 puzzles of 13 Christmas pictures drawn in code (and 13 more
  for theme packs), always solvable shuffles, the missing tile dropping in, the shine and the celebration, the time and
  moves on the lights, the best of the night and the record for each size; alone with a waiting line, a race of 2 to 4
  phones (side by side or taking turns), a team on one board; hints (IDA* on 3 x 3, weighted A* on bigger boards),
  peeks, numbers and borders; pictures picked by the phone from a gallery, at random, in turn or fixed; the projector or
  screen mode and the 🎉 ending; ways to play: 👆 tap, swipe and arrows, 📱 tilting the phone and 🧍 the body sensor.
- **Version 2:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame
  rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the
  settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are
  ignored); a phone in line whose page is closed leaves the line within about 20 s, the player tells the app, instead of
  the page saying "still here" every 5 s (`turns.mjs`, the same in every app where phones take turns); the matrix and
  the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 3:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
