# Slice the treats

*Made by Gregório Ribeiro (coristina).*

A Christmas slicing game: baubles, candy canes, gingerbread men and presents are thrown up from the bottom of a
matrix of the show, and visitors slice them by swiping on their phone. The phone's pad stands for the matrix, so a
swipe across a treat on the lights slices it. A treat is 1 point, a golden star 5, and slicing several with one swipe
gives a bonus point for each extra one. Lumps of coal fly too: slicing one costs a life. Alone, or two phones slicing
the same treats (the most points wins). The best scores of the day are shown on the phones.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). The player creates an instance and gives it a token. Open the instance's settings page (the
gear on the Apps tile) on the home network so the models can be listed, pick the matrix and Save. Settings are saved
to the instance's private `settings` document and re-read between games.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## How it is built

Plain Node (22+), no dependencies, built like the other ShowPlay game apps: `game.mjs` (the rules and the drawing),
`player.mjs` (the part that talks to the player, the same in every game app), `main.mjs`, `page/` (the phones' page)
and `config/` (the settings page). The same game is in ShowPlay (v27 and later).

A swipe takes a moment to reach the player, so it is checked against where each treat was during the last 0.7 s
too, with a generous reach: what the visitor saw on the lights is what they can slice. Coal is checked strictly
(only about where it was a moment ago, and only the coal itself), so a swipe near a lump of coal does not cost a
life.

## Configure

- **Matrix**: any model at least 8 x 8 pixels; the treats are bigger on a bigger matrix (2 to 6 pixels).
- **Player 1's and player 2's slice** colours (alone, the slice is white).
- **Seconds a game lasts** (60), **difficulty** (how fast and how many treats fly) and **lives** (5).
- **Lumps of coal** (on), **golden stars** (on), **a treat that falls back down costs a life** (off: harder when on).
- **Two players**, **seconds to wait for a friend** (60), **seconds of result** (6).
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).
- **Body sensor (optional)**: see *Ways to play* below.

## Play

Type a name, pick **Alone** or **With a friend** and tap **New game**; a friend taps **Join the game**. After a short
countdown the treats start to fly. Swipe on the pad across the treats you see on the lights; the pad also shows faint
dots where the treats are (grey for coal). A sliced treat splits in two halves that fly apart, with sparkles in its
colour; slicing coal flashes the matrix red. The time left is a line along the top of the matrix, the lives are red
dots in the top-right corner.

Only one game at a time; while it is on, other phones watch and can start the next one when it ends. Between games
the matrix goes back to the show. A game with no swipe for 45 s ends.

## Ways to play (version 19)

Under **Play with** the phone offers (the choice is kept on the phone; 👆 Swipe is the default):

- **👆 Swipe**: as before, swipe on the pad across the treats.
- **📱 Swing**: the phone is the handle of a sword. Its **tilt is the aim**, shown on the lights as a small cross in the
  player's colour (white alone) and on the phone's pad: tilt it left or right to move the aim across the matrix, tip
  the top up or down to move it up or down (25 degrees each way from the middle reach the edges; the way the phone is
  held when New game or Join is tapped is the middle, and tapping the pad makes the way it is held now the middle
  again). A **quick flick of the wrist** (the gyroscope feels it turning faster than about 200 degrees a second) is a
  **swing**: a long slash through the aim (about the matrix's height long), in the direction of the flick: turning the
  phone sideways (like a wiper, or a sweep) slashes level, a chop slashes upright, both together slash on a slant. The
  aim used is where the phone pointed just before the flick (the flick turns the phone too), and a slash reaches a
  little further than a swipe, so it is forgiving. Phones without a gyroscope use a quick push instead. It needs a
  phone with a motion sensor and the page opened in **https** (browsers keep the motion sensor from plain http pages);
  on an iPhone the visitor allows it once, when tapping New game or Join. The phone buzzes on each slash.
- **🧍 Body**: with the body sensor (an ESP32 with an HLK-LD2450 radar, see `body-sensor/`). The radar gives where up to
  3 people stand, not where a hand is, so a slice is **a quick move left or right** of the person (a step, a lunge, a
  wide swing of the arms: about 20 cm in a third of a second, 7% of the play area's width). It slices **across the
  player's whole lane** (alone, the whole matrix; two players, a half each, left and right, as in Catch the presents)
  at the player's **row**, which follows the distance from the sensor: step nearer and the row goes down (85% of the
  height at the near edge of the play area), step back and it goes up (20% at the far edge). A fixed middle band is
  the simpler choice, but most treats peak in the top half and fall through the middle quickly, so a row the
  player can move is more fun; it is smoothed (the radar's distance trembles) and shown on the lights as two marks at
  each side of the lane. After a slice the next one can come after about half a second. Shown only when the sensor is
  set up and answers; if it stops answering, a new game with the body is refused with "The body sensor is not
  answering: play with a swipe or a swing."

Body sensor settings (section **Body sensor**): its address (for example `192.168.1.80` or `showplay-sensor.local`),
the width of the play area (3 m), where it starts and ends (0.5 m to 4 m from the sensor) and whether the sensor faces
the players (on: their left is its right). `sensor.mjs` reads it 20 times a second during a game played with the body,
and once a second otherwise so the phones know whether it answers.

## Events

The page sends `new` (`mode`: `solo` or `friend`, `name`, `control`: `finger`, `swing` or `body`), `join` (`name`, `control`), `aim` (`x`, `y`: 0 to 1, the swing's aim, at most 5 a second), `swing` (`x`, `y`, `a`: the slash's angle in radians, 0 level), `cut` (`p`: up to 12 points `[x, y]`,
0 to 1 across and down the pad, sent when the finger lifts or every 300 ms of a long swipe), `quit`.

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

**In this game:** alone, a new best score of the day is a win (with its own words, `New record: {score}!`) and any other end is a loss (`Game over! {score} points`); with a friend, the winner's win. A draw does nothing.

## Changes

- **Version 7:** 📊 statistics: each game played (its players, the winner and the scores) is reported to the host panel, which keeps them night by night.

- **Version 6:** bug fixes: no request to EZPlayer can freeze the game any more (each has a time limit, and the lease is opened again when frames are refused), and an error in one frame starts the game again instead of stopping the app; the machine is switched off again if the first try fails, and always when the app stops; a banner cut short does not show over the next game; a Raspberry Pi that does not answer holds the sounds for at most 30 s; the word filter no longer blocks normal sentences ("as", "às", "kkkkk", "Nigeria"…) and catches "f*ck", "sh|t", "fu ck"; with a friend, slicing coal takes 2 points off whoever sliced it instead of the shared lives; two treats missed together cost two lives; a player who quits no longer makes the other the winner; "best of the day" follows the local date. The overlay leases stay exclusive (PR #21).

- **Version 5:** the overlay leases are **exclusive** again, with the app token, as PR #21 made them (a later upload had undone it: "Could not light …: overlay: mode must be 'exclusive' or 'layer'"). A model another app is using is refused with that app's name. The machine's lease (DMX through EZPlayer) too.

- **Version 4:** ready for the theme packs (New Year, wedding, baptism, Easter, Halloween, Thanksgiving): a `theme.mjs` next to the app (empty here, so this Christmas app looks and plays exactly as before) and the small pictures of `sprites.mjs`.

- **Version 3:** 🔈 sounds can also play on **a Raspberry Pi on the network** running the ShowPlay speaker (see `pi-speaker/`): pick it in "Where it plays" and put in the Pi's IP address (and its key, if you set one). If the Pi does not answer, the sound plays on this computer.

- **Version 2:** 🎉 when someone wins or loses: a sound (built in or your own WAV), the words said out loud and/or written across the lights, and a machine (bubbles, fog, lights…) for a few seconds; all off by default.

- **Version 1:** first version.
- **Version 8:** a custom model drawn as a grid (a garage door, a panel) can now be picked as the matrix: it counts when its pixels fill at least half of its render buffer, and its frames go through that buffer so the picture follows the layout (the idea of PR #41).
- **Version 9:** 🔍 from a deep test of every app: no 🎉 on the phone when nobody won (someone left); a hand-edited setting with a built-in name (toString, constructor) is ignored instead of breaking the game; the word filter catches a symbol inside a word (f.ck, sh-t), v for u and words cut in 3 to 5 pieces, and no longer blocks normal words that contain a blocked one (the name Dick, Scunthorpe, shitake, pussycat).
- **Version 10:** a game or use while the host panel is stopped is no longer lost: the app keeps up to 50 reports and sends them as soon as a host panel runs (as long as this app keeps running).
- **Version 11:** simpler settings: the settings page shows the few that matter first (the rest under ⚙️ More settings), the "🎉 When someone wins or loses" block folds away and shows each detail only when it applies, and the settings that only narrowed what visitors already choose on the phone are gone (the phone offers everything; a value saved before is ignored); the frames per second are the app's own.
- **Version 12:** 🔍 from a deep test of every app: a player name that is not text is ignored instead of stalling the game. The ending's number settings take only real numbers (true, false or a list give the default). The word filter reads look-alike letters (fullwidth, Cyrillic, Greek) as Latin and blocks a few more misspellings. The settings page shows a saved value of the wrong type as the default, and saving keeps a 0 where the minimum is below 0.
- **Version 13:** the end of a game no longer covers the show: a player who left, or nobody playing, gives the lights back to the show at once (before, the game stayed on the matrix for the party seconds); the party fades out in its last second. The phones still show the result.
- **Version 14:** the words said out loud (When someone wins or loses) use the newer Windows voices too: the voice of the language set (for example Microsoft Helia for Portuguese, "pt", or any voice added in Windows Settings, Time & language, Speech); before, only the older desktop voices were found, so Portuguese words were said by the English voice.
- **Version 15:** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 16:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone.
- **Version 17:** 💓 a phone that opened a game and closed its page (or locked the phone) no longer keeps the game waiting: while the game waits for players, the page says "here" every 5 s, and a waiting player not heard from for 30 s is taken out as if they had pressed Leave (before, the game waited until the wait for a friend was over, up to 5 minutes).
- **Version 18:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 19:** new ways to play, next to the swipe (still the default): 📱 **swing** the phone like a sword (tilt to aim, flick to slash) and 🧍 the **body sensor** (a quick move left or right slices at a row set by the distance from the sensor). New settings: the body sensor's address, play area and direction. The `new` and `join` events carry `control`; new events `aim` and `swing`. See *Ways to play*.
- **Version 20:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); a waiting player whose page is closed is taken out when the player says the page is gone (the phones no longer say "here" every 5 s); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 21:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
