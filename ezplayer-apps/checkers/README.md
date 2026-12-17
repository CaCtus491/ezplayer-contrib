# Checkers

*Made by Gregório Ribeiro (coristina).*

Checkers (draughts, "Damas") on a matrix of the show, played from phones: against the computer (easy, normal or hard)
or against a friend whose phone joins from the same page. Three rule sets: 8 x 8 international/Portuguese, 8 x 8
simple/English and international draughts on a 10 x 10 board. Anyone else who opens the page watches the game.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). The player creates an instance and gives it a token. Open the instance's settings page (the
gear on the Apps tile) on the home network so the models can be listed, pick the matrix and Save. Settings are saved
to the instance's private `settings` document and re-read between games.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## How it is built

Plain Node (22+), no dependencies, in the same shape as the other ShowPlay game apps.
- `game.mjs`: the rules, the computer and the drawing, with nothing about the player's API;
- `player.mjs`: the part that talks to the player, the same in every ShowPlay game app (settings, the matrix, the
  phones' events, the overlay lease while a game is on, released between games, and the app's status);
- `main.mjs`: starts the two together; `page/` is the phones' page and `config/` the settings page (both built from
  `_src/`).

The status carries `notices`: why a phone's last request was refused, keyed by its client id, so only that phone
shows it. It also carries the moves allowed now (`steps`), so the phone needs no rules of its own.

## Configure

- **Matrix**: any model at least 8 x 8 pixels (one pixel per square, no border); the 10 x 10 game needs at least
  10 x 10 pixels (one pixel per square; 20 x 20 for 2 x 2 squares with round pieces, 30 x 30 for 3 x 3), and on a
  matrix under 10 pixels either way the 8 x 8 international game is played instead. On bigger matrices the squares grow
  as big as fit, centred: from 2 x 2 squares the pieces are drawn as discs, kings get a gold dot and, on big squares,
  a gold crown; a bar beside the board (or above and below it on a tall matrix) pulses in the colour of whose turn it is.
- **Rules**:
  - *International / Portuguese style*: men move forward one square but capture forwards and backwards, kings fly
    (any distance along a free diagonal, and capture from afar, landing on any free square beyond), capturing is a
    must and the move that takes the most pieces must be played. A man that only passes the far row in the middle of a
    capture is not crowned.
  - *Simple / English style*: men move and capture forward only, kings move and capture one square in any direction,
    capturing is a must (any capture), and a man crowned while capturing stops there.
  - *International 10 x 10* (the international draughts of the FMJD): a 10 x 10 board, 20 men each on the dark
    squares of the first 4 rows, player 1 (white's role, at the bottom) moves first. Men move one square diagonally
    forward and capture forwards and backwards; kings fly (move and capture along any distance of a diagonal); capturing
    is a must and the sequence that takes the most pieces must be played (a king counts as one piece, like a man); the
    jumped pieces are taken off only at the end of the move, and a piece cannot be jumped twice (the Turkish strike);
    a man that passes the far row in the middle of a capture and does not end there stays a man. Its draws replace the
    setting below: the same position three times with the same player to move; 25 moves each with only kings moving
    and no capture (the phone counts them); a lone king against three pieces with a king among them: 16 moves each;
    against one or two pieces with a king: 5 moves each.
  - In all of them a piece keeps jumping while it can (several pieces in one turn), and the jumped pieces are taken off at the
    end of the move (a piece cannot be jumped twice).
- **Let the player pick the rules on the phone** (off): the one who starts a game picks 8 x 8 international, 8 x 8 simple
  or 10 x 10 international (the rules above are offered first); off, every game uses the rules above.
- **Colours** of player 1 (red, moves first, starts at the bottom), player 2 or the computer (white, at the top), the
  dark squares (green) and the light squares (deep red).
- **Against the computer** and/or **a friend**, and the computer **levels**: easy looks 2 moves ahead and sometimes
  plays at random, normal 4, hard 7 (all with alpha-beta and captures followed to the end). The computer thinks a slice
  of at most 25 ms per frame, never more than 2.5 s in all, so the lights and the phones never stall. The same on the
  10 x 10 board (it then looks less far in the same time).
- **Seconds for a move** (60; running out loses), **to wait for a friend** (90), **of party at the end** (8) and
  **a draw after this many moves without a capture** (50, both players' moves counted; the 8 x 8 games).
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## Play

Type a name, pick **The computer** (and how hard) or **A friend**, and tap **New game**; a friend taps **Join the
game** on their phone. The phone shows the same board as the lights. On your turn tap one of your pieces (the ones
that can move have a dashed frame), then one of the blinking squares where it can go: only legal moves are offered.
In a capture of several pieces you tap each landing in turn; the jumped pieces fade until the move ends.

On the lights the picked piece has a halo (it blinks on small matrices), the squares where it can go blink, and the
squares of the last move glow softly. A player wins when the other has no pieces left or cannot move. At the end the
winner's pieces blink and the matrix turns into twinkling snow in the winner's colour.

Only one game at a time; while it is on, other phones see it and can start the next one when it ends. Between games
the matrix goes back to the show.

## Events

The page sends `new` (`mode`, `level`, `rules`: taken only when the settings let the player pick, `name`), `join`
(`name`), `pick` (`sq` 0-63, 0-99 on the 10 x 10 board, or -1, `game`, `n`), `move` (`from`, `to`: one landing, `game`,
`n`), `quit`. Squares are numbered row by row from the top left; the status's `board` has 64 or 100 squares.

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
  Red, White…) and `{score}` (the winner's pieces left on the board). Write them in any language.
- **🫧 Machines** (bubbles, fog, snow, their lights…) are the **Show effects** app's. Whatever is ticked here, the
  game posts EZPlayer show inputs: `win`, `lose` and `end` (and `record` for a new best score), with the winner, their
  colour and the score. On the Apps card, map them to Show effects' inputs; its rules say which machine runs.

**In this game:** a win is a person winning (against the computer or a friend); a loss is the computer winning. A draw
or a player leaving does nothing.

## Changes

- **Version 1:** the first version: checkers on any matrix from 8 x 8, international/Portuguese or simple/English rules,
  multi-jump captures step by step on the phone, the computer at three levels, a friend's phone, watching phones, the
  turn timer, the draw rule, and the shared parts of the other games (When someone wins or loses, statistics, the
  projector or screen display, Access).
- **Version 2:** international draughts on a 10 x 10 board (FMJD rules: 20 men each, flying kings, the most pieces
  must be taken, the Turkish strike, no crowning in the middle of a capture, and its draws: threefold repetition,
  25 king moves each, the short endings of a lone king), as a third choice of the Rules setting, and an option to let
  the player pick the rules on the phone. The 8 x 8 games and settings saved before play exactly as before.
- **Version 3:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame
  rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the
  settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are
  ignored); a waiting player whose page is closed is taken out when the player says the page is gone (the phones no
  longer say "here" every 5 s); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 4:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
