# ♠️ Poker

*Made by Gregório Ribeiro (coristina).*

Texas Hold'em on a matrix of the show, played from phones, **with chips only**: no money, nothing of value, just
for fun. 2 to 8 players; each phone holds its two cards and its buttons (fold, check, call, raise), and the shared cards
and the pot go big on the lights. The computer sits in the empty seats and plays sensibly: it weighs its hand by playing
it out hundreds of times against random cards, and the chips it has to put in against the pot.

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

**Time:** each move has a clock (the seconds are on the phone). When it runs out the computer checks for them, or folds when there is a bet to call; after two moves
in a row like that, the computer takes the seat over. **Leave the game** gives the seat to the computer too, so the
others play on. When no person is left at the table the game stops (no winner, no ending) and the matrix goes back to
the show.

## The rules (Texas Hold'em, chips only)

- Everyone starts with the same **chips** (1000 by default). The **button** moves round the table each hand; the two
  players after it put in the **small and big blinds** (10 and 20 by default; heads-up, the button is the small blind).
- Each player gets **two cards**, on their phone only. Then the rounds: before the flop, **the flop** (3 shared cards),
  **the turn** (1) and **the river** (1). In each round, players in turn **fold**, **check** (when nobody has put in
  more), **call** or **raise** (at least the size of the last raise; all in for less is allowed). The round ends when
  everyone still in has put in the same.
- The best **five of seven** cards wins at the showdown: royal flush, straight flush, four of a kind, full house,
  flush, straight (A-2-3-4-5 is the lowest), three of a kind, two pair, a pair, the highest card; kickers decide ties,
  and equal hands share the pot (an odd chip to the first player left of the button).
- **Side pots:** a player all in can win only the chips everyone put in up to their own; the rest makes side pots
  between the others, each won by the best hand among those who put chips in it. Folded chips stay in the pots.
- When everyone but one is all in, the cards are turned by themselves, one round at a time.
- A player with no chips left watches. The game ends when one player has every chip, or after the set number of hands
  (the most chips wins), or when no person has chips left. The blinds double every 10 hands (a setting).

## Family-friendly

Chips are points. Nothing in the app or on the lights talks of money, prizes or betting houses; the words are the
game's own (blinds, pot, fold, check, call, raise, all in).

## On the phone and on the lights

The phone shows the shared cards, the pot, the seats (chips, what each put in this round, folded, all in, the button
and the blinds), your two cards and chips and, on your turn, **Fold**, **Check / Call**, and a raise with quick amounts
(**Least**, **½ pot**, **Pot**, **All in**) and a slider. At the end of a hand the cards shown, each hand's name and who
won each pot. The lights show the five places of the shared cards (face down until they come), the pot under them, what
each player just did ("ANA RAISES 80"), **ALL IN** when the cards are turned by themselves, and at the end of a hand the
winner's name and hand ("FULL HOUSE") with the five winning cards framed and the winner's two cards beside them. The
seats along the top show their chips.

## Configure

- **Players** at a new table at first (the phone can change it) and the **most** (2 to 8).
- **Chips** each player starts with (1000), **the big blind** at first (20; the small blind is half), **the blinds
  double** every this many hands (10; 0 never), **the game ends after** this many hands (30; 0: when one has every chip),
  **seconds the end of a hand stays on the lights** (6).
- **How well the computer plays:** easy (loose, more random), normal, hard (more careful, plays its hand out more times).
- **The suits' colours** on the lights: the classic two (default) or four (easier on small cards).
- **The table's colour** (the felt), the seconds for a move (40), to wait for friends (45) and of party (10).

## How it is built

Plain Node (22+), no dependencies, like the other ShowPlay games:
- `rules.mjs`: the hand ranking (the best five of seven, and a quick version for the computer), the main pot and side pots, sharing a pot, how strong a hand is, the computer's choice;
- `game.mjs`: the game hand by hand, round by round and its drawing on the lights;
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
`act` (fold, check, call, raise, allin) and `to` (the whole bet to raise to).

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

**In this game:** a win is a person having the most chips at the end; a loss is the computer having them. The words can use `{winner}` and `{score}` (their chips).

## Changes

- **Version 1:** the first version (card games package 3, with scopa, donkey and poker; also in ShowPlay v63, the 🎴 Card table).
- **Version 1 (also):** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 2:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone; a player who was away keeps their hand and takes the seat back with any move (the page says so), the game stops when everybody is away, and a phone can no longer play for the computer; after a short all-in, players who already acted may only call or fold.
- **Version 3:** The shared player and phone page are ready for the "here" heartbeat of the games that wait for players (nothing changes in how this app works).
- **Version 4:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 5:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 6:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
