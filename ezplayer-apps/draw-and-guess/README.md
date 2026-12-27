# Draw & Guess

*Made by Gregório Ribeiro (coristina).*

A drawing game for 2 to 8 phones. The players take turns: one picks a secret word and draws it with a finger on the
phone, the drawing appears live on a matrix of the show (and on every phone), and the others race to type what it is.
The first right guess scores most, and the one who draws scores for each player who gets it.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one holding `ezapp.json`). Open the instance's settings page (the gear on
the Apps tile) on the home network, pick the matrix and Save. Settings are re-read between games.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame
rate is 20 frames per second, the settings page shows a plain list of the models, a phone that closed the page is noticed
later (about 25 s) and there are no show inputs for a win. The game itself is the same.

## Play

Type a name and tap **✏️ New game**; friends tap **🙋 Join the game** (45 s by default). Anyone in the game can tap
**▶️ Start now** when two or more are in; it also starts when the time is up or the game is full. A friend can still join
later, and then draws after the others.

1. **Pick a word** (15 s, else the easy one is taken): one easy, one medium, one hard. Only your phone shows them.
2. **Draw** it (60 s): 9 colours, 3 brushes, 🧽 eraser, ↩️ undo, 🗑️ clear. No letters or numbers! Nothing drawn after
   20 s: your phone reminds you; after 35 s the turn is skipped.
3. The others **guess**: capitals, accents, spaces, hyphens, "a" or "the" and simple plurals do not matter. One letter
   off? Your phone tells you, and only you. A right guess is announced as "Ann got it!", without the word. Letters of the
   word show slowly as hints (at 40, 60 and 80 % of the time, a third of the letters at most).
4. Everyone has it, or the time is up: the word is shown on the phones and, when it fits, on the matrix. Next player!

| | easy | medium | hard |
|---|---|---|---|
| 1st, 2nd, 3rd… right guess | 10, 8, 7, 6, 5, 4, 3 | × 1.5 | × 2 |
| the one who draws, for the 1st, 2nd, each other | 5, 3, 2 | × 1.5 | × 2 |

A drawer who leaves, or whose page is closed for 8 s, is skipped; the game goes on while two players are left. A phone
away for 45 s is taken out. The highest score wins (equal scores win together); the 5 best scores of the day are kept
across restarts.

### Nice drawings only

- **🚩 Report this drawing**: 2 reports (or half the players, when that is more; with 2 players the one guesser is
  enough) wipe the drawing and skip the turn, and its points are taken back.
- **The host** sees the game on the settings page (**🛡️ The game now**): the drawing, the players, **⏭ Skip this turn**,
  **🧽 Clear the drawing**, **🚫 Take out** a player (they cannot come back in that game) and **⏹ Stop the game**.
- Names and guesses go through the same word filter as Messages and Guestbook. A wrong guess is shown to the others only
  when it is clean and says nothing about the word.
- A drawing is never saved: it lives in memory and is wiped after its turn.

### 📱 Shake to clear

The drawer can tick **Shake the phone to clear** (shown when the owner allows it, the phone has a motion sensor and the
page is opened in **https**; an iPhone asks once): three sharp jolts clear the drawing like 🗑️, and ↩️ brings it back. It is
off until ticked, so nobody loses a drawing by accident. Tilt is not offered (a finger draws far better), nor is the 🧍
body sensor (it is much too coarse to draw with).

## The lights

A matrix of at least 16 x 8 pixels; up to 3200 pixels (64 x 32 and a little more) the drawing has a cell for each pixel,
and on a bigger one or a projector each cell is a square of several. While players join, a pencil slowly draws small
pictures in soft light, with a light for each player who is in (and the title and the seconds, where there is room). During a
turn: the drawing and a slim time bar on the bottom edge (from 12 pixels high); a right guess sparkles round the edge.
At the end: three steps in the colours of the best three, confetti and the winner's name. Between games the show has its
lights back, as with every game.

## Configure

- **Matrix**, and **📽️ how it is seen** (Auto, LED lights, a projector or a screen).
- **Seconds to draw and guess** (60), **rounds** (1: each player draws once), **most players** (8), seconds to join (45).
- **The three words**: one of each kind, or all easy, all medium, all hard; **hints** on or off.
- **My own words**: one on each line, any language; `easy:` or `hard:` before a word sets how hard it is (medium
  otherwise). **Use only my own words** (at least 3).
- **Show the wrong guesses**, more **blocked words**, **reports** on or off, **shake** on or off.
- **Colours to draw with**: the season's, or your own (2 to 12).
- Seconds of party (10).
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for apps,
  the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## How it is built

Plain Node (22+), no dependencies, the same parts as every ShowPlay game app:
- `game.mjs`: the lobby, the turns, the points, the reports, the host's actions and the drawing on the lights.
- `words.mjs`: the host's list, whether a guess is right, close or gives the word away, and the hints.
- `ink.mjs`: the drawing, a small grid of colour numbers. The phone runs the same code, so the drawer sees a stroke at once.
- `seal.mjs`: what only one phone may read (below); in the phone page too.
- `theme.mjs`: everything of the season: the title, the greeting, the words, the colours and the pencil's pictures.
- `player.mjs`, `ending.mjs`, `audio.mjs`, `inputs.mjs`, `lights.mjs`, `stats.mjs`, `screen.mjs`: the parts shared by
  every ShowPlay game; `main.mjs` starts them and reads the host's document (`host`, private) every second.
- `_src/host.mjs`: puts the host's panel in the built settings page.

**The secret word.** The app's status goes to every phone, so while a turn is on it holds only blanks and the letters shown
as hints. The three words, the word itself and the answer to each guess are sealed for one phone (`box`), as the card
games do with the hands: each phone makes a random key and sends it when it joins. The lock is SHA-256 of the key and a
salt never used twice, and all the boxes have one length. Every event of a player carries that key, so no phone can
play, draw or leave as another. A light lock for a family game: on plain http someone who can record the home network's
traffic could still read it.

**The drawing.** The phone sends the points of a stroke in batches (about 5 a second), one after the other, and again
when one gets lost; the app joins the points, checks each batch (whole numbers inside the drawing, 100 points at most, 8
batches a second) and publishes the grid packed (runs or two cells a byte: at most about 2 KB), so a phone that joins late or
reloads has the whole drawing.

## Events

The page sends `new` and `join` (`name`, `secret`: the phone's key), and with the key (`k`) and the turn (`t`): `start`,
`pick` (`i`: 0 to 2), `ink` (`q`: number, `id`: stroke, `c`: colour, 0 erases, `b`: brush, `p`: [x, y, …]), `undo` and `clear`
(`q`), `guess` (`g`), `report` and `quit`. The manifest asks for 2400 events a minute and 8 a second per phone.

## When someone wins or loses

The shared section **🎉 When someone wins or loses** (all off by default): a sound, the words said out loud and/or
written across the lights, and the show inputs for the Show effects app (bubbles, fog, snow…); see the pong README for
each part. **In this game** every finished game with a point has a winner. The words can use `{winner}`, `{colour}`,
`{score}` and `{greeting}`. A game that was stopped, or in which nobody scored, does nothing.

## Theme packs

A theme pack replaces `theme.mjs`; the comment at its top says what each part is. No word of the season is anywhere else.

## Changes

- **Version 1:** first version: 2 to 8 phones, three words to pick from, live drawing with colours, brushes, eraser, undo
  and clear, guesses that forgive accents and plurals, private "so close" answers, hints, own words, reports, the host's
  panel, 📱 shake to clear, the pencil while waiting, the podium, the best of the day and the 🎉 ending.
