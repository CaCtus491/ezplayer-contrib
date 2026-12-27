# Tic-tac-toe

*Made by Gregório Ribeiro (coristina).*

Tic-tac-toe on a matrix of the show, played from phones: against the computer (easy, normal or hard) or against a
friend whose phone joins from the same page. Anyone else who opens the page watches the game. A port of the
tic-tac-toe game in ShowPlay to the EZPlayer app runtime: the player starts `tictactoe.mjs`, phones open the app's
page, and their moves reach the game as app events. While a game is on, the board is painted through an overlay lease;
between games the lease is released so the show has its lights back. Plain Node (22+), no dependencies.

The rules and the drawing are in `game.mjs`, with nothing about the player's API; `tictactoe.mjs` only talks to the
player (settings, targets, the lease, events and status).

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). The player creates an instance and gives it a token.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## Configure

Open the instance's settings page (the gear on the Apps tile), on the home network so the models can be listed.

- **Matrix**: any model at least 6 x 6 pixels. The board is the largest square that fits, centred. On a tall matrix
  (for example 25 x 60) a bar above and below the board shows whose turn it is, in that player's colour.
- **Colours** of X, O and the grid.
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).
- **Against the computer** and/or **against a friend**, and the computer **levels** visitors can pick:
  - easy: random moves, but it takes a win when it sees one;
  - normal: wins when it can, blocks your win, often takes the centre;
  - hard: never loses (it picks at random among its best moves, so games vary).
- **Seconds for a move** (30): a player who runs out of time loses.
- **Seconds to wait for a friend** (60): with nobody joining, the game closes.
- **Seconds of party at the end** (8).

Settings are saved to the instance's private `settings` document and re-read between games.

## Play

Open the instance page on a phone (LAN link or cloud link, same page). Type a name, pick **The computer** (and how
hard) or **A friend**, and tap **New game**. For a friend game, the friend opens the same page and taps **Join the
game**. X always starts. Tap a square on your turn; the phone shows whose turn it is and the seconds left. **Leave the
game** gives the win to the other player.

On the lights: the grid, the marks growing in as they are played, the turn bars, then the winning line blinking white
(the other marks dim) and a party in the winner's colour (a rainbow for a draw). After the party the app is idle again.

Only one game at a time; while it is on, other phones see it and can start the next one when it ends.

## Events

The page sends one event per action: `new` (`mode`, `level`, `name`), `join` (`name`), `move` (`cell` 0-8, `game`)
and `quit`. The app publishes the game as its status: `phase` (`unconfigured`, `idle`, `waiting`, `playing`,
`finished`), `game`, `board` (9 characters, `X`, `O` or `.`), `turn`, `players`, `turnEndsAt`, `waitEndsAt`, `winner`,
`line`, `message`, the colours and the allowed modes and levels, and `notices`: why a phone's last request was refused,
keyed by its client id, so only that phone shows it.

## Left out of the original

Nothing of the game itself. In ShowPlay the board could also go on any side of the cube; here it is one matrix.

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

**In this game:** a win is a person winning (against the computer or a friend); a loss is the computer winning. A draw does nothing.

## Changes

- **Version 7:** 📊 statistics: each game played (its players, the winner and the scores) is reported to the host panel, which keeps them night by night.

- **Version 6:** bug fixes: the machine is switched off again if the first try fails, and always when the app stops; a Raspberry Pi that does not answer holds the sounds for at most 30 s; the word filter no longer blocks normal sentences ("as", "às", "kkkkk", "Nigeria"…) and catches "f*ck", "sh|t", "fu ck"; a second "New game" at the same moment gets a notice instead of nothing. The overlay leases stay exclusive (PR #21).

- **Version 5:** the overlay leases are **exclusive** again, with the app token, as PR #21 made them (a later upload had undone it: "Could not light …: overlay: mode must be 'exclusive' or 'layer'"). A model another app is using is refused with that app's name. The machine's lease (DMX through EZPlayer) too.

- **Version 4:** 🔈 sounds can also play on **a Raspberry Pi on the network** running the ShowPlay speaker (see `pi-speaker/`): pick it in "Where it plays" and put in the Pi's IP address (and its key, if you set one). If the Pi does not answer, the sound plays on this computer.

- **Version 3:** 🎉 when someone wins or loses: a sound (built in or your own WAV), the words said out loud and/or written across the lights, and a machine (bubbles, fog, lights…) for a few seconds; all off by default.

- **Version 2:** a player could tap twice before the app answered, and the phone showed two marks in a row (the app
  refused the second, so it vanished a moment later). Now the phone passes the turn on as soon as a square is tapped
  and locks the board until the app answers, and keeps the move shown if a status from before it arrives late. Each
  move also carries how many marks the phone saw, so a late or repeated move is refused.
- **Version 8:** 🔍 from a deep test of every app: the matrix comes back after the player restarts (the lease is opened again) and a stalled request no longer freezes the game; leaving a game no longer fires the other side's win ending; the brightness setting also dims the ending's banner; the word filter catches a symbol inside a word (f.ck, sh-t), v for u and words cut in 3 to 5 pieces, and no longer blocks normal words that contain a blocked one (the name Dick, Scunthorpe, shitake, pussycat).
- **Version 9:** a custom model drawn as a grid (a garage door, a panel) can be the matrix: its own runtime now opens it through its render buffer, like the other games (PR #41; it said "is not a matrix" though the settings page listed it). Seen in a live test on a real 200 x 84 garage matrix.
- **Version 10:** a game or use while the host panel is stopped is no longer lost: the app keeps up to 50 reports and sends them as soon as a host panel runs (as long as this app keeps running).
- **Version 11:** simpler settings: the settings page shows the few that matter first (the rest under ⚙️ More settings), the "🎉 When someone wins or loses" block folds away and shows each detail only when it applies, and the settings that only narrowed what visitors already choose on the phone are gone (the phone offers everything; a value saved before is ignored); the frames per second are the app's own.
- **Version 12:** 🔍 from a deep test of every app: the settings page lists custom models drawn as a grid too; a huge matrix is never shrunk below 6 x 6; the settings page no longer loads the retired computer/friend/levels. The ending's number settings take only real numbers (true, false or a list give the default). The word filter reads look-alike letters (fullwidth, Cyrillic, Greek) as Latin and blocks a few more misspellings.
- **Version 13:** the end of a game no longer covers the show: a player who left gives the lights back to the show at once (before, the board stayed on the matrix for the party seconds, like a stuck overlay); a win's or a draw's party fades out in its last second. The phones still show the result.
- **Version 14:** the words said out loud (When someone wins or loses) use the newer Windows voices too: the voice of the language set (for example Microsoft Helia for Portuguese, "pt", or any voice added in Windows Settings, Time & language, Speech); before, only the older desktop voices were found, so Portuguese words were said by the English voice.
- **Version 15:** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 16:** 🔍 from a test of everything: the settings page copes with odd saved settings, and a saved colour starting with # no longer becomes ##.
- **Version 17:** 💓 a phone that opened a game and closed its page (or locked the phone) no longer keeps the game waiting: while the game waits for players, the page says "here" every 5 s, and a waiting player not heard from for 30 s is taken out as if they had pressed Leave (before, the game waited until the wait for a friend was over, up to 5 minutes).
- **Version 18:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 19:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 20:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
