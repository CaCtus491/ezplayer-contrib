# 🎴 Dominoes

*Made by Gregório Ribeiro (coristina).*

Double-six dominoes on a matrix of the show, played from phones: 2, 3 or 4 players, or four in two pairs (partners sit
opposite). Each player's tiles are on their own phone; the line of play, whose turn it is, how many tiles each player
holds, the boneyard and the score are on the lights. The computer takes the empty seats, so one visitor can play the
computer, or four friends can play together.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). Open the instance's settings page (the gear on the Apps tile) on the home network so the
models can be listed, pick the matrix and Save. Settings are saved to the instance's private `settings` document and
re-read between games.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## Playing

1. A visitor types a name, picks how many play (**2**, **3** or **4**; with four, **🤝 Two pairs** or **🙋 Each alone**;
   and **🦴 Draw** or **✋ Block** when the settings let the phone choose) and taps **🎴 Open a table**.
2. Friends tap **🪑 Take a seat** on their phones. Someone at the table taps **▶️ Start now**, or the time to wait runs
   out: the computer takes the empty seats. A full table starts by itself.
3. Each phone shows its own seven tiles. On your turn the tiles that fit light up: tap one. When it fits both ends, two
   big buttons ask which: **◀ Left end** or **Right end ▶** (in the colours of the two ends on the lights).
4. Nothing fits? **🦴 Draw a tile** (Draw), or **✋ Pass**; when you can neither play nor draw, the pass is made for you
   after a moment.
5. Between hands every phone shows what was scored and the tiles left in each hand; the next hand is dealt by itself
   after a few seconds, or at once with **🔀 Shuffle and deal the next hand** (or a shake of the phone, see below).

A visitor can also take a computer's seat during the game (**🪑 Take a computer's seat**): the hand carries on.

## The rules

- **The set:** double six, 28 tiles. Seven each; the rest is the **boneyard** (with four players every tile is dealt).
- **The first hand** is opened by whoever holds the **double six**, with it (or the highest double dealt; with no double
  at all, the highest tile). Later hands are opened by the last hand's winner, with any tile.
- **A turn:** lay a tile with a number that matches one of the line's two open ends. Doubles stand across the line.
- **Draw** (the default): when no tile fits, take tiles from the boneyard until one does; pass only when it is empty.
  **Block:** when no tile fits, pass.
- **Going out:** the first to lay their last tile wins the hand and scores the **pips left in the others' hands**
  (in pairs: in the two opponents' hands).
- **Blocked:** when nobody can play, the hand ends; the player (in pairs: the pair) with the **fewest pips** in hand
  scores the pips of the others. A tie for the fewest scores nothing.
- **The match:** the first to the target (**50**, **100** or **150** points) wins, with the party on the lights.

## On the lights

- **The line of play** always fits: it runs left to right, turns at the edge and comes back under itself, and the tiles
  get smaller as it grows (from big tiles with pips down to two coloured pixels a tile on a 16 x 16 matrix). Its two open
  ends blink, with a bar on their open side: **the left end in cyan, the right end in pink** (the same colours as the
  phone's ◀ and ▶ buttons). The tile just laid shines for a moment.
- **Coloured pips** (on by default): each number has its own colour, on the lights and on the phones; on the smallest
  matrices, where no pips fit, a half is simply its number's colour.
- **Whose turn:** a frame round the line in that player's colour (a pair's colour in pairs), pulsing.
- **The tiles each holds:** under the line on square and small matrices (with the boneyard), or beside it with the
  names on wide ones, with the score and the target.
- **Between hands:** DOMINO or BLOCKED, the points scored and the score of the match, in the sides' colours.

## Time, the computer and leaving

- **Seconds for a turn** (30): when they run out, the computer plays for the person (the normal computer's tile, or a
  draw and a pass). After **turns run out in a row** (2) the computer takes the seat; any tap from that phone takes it back.
- **🤖 How well the computer plays:** **😊 Easy** often lays any tile that fits; **🙂 Normal** gets rid of its heavy
  tiles and doubles first and keeps tiles that fit the new ends; **😈 Hard** also remembers who passed on which numbers,
  counts the tiles it has not seen, and leaves ends its opponents are unlikely to follow (more so when one of them is
  close to going out), and ends its partner can follow. In tests (2 players, matches to 50) Normal beat Easy about 62%
  of the time and Hard beat Normal about 60%.
- **When a player leaves the table:** **🤖 the computer plays on for them** (the default; a visitor can take the seat),
  or **🏁 the match ends**. When every person has left, the match ends at once and the lights go back to the show.

## 📱 Phone sensors and 🧍 the body sensor

- **📱 Shake to shuffle** (on by default): between hands, a clear shake of the phone shuffles and deals the next hand,
  like the button (the shuffle itself is the app's, with `crypto.randomInt`; the shake only says "deal now"). It is
  offered on phones with motion sensors over https, as a toggle under the hand's result. Tilting does not fit a tile
  game: picking a tile and an end needs precise taps, and a tilt could lay the wrong tile.
- **🧍 The body sensor** does not fit: the game is about private tiles chosen on each phone, which a position in front of
  the lights cannot choose.

## Fair play and privacy

The shuffle uses `crypto.randomInt`. The hands travel in the app's status, which every phone receives, so each hand is
**sealed** with a key only its own phone has (made on the phone and sent once, when taking a seat): a curious neighbour
cannot read the other hands from the page. (A seal for a party game, not banking cryptography.) The tiles left in every
hand are shown to all at the end of each hand, as at a real table.

## When someone wins

Like the other games: a sound (built in or your own WAV), the words said out loud and/or written across the lights, and the show inputs for the Show effects app (bubbles, fog, snow…). `{winner}` is the winner's name, or the pair's names (or
"The computer", which counts as a loss), and `{score}` the points, e.g. 104-66. The statistics of the host panel get
each match.

## Configure

- **Matrix**: any model at least 16 x 16.
- **When no tile fits** (🦴 Draw), or Block, or the phone that opens the table picks; **the match is played to** (100).
- **Players at a table, at first** (4), **🤝 two pairs allowed with four** (on), **seconds to take a seat** (60),
  **seconds for a turn** (30), **turns run out in a row before the computer takes the seat** (2), **when a player
  leaves** (the computer plays on), **🤖 how well the computer plays** (Normal).
- **🌈 Coloured pips** (on), **📱 shake to shuffle** (on), **seconds the score shows between hands** (10), **seconds of
  party** (10).
- **🎉 When someone wins or loses**: as in the other games (machines: the Show effects app).
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

A theme pack can change the title, the tiles' and pips' colours, the colours of the numbers, the seats, the two ends,
the table, the computer's names, the words on the lights and the ending words (`theme.mjs` lists the keys).

## How it is built

Plain Node (22+), no dependencies, like the other ShowPlay apps:
- `domino.mjs`: the tiles, the line of play (which end a tile fits, how it is turned) and the seal of the hands; the
  phone page includes it too.
- `game.mjs`: the table (seats, the lobby, turns, time, the computer), the rules and scoring, and the drawing on the
  lights (the line laid out to fit, the panel or strip, the score, the party).
- `theme.mjs`: the theme's keys (empty for Christmas). `player.mjs`, `ending.mjs`, `audio.mjs`, `inputs.mjs`,
  `lights.mjs`, `stats.mjs`, `screen.mjs`, `retired.mjs`: shared by every ShowPlay game.
- `_src/`: the phones' page and the settings (built into `page/` and `config/`).

## Changes

- **Version 1:** the first version: double-six dominoes for 2, 3 or 4 phones or two pairs, Draw or Block, matches to
  50, 100 or 150, the computer at three levels in the empty seats, the line of play that always fits the matrix, shake
  to shuffle between hands.
- **Version 2:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame
  rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the
  settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are
  ignored); a waiting player whose page is closed is taken out when the player says the page is gone (the phones no
  longer say "here" every 5 s); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 3:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
