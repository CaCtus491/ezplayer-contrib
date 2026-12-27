# Blackjack

*Made by Gregório Ribeiro (coristina).*

Blackjack on a matrix of the show for every phone at once: guests join the table from the visitors' page and each plays
their **own hands against the dealer at the same time** (hit, stand, double, split, and surrender where allowed), with
**chips only, no money**. There is no limit to how many play: everyone has their own seat. The **dealer's cards are
drawn big on the matrix**; on a wide matrix the players and their totals are listed beside them. After the last round,
whoever has the most chips wins and goes on the lights with the party of the other games.

The same app plays **Spanish 21** (pick it in the settings): 48-card decks without the tens, and its bonuses.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). The player creates an instance and gives it a token. Open the instance's settings page (the
gear on the Apps tile) on the home network so the models can be listed, pick the matrix and Save. Settings are saved
to the instance's private `settings` document and re-read between games.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## How it is built

Plain Node (22+), no dependencies.
- `game.mjs`: the rules (the totals, the dealer, the payouts, Spanish 21's bonuses) and the drawing, with nothing about
  the player's API;
- `cards.mjs`: the card base shared by the ShowPlay card games (decks, shuffling, cards drawn on a matrix, the hand on
  the phone), a copy in each card app;
- `player.mjs`: the part that talks to the player, the same in every ShowPlay game app (settings, the matrix, the
  phones' events, the overlay lease while a game is on, released between games, and the app's status);
- `ending.mjs`, `inputs.mjs`, `audio.mjs`, `lights.mjs`, `stats.mjs`: the endings (sound, voice, words, show inputs), the
  drawing helpers and the statistics, as in the other games;
- `main.mjs` starts it; `page/` is the phones' page and `config/` the settings page (built from `_src/`).

## Configure

- **Matrix**: any model at least 16 x 16 pixels (a card is legible from about 10 x 14 pixels; bigger is better: a P5
  panel of 64 x 32 or more shows the dealer's cards with their corners and pips). On a matrix more than twice as wide
  as it is high (from 64 pixels wide), the right third lists the players with their total, and their winnings at the end.
- **The game**: Blackjack or Spanish 21; **decks in the shoe** (6; a new shoe is shuffled when a quarter is left);
  **the dealer on a soft 17** (stands, or draws); **late surrender** in classic blackjack.
- **Chips and rounds**: chips at the start (100), smallest and biggest bet (5 and 100), rounds in a game (5), seconds
  to bet (20) and to play a hand (30; a hand not finished in time stands), most players at once (500), seconds of party
  at the end, the table's colour.
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## Play

Type a name and tap **Join the table** (the first one opens it). Each round:
1. **Bet**: tap the chips to make your bet and **Place the bet** (**Same as last** repeats the last one). The cards
   come when the time is up, or as soon as everyone has bet. No bet: you sit the round out.
2. **Play**: your two cards and the dealer's up card are on your phone. **Hit** (another card), **Stand**, **Double**
   (double the bet, one more card), **Split** (two cards of the same value become two hands, up to four), **Surrender**
   (give up half the bet). Everyone plays at the same time; the matrix shows how many are done and the seconds left.
3. **The dealer** turns the hole card and draws to 17 on the matrix, card by card.
4. **Results**: each hand says what it won; on a wide matrix the players' winnings are listed.

The dealer looks at the hole card under an ace or a ten: a dealer blackjack ends the round at once (bets lose, except a
blackjack, which is a push). There is no insurance.

**Blackjack** (classic): blackjack pays 3 to 2; double on the first two cards (also after a split); split up to four
hands; split aces get one card each.

**Spanish 21**: the decks have no tens (the J, Q and K are still worth 10). Your blackjack always wins 3 to 2, even
against the dealer's; **your 21 always wins**, and pays a bonus when it is not doubled: 5 cards 3 to 2, 6 cards 2 to 1,
7 or more 3 to 1; 6-7-8 or 7-7-7 pays 3 to 2 mixed, 2 to 1 in one suit, 3 to 1 in spades. Double on any number of cards
(once a hand), also after a split; split up to four hands, aces too, and play them on; late surrender. (Not here: the
super bonus for a suited 7-7-7 against a dealer's 7, and the double-down rescue.)

After the last round (or when nobody bets, or everyone is out of chips) the game ends: the player with the most chips
wins the party on the lights; if nobody has more than they started with, the dealer wins. Players who leave, or run out
of time twice, or sit out two rounds, are taken as gone; they come back by betting again. Between games the matrix goes
back to the show.

## Events

The page sends `join` (`name`), `bet` (`amount`, 0 to sit out), `act` (`a`: `hit` `stand` `double` `split`
`surrender`, `h` the hand, `game`, `v` the version of the player's hands the phone saw, so a tap sent twice counts once),
`quit`.

The status carries the dealer's cards (the hole card as `??` until it is turned), every player's chips, bet and hands
(cards as 2-character codes, see `cards.mjs`), what the current hand may do (`can`), and `notices`: why a phone's last
request was refused, keyed by its client id.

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

**In this game:** a win is a person ending the game with the most chips, more than they started with (`{score}` is
their chips); a loss is nobody doing better than the dealer.

## Changes

- **Version 1:** first version: blackjack for any number of phones at once, chips only, the dealer's cards big on the
  matrix, Spanish 21, the endings and the statistics like the other games.
- **Version 1 (also):** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 2:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone; after doubling there is exactly one card (in Spanish 21 too), and odd action names are refused.
- **Version 3:** The shared player and phone page are ready for the "here" heartbeat of the games that wait for players (nothing changes in how this app works).
- **Version 4:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 5:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 6:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
