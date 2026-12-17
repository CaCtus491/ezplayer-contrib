# 🂡 Briscola

*Made by Gregório Ribeiro (coristina).*

Briscola (the Portuguese Bisca), on a matrix of the show and played from phones: two players, or four in two pairs
(partners opposite). Each hand is on its own phone; the trick, the trump, the stock and the score are on the lights.
The computer takes the empty seats, so a visitor alone plays against the computer. **3-card Briscola** or **9-card Briscola**.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). Open the instance's settings page on the home network, pick the matrix and Save.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## Playing

1. A visitor types a name, picks **2 players** or **4 (pairs)** (when the settings allow both) and taps **🃏 Open a
   table**. The others tap **🪑 Take a seat**.
2. Someone at the table taps **▶️ Start now**, or the time to wait runs out: the computer takes the empty seats.
3. Each phone shows its own hand. On your turn the cards you may play light up: tap one.
4. After each trick everyone draws a card from the stock, the winner first, and the winner leads the next trick.
5. When all the cards are played the hand is counted on the lights, and the next hand starts by itself.

## The rules (Portuguese)

- **Deck:** 40 cards (no 8, 9 or 10). **3 cards** in the hand (3-card Briscola), or **9** (9-card Briscola, in the settings).
- **Trump:** the card turned up under the stock after the deal; it is the last card drawn.
- **Playing:** while the stock lasts you may play **any card**; once it is empty you **must follow suit** (and play any
  card when you cannot).
- **Who takes the trick:** the highest trump, or else the highest card of the suit led: **A, 7, K, J, Q, 6, 5, 4, 3, 2**.
- **Points** (the same as the sueca): A 11, 7 10, K 4, J 3, Q 2: **120** in all.
- **The hand:** more than 60 points wins it: **1 game**; 91 or more: **2 games**; all **120**: **4 games**; 60 each is a
  draw.
- **The match:** the first to the **games to win** (4 by default) wins, with the party on the lights.

## On the lights

The trick at the players' places (2 players: bottom and top; 4: a cross), whose turn it is pulsing in their colour,
**the trump** top left (the card while it is under the stock, then its suit), **the stock** (how many cards are left)
bottom left, **the score** top right. The cards are the same as the sueca's: legible from 10 x 14 pixels, a mini card
of 5 x 7 on small matrices, four-colour suits by default.

## Time and the computer

As in the sueca: **seconds to play a card** (40), then the computer plays for you; twice in a row and it takes your
seat (take it back from your phone). The computer knows only what a player knows (its hand, the cards played, the
trump card under the stock), takes tricks worth taking with the cheapest card that wins, gives points to a partner who
is sure to win, and otherwise plays its smallest card. That is the **Normal** level. **😊 Easy** plays any card half
the time; **😈 Hard** remembers every card played (and who showed out of a suit once the stock is empty), guesses the
hidden hands and the stock in a few ways that fit, plays each card to the end of the hand in each guess and keeps the
one that does best for its side; at two players, once the stock is empty, it knows every card and plays the end exactly.

## Fair play and privacy

The deal uses `crypto.randomInt`; each hand is sealed in the public status with a key only its own phone has.

## When someone wins

Like the other games: a sound, the words said out loud and/or written across the lights, and the show inputs `win`,
`lose` and `end` for the Show effects app (bubbles, fog, snow…). `{winner}` is the
winner's name (or the pair's names), `{score}` the games, e.g. 4-1; when the computer wins, that counts as a loss.

## Configure

- **Matrix**: any model at least 16 x 16.
- **The game**: 3-card or 9-card Briscola; **players at a table**: 2 or 4 (the visitor picks), always 2 or always 4;
  **games to win the match** (4).
- **🤖 How well the computer plays** (Normal): **😊 Easy** (often a random card), **🙂 Normal** (the computer
  described above), **😈 Hard** (it remembers every card played, guesses the hidden cards, thinks each card through to
  the end of the hand with its partner in mind, and at two players plays the end of the stock exactly once every card
  is known). A person who runs out of time always gets the Normal computer's card.
- **Seconds to play a card**, **seconds a new table waits**, **seconds of party**; **🎨 the table** (four-colour suits,
  the table's colour, the cards' back); **🎉 When someone wins or loses**.

## How it is built

The same engine as the sueca and hearts (`cards.mjs`: the rules and the computer, `table.mjs`: the table and its
drawing, `draw.mjs`: the cards on the lights); `game.mjs` has the briscola's settings. Plain Node (22+), no dependencies.

## Changes

- **Version 1:** the first version. With 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 2:** The game's English name, Briscola (the Portuguese Bisca); 🤖 the computer plays at three levels, the new setting "How well the computer plays" (😊 Easy, 🙂 Normal, 😈 Hard): Hard remembers every card played, guesses the stock and plays the end of the game exactly.
- **Version 3:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone; the phone page no longer has an error when it opens, and a leave during the winner's party is ignored.
- **Version 4:** The shared player and phone page are ready for the "here" heartbeat of the games that wait for players (nothing changes in how this app works).
- **Version 5:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 6:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 7:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
