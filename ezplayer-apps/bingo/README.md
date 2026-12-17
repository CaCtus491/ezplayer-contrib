# 🎱 Bingo

*Made by Gregório Ribeiro (coristina).*

Bingo for hundreds of guests (a wedding, a party, the street): everyone gets a card on their phone, the numbers are
drawn on a matrix of the show and said out loud, the cards mark themselves, and the LINE and BINGO winners go on the
lights with a party.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). Open the instance's settings page (the gear on the Apps tile) on the home network so the
models can be listed, pick the matrix and Save. Print the QR code from the bottom of the settings page.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## Playing

1. On the settings page, under **The game**, tap **🆕 New game**. The matrix shows BINGO, how many have joined and the
   QR code.
2. The guests read the QR code, write their name and tap **🎟️ Join the game**: each gets a card.
3. Tap **▶️ Start drawing** (or press the show button mapped to the input "draw"). The numbers come out one at a time,
   big in a ball of their column's colour, with the last ones beside it; each is said out loud and marked on every card.
4. First a **LINE** wins, then **BINGO** (the whole card). The winners' names go on the lights and on every phone, with
   the sound and the words of **When someone gets a LINE or BINGO**, and the show inputs `record` (a LINE) and `win`
   (BINGO) for the Show effects app (bubbles, fog, snow…).

**⏸️ Pause** stops the numbers (and **▶️ Resume** goes on), **🎱 Draw a number** draws one now, **⏹️ End the game** ends it.

## The games

- **90 balls:** cards of 3 rows of 9 columns, 15 numbers (5 in each row), each column its ten (1-9, 10-19 … 80-90), as
  played in Portugal and the UK. A LINE is a whole row.
- **75 balls:** cards of 5 x 5, B-I-N-G-O (1-15, 16-30 …), the centre free. A LINE is a whole row, column or diagonal;
  the numbers are said with their letter (B 7).
- **Quick bingo, 30 balls:** cards of 3 x 3, 9 numbers, for a short game.
- **Custom:** the number of balls (up to 99) and the card's rows and columns; each column takes its share of the numbers.

## How many can play

The phones send only two things: joining (once) and, when the guests press BINGO themselves, a claim. The card is made
on the phone, from the game's seed and the phone's id, and the app works out the same card to check it; the numbers go
to every phone in the status (a few hundred bytes). So the player is not the limit: hundreds of guests, up to the
**Most players** setting (3000). The limit is the network: a home router copes with a few dozen phones; at a wedding use
the venue's Wi-Fi, or the show's cloud page (each guest on their own mobile data).

## Configure

- **The game** (above), how the numbers are drawn (**by themselves** every few seconds, or **each time you tap** Draw a
  number or press a show button), **prizes** (a LINE then BINGO, or only BINGO), and **who finds the winners**: the app,
  the moment their number comes out (fairest: nobody misses it), or the guests, with a LINE! / BINGO! button the app checks.
- **🗣️ Say each number out loud**, with your words ({n} is the number, e.g. "Número {n}") and the voice's language.
- **🔳 Joining:** the address the QR code opens (empty: this player's visitors' page; for phones outside the home
  network, the show's cloud page), the QR code on the lights while the guests join, how many numbers late guests may
  still join, the most players, how long the winners stay on the lights, extra blocked words for the names.
- **🎉 When someone gets a LINE or BINGO:** a sound, the words said out loud and/or written on the lights. Machines
  (bubbles, fog, snow…) are the Show effects app's: map bingo's show inputs `record` (a LINE) and `win` (BINGO) to it on
  the Apps card.

## Fair play

Each number is drawn with `crypto.randomInt` among the ones not out yet. A card cannot change once the game has
started: it comes from the game's seed, which is new for every game, and the guests join before the numbers (or within
the first few). When the app finds the winners, everyone who has the LINE or BINGO with the same number wins together.

## How it is built

Plain Node (22+), no dependencies, like the other ShowPlay apps: `game.mjs` (the game, the draws, the winners, the
drawing), `card.mjs` (the cards, the same on the phone and in the app), `qr.mjs` (the QR code), `player.mjs` (talking to
EZPlayer, with the settings page's buttons and the show input), `ending.mjs` and `audio.mjs` (the voice and the sounds),
`_src/host.mjs` (the settings page's game panel).

## Changes

- **Version 1:** the first version.
- **Version 2:** the cards are the same on every phone: they were shuffled with a random sort, which Safari (iPhones), Chrome and Node do each in their own way, so an iPhone could show a card that was not the one the app checked. Now a shuffle that takes the random numbers in a fixed order, the same everywhere (and in ShowPlay). Cards of a game started with version 1 change.
- **Version 3:** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 4:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone; players who claim on the same number share the LINE or BINGO, and the phone tells each winner.
- **Version 5:** The shared player and phone page are ready for the "here" heartbeat of the games that wait for players (nothing changes in how this app works).
- **Version 6:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 7:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 8:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
