# Race to the Star

*Made by Gregório Ribeiro (coristina).*

A race for one to eight visitors up a track of lights. Each player climbs with their own effort,
measured on their phone (tapping, singing, shaking the phone, or running on the spot), and the first
to reach the top lights the star in their color. A port of the race game in ShowPlay to the EZPlayer
app runtime: the player starts `race.mjs`, phones open the app's page, and their efforts reach the game
as app events. While a race is on the track (and the star, when one is chosen) are painted through
exclusive overlay leases, taken when the first player joins and released after the race so the show
has its lights back. When another app has the track, the race says who and does not start. Plain Node
(22+), no dependencies.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder
(the one holding `ezapp.json`). The player creates an instance and gives it a token.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## Configure

Open the instance's settings page (the gear on the Apps tile), on the home network so the models can
be listed.

- **Track**: one overlay target. A matrix or a tree (any model with a dense grid, two or more wide and
  high) is painted as a grid: its width is split into one group of columns per player and the
  climbers rise from the bottom row to the top. Any other model, or any submodel, is painted node by
  node: the node list is cut into one segment per player and each lane runs along its segment, so a
  roof line, an arch or one string of a tree works too. A grid narrower than the number of players
  (or a node list too short to cut) falls back to rings: every pixel shows every climber as a band at
  their height.
- **Star** (optional): a prop (model or submodel) that stays dim during the race, shows the leader's
  color faintly, and lights in the winner's color with a sparkle for 8 seconds at the finish. Without
  one, the top 6 % of the track becomes the star.
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).
- How the **climbers look** (a little figure with moving legs
  on tracks 50 pixels tall or more, a rope filled to the height on shorter ones) and the **track
  background** (dim lane colors with gentle snow falling, the default; dim lane colors; or off), and whether the **star glows in gold** while players wait.
- **Waiting room**: how long it stays open after the first player opens a race (30 s by default), and
  whether that first player may start sooner.
- **Ways to play**: tap, voice, shake, run. Phones only offer shake and run when they have a motion
  sensor, and voice when they have a microphone.
- **Most players** (1 to 8) and the **colors** they can pick, one lane each.
- **Levels**: how far the same effort climbs for a child (150 %), an adult (100 %) and a sporty player
  (80 %), and whether whoever is behind gets a hand (up to 60 % faster, so races stay close).
- **Difficulty**: easy, normal or hard, as in the original (race length at average effort 25 / 35 /
  45 s; slide 2 / 3.5 / 6 % of the track a second after 2 / 1.2 / 0.6 s without effort), or custom.
  The **longest race** ends a race that drags on: the highest climber wins.

Settings are saved to the instance's private `settings` document and re-read between races.

## Play

Open the instance page on a phone (LAN link or cloud link, same page). Type a name, pick a color, a
way to climb and a level, and tap **New race**. Others open the same page and tap **Join the race**
while the waiting room is open; the first player can tap **Start now**. After a 3-2-1 countdown
(the lanes fill once a second on the lights, the phones show the numbers) the race is on: tap the
big button, sing, shake or run. Stop, and your climber slides back down. The phones show everybody's
height as bars, your own lane outlined, and your place; the winner's phone says so and buzzes. After
8 seconds of party on the lights the app is idle again and a new race can start.

A show input named `start` opens a waiting room from a button on the show, with nobody in it yet.

## How the effort is measured

The phone turns what it measures into one number from 0 to 1 and sends it once a second as a single
`effort` event, never one event per tap:

- **Tap**: taps in the last second, 8 a second = full.
- **Voice**: the microphone's loudness is sampled on the phone every 80 ms; the effort is 60 % the
  share of the last second the voice was on and 40 % the average loudness, so a steady voice beats
  shouting. No sound leaves the phone.
- **Shake**: from the accelerometer, half the capped shaking strength (so shaking violently gives
  nothing extra) and half the rhythm, 6 shakes a second = full.
- **Run**: steps a second from the accelerometer, 3.5 a second = full.

The game climbs 20 times a second with the last effort received: an effort of 0.6 climbs the whole
track in the race length, multiplied by the player's level and the help for whoever is behind. An
effort older than 4 seconds counts as a phone gone quiet, and a climber without effort for the slide
delay slides down at the slide speed.

## Left out of the original

Two players sharing one phone (the app's one client id is one player); several models combined into
one track and a track-and-star pair per player (one target each here); the climb direction, stripe
and side-by-side splits and the "front of the tree" setting (a grid is always split into column
groups, climbing up; a nodes target follows its node order); the panel's test race and the saved
profiles; the rainbow party is always on.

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
- **The words** can use `{winner}` (the player's name, or "The computer"), `{colour}` (the winner's colour as a word:
  Red, Blue…) and `{score}`. Write them in any language.
- **🫧 Machines** (bubbles, fog, snow, their lights…) are the **Show effects** app's. Whatever is ticked here, the
  game posts EZPlayer show inputs: `win`, `lose` and `end` (and `record` for a new best score), with the winner, their
  colour and the score. On the Apps card, map them to Show effects' inputs; its rules say which machine runs.

Every part works on its own: only the sound, only the words, or everything.

**In this game:** a win is someone reaching the star, or being highest when the time is up. There is no loss, and no words on the lights (the track is not a matrix).

## Changes

- **Version 6:** 📊 statistics: each game played (its players, the winner and the scores) is reported to the host panel, which keeps them night by night.

- **Version 5:** bug fixes: the machine is switched off again if the first try fails, and always when the app stops; a Raspberry Pi that does not answer holds the sounds for at most 30 s; the word filter no longer blocks normal sentences ("as", "às", "kkkkk", "Nigeria"…) and catches "f*ck", "sh|t", "fu ck"; when time is up and nobody climbed there is no winner, and a tie is a draw; names are cleaned like in the other apps; a phone keeps measuring correctly from one race to the next. The overlay leases stay exclusive (PR #21).

- **Version 4:** the overlay leases are **exclusive** again, with the app token, as PR #21 made them (a later upload had undone it: "Could not light …: overlay: mode must be 'exclusive' or 'layer'"). A model another app is using is refused with that app's name. The machine's lease (DMX through EZPlayer) too.

- **Version 3:** 🔈 sounds can also play on **a Raspberry Pi on the network** running the ShowPlay speaker (see `pi-speaker/`): pick it in "Where it plays" and put in the Pi's IP address (and its key, if you set one). If the Pi does not answer, the sound plays on this computer.

- **Version 2:** 🎉 when someone wins or loses: a sound (built in or your own WAV), the words said out loud and/or written across the lights, and a machine (bubbles, fog, lights…) for a few seconds; all off by default.
- **Version 7:** 🔍 from a deep test of every app: the lights come back after the player restarts (the leases are opened again) and one stalled request no longer freezes the race; a tree's strings race strand by strand again; when time is up with someone highest, the "reached the star" ending is no longer fired; a hand-edited setting with a built-in name (toString, constructor) is ignored instead of breaking the game; the word filter catches a symbol inside a word (f.ck, sh-t), v for u and words cut in 3 to 5 pieces, and no longer blocks normal words that contain a blocked one (the name Dick, Scunthorpe, shitake, pussycat).
- **Version 8:** a game or use while the host panel is stopped is no longer lost: the app keeps up to 50 reports and sends them as soon as a host panel runs (as long as this app keeps running).
- **Version 9:** simpler settings: the settings page shows the few that matter first (the rest under ⚙️ More settings), the "🎉 When someone wins or loses" block folds away and shows each detail only when it applies, and the settings that only narrowed what visitors already choose on the phone are gone (the phone offers everything; a value saved before is ignored); the frames per second are the app's own.
- **Version 10:** 🔍 from a deep test of every app: stopping the app switches off a machine still running; the ending label says it does not play when the time runs out; the settings page no longer loads the retired ways to play and colours. The ending's number settings take only real numbers (true, false or a list give the default). The word filter reads look-alike letters (fullwidth, Cyrillic, Greek) as Latin and blocks a few more misspellings.
- **Version 11:** the words said out loud (When someone wins or loses) use the newer Windows voices too: the voice of the language set (for example Microsoft Helia for Portuguese, "pt", or any voice added in Windows Settings, Time & language, Speech); before, only the older desktop voices were found, so Portuguese words were said by the English voice.
- **Version 12:** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 13:** 🔍 from a test of everything: the settings page copes with odd saved settings (it kept unknown values and stopped on a settings document that was not an object).
- **Version 14:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 15:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 16:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
- **Version 17:** 🐞 the visitors' page shows only what fits the moment: before a race just the choices and **New race** (or **Join the race**), while waiting the waiting room with **Start now** and **Leave**, during the race the race with one **Leave**. Before, a style rule kept every panel on screen at once: two Leave buttons, a Start now that did nothing and an old waiting room.
- **Version 18:** ✨ a little more light before and during the race. While players wait, the foot of each lane glows in its player's colour, breathing slowly, so everyone sees their lane is ready (before, the track stayed dark apart from a blink when someone joined). The star (or the top of the track) glows softly in gold and twinkles while players wait (on by default; untick it in the settings). New track background **dim lane colors with gentle snow falling**: soft white flakes drift down the strands or columns while players wait and during the race, never over the climbers. It is the default for new settings; settings saved before keep the background they had, so pick it in the settings to have it.
- **Version 19:** a fading snowflake no longer leaves a dark dot for a moment on the dim lane color behind it.
