# 🫏 Donkey

*Made by Gregório Ribeiro (coristina).*

Donkey, the quick Portuguese card game for children, on a matrix of the show, played from phones: 2 to 6 players,
each hand on its own phone, the cards of each trick big on the lights. Follow the suit or draw from the deck; whoever
runs out of cards is safe, and the last one still holding cards is the **donkey** (the donkey)! The computer sits in the
empty seats.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). Open the instance's settings page (the gear on the Apps tile) on the home network so the
models can be listed, pick the matrix and Save. Settings are saved to the instance's private `settings` document and
re-read between games.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## Sitting down at the table

Type a name, pick how many players sit at the table, then:
- **🤖 Play the computer now:** the game starts at once; the computer sits in every other seat.
- **🧑‍🤝‍🧑 Wait for friends:** the table waits (45 s by default) while friends open the same page and tap **🙋 Sit
  down at the table**; tap **▶️ Start now** to begin sooner. When the wait is over, the computer sits in the free seats.

Only one table at a time; anyone else who opens the page watches it and can start the next game when it ends.

**Each hand is secret.** The app's status goes to every phone, so each phone makes a random key of its own and sends it
when it sits down; its cards are put in the status scrambled with that key, and only that phone reads them back. A
phone that reloads during a game keeps its key (and sends it again if needed). It is a light lock for a family game.

**Time:** each move has a clock (the seconds are on the phone). When it runs out the computer plays for them (drawing if needed); after two moves
in a row like that, the computer takes the seat over. **Leave the game** gives the seat to the computer too, so the
others play on. When no person is left at the table the game stops (no winner, no ending) and the matrix goes back to
the show.

## The rules (the common Portuguese Donkey)

- Everyone gets the **same number of cards** (7 by default); the rest is the **deck**, face down.
- The first player (drawn at random) plays **any card**. In turn, each other player must play a card of the **same
  suit**. A player who has none **draws from the deck** until a card of that suit comes, and plays it.
- When everyone has played, the **highest card of the suit led** wins the trick (a card of another suit never wins).
  Those cards leave the game, and the winner starts the next trick with any card.
- A player with **no cards left is out**, and safe. The first one out wins.
- The last player still holding cards is the **donkey** 🫏.

## The variants (settings)

- **Cards dealt:** 5 (very quick), 7 or 10 (fewer when many players share a small deck).
- **The deck:** 52 cards, or 40 (no 8, 9, 10, as Portuguese decks are often played).
- **The ace** is the highest card (default) or the lowest.
- **Draw by itself** (default): a player who cannot follow taps once and draws until a card fits (off: one card a tap).
- **When the deck is over** and a player cannot follow: they play **any card** (it cannot win the trick; default), they
  **pass**, or they **take the cards on the table** into their hand (harder; the next player starts a new trick).
  With taking, the cards could go round the table for ever: after three takes per player with nobody going out, the
  game says so and from then on a player who cannot follow plays any card.
- **The game ends** when only one player has cards (the donkey; default), or as soon as one player has no cards (quicker).

## On the phone and on the lights

The phone shows the trick, your hand sorted by suit with the cards you may play lit (the others dimmed), and **Draw**,
**Pass** or **Take the cards** when they apply. The lights show the cards of the trick as big as fit, each framed in
its player's colour, the winner of the trick blinking for a moment, and the deck with how many are left; "LEAD" in the
colour of who starts a trick. The seats along the top show how many cards each holds ("OUT" when safe). At the end:
the winner's party, then a donkey with **DONKEY!** and the donkey's name.

## Configure

- **Players** at a new table at first (the phone can change it) and the **most** (2 to 6).
- **The variants** above.
- **How well the computer plays:** easy (often any card), normal (it starts with its longest suit, so the others draw,
  and throws its big cards), hard.
- **The suits' colours** on the lights: the classic two (default) or four (easier on small cards).
- **The table's colour** (the felt), the seconds for a move (30), to wait for friends (45) and of party (10).

## How it is built

Plain Node (22+), no dependencies, like the other ShowPlay games:
- `rules.mjs`: the cards that may be played, the trick's winner, the computer's card;
- `game.mjs`: the game trick by trick and its drawing on the lights;
- the card table, the same in the three card games of this package (scopa, donkey, poker), each app with its own copy:
  `cards.mjs` (the cards as small numbers, the decks, the scrambled hands; the phone page includes it too),
  `cardsdraw.mjs` (cards on a matrix, the same look as the other ShowPlay card games: a white card with the rank in a
  3 x 5 font and the suit's pip, from 10 x 14 pixels; smaller cards show only the rank, down to 3 x 5),
  `tableview.mjs` (the felt, the seats along the top, the waiting table, the party), `table.mjs` (seats, the computer in
  the empty seats, turns, clocks, leaving) and `cardsui.mjs` (the phone's part: its key, its hand, the table panel);
- `player.mjs`: talking to EZPlayer (settings, the matrix, the phones' events, the overlay lease while a game is on,
  released between games, and the app's status), the same in every ShowPlay game; `ending.mjs`, `audio.mjs`,
  `inputs.mjs`: the endings; `stats.mjs`: the statistics for the host panel;
- `page/` (the phones' page) and `config/` (the settings page) are built from `_src`.

The matrix can be anything from 16 x 16 to a big LED screen (P5 panels, a 200 x 84 garage door): the cards are laid out
as big as fit, in one to three rows, and the labels grow with the matrix.

## Events

The page sends `new` (`mode` cpu / friends, `seats`, `name`, `key`), `join` (`name`, `key`), `start`, `quit`, `key` (a
phone that reloaded) and `move` with `game` and `n` (the move the phone saw, so a late or doubled tap is refused) and
`card`, or `draw`, `pass`, `take` (true).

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

**In this game:** a win is a person going out first; a loss is the computer going out first. The words can use `{winner}` (the first out) and `{score}` (the donkey's name).

## Changes

- **Version 1:** the first version (card games package 3, with scopa, donkey and poker; also in ShowPlay v63, the 🎴 Card table).
- **Version 1 (also):** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 2:** The game's English name, Donkey (the last player left with cards is the donkey).
- **Version 3:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone; the phone page no longer has an error when it opens; a player who was away keeps their hand and takes the seat back with any move (the page says so), the game stops when everybody is away, and a phone can no longer play for the computer.
- **Version 4:** The shared player and phone page are ready for the "here" heartbeat of the games that wait for players (nothing changes in how this app works).
- **Version 5:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 6:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 7:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
