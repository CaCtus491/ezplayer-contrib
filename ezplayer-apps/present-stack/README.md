# Present Stack

*Made by Gregório Ribeiro (coristina).*

A falling-block puzzle on a matrix of the show. Wrapped presents of 4 squares (7 shapes, each in its own gift paper with
a lighter ribbon across every square) fall one at a time into the sleigh, and a visitor slides and turns them from the
phone so they fill whole rows. A full row flashes gold and is **delivered**: it sparkles away and the rows above drop.
The presents fall faster level by level. Play **🎁 Alone**, or **👥 Versus**: two phones, two sleighs side by side on the
matrix (or one on each of two matrices), where clearing 2 or more rows at once sends rows of coal to the other sleigh.
The last one standing wins.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one holding `ezapp.json`). Open the instance's settings page (the gear on
the Apps tile) on the home network, pick the matrix and Save. Settings are re-read between games.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models (the second matrix's name is typed in its box); everything else works, the second matrix included. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## Play

Type a name, pick **🎁 Alone** or **👥 Versus** and tap **New game**. Versus opens a lobby (30 s by default): a friend
opens the page and taps **Join the game**, and the game starts at once; **Start now** (or nobody joining in time) plays
alone. Then a 3-second count-in, and the presents start to fall.

- **◀ ▶** move (held: they repeat), **⟳** turns, **▼** falls faster while held (1 point a row), **⤓** drops it at once
  (2 points a row), **Hold** puts the present aside for later (or swaps it with the one aside), once per present.
- The **pad** above the buttons takes swipes: drag left and right to move (a column every finger's width), tap to turn,
  swipe down to drop, swipe up to hold.
- A keyboard: ← → move, ↑ or X turn, Z turns the other way, ↓ falls faster, space drops, C holds.
- Rows: 1, 2, 3 or 4 at once score 100, 300, 500 or 800 times the level. Every 10 rows (a setting) is the next level,
  and each level falls 20% faster.
- The phone shows the present held, the next 3, the level, the rows and the scores; the matrix shows the sleigh with a
  faint outline where the present will land, and, where the matrix is wide enough, a side panel with the next present,
  the one held and the score in small digits.
- Versus: both sleighs get the same presents in the same order. Clearing 2 rows sends 1 row of coal, 3 send 2, 4 send 4
  (each lot with one gap to clear it through). Coal on its way shows as a red mark on the sleigh's wall and arrives when
  your next present lands without clearing a row; clearing rows first cancels coal on its way. A friend who leaves
  hands the game over to the other, who plays on alone.
- Others who open the page while a game is on see the names and the scores.

When a sleigh is full the stack fades row by row from the top, then a short party of confetti in the presents' colours
(brighter on the winner's sleigh). Alone, the score is kept for the **best of the day** (the 5 best, shown on the phones
at the end and kept across restarts). A game nobody plays for a minute (a setting) ends by itself.

While a friend may join, and in the count-in, the matrix is never dark: a soft glow drifts through the presents'
colours and a few presents slowly stack up by themselves in the sleigh.

### Ways to play

**Play with** shows the ways the phone and the show allow:
- **👆 Finger**: the buttons, the pad and the keys.
- **📱 Tilt**: tilt the phone left or right to move the present (tilted further, it moves faster), shake it to drop;
  the ⟳ and Hold buttons still work. Offered when the owner allows it (on by default), the phone has motion sensors and
  the page is opened in **https**; on an iPhone the visitor allows it once.
- **🧍 Body**: with the body sensor (the radar some other games use), the falling present follows where the player
  stands: step left or right and it slides one column at a time to that side of the sleigh; the phone keeps ⟳, ▼, ⤓ and
  Hold. In a versus game each player has their own half of the play area. Offered only when the app's sensor answers.

## Configure

- **Matrix**: any model at least 10 x 12 pixels. The sleigh is drawn as big as fits: 20 rows when they fit, fewer (16
  at the least) to give each square more pixels, 12 on a very low matrix; the ribbons show from 3 pixels a square.
  Examples: 64 x 32 gives 16 rows of 2-pixel squares with a side panel; 32 x 64 gives 20 rows of 3-pixel squares.
- **Width of the sleigh** (8 to 12 squares, 10 by default; narrower only on a matrix too narrow for it).
- **Speed** (gentle, normal, quick), the **starting level** (1 to 10) and the **rows for the next level** (10).
- **👻 Show where the present will land** (on).
- End a game nobody plays after (60 s); seconds of result at the end (8).
- **👥 Versus**: allowed (on), **coal** for 2 rows or more (on), seconds a friend has to join (30) and an optional
  **second matrix**: one sleigh on each matrix (the rows are the fewer of the two). Left empty, both sleighs share the
  matrix above (as big as fits side by side). If the second matrix cannot be had, both go on the first.
- **📱 Phones can play by tilting and shaking** (on).
- **Colours** of the 7 shapes and of the coal.
- **Body sensor** (optional): its address and play area, as in the other games.
- **📽️ How the matrix is seen** (Auto, LED lights, a projector or a screen).
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## How it is built

Plain Node (22+), no dependencies, the same parts as every ShowPlay game app:
- `rules.mjs`: the rules alone: the 7 shapes and their turns, a fair shuffled bag (the 7 shapes, then the next 7
  shuffled; a versus game gives both sleighs the same seed), our own small table of nudges for a turn against a wall or
  the stack (in place, one to the side, one up, both, then two to the side), half a second to slide once a present
  touches down (given again by a move or a turn, 15 times at most), flashing rows, coal, levels and the score. The
  phones' page takes the same file for the shapes.
- `game.mjs`: the game: the lobby, the count-in, the players, the ways to play, the end, the best of the day and the
  drawing on the lights; `theme.mjs`: the season (the shapes' colours, the title, the greeting, the words for the
  presents and the coal, the sleigh's colour).
- `player.mjs`, `ending.mjs`, `audio.mjs`, `inputs.mjs`, `lights.mjs`, `sensor.mjs`, `stats.mjs`, `screen.mjs`: the parts
  shared by every ShowPlay game; `main.mjs` starts them and gives the game the player's app library for the second
  matrix, whose lease the game opens itself (exclusive, like the first) and closes when the game is over.

The phone sends only what to do; the app decides. The status carries, for each player, the score, rows, level, the next
3 presents, the one held, the coal on its way and whether the sleigh is still going (not the squares: the game is
watched on the lights).

## Events

The page sends `new` (`mode`: `alone` or `versus`, `name`, `control`: `finger`, `tilt` or `body`), `join` (`name`,
`control`), `start` (the lobby now), `act` (`a`: `left`, `right`, `cw`, `ccw`, `softOn`, `softOff`, `drop`, `hold`; the
phone repeats `softOn` every 300 ms while ▼ is held, and falling faster stops 650 ms after the last one) and `quit`. The
manifest asks for 3000 events a minute and 15 a second per phone.

## When someone wins or loses

The shared section **🎉 When someone wins or loses** (all off by default): a sound, the words said out loud and/or
written across the lights, and the show inputs for the Show effects app (bubbles, fog, snow…); see the pong README for
each part. **In this game:** a win is the last one standing in a versus game; alone, a new best of the day is a "record"
and any other end is a "loss" (the words "All wrapped up: {score} points."). The words can use `{winner}`, `{score}`
and `{greeting}`. A game stopped, left by everyone or that nobody played does nothing.

## Theme packs

`theme.mjs` (empty here: Christmas) can give the shapes' default colours (`colors`: `color1` to `color7`, `coal`), the
`title`, the `greeting`, the words `look` ("presents"), `one` ("present") and `junk` ("coal"), and the `sleigh` colour.
The rules, the settings and the ways to play stay the same.

## Changes

- **Version 1:** first version: presents of 4 squares with ribbons falling into the sleigh, a fair bag, turns with
  nudges, flashing rows, levels, soft and hard drop, hold, the landing outline, the next present and the score on the
  phone and on a wide matrix, 🎁 alone and 👥 versus (coal, on one matrix or two), finger, swipes, keys, 📱 tilt and
  shake, 🧍 the body sensor, the gentle look while waiting, the fade and the party at the end, the best of the day and
  the 🎉 ending.
