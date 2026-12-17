# Memory

*Made by Gregório Ribeiro (coristina).*

The memory game on a matrix of the show: the **cards lie face down on the lights** and the **phones take turns** to
turn two over from the visitors' page. A pair stays up in the finder's colour and they play again; two different
pictures turn back. **Alone** (in as few turns as you can), **against the computer** (🤖 easy, normal or hard),
**each for themselves** or **in teams** (2 to 4), with
**pictures of the season or the theme**: Christmas trees and baubles, pumpkins and bats, eggs and bunnies… The winner
goes on the lights with the party of the other games.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). The player creates an instance and gives it a token. Open the instance's settings page (the
gear on the Apps tile) on the home network so the models can be listed, pick the matrix and Save. Settings are saved
to the instance's private `settings` document and re-read between games.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## How it is built

Plain Node (22+), no dependencies.
- `game.mjs`: the rules, the turns (players or teams) and the drawing, with nothing about the player's API;
- `pictures.mjs`: the pictures, little 8 x 8 drawings for the lights with the emoji the phones show, and the set of
  each season and theme;
- `cards.mjs`: the card base shared by the ShowPlay card games (card backs, seats and turns with a timeout), a copy in each card app;
- `player.mjs`: the part that talks to the player, the same in every ShowPlay game app (settings, the matrix, the
  phones' events, the overlay lease while a game is on, released between games, and the app's status);
- `ending.mjs`, `inputs.mjs`, `audio.mjs`, `lights.mjs`, `stats.mjs`: the endings (sound, voice, words, show inputs), the
  drawing helpers and the statistics, as in the other games;
- `main.mjs` starts it; `page/` is the phones' page and `config/` the settings page (built from `_src/`).

## Configure

- **Matrix**: any model at least 16 x 16 pixels. The cards are square, as big as fit, a pixel apart; from 8 pixels a
  card shows its drawing, smaller ones show the drawing's colour. With **pairs** at 0 (the default) the game deals as
  many pairs as the matrix shows as drawings, between 6 and 18: 10 pairs on a P5 panel of 64 x 32, 18 from 64 x 64 or
  96 x 48. A frame round the matrix in the colour of whose turn it is; when there is room beside the cards, the scores.
- **The pictures**: this app's theme (Christmas; each theme pack has its own), the season (by today's date: Christmas in
  December, New Year on 31 December and 1 January, Valentine's Day, Carnival, Easter, Children's Day on 1 June, 4th of
  July, Halloween in October, Thanksgiving in November, shapes and colours the rest of the year), or one set.
- **🤖 How well the computer plays**: 😊 Easy, 🙂 Normal (the default) or 😈 Hard; the level a phone sees picked
  first when it plays the computer (it can pick another). **Easy** notes only half the cards it sees, holds 4 at most,
  forgets fast and often misses what it knew; **Normal** notes most cards, holds 10 and sometimes slips; **Hard**
  remembers every card it has seen and always takes a pair it knows. **The computer may take a seat in an open game**
  (on by default): in a game of each for themselves, the one who opened it can add the computer.
- **Players**: each for themselves (or alone) or 2, 3 or 4 teams; most players in a game (20); seconds friends have to
  join (45); seconds for a turn (20); turns missed in a row before a player is skipped (2; they come back by playing);
  seconds two different cards stay up (2); seconds of party at the end (10).
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## Play

Type a name and tap **Play alone**, **🤖 Play the computer** (pick how hard first: 😊 Easy, 🙂 Normal, 😈 Hard), or
**Open a game** for friends to **Join the game** from their phones (in teams,
pick a team or 🎲 any: the smallest team). The one who opened it taps **Start now** (or the game starts when the time
to join is up); in a game of each for themselves the one who opened it can tap **🤖 Add the computer** (at the level
picked; tap again to take it out). Late players may still join; they play from the next turn. The computer plays on
the lights: a short pause to think, then its first card turns, another pause, then its second, so everyone can watch
it (and learn from its cards, as it learns from yours).

On your turn your phone says so (and buzzes): tap a face-down card on the phone's grid, the same grid as on the lights,
then a second one. The cards turn over on the matrix. A pair stays up, flashes in your colour (your team's colour) and
you play again; two different cards stay up a moment, then turn back and the next player plays. In teams the turn goes
team by team, and each team's players take it in turn.

When every pair is found, the player (or team) with the most pairs wins; a draw names everyone who has the most. Against
the computer, a person who draws with it wins too; when the computer has the most pairs, the computer wins. Alone,
the score is the number of turns it took. Between games the matrix goes back to the show.

## Events

The page sends `new` (`name`, `team`, `solo` true to start alone at once, `cpu` true to play the computer at once
with `level` easy, normal or hard), `cpu` (the one who opened the game adds the computer at `level`, or takes it out), `join` (`name`, `team`; in the lobby it also
changes your team), `start`, `pick` (`tile` the card's number, left to right and top to bottom, `game`, `n` the move
number the phone saw, so a tap sent twice counts once), `quit`.

The status carries the grid (`faces`: `.` for a card face down, else the number of its picture in base 36; `owners`:
who found each pair; `cols`), the pictures' emoji (`pics`), the seats with their scores, whose turn it is and until
when, the scores, and `notices`: why a phone's last request was refused, keyed by its client id.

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

**In this game:** the win plays for the winner (`{winner}`: a player, players who drew, or a team, `{score}` their
pairs) and for someone who played alone (`{score}`: the turns it took). The loss plays when **the computer wins**
(`{winner}`: "The computer", `{score}` its pairs; the words "The computer wins with {score} pairs!"), and the
statistics count it as a game the computer won. Nothing happens when everyone left, or when only the computer played.

## Changes

- **Version 1:** first version: memory on the lights for 1 to 100 players or 2 to 4 teams, 13 sets of pictures that
  follow the theme or the season, the endings and the statistics like the other games.
- **Version 1 (also):** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 2:** a settings value such as "constructor" for the pictures no longer stops the game (it was taken for a set of pictures); the Christmas set is used. Also 🤖 play the computer: the new button Play the computer (and Add the computer in an open game, each for themselves), with the computer's turns shown on the lights; the new setting "How well the computer plays" (😊 Easy forgets fast, 🙂 Normal remembers a fair number, 😈 Hard remembers every card it has seen).
- **Version 3:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone; if the one who opened the game leaves after adding the computer, the game can still start, and a phone can no longer play for the computer.
- **Version 4:** The shared player and phone page are ready for the "here" heartbeat of the games that wait for players (nothing changes in how this app works).
- **Version 5:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 6:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 7:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
