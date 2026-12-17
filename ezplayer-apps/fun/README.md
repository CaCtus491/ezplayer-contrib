# Fun

*Made by Gregório Ribeiro (coristina).*

Eight extras for visitors on one page, each switched on in the settings; the phones see only the ones that are on.

| Extra | What it does |
|---|---|
| 📸 Photo frame | a 3-2-1 countdown, a flash, then a frame around the visitor (snowflakes, hearts, stars, Santa, rainbow) |
| 🎰 Wheel of fortune | the wheel spins on the matrix and lands on a prize: an effect, a message, a colour, or "spin again" |
| 🐾 Pick an animal | a penguin, reindeer, snowman, polar bear or robin walks across a snowy night and hops |
| 🖍️ Paint by numbers | six drawings (tree, star, snowman, present, bauble, bell) coloured on the phone; on the matrix the areas fill in turn |
| 🔔 Ring the bell | a bell on the player computer's speaker and a gold flash |
| 🌨️ Snow on request | a snowflake button: the snow (or bubble, or fog) machine of the Show effects app runs for a few seconds, in the mode and colour the visitor picks |
| 🔦 Treasure hunt | clues on the phones, word or number answers; a burst on the matrix for each, fireworks at the end |
| 🎶 Guess the song | a round for up to 8 phones: a few seconds of a song, four titles, points for speed |

Photo, wheel, animal, paint, the bell flash and the hunt's celebrations take turns on the matrix; between them it goes
back to the show.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). The player creates an instance and gives it a token. Open the instance's settings page (the
gear on the Apps tile) on the home network so the models can be listed, pick the model and Save. Settings are saved
to the instance's private `settings` document and re-read every few seconds.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## How it is built

A port of the feature in ShowPlay to the EZPlayer app runtime. Plain Node (22+), no dependencies.
- `game.mjs`: the rules and the drawing, with nothing about the player's API, so it can move to another way of talking
  to phones by changing only the other files;
- `lights.mjs`: the font, the colours and the effects shared by the ShowPlay apps that draw on a matrix;
- `player.mjs`: the part that talks to the player, the same in every ShowPlay app (settings, the matrix, the phones'
  events, the overlay lease while something is on the lights, released between, and the app's status);
- `inputs.mjs`: posts the show inputs (`snow`, and `win` / `end` from the ending) to the player, with the app token;
- `main.mjs`: starts the two together; `page/` is the phones' page and `config/` the settings page.

The status carries `notices`: why a phone's last request was refused, keyed by its client id, so only that phone
shows it.

Sound: `audio.mjs` plays the bell and the songs through EZPlayer's audio injection (a lease on a bus), so they come
out of the show's speakers: the immediate bus by default, or the main bus (mixed with the show's music, heard by
listeners too). When the player has no audio API, it plays them on the computer itself (PowerShell's
`Media.SoundPlayer` on Windows, `afplay` on macOS, `aplay`, `paplay` or `pw-play` on Linux).

## Configure

Each extra has an **On** box, and most have **each phone waits** (seconds).
- **Sound of the bell and the songs**: EZPlayer's show speakers at once, mixed with the show's music, or this
  computer's own speaker.
- **Matrix**: any model at least 8 x 8 pixels.
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).
- **Photo frame**: the frames offered, seconds the frame stays.
- **Wheel**: the slices, one a line (2 to 12): `fx: snowfall`, `text: Merry Christmas!`, `colour: ff2a2a` or
  `again`; seconds the prize shows.
- **Animals**: the animals offered, seconds to cross the matrix.
- **Paint by numbers**: seconds the picture stays.
- **Bell**: volume, the gold flash on or off.
- **Snow**: what the phones pick before the snowflake (names, one a line; empty: just the snowflake), whether they can
  pick a colour, the rainbow, the strobe, or only the lights, how long a phone waits, and falling snow on the matrix.
  See [Snow on request](#snow-on-request).
- **Treasure hunt**: the clues, one a line, `question | answer` (an answer of digits only is a number; words are
  checked without capitals, spaces or punctuation), in order or any order. The phone keeps its progress; changing the
  clues starts everyone again.
- **Guess the song**: the folder of songs on the player computer (WAV files, at least 4 of 4 s or more; the file name is
  the title, `_` read as a space), seconds of each song, songs a round, seconds to answer, volume.

## Snow on request

The machine itself is the **Show effects** app's (install it too): how it is reached (a web address, or DMX through
EZPlayer, DDP, Art-Net or E1.31), its modes and lights, the seconds it runs, its rest, the most runs a night and its
hours, with a Test button. Its README explains each way of reaching a machine, with wiring and safety.

Fun only offers the snowflake. A tap posts the show input **`snow`** with what the visitor picked:
`{ mode, modeName, colour, rainbow, strobe, light }` (the mode's place and name in fun's list, a colour key such as
`red`, the rainbow, the strobe switch, and "only the lights"). On the Apps card, in Show effects' settings, map the
input **snow** to `<this instance>/snow` (tap the snowflake once so the player has heard it). Show effects' rule 2
(`snow` → Machine 1) is on at first.

**What the phone is told:** fun knows only whether something took the request (the player says how many apps got the
input), not whether the machine ran: Show effects may be resting it, out of its hours or done for the night, and keeps
those limits for every app that uses the machine. So a phone reads "Sent! If the machine is free, it snows now", or,
when nothing is mapped to `snow`, "The snow machine is not listening right now". The matrix shows falling snow when
the request was taken.

## Events

The page sends `photo` (`frame`), `wheel`, `animal` (`animal`), `paint` (`w`, `h`, `px`: colour 0 to 8 a pixel,
`r`: the area of each pixel), `bell`, `snow` (`mode`, `colour`, `strobe`, `light`), `hunt` (`i`, `a`), `song` (`a`: `new` / `join` / `ans`, `id`, `n`,
`c`, `name`).

## Left out of the original

- The photo frame and the paint pick one matrix (ShowPlay let the visitor pick a side of the cube).
- The hunt has no "pick a prop" clues (props are a separate app here).
- Songs must be WAV (ShowPlay read the same).

## When someone wins or loses

A section of the settings, **🎉 When someone wins or loses**, all off by default. Tick **When the treasure is found, and for the winner of guess the song**, then the parts you want:

- **🔊 Sound:** built in (a short fanfare for a win, made by the app, no files
  needed) or your own WAV files (on the player computer). Volume, and where it plays:
  the show's speakers through EZPlayer (at once, or mixed with the show's music) or the computer's own speaker.
  Another computer can play the sound too, as an EZPlayer listener of that audio bus.
- **🗣️ Say the words out loud:** after the sound, the computer's own voice says the words (Windows and macOS have
  voices; on Linux or a Raspberry Pi install `espeak-ng`). **Voice language** picks a voice of that language when the
  computer has one (`en` by default; `pt` for Portuguese, for example Windows' "Helia" voice). No voice: only the sound.
- **🔤 Write the words across the lights:** the words scroll once over the end of the game, on a darker picture.
- **The words** can use `{winner}` (the player's name, or "The computer"), `{colour}` (the winner's colour as a word:
  Red, Blue…) and `{score}`. Write them in any language.
- **🫧 Machines** (bubbles, fog, snow, their lights…) are the **Show effects** app's. Whatever is ticked here, fun
  posts the show inputs `win` and `end` (with the winner and the score); on the Apps card, map them to Show effects'
  inputs.

Every part works on its own: only the sound, only the words, or everything.

**In this app:** a win is finding the treasure (the last clue of the hunt) and the winner of guess the song. There is no loss.

## Changes

- **Version 10:** 📊 statistics: each use by a visitor is reported to the host panel, which keeps them night by night (the most used apps of the night).

- **Version 9:** bug fixes: no request to EZPlayer can freeze the game any more (each has a time limit, and the lease is opened again when frames are refused), and an error in one frame starts the game again instead of stopping the app; the machine is switched off again if the first try fails, and always when the app stops; a banner cut short does not show over the next game; a Raspberry Pi that does not answer holds the sounds for at most 30 s; the word filter no longer blocks normal sentences ("as", "às", "kkkkk", "Nigeria"…) and catches "f*ck", "sh|t", "fu ck"; "Only the lights" no longer switches the machine itself on; guess the song: names go through the word filter; the songs folder is only read again when a file changes; treasure hunt: clues in order, and "busy" when the lights are full; the per-phone waiting list no longer grows for ever. The overlay leases stay exclusive (PR #21).

- **Version 8:** the overlay leases are **exclusive** again, with the app token, as PR #21 made them (a later upload had undone it: "Could not light …: overlay: mode must be 'exclusive' or 'layer'"). A model another app is using is refused with that app's name. The machine's lease (DMX through EZPlayer) too.

- **Version 7:** ready for the theme packs (New Year, wedding, baptism, Easter, Halloween, Thanksgiving; later also Carnival, Valentine's Day, birthday, Children's Day and 4th of July, with a "Stars and stripes" photo frame): a `theme.mjs` next to the app (empty here, so this Christmas app looks and plays exactly as before) and the small pictures of `sprites.mjs`.

- **Version 6:** 🔈 sounds can also play on **a Raspberry Pi on the network** running the ShowPlay speaker (see `pi-speaker/`): pick it in "Where it plays" and put in the Pi's IP address (and its key, if you set one). If the Pi does not answer, the sound plays on this computer.

- **Version 5:** 🎉 when someone wins or loses: a sound (built in or your own WAV), the words said out loud and/or written across the lights, and a machine (bubbles, fog, lights…) for a few seconds; all off by default.

- **Version 4:** machines with several functions (DMX): modes the phones pick (bubbles, fog, everything…), the
  machine's lights (a colour, the rainbow, the strobe with a limit, only the lights), a colour between runs, any
  number of channels; examples for 1-, 2- and 12-channel machines.
- **Version 3:** snow on request by DMX as well as by web address: through EZPlayer (a model in the layout), by DDP
  (WLED with DMX output, FPP), by Art-Net or by E1.31; the full guide above (smart plugs, relays, radio remotes,
  pulse mode, fog machines, safety).
- **Version 2:** the longer word filter (Portuguese and English) for the texts in the settings.
- **Version 11:** a custom model drawn as a grid (a garage door, a panel) can now be picked as the matrix: it counts when its pixels fill at least half of its render buffer, and its frames go through that buffer so the picture follows the layout (the idea of PR #41).
- **Version 12:** 🔍 from a deep test of every app: treasure hunt: a solved clue cannot be answered again (the last one fired the win again and again), and changing a clue's word resets the phones' progress; an unknown frame or animal gets an answer; the word filter catches a symbol inside a word (f.ck, sh-t), v for u and words cut in 3 to 5 pieces, and no longer blocks normal words that contain a blocked one (the name Dick, Scunthorpe, shitake, pussycat).
- **Version 13:** a game or use while the host panel is stopped is no longer lost: the app keeps up to 50 reports and sends them as soon as a host panel runs (as long as this app keeps running).
- **Version 14:** simpler settings: the settings page shows the few that matter first (the rest under ⚙️ More settings), the "🎉 When someone wins or loses" block folds away and shows each detail only when it applies, and the settings that only narrowed what visitors already choose on the phone are gone (the phone offers everything; a value saved before is ignored); the frames per second are the app's own.
- **Version 15:** 🔍 from a deep test of every app: the bell counts in the 12-item queue; a treasure-hunt answer with no Latin letters (🎄, Νοέμβριος) can be solved. A player name that is not text is ignored instead of stalling the game. The ending's number settings take only real numbers (true, false or a list give the default). The word filter reads look-alike letters (fullwidth, Cyrillic, Greek) as Latin and blocks a few more misspellings. The settings page shows a saved value of the wrong type as the default, and saving keeps a 0 where the minimum is below 0.
- **Version 16:** the words said out loud (When someone wins or loses) use the newer Windows voices too: the voice of the language set (for example Microsoft Helia for Portuguese, "pt", or any voice added in Windows Settings, Time & language, Speech); before, only the older desktop voices were found, so Portuguese words were said by the English voice.
- **Version 17:** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 18:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone.
- **Version 19:** The shared player and phone page are ready for the "here" heartbeat of the games that wait for players (nothing changes in how this app works).
- **Version 20:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 21:** 📸 the photo frame is drawn like Photo in pixels' frames: on a big matrix real shapes (snowflakes, hearts, stars, holly in Santa's corners, the theme packs' leaves, flowers, pumpkins, sparkles, confetti), on a middle one little motifs, instead of a pattern of single squares that looked like noise.
- **Version 22:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the app now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🌨️ Snow on request uses Show effects' machine: the snowflake posts the show input `snow` with the mode and colour the visitor picked, and the machine itself (web address or DMX, modes, lights, rest, hours) is set in Show effects. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 23:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
