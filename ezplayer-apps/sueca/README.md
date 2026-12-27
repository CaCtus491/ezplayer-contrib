# 🃏 Sueca

*Made by Gregório Ribeiro (coristina).*

Sueca, the Portuguese card game, on a matrix of the show and played from phones: four players in two pairs (partners
sit opposite). Each hand is on its own phone; the trick, the trump, the score and whose turn it is are on the lights.
The computer takes the empty seats, so one visitor can play with three computers, or four friends together.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). Open the instance's settings page (the gear on the Apps tile) on the home network so the
models can be listed, pick the matrix and Save.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## Playing

1. A visitor types a name and taps **🃏 Open a table**. Up to three more tap **🪑 Take a seat** on their phones.
2. Someone at the table taps **▶️ Start now**, or the time to wait runs out (**Seconds a new table waits**): the computer
   takes the empty seats. With four people the table starts by itself.
3. Each phone shows its own hand. On your turn the cards you may play light up: tap one. The card goes on the lights at
   your place (bottom, right, top, left: the order of play, to the right as in Portugal).
4. When a trick is full, the winning card shines for a moment, then the trick goes to its winner, who leads the next.
5. After 10 tricks the hand is counted on the lights (the points of each pair, and the games won); the next player
   deals and the next hand starts by itself.

A visitor can also take a computer's seat during the game (**🪑 Take a computer's seat**): the hand carries on.

## The rules (Portuguese)

- **Deck:** 40 cards (no 8, 9 or 10), 10 each.
- **Trump:** the dealer's last card, turned up for everyone; it stays shown (on the lights and the phones) until the
  dealer plays it.
- **Follow suit:** you must play the suit led if you have it; if not, any card (a trump takes the trick). The app does
  not let you revoke (no *renúncia*).
- **Who takes the trick:** the highest trump, or else the highest card of the suit led. The order: **A, 7, K, J, Q, 6, 5,
  4, 3, 2**.
- **Points:** A 11, 7 10, K 4, J 3, Q 2: **120** in all.
- **The hand:** more than 60 points wins it: **1 game**; 91 or more: **2 games**; all **120**: **4 games**. 60 each is a
  draw (nobody scores).
- **The match:** the first pair to the **games to win** (4 by default) wins, with the party on the lights.

## On the lights

- **The trick** in a cross of card places, each card at its player's place; whose turn it is pulses in their pair's
  colour (red: you and your partner, blue: the others, by default).
- **The trump** in the top left corner (the card while it shows, then its suit), **the score** in games top right, and
  on wide matrices the points of the hand so far and what the match is played to.
- **The cards** are legible from 10 x 14 pixels per card (the rank top left, the suit below), scaled by whole pixels on
  bigger matrices (20 x 28 on a 200 x 84 garage door, bigger on LED screens). On small matrices (16 x 16 up to about 32 x 32) a
  mini card of 5 x 7 shows the rank in its suit's colour. **Four-colour suits** (♠ black, ♥ red, ♣ green, ♦ blue), the
  default, tell the suits apart on a few pixels; switch them off for red and black.
- On big matrices the players' names are written beside their places.

## Time and the computer

- **Seconds to play a card** (40): when it runs out, the computer plays a sensible card for you; twice in a row and the
  computer takes your seat (take it back from your phone with **Take a computer's seat**).
- **The computer** knows only what a player at the table knows (its own hand, the cards played, the trump card while it
  shows). It leads its aces and sevens when nobody can beat them, gives points to its partner when the partner is sure to
  take the trick, takes a trick with the cheapest card that wins when there are points in it, and otherwise plays its
  smallest card. It always picks the same card in the same position. That is the **🙂 Normal** level of **🤖 How well
  the computer plays**. **😊 Easy** plays any card it may half the time (otherwise the plain choice: a trick with points
  when it can take it, else its smallest card). **😈 Hard** remembers every card played and who showed out of a suit,
  guesses the hidden hands in a few ways that fit, plays each of its cards to the end of the hand in each guess and
  keeps the one that does best for its pair (so it plays with its partner in mind).
- **Leave the table**: the computer takes your seat; when every person has left, the table ends at once.

## Fair play and privacy

The deal uses `crypto.randomInt`. The hands travel in the app's status, which every phone receives, so each hand is
**sealed** with a key only its own phone has (made on the phone and sent once, when taking a seat): a curious
neighbour cannot read the other hands from the page. (A seal for a party game, not banking cryptography.)

## When someone wins

Like the other games: a sound (built in or your own WAV), the words said out loud and/or written across the lights, and the show inputs for the Show effects app (bubbles, fog, snow…). `{winner}` is the winning pair's names (or "The computer",
which counts as a loss) and `{score}` the games, e.g. 4-2. The statistics of the host panel get each match.

## Configure

- **Matrix**: any model at least 16 x 16.
- **Games to win the match** (4).
- **🤖 How well the computer plays** (Normal): **😊 Easy** (often a random card, an easy game for children),
  **🙂 Normal** (the computer described above), **😈 Hard** (it remembers every card played and which player has run out
  of a suit, and thinks each card through to the end of the hand with its partner in mind). A person who runs out of
  time always gets the Normal computer's card.
- **Seconds to play a card** (40), **seconds a new table waits for players** (60), **seconds of party** (10).
- **🎨 The table**: four-colour suits, the table's colour and the cards' back (empty: the theme's).
- **🎉 When someone wins or loses**: as in the other games (machines: the Show effects app).

## How it is built

Plain Node (22+), no dependencies, like the other ShowPlay apps:
- `cards.mjs`: the trick-taking engine shared by the card games (sueca, briscola, hearts): decks, dealing, which cards may
  be played, who takes a trick, the points, the computer and the seal. The phone page includes it too.
- `table.mjs`: the table (seats, joining, turns, time, the computer in the empty seats) and its drawing; `draw.mjs`: the
  cards and the 3 x 5 font on the lights. The same three files in sueca, briscola and hearts.
- `game.mjs`: the sueca's settings; `player.mjs`, `ending.mjs`, `audio.mjs`, `inputs.mjs`, `lights.mjs`, `stats.mjs`:
  shared by every ShowPlay game.

## Changes

- **Version 1:** the first version. With 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 2:** 🤖 the computer plays at three levels, the new setting "How well the computer plays" (😊 Easy, 🙂 Normal, 😈 Hard): Easy often plays any card it may; Hard remembers every card played and who has run out of a suit, and plays for its pair.
- **Version 3:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone; the phone page no longer has an error when it opens, and a leave during the winner's party is ignored.
- **Version 4:** The shared player and phone page are ready for the "here" heartbeat of the games that wait for players (nothing changes in how this app works).
- **Version 5:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 6:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 7:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
