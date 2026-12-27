# Tug of war

*Made by Gregório Ribeiro (coristina).*

Two teams of phones **tap as fast as they can** and the rope on a matrix of the show moves to the side that pulls
harder. A team wins when the knot reaches its line, or by being ahead when the time is up. Great for groups of
children: classes, families, two sides of the street.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). Open the instance's settings page on the home network, pick the matrix and Save.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## How to play

1. Someone picks a team and taps **New game**; the others pick a team and **Join the game** (or are put on the
   smaller team). They can change team until the game starts.
2. The first player taps **Start now** (or the time to join runs out): **3, 2, 1…**
3. **PULL!** Everyone taps the big button of their team's colour as fast as they can.
4. The matrix shows the rope: each side lit in its team's colour up to the knot, and the two lines. The phones show
   it too, with each player's pulls.

**Fair for small teams:** a team's pull is its taps **divided by how many players it has**, so three fast children
can beat ten slow grown-ups.

**Three ways to pull**, picked on each phone before New game / Join (👆 Tap is the default):

- 👆 **Tap** the big button.
- 📱 **Shake** the phone: how hard and how fast it is shaken (half each, as in Race to the star) becomes pulls, at most
  8 a second, a bit less than a quick tapper, so shaking is fun but not an easy win. They go through the same limits
  as taps. Needs a phone with a motion sensor and the page in https (an iPhone asks once).
- 🧍 **Body** (only when a body sensor is set and answering): the people moving in front of the lights pull. The
  radar's play area is split in two, like the rope: the **left half pulls for team 1, the right half for team 2**
  (when only one team plays with the body, the whole area is theirs). Each person's movement (steps, running on the
  spot, jumping about: the radar sees their spot wobble) counts, at most 8 pulls a second a person, and a half never
  pulls more than 8 a second for each body player of that team, so a crowd is not stronger than the phones it
  stands for. Halves match the rope on the lights, so the teams simply stand on their own side.

**Alone?** If only one team has players, **the computer pulls the other side** (easy, normal or hard), or, with the
computer off, the players are split into two teams.

## When someone wins

Like the other games: a sound (built in or your own WAV), the words said out loud and/or written across the lights,
and the show inputs for the Show effects app (bubbles, fog, snow…). The words for a win can use `{winner}` (the team's
name) and `{colour}`. When the computer wins, that counts as a loss.

## Configure

- **Matrix**: any model at least 8 x 4.
- **Team 1 and team 2**: their names (empty: their colour, e.g. "Red team") and colours.
- **Seconds of pulling** (30), **how hard the rope is to move** (easy, normal, hard), **the computer** (off, easy,
  normal, hard), **most players** (16), **seconds to join** (20).
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).
- **Body sensor (optional)**: its address (an ESP32 with an HLK-LD2450 radar, see body-sensor), the play area's width and
  distances, and whether it faces the players. If it stops answering, the phones no longer offer 🧍 Body and a phone
  asking for it is told to tap or shake.
- **🎉 When someone wins or loses**: as in the other games (machines: the Show effects app).

## How it is built

Plain Node (22+), no dependencies: `game.mjs` (the teams, the rope, the drawing), `player.mjs` (the talking to the
player, with the ending), `ending.mjs`, `audio.mjs` and `inputs.mjs` (shared by every game), `sensor.mjs` (the body sensor, shared with the games that use it), `main.mjs`. The phones
send their taps in small batches four times a second; more than about 30 taps a second do not count.

## Changes

- **Version 4:** 📊 statistics: each game played (its players, the winner and the scores) is reported to the host panel, which keeps them night by night.

- **Version 3:** bug fixes: no request to EZPlayer can freeze the game any more (each has a time limit, and the lease is opened again when frames are refused), and an error in one frame starts the game again instead of stopping the app; the machine is switched off again if the first try fails, and always when the app stops; a banner cut short does not show over the next game; a Raspberry Pi that does not answer holds the sounds for at most 30 s; the word filter no longer blocks normal sentences ("as", "às", "kkkkk", "Nigeria"…) and catches "f*ck", "sh|t", "fu ck"; a player who left can no longer keep pulling for the team; with the computer off, one player alone does not start a game; fairer tap limit (30 taps a second). The overlay leases stay exclusive (PR #21).

- **Version 2:** the overlay leases are **exclusive**, with the app token, like the other apps (PR #21); without it EZPlayer refused them ("overlay: mode must be 'exclusive' or 'layer'"). The machine's lease (DMX through EZPlayer) too.

- **Version 1:** the first version.
- **Version 5:** a custom model drawn as a grid (a garage door, a panel) can now be picked as the matrix: it counts when its pixels fill at least half of its render buffer, and its frames go through that buffer so the picture follows the layout (the idea of PR #41).
- **Version 6:** 🔍 from a deep test of every app: a player who tapped Quit in the lobby can join again; a hand-edited setting with a built-in name (toString, constructor) is ignored instead of breaking the game (the knot became NaN); the word filter catches a symbol inside a word (f.ck, sh-t), v for u and words cut in 3 to 5 pieces, and no longer blocks normal words that contain a blocked one (the name Dick, Scunthorpe, shitake, pussycat).
- **Version 7:** a game or use while the host panel is stopped is no longer lost: the app keeps up to 50 reports and sends them as soon as a host panel runs (as long as this app keeps running).
- **Version 8:** simpler settings: the settings page shows the few that matter first (the rest under ⚙️ More settings), the "🎉 When someone wins or loses" block folds away and shows each detail only when it applies, and the settings that only narrowed what visitors already choose on the phone are gone (the phone offers everything; a value saved before is ignored); the frames per second are the app's own.
- **Version 9:** 🔍 from a deep test of every app: players who quit the lobby no longer take a place; the default loss words on the settings page match the app ("The computer wins!"). A player name that is not text is ignored instead of stalling the game. The ending's number settings take only real numbers (true, false or a list give the default). The word filter reads look-alike letters (fullwidth, Cyrillic, Greek) as Latin and blocks a few more misspellings. The settings page shows a saved value of the wrong type as the default, and saving keeps a 0 where the minimum is below 0.
- **Version 10:** the end of a game no longer covers the show: after a win the winner's sparkle stays 4 s and fades out in 1 s, a draw stays 3 s, and a game that was stopped or never started (not enough players) gives the lights back at once; before, the last picture stayed on the matrix for 10 s, like a stuck overlay. The phones still show the result and Play again for the 10 s, and words written across the lights are shown to the end.
- **Version 11:** the words said out loud (When someone wins or loses) use the newer Windows voices too: the voice of the language set (for example Microsoft Helia for Portuguese, "pt", or any voice added in Windows Settings, Time & language, Speech); before, only the older desktop voices were found, so Portuguese words were said by the English voice.
- **Version 12:** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 13:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone.
- **Version 14:** 💓 a phone that opened a game and closed its page (or locked the phone) no longer keeps the game waiting: while the game waits for players, the page says "here" every 5 s, and a waiting player not heard from for 30 s is taken out as if they had pressed Leave (before, the game waited until the wait for a friend was over, up to 5 minutes).
- **Version 15:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 16:** 📱🧍 more ways to pull, picked on each phone (👆 Tap stays the default): **shake the phone** (how hard and how fast, capped at 8 pulls a second and under the same limits as taps), or, with a **body sensor** (new settings, as in Catch the presents), **move in front of the lights**: the left half of the play area pulls for team 1, the right half for team 2, each person's movement counts, capped.
- **Version 17:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); a waiting player whose page is closed is taken out when the player says the page is gone (the phones no longer say "here" every 5 s); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 18:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
