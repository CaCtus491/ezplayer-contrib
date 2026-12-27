# Chess

*Made by Gregório Ribeiro (coristina).*

Chess on a matrix of the show, played from phones: against the computer (easy, normal or hard) or against a friend
whose phone joins from the same page. Anyone else who opens the page watches the game. All the rules are there: check,
checkmate, stalemate, castling on both sides, en passant, promotion, and the draws by threefold repetition, the
fifty-move rule and too few pieces to checkmate, with buttons to resign and to offer or accept a draw.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). The player creates an instance and gives it a token. Open the instance's settings page (the
gear on the Apps tile) on the home network so the models can be listed, pick the matrix and Save. Settings are saved
to the instance's private `settings` document and re-read between games.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## How it is built

Plain Node (22+), no dependencies, in the same shape as the other ShowPlay game apps (checkers above all).
- `engine.mjs`: the rules and the computer, written for this app: the moves (tested against the well-known move
  counts, "perft"), the short notation (e4, Nxf3+, O-O, e8=Q#), the position keys for repetitions, and the search;
- `game.mjs`: the game (players, turns, clocks, the end of a game) and the drawing on the lights, with nothing about the
  player's API;
- `player.mjs`: the part that talks to the player, the same in every ShowPlay game app (settings, the matrix, the
  phones' events, the overlay lease while a game is on, released between games, and the app's status);
- `main.mjs`: starts the two together; `page/` is the phones' page and `config/` the settings page (both built from
  `_src/`); `theme.mjs`: the colours and words a theme pack can change.

The status carries the moves allowed now (`steps`), so the phone needs no rules of its own, and `notices`: why a
phone's last request was refused, keyed by its client id, so only that phone shows it.

### The computer

- **Easy** plays a random legal move, with captures (the bigger the piece the likelier), promotions to a queen and a
  mate in one much more likely than the rest.
- **Normal** looks 3 moves ahead (alpha-beta), then follows the captures to the end so it does not stop in the middle
  of an exchange; it weighs the pieces (pawn 100, knight 320, bishop 330, rook 500, queen 900) and where they stand
  (tables made for this app: knights and bishops in the centre, pawns forward, rooks on the 7th row, the king safe
  behind its pawns while queens are on and in the middle in the ending), a bishop pair, and in a won ending it drives
  the lone king to the edge. It picks at random among the moves within a quarter of a pawn of its best.
- **Hard** deepens one move at a time (iterative deepening, the best move of each depth tried first, killer moves,
  a check looked at one move further) for up to 2 seconds a move, and always plays its best.
- The computer never stalls the lights or the phones: it thinks in slices of under 30 ms per frame and plays the best
  move of the last depth it finished. It sees repetitions coming, it promotes to whatever wins (a knight when only a
  knight mates), and with a chess clock it hurries when its own time runs low. Offered a draw, it takes it only when
  it is clearly behind (or after a long, level game).

## Configure

- **⏱️ Chess clock**: none (the default: a time for each move instead), or 5, 10 or 15 minutes each for the whole
  game, the computer's clock running too. Running out of time loses, unless the other side has only its king left
  (then it is a draw).
- **Without a clock: seconds for a move** (120; running out loses, with the same exception).
- **How the pieces look on the lights** (see below), the **colours** of the white pieces (warm white), the black
  pieces (red, as black does not show on LEDs), the light squares and the dark squares.
- **Seconds to wait for a friend** (90) and **of party at the end** (8).
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## On the lights

The board fills the matrix's shorter side (8 x 8 squares, each as many pixels as fit, at least 1), centred, white at
the bottom (a person playing black against the computer sees black at the bottom). A bar on each side, on the half of
whose turn it is, pulses in that side's colour; at the end the winner's bars flash and the winner's pieces blink.
The squares of the last move glow gold, a king in check flashes red on its square (and a checkmated king at the end),
the piece a player picks has a frame and the squares it can go to blink (the computer shows its piece and where it goes
just before it moves).

The pieces, by the size of a square (the legend):

| Square | A piece | A pawn |
| --- | --- | --- |
| 1 pixel | its side's colour, bright; the kings flash gold now and then | its side's colour, dim |
| 2 pixels | the square in its side's colour, the top right pixel in its kind's colour | the lower half |
| 3 pixels | a block in its side's colour with its kind's colour in the middle | a small pyramid |
| 4 pixels (or "always dots") | a disc in its side's colour with a dot of its kind's colour | a smaller disc, no dot |
| 5 pixels and more | a small picture of the piece in its side's colour, its top in its kind's colour | a small pawn |

The kinds' colours: **king gold, queen pink, rook blue, bishop cyan, knight green**. The pictures are 5 x 5 pixels on
squares of 5 to 7 pixels and 7 x 7 (made bigger in whole steps) from 8 pixels.

After a few seconds the end becomes a twinkling party in the winner's colour (a draw: all colours), then the matrix
goes back to the show.

## Play

Type a name, pick **The computer** (and how hard) or **A friend**, your pieces (**White**, **Black** or **Either**),
and tap **New game**; a friend taps **Join the game** on their phone and gets the other side. The phone shows a big
board with your side at the bottom, both players with their clocks and the pieces each has taken (with the material
lead, +2…), and the moves written down. On your turn tap one of your pieces (the ones that can move have a dashed
frame), then one of the marked squares: only legal moves are offered. A pawn that reaches the far row asks what it
becomes: queen, rook, bishop or knight. **🤝 Offer a draw** (once per move; the offer lapses when the other player moves
instead of answering), **🏳️ Resign** (tap twice).

A game ends at checkmate, stalemate, a resignation, a draw agreed, running out of time, or a draw by the rules:
the same position three times (the same side to move, the same castling and en passant rights), fifty moves each
without a capture or a pawn move, or too few pieces left for anyone to checkmate (kings alone, a king and one bishop
or knight against a king, or bishops all on squares of one colour). The draws by the rules are made at once, with no
claim needed. Only one game at a time; while it is on, other phones see it and can start the next one when it ends.

📱 **Phone sensors (tilt, shake)** do not fit chess: picking one of 64 squares needs a precise tap, and a tilt or a
shake could only move a cursor slowly or make a move by accident. 🧍 **The body sensor** does not fit either: chess is
a slow game of thinking, with no movement to play it with. Tapping is the only control.

## Events

The page sends `new` (`mode`: cpu or friend, `level`, `side`: w, b or any, `name`), `join` (`name`), `pick` (`sq`
0-63 or -1, `game`, `n`), `move` (`from`, `to`, `promo`: q, r, b or n for a promotion, `game`, `n`), `draw` (`act`:
offer, accept or decline, `game`), `resign` (`game`), `quit` (while waiting for a friend). Squares are numbered row by
row from the top left: 0 is a8, 63 is h1.

## When someone wins or loses

A section of the settings, **🎉 When someone wins or loses**, all off by default. Tick **When someone wins** and/or
**When someone loses**, then the parts you want:

- **🔊 Sound:** built in (a short fanfare for a win, a sad "wah wah wah waaah" for a loss, made by the app, no files
  needed) or your own WAV files (one for a win, one for a loss, on the player computer). Volume, and where it plays:
  the show's speakers through EZPlayer (at once, or mixed with the show's music), or the computer's own speaker. Another
  computer can play the sound too, as an EZPlayer listener of that audio bus.
- **🗣️ Say the words out loud:** after the sound, the computer's own voice says the words (Windows and macOS have
  voices; on Linux or a Raspberry Pi install `espeak-ng`). **Voice language** picks a voice of that language when the
  computer has one (`en` by default; `pt` for Portuguese). No voice: only the sound.
- **🔤 Write the words across the lights:** the words scroll once over the end of the game, on a darker picture.
- **The words** can use `{winner}` (the player's name, or "The computer"), `{colour}` (the winner's colour as a word:
  White, Red…) and `{score}` (the moves played). Write them in any language.
- **🫧 Machines** (bubbles, fog, snow, their lights…) are the **Show effects** app's. Whatever is ticked here, the
  game posts EZPlayer show inputs: `win`, `lose` and `end` (and `record` for a new best score), with the winner, their
  colour and the score. On the Apps card, map them to Show effects' inputs; its rules say which machine runs.

**In this game:** a win is a person winning (against the computer or a friend: checkmate, a resignation, time); a loss
is the computer winning. A draw or a player leaving does nothing.

## Theme packs

`theme.mjs` is empty for Christmas. A pack can set the colours on the lights (`colors`, `kindColours`, `lastColour`,
`checkColour`, `pickColour`), the phone's board (`phoneSquares`), the names (`white`, `black`, `cpu`, `cpuThe`,
`cpuIcon`), the words (`idle`, `youWin`, `winText`, `loseText`, and `endings`: how a game ends in words), and what falls
in the party (`back`). Its header lists them all.

## Changes

- **Version 1:** the first version: chess with all the rules on any matrix from 8 x 8 (pictures, discs or dots by the
  size of a square), the computer at three levels thinking in slices, a friend's phone, watching phones, the side to
  play, promotion chosen on the phone, draw offers and resigning, a chess clock or a time for each move, the move list
  and the pieces taken, and the shared parts of the other games (When someone wins or loses, statistics, the projector
  or screen display, Access).
- **Version 2:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame
  rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the
  settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are
  ignored); a waiting player whose page is closed is taken out when the player says the page is gone (the phones no
  longer say "here" every 5 s); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 3:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
