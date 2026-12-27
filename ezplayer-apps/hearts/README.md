# ♥️ Hearts

*Made by Gregório Ribeiro (coristina).*

Hearts (Copas) on a matrix of the show, played from phones: four players each for themselves. Pass three cards, follow
suit, and keep away from the hearts and the queen of spades, or take them all and shoot the moon. Each hand is on its
own phone; the trick and whose turn it is are on the lights. The computer takes the empty seats.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). Open the instance's settings page on the home network, pick the matrix and Save.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## Playing

1. A visitor types a name and taps **🃏 Open a table**; up to three more tap **🪑 Take a seat**.
2. Someone at the table taps **▶️ Start now**, or the time to wait runs out: the computer takes the empty seats.
3. **Passing:** pick 3 cards on your phone and tap **Pass these 3 cards** (to the left, then right, then across, then a
   hand without passing).
4. On your turn the cards you may play light up: tap one. Each card goes on the lights at its player's place.
5. After 13 tricks each player's points of the hand show on the lights, and the next hand starts by itself.

## The rules

- **Deck:** 52 cards, 13 each.
- **The first trick:** the **2 of clubs** leads; nobody may play a heart or the queen of spades on it (unless they have
  nothing else).
- **Follow suit** if you can; if not, any card.
- **Hearts** may not be led until one has been played (unless you have only hearts).
- **The highest card of the suit led** takes the trick (no trumps); its winner leads the next.
- **Points:** each heart 1, the **queen of spades 13** (26 in all).
- **Shooting the moon:** whoever takes all 26 points gets 0, and everyone else 26 (can be switched off).
- **The end:** when someone reaches the **limit** (50 by default), the **lowest** score wins.

## On the lights

The trick in a cross of card places (the order of play is to the left); whose turn it is pulses in their colour; a red
heart in the top left once hearts are broken; on wide matrices each player's score beside the table. The cards are the
same as the sueca's: legible from 10 x 14 pixels, a mini card of 5 x 7 on small matrices, four-colour suits by default.

## Time and the computer

**Seconds to play a card** (40, also for passing): then the computer plays (or passes) for you; twice in a row and it
takes your seat (take it back from your phone). The computer passes the queen of spades, high spades when it is short
of spades and high hearts; it ducks under the winning card with its highest card that still loses, drops the queen of
spades on the king or ace, and gets rid of hearts and high cards when it cannot follow suit. That is the **Normal**
level. **😊 Easy** plays any card half the time (else its lowest card, or its highest when it cannot follow). **😈 Hard**
keeps the queen and high spades when three low spades guard them, keeps its low hearts and empties a short suit when
passing; it remembers every card played, who is out of a suit and where its passed cards went, guesses the hidden hands
in a few ways that fit, plays each card to the end of the hand in each guess and keeps the one that costs it the least
against the others; and when one player has taken every point so far (6 or more), it takes a point itself or gives one
to someone else to stop the moon.

## Fair play and privacy

The deal uses `crypto.randomInt`; each hand is sealed in the public status with a key only its own phone has.

## When someone wins

Like the other games: a sound, the words said out loud and/or written across the lights, and the show inputs `win`,
`lose` and `end` for the Show effects app (bubbles, fog, snow…). `{winner}` is the
winner's name, `{score}` the scores, e.g. 12-55-31-40; when a computer wins, that counts as a loss.

## Configure

- **Matrix**: any model at least 16 x 16.
- **The limit** (50), **passing** (on), **shooting the moon** (on).
- **🤖 How well the computer plays** (Normal): **😊 Easy** (often a random card, and passes any 3 cards half the
  time), **🙂 Normal** (the computer described above), **😈 Hard** (it passes better, remembers every card played and
  who is out of a suit, thinks each card through to the end of the hand to keep its points low and the queen of spades
  away, and stops a player who is shooting the moon). A person who runs out of time always gets the Normal computer's card.
- **Seconds to play a card**, **seconds a new table waits**, **seconds of party**; **🎨 the table**; **🎉 When someone wins
  or loses**.

## How it is built

The same engine as the sueca and the briscola (`cards.mjs`, `table.mjs`, `draw.mjs`); `game.mjs` has the hearts' settings.
Plain Node (22+), no dependencies.

## Changes

- **Version 1:** the first version. With 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 2:** 🤖 the computer plays at three levels, the new setting "How well the computer plays" (😊 Easy, 🙂 Normal, 😈 Hard): Hard remembers every card played, passes better, keeps or dumps the queen of spades safely and stops a player shooting the moon.
- **Version 3:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone; the phone page no longer has an error when it opens; the table no longer plays on with four computers when the last person leaves, a computer taking a seat while cards are passed passes at once, a tie for the lowest score plays another hand, and a leave during the winner's party is ignored.
- **Version 4:** The shared player and phone page are ready for the "here" heartbeat of the games that wait for players (nothing changes in how this app works).
- **Version 5:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 6:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 7:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
