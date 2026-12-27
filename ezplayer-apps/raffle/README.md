# Raffle

*Made by Gregório Ribeiro (coristina).*

A prize draw on a matrix of the show. The names (or ticket numbers) spin fast across the matrix like a slot machine,
slow down over a few seconds and stop on the winner, who is shown big with sparkles. Visitors can join the draw from
their phone with their name, watch the spin live on the phone and see "You won!" on their own phone. Only the host
starts a draw.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). Open the instance's settings page (the gear on the Apps tile) on the home network, pick the
matrix and the entries, then Save. Settings are saved to the instance's private `settings` document and re-read
between draws.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## What visitors do

The phone page shows the title (for example "Christmas raffle"), the greeting and how many are in the draw. When
visitors can join, they type their name and tap **Join the draw**; tapping it again with another name changes the
name (still one entry per phone), and **Leave the draw** takes them out. During a draw the phone spins with the lights
and stops on the same name; the winners of the last draw stay on the phones in big letters, and the winner's own
phone shows **🎉 You won!** (and vibrates). The winners so far are listed below. Visitors can never start a draw.

## Settings

- **🎲 The draw**: the host's panel: **🎲 Draw now**, **🔁 Start again** (clears the winners: everyone is back in the
  draw) and **🧹 Empty the visitors' list**, with how many are in the draw and the winners so far (the latest 30).
  **Winners in each draw** (1 to 10, shown one after another), **suspense** (seconds the names spin, 6), **seconds
  each winner is shown** (8), and **a winner is out of the later draws** (on).
- **🎟️ Who is in the draw**: **my list of names** (typed on the settings page, one a line, up to 1000; a name twice
  counts once, whatever its accents or capitals), **ticket numbers** from A to B (up to 10000), **visitors who join
  from their phone**, or **my list and visitors**. With both, a visitor who joins with a name of the list takes that
  place: it counts once, and their phone shows "You won!". **Visitors can join now** (untick and Save to close the
  entries; those already in stay in), the most visitors who can join (300), and extra blocked words for the word filter
  (the visitors' names go through the built-in Portuguese and English filter, like the guestbook).
- **🌈 The look**: the title on the phones (empty: the theme's), sparkles round the winner, and the theme's colours or
  your own (one colour for the spinning names, one for the winner).
- **🎉 When a winner is drawn**: the shared ending of the ShowPlay games, for each winner: a sound (a built-in
  fanfare or your WAV file), the words said out loud and/or written across the lights (`{winner} wins!` by default;
  `{score}` is "2/3" for the second of three winners), and the show inputs `win` and `end` for each winner: map them to the Show effects app on the Apps card for a machine
  (confetti, bubbles, fog, lights…); its rest between two runs decides whether it runs again for the next winner.
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## Ways to draw

- **🎲 Draw now** on the settings page. The page writes the private document `draw` (`{ what, n }`, a new `n` for each
  press) and the app reads it twice a second. A press from before the app started is never done again (the first
  read is only remembered).
- **A show button**: the app takes the show input `draw` (`"inputs"` in `ezapp.json`). Map a button to it on the Apps
  tile. A phone cannot send it: only events whose source is a show input count.

A press while a draw is on does nothing. When everyone has won (with "a winner is out" on), a draw says so: press
**Start again**.

## On the lights

The matrix is only taken during a draw (an exclusive overlay lease); between draws it goes back to the show. Lights
chase round the edge as fast as the names; on a wide matrix one name fills the height, on a tall one the names stack
like a reel. A name too long for the matrix is cut during the spin and scrolls when it wins. With several winners, a
dot each along the bottom shows which one is being drawn.

## Fair

Every entry still in the draw has the same chance (Node's `crypto.randomInt`, a partial Fisher-Yates shuffle), and
nobody is drawn twice in one draw. The winners are known when the draw starts; each one is only recorded, and only
sent to the phones, when the lights stop on it (the phones get the spinning names a moment ahead, never the winner
early). If the draw is cut short (the matrix busy, an error), the winners already shown stay and the rest are not
drawn.

## Kept across restarts

The visitors who joined, the winners (the latest 200) and the number of draws are kept in the instance's private
`state` document, so a restart of the app or the player keeps the entries and keeps the winners out of later draws.

## How it is built

Plain Node, no dependencies. `game.mjs` is the draw (entries, the fair pick, the spin and the drawing); `player.mjs`
is the shared ShowPlay runtime with two small additions: the live-document hook (the settings page's buttons) and
show inputs (`game.onInput`, only for events whose source is `input:…`). `theme.mjs` holds what changes with a theme
pack (title, greeting, colours, sparkle colours).

The pages are built from `_src`, then
`node ezplayer-apps/raffle/_src/host.mjs ezplayer-apps/raffle` adds the host's panel (the shared settings page has no
field for buttons). Run `_src/host.mjs` again on each pack folder after its pages are built.

## Events

The page sends `join` (`name`) and `leave`. The status carries `count`, `left`, `ins` (the phones that joined),
`spin` (`t0`, `dur`, `N` and the names so far), `shown` (the winner on the lights), `last` (the last draw's winners),
`past`, `colors`, `title` and `greeting`.

## Changes

- **Version 2:** 📊 statistics: each use by a visitor is reported to the host panel, which keeps them night by night (the most used apps of the night).

- **Version 1:** first version.
- **Version 3:** a custom model drawn as a grid (a garage door, a panel) can now be picked as the matrix: it counts when its pixels fill at least half of its render buffer, and its frames go through that buffer so the picture follows the layout (the idea of PR #41).
- **Version 4:** 🔍 from a deep test of every app: the word filter catches a symbol inside a word (f.ck, sh-t), v for u and words cut in 3 to 5 pieces, and no longer blocks normal words that contain a blocked one (the name Dick, Scunthorpe, shitake, pussycat).
- **Version 5:** a game or use while the host panel is stopped is no longer lost: the app keeps up to 50 reports and sends them as soon as a host panel runs (as long as this app keeps running).
- **Version 6:** simpler settings: the settings page shows the few that matter first (the rest under ⚙️ More settings), the "🎉 When someone wins or loses" block folds away and shows each detail only when it applies, and the settings that only narrowed what visitors already choose on the phone are gone (the phone offers everything; a value saved before is ignored); the frames per second are the app's own.
- **Version 7:** 🔍 from a deep test of every app: the "Draw now" panel is shown first again (it was folded under More settings). A player name that is not text is ignored instead of stalling the game. The ending's number settings take only real numbers (true, false or a list give the default). The word filter reads look-alike letters (fullwidth, Cyrillic, Greek) as Latin and blocks a few more misspellings. The settings page shows a saved value of the wrong type as the default, and saving keeps a 0 where the minimum is below 0.
- **Version 8:** the words said out loud (When someone wins or loses) use the newer Windows voices too: the voice of the language set (for example Microsoft Helia for Portuguese, "pt", or any voice added in Windows Settings, Time & language, Speech); before, only the older desktop voices were found, so Portuguese words were said by the English voice.
- **Version 9:** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 10:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone.
- **Version 11:** The shared player and phone page are ready for the "here" heartbeat of the games that wait for players (nothing changes in how this app works).
- **Version 12:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 13:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the app now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 14:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
