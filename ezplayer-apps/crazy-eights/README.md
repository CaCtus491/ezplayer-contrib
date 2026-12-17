# Crazy Eights

*Made by Gregório Ribeiro (coristina).*

Card games for 2 to 6 phones on a matrix of the show, in one app: **Crazy Eights** (Oito Louco), **Mau-Mau** and
**Splash**, ShowPlay's own coloured cards. A guest opens a table from the visitors' page and picks the game and how
many play; friends join from their phones and **the computer plays the empty seats**. Each **hand is on its phone**;
the **discard pile, the suit asked and whose turn it is** show on the matrix. The first to play their last card wins
and goes on the lights with the party of the other games.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). The player creates an instance and gives it a token. Open the instance's settings page (the
gear on the Apps tile) on the home network so the models can be listed, pick the matrix and Save. Settings are saved
to the instance's private `settings` document and re-read between games.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## How it is built

Plain Node (22+), no dependencies.
- `game.mjs`: the three games' rules, the computer and the drawing, with nothing about the player's API;
- `cards.mjs`: the card base shared by the ShowPlay card games (decks, shuffling, cards drawn on a matrix, the hand on
  the phone, seats with computer players and turns with a timeout), a copy in each card app;
- `player.mjs`: the part that talks to the player, the same in every ShowPlay game app (settings, the matrix, the
  phones' events, the overlay lease while a game is on, released between games, and the app's status);
- `ending.mjs`, `inputs.mjs`, `audio.mjs`, `lights.mjs`, `stats.mjs`: the endings (sound, voice, words, show inputs), the
  drawing helpers and the statistics, as in the other games;
- `main.mjs` starts it; `page/` is the phones' page and `config/` the settings page (built from `_src/`).

The status goes to every phone, so each hand in it is **sealed** with a secret only that phone and the app know (the
phone makes it and sends it when it joins): another guest cannot read your cards in the page's data.

## Configure

- **Matrix**: any model at least 16 x 16 pixels (a card is legible from about 10 x 14 pixels; a P5 panel of 64 x 32
  or more shows the draw pile, the top card big and the players). A frame round the matrix in the colour of the player
  whose turn it is shows even on 16 x 16. From 28 pixels high the players are listed along the bottom with their
  number of cards; on a matrix more than twice as wide as it is high (from 64 pixels), on the right.
- **The games** visitors may pick: Crazy Eights, Mau-Mau, Splash (at least one).
- **Players**: players at a table at first (4; the phone that opens it picks 2 to 6), seconds friends have to join
  (60; then the computer fills the empty seats), seconds for a turn (30; then the computer plays it), turns missed in
  a row before the computer takes over the seat (2).
- **How well the computer plays**: 😊 easy (plays any card that fits, sometimes forgets to call MAU / LAST CARD),
  🙂 normal (keeps its wild cards, attacks a player close to winning, plays the suit it holds most of; the default) or
  😈 hard. Hard remembers the cards played and the suits or colours each player could not follow (they drew instead),
  and before each move it plays the game on for a few rounds in its head, many times, with the cards it has not
  seen dealt at random (but never a suit a player could not follow), then picks the move that came out best: so it keeps
  its wild and action cards (+2, +4 splash, jump, swap, the 7s and 8s of Mau-Mau) for when they count, passes the 7s
  on, asks for the suit or colour it holds and the next player lacks, blocks a player close to winning, gets rid of
  the cards that count most when someone is about to win, and never forgets to call. A person who is away is played
  at the normal level (at the hard level when hard is picked).
- **Crazy Eights, no card to play**: draw one (and play it if it fits) or draw until a card fits.
- **Say MAU / LAST CARD**: forgetting it with one card left costs a card in Mau-Mau, two in Splash (can be switched off).
- **Seconds of party at the end**.
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## Play

Type a name, pick the game and the number of players and tap **Open a table**. Friends open the same page and tap
**Join the table**; the one who opened it taps **Start now** when ready (or the game starts by itself when the table is
full, or when the time to join is up). The computer (🤖 Robo, Bolt, Chip…) takes the empty seats.

On your turn, the cards you may play are lit on your phone: tap one to put it on the pile. A wild card asks for the
suit (or colour). No card fits? **Draw a card**: if it fits you may play it, or **Pass**. In Mau-Mau and Splash, tap
**Say MAU!** / **Say LAST CARD!** before playing your second-to-last card.

- **Crazy Eights (Oito Louco)**, 52 cards (two decks for 6 players), 7 cards each for 2 players, 5 for more: same suit
  or same rank; an **8** goes on anything and you pick the suit.
- **Mau-Mau**, 32 cards (7 to ace; two decks for 5 or 6 players), 5 cards each: same suit or rank; a **7** makes the
  next player draw 2, unless they play a 7 too and pass on 2 more; an **8** makes the next player miss a turn; a
  **jack** goes on anything except a jack and picks the suit.
- **Splash**, ShowPlay's own coloured deck (108 cards in magenta, orange, cyan and lime, with a white drop in the
  corner), 7 cards each: same colour or symbol; **⊘ jump**: the next player misses a turn; **⇄ swap**: the direction
  changes (with 2 players it is a jump); **+2**: the next player draws 2 and misses a turn; **✱ splash** goes on
  anything and picks the colour; **+4 splash** too, and the next player draws 4 and misses a turn.

When the draw pile is empty, the discard pile (but its top card) is shuffled into a new one. A player who leaves, or
misses their turns, is played by the computer (💤 on the phones) so the others can finish; they take their seat back by
playing again. On the lights: the top card (white outline when just played), the draw pile, the suit or colour asked
after a wild card, the cards waiting to be drawn (+2, +4), the direction, and the players with their number of cards
(📣 or ! when they said MAU / LAST CARD). Between games the matrix goes back to the show.

## Events

The page sends `new` (`variant`: `eights` `maumau` `splash`, `seats` 2-6, `name`, `secret`), `join` (`name`,
`secret`), `start`, `play` (`card` its 2-character code, `suit` for a wild card, `call` true when MAU / LAST CARD was
said, `game`, `n`), `draw` (`game`, `n`), `pass` (`game`, `n`), `quit`. `n` is the table's move number the phone saw:
a tap for an older table (late or sent twice) is refused.

The status carries the seats (names, number of cards, computer or away), whose turn it is and until when, the top of
the pile, the suit asked, the cards to draw, each person's hand sealed (`hands`), the last few moves (`log`), and
`notices`: why a phone's last request was refused, keyed by its client id.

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
- **The words** can use `{winner}` (the player's name, or "The computer"), and `{score}`. Write them in any language.
- **🫧 Machines** (bubbles, fog, snow, their lights…) are the **Show effects** app's. Whatever is ticked here, the
  game posts EZPlayer show inputs: `win`, `lose` and `end` (and `record` for a new best score), with the winner, their
  colour and the score. On the Apps card, map them to Show effects' inputs; its rules say which machine runs.

Every part works on its own: only the sound, only the words, or everything.

**In this game:** a win is a person playing their last card first; a loss is the computer winning (`{winner}` is the
computer player's name). Nothing happens when everyone left.

## Changes

- **Version 1:** first version: Crazy Eights (Oito Louco), Mau-Mau and Splash for 2 to 6 phones, the computer in the
  empty seats and for players who leave, sealed hands, the endings and the statistics like the other games.
- **Version 1 (also):** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 2:** 🤖 the computer plays at three levels, the new setting "How well the computer plays" (😊 Easy, 🙂 Normal, 😈 Hard), Hard added: it remembers the cards played and the suits or colours each player could not follow, keeps its wild and action cards for the right moment, picks the suit the next player lacks, and always calls MAU / LAST CARD.
- **Version 3:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone; a phone can no longer play for the computer, and when everybody is away the game ends at once.
- **Version 4:** The shared player and phone page are ready for the "here" heartbeat of the games that wait for players (nothing changes in how this app works).
- **Version 5:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 6:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 7:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
