# Lucky Dice

*Made by Gregório Ribeiro (coristina).*

A dice game for 1 to 6 phones on a matrix of the show: **five dice, up to three rolls a turn, then a box of the score
sheet to fill**. A guest starts a game from the visitors' page and picks how many play; friends join from their phones
and **the computer can play the empty seats**. The **five dice show big on the lights** (the dice kept marked, the dice
tumbling when rolled), with whose turn it is in their colour and the roll; between turns a short table of the names and
totals. **Each score sheet is on its phone**, with what every free box would score. Thirteen turns each; the highest
total wins and goes on the lights with the party of the other games, and the best scores of the night are kept.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). The player creates an instance and gives it a token. Open the instance's settings page (the
gear on the Apps tile) on the home network so the models can be listed, pick the matrix and Save. Settings are saved
to the instance's private `settings` document and re-read between games.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## Configure

- **Matrix**: any model at least 16 x 8 pixels. The dice are drawn as big as they fit, in one row of five or two rows
  (three and two): pixel-exact pips from 3 x 3 pixels a die (a die kept is then gold), rounded dice with round pips
  from 18 pixels, smooth on a projector or a screen. A frame round the matrix in the colour of the player whose turn it
  is (on a matrix under 16 pixels high, a bar on the right, in three parts for the three rolls); from 22 pixels high
  the name and the roll (three squares) above the dice; on a matrix more than twice as wide as it is high (from 64
  pixels), the names and totals on the right.
- **📽️ How the matrix is seen**: Auto, LED lights, or a projector or a screen (EZPlayer's Virtual Matrix).
- **Players**: players in a game at first (4; the phone that starts it picks 1 to 6), 🤖 the computer plays the empty
  seats (on), seconds friends have to join (60), **seconds for a turn** (60; 0 for no limit: when the time runs out the
  app rolls if nobody did and writes the dice in the box worth most, the hard computer's choice), turns run out in a
  row before a player counts as away (2), and **a player who leaves or is away**: 🤖 the computer plays their turns
  (they can come back with I'm back) or ⏭️ their turns are skipped (their sheet stays as it is, and they cannot win).
- **How well the computer plays**: 😊 easy (keeps the number it has most of, writes the best score it sees), 🙂 normal
  (also goes for runs and full houses, keeps an eye on the +35 bonus and keeps the boxes that are hard to fill; the
  default) or 😈 hard: it works out exactly, over all 252 sets of five dice, every way to keep dice and every roll that
  can follow, and picks what gives the **best expected value**, each box being worth its score less what it is expected
  to bring later, with the upper bonus counted in (about 240 points a game on average, against 215 for normal and 140
  for easy). A person who is away is played at the normal level (hard when hard is picked).
- **Seconds of party at the end**.
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## Play

Type a name, pick how many play (Just me, 2 to 6) and tap **New game**. Friends open the same page and tap **Join the
game**; the one who started taps **Start now** when ready (or the game starts by itself when it is full, or when the time
to join is up).

On your turn tap **🎲 Roll** (or 📱 shake the phone, below). The app rolls the dice, never the phone (crypto-quality
randomness), and they tumble on the lights. Tap dice to keep them (KEPT, and a bar under them on the lights) and roll
again, up to three rolls. Your sheet shows what each free box would score: tap a box, then tap it again to write your
dice there. The others see whose turn it is, the dice and every player's total, and can tap a name to look at that
player's sheet. Keys on a computer: Space or Enter rolls, 1 to 5 keep dice.

The sheet (thirteen boxes):

| Box | Scores |
| --- | --- |
| Ones, Twos, Threes, Fours, Fives, Sixes | the dice showing that number, added up |
| Three alike | three or more dice the same: all five added up |
| Four alike | four or more the same: all five added up |
| Full house | three of one number and two of another: 25 |
| Small run | four numbers in a row: 30 |
| Big run | five numbers in a row: 40 |
| Lucky five | all five dice the same: 50 |
| Any | all five added up |

**Bonuses**: +35 when Ones to Sixes add up to 63 or more (three of each, on average); +100 for every further five alike
once Lucky five holds its 50. A box takes a 0 when the dice do not fit it.

### Ways to play

- 👆 **Tap** (always there): the Roll button, the dice and the sheet, with big buttons and high contrast.
- 📱 **Shake the phone to roll**: tick "Shake the phone to roll" under the button (phones with motion sensors, over
  https; an iPhone asks for the permission when it is ticked). On your turn a clear shake (two hard jolts within a
  moment) rolls the dice, once per roll. Tilt is not used: keeping dice is a choice of which ones, better by tapping.
- 🧍 The body sensor is not used: the game is played sitting round the phones, one person at a time, and every choice
  (which dice to keep, which box to fill) is made on the phone's own sheet; a step forward could only replace the Roll
  button, which the shake already does from the phone in hand, without making people stand in front of a camera.

## The end

After thirteen turns each the highest total wins (a tie is shared). The winner's name and score scroll on the lights in
their colour, with BEST! or RECORD! for a new best score of the night or a new record of all time. The phones list the
**best five scores of the night** (a night runs from noon to noon) and the record, kept across restarts (the instance's
private `state` document). Between games the matrix goes back to the show.

## When someone wins or loses

A section of the settings, **🎉 When someone wins or loses**, all off by default. Tick **When someone wins** and/or
**When someone loses**, then the parts you want:

- **🔊 Sound:** built in (a short fanfare for a win, a sad "wah wah wah waaah" for a loss, made by the app, no files
  needed) or your own WAV files (one for a win, one for a loss, on the player computer). Volume, and where it plays:
  the show's speakers through EZPlayer (at once, or mixed with the show's music), or the computer's own speaker. Another
  computer can play the sound too, as an EZPlayer listener of that audio bus.
- **🗣️ Say the words out loud:** after the sound, the computer's own voice says the words (Windows and macOS have
  voices; on Linux or a Raspberry Pi install `espeak-ng`). **Voice language** picks a voice of that language.
- **🔤 Write the words across the lights:** the words scroll once over the end of the game, on a darker picture.
- **The words** can use `{winner}` (the name, or "Ana & Bo" for a tie) and `{score}`. Write them in any language.
- **🫧 Machines** (bubbles, fog, snow, their lights…) are the **Show effects** app's. Whatever is ticked here, the
  game posts EZPlayer show inputs: `win`, `lose` and `end` (and `record` for a new best score), with the winner, their
  colour and the score. On the Apps card, map them to Show effects' inputs; its rules say which machine runs.

**In this game:** a win is a person with the highest total; a new best score of the night (or a new record) by the
winner uses the words for a best score instead (the night's first game is not a "best" yet); a loss is the computer
winning (`{winner}` is the computer player's name). Nothing happens when everyone left.

## Events

The page sends `new` (`seats` 1-6, `name`), `join` (`name`), `start`, `roll` (`game`, `n`, `hold`: five booleans),
`hold` (`game`, `die` 0-4, `on`), `pick` (`game`, `n`, `cat`: `c1`-`c6` `three` `four` `house` `small` `big` `five`
`any`), `back` (I'm back after being away), `quit`, and `here` while waiting. `n` is the game's move number the phone
saw: a roll or a pick for an older move (late or sent twice) is dropped.

The status carries the seats (names, computer, away, left, each sheet, the upper sum and bonus, the totals), whose turn
it is and until when, the roll (0-3), the dice and the dice kept, until when they tumble, what each free box would score
(`can`), the last box written (`last`), the winners, the best of the night (`best`) and the record, and `notices`: why a
phone's last request was refused, keyed by its client id.

## How it is built

Plain Node (22+), no dependencies.
- `dice.mjs`: the rules (the boxes, the bonuses) and the computer at its three levels, with nothing about the player;
- `game.mjs`: the seats, the turns, the turn timer, the players who leave, the lights and the phones' events;
- `player.mjs`: the part that talks to the player, the same in every ShowPlay game app (settings, the matrix, the
  phones' events, the overlay lease while a game is on, released between games, and the app's status);
- `ending.mjs`, `inputs.mjs`, `audio.mjs`, `lights.mjs`, `screen.mjs`, `stats.mjs`, `retired.mjs`: the
  endings, the drawing helpers, the projector, the statistics and the retired settings, as in the other games;
- `theme.mjs`: the season (empty for Christmas: ivory dice with red pips on a dark green table); its header lists what a
  theme pack can change (the dice and pip colours, the players' colours, the computer's names, the boxes' names, the
  words on the lights, the ending's words);
- `main.mjs` starts it; `page/` is the phones' page and `config/` the settings page (built from `_src/`).

## Changes

- **Version 1:** first version: five dice, three rolls and a thirteen-box score sheet for 1 to 6 phones, the dice big
  on the lights at any size, the computer in the empty seats at three levels (hard: the best expected value), the turn
  timer with a safe choice, players who leave played by the computer or skipped, 📱 shake to roll, the best of the
  night and the record, the endings and the statistics like the other games.
- **Version 2:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame
  rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the
  settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are
  ignored); a waiting player whose page is closed is taken out when the player says the page is gone (the phones no
  longer say "here" every 5 s); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 3:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
