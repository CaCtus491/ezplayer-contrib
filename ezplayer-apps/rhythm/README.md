# Rhythm on the lights

*Made by Gregório Ribeiro (coristina).*

A rhythm game on a matrix of the show. Notes fall down 4 coloured lanes (red, green, gold and blue at Christmas; a theme pack has its own) to the beat of a
song, and visitors tap the matching pad on their phone when a note reaches the line near the bottom. Up to 4 phones
play the same song at once. The app makes its own music (drums, a bass and a tune that plays exactly on the notes), so
no files are needed.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). Open the instance's settings page (the gear on the Apps tile) on the home network, pick the
matrix and Save. Settings are re-read between games.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## Play

Type a name, pick **🎵 Alone** or **👥 With friends** and tap **New song**. With friends, the others open the page and
tap **Join the game** while the lobby is open (15 s by default); anyone in the game can tap **Start now**, and the song
starts by itself when the lobby is full or its time is up.

The music starts with two bars of drums (no notes), then the notes fall. Tap a lane's pad (or D F J K on a keyboard)
when its note reaches the line:
- **Perfect** (within 70 ms): 3 points;
- **Good** (within 140 ms): 1 point;
- a **run** of notes hit in a row adds a bonus to each hit: +1 from 8 in a row, +2 from 16, up to +4. A missed note
  starts the run again.

The phone shows the falling notes, the pads, every player's score live, and at the end how many perfect and good hits
you had and your best run. The matrix shows the same notes, the line pulsing on the beat, and a flash on a lane when any
player hits it. The highest score wins; alone, the song ends with your score (and 🏆 when it is the best of the day).
The 5 best scores of the day are shown on the phones and kept across restarts.

## How it works

The taps are judged **on the phone**: the delay through the network (and the cloud) would ruin the timing. When the
song starts, the status carries the chart (`notes`: `[ms after the start, lane]`) and the start time `t0` on the player
computer's clock; the phone keeps its clock in step with the player's (from the time on each status, keeping the least
delayed of the last 20 s), draws the notes and judges each tap against the nearest note in that lane. It sends what it
hit every 300 ms: `{ type: 'hits', h: [[note, deltaMs, lane], ...] }` (at most 32 in a batch).

The app checks every hit before counting it: the note exists, the lane matches, it was not counted before for that
phone, it is at most 140 ms off, and it arrives no sooner than 1 s before the note's time and no later than 3 s after.
A forged, repeated or late hit is simply not counted.

The chart is made from the beat with a seed (a new one each game): notes on beats and half-beats, more of them on the
kick and snare, never the same lane twice too quickly. A note's lane is also its pitch (lane 1 the lowest note of the
bar's chord, lane 4 the highest), so the tune walks across the lanes.

The start time follows the sound: the app gives the song to EZPlayer (or this computer) and starts
the chart when it says the sound will be heard. If the sound has not started within 8 s, or cannot play, the song goes
on with the lights only.

- `song.mjs`: the chart and the music (seeded; the same seed gives the same song);
- `game.mjs`: the rules, the checks, the scores and the drawing; `theme.mjs`: the season (lane colours, title, greeting);
- `player.mjs`, `lights.mjs`, `ending.mjs`, `audio.mjs`, `inputs.mjs`: the parts shared by every ShowPlay game.

## Configure

- **Matrix**: any model at least 8 x 8 pixels (each lane is a quarter of its width; a tall matrix gives the notes
  more room to fall).
- **The song**: the speed of the beat (slow 90, medium 110, fast 130 beats a minute), the difficulty (easy: notes on
  the beat only and falling slowly; hard: many notes, half-beats, two lanes at once now and then), the length (30 to
  120 s, 60 by default), players on the same song (1 to 4), seconds friends have to join (15), seconds of result (6).
- **🔊 The music**:
  - **Made by the app** (default), **my own WAV file**, or **no sound** (the line pulses on the beat: a click track on
    the lights only);
  - volume, and **where it plays**: the show's speakers through EZPlayer (at once, or mixed with the show's music),
    or this computer's speaker (another computer can play EZPlayer's audio as a listener of that bus);
  - **sound delay** (ms): if the notes reach the line before the beat is heard, make it bigger (it moves the chart
    later; a negative number moves it earlier);
  - **my own WAV**: a plain 8- or 16-bit WAV on the player computer, **its speed** (beats a minute) and **where its first
    beat is** (ms). The notes follow that beat, so the speed must be right. The song lasts as long as the setting, or the
    file if shorter (at least 10 s). A file that cannot be read: the app's own music is played instead.
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## When someone wins or loses

The shared section **🎉 When someone wins or loses** (all off by default): a sound, the words said out loud and/or
written across the lights, and the show inputs for the Show effects app (bubbles, fog, snow…); see the pong README for each part. **In this game:** a win
is the top player of a song with friends, or a new best of the day alone (the "record" words); a song played alone
with no record is a "loss" (the words "Song over: {score} points."). The words can use `{winner}`, `{colour}`,
`{score}` and `{greeting}` (the season's greeting: "Merry Christmas!" here, the pack's own in a theme pack). A song
nobody scored in, or that everyone left, does nothing.

## Events

The page sends `new` (`mode`: `solo` or `group`, `name`), `join` (`name`), `start` (start the lobby now), `hits`
(`h`: `[[note, deltaMs, lane], ...]`, every 300 ms while there is something to send) and `quit`. The manifest asks for
1500 events a minute and 8 a second per phone (4 phones send about 3 a second each).

## Good to know

- The music is made when the song starts (well under a second for 2 minutes) and played as one sound; a song that
  ends early (everyone left) is not cut off on the speakers.
- On this computer's speaker (no EZPlayer audio), the start of the sound is a guess: set the sound delay if needed.

## Changes

- **Version 2:** 📊 statistics: each game played (its players, the winner and the scores) is reported to the host panel, which keeps them night by night.

- **Version 1:** first version.
- **Version 3:** a custom model drawn as a grid (a garage door, a panel) can now be picked as the matrix: it counts when its pixels fill at least half of its render buffer, and its frames go through that buffer so the picture follows the layout (the idea of PR #41).
- **Version 4:** 🔍 from a deep test of every app: a player who left the song is not announced as the winner; a hand-edited setting with a built-in name (toString, constructor) is ignored instead of breaking the game; the word filter catches a symbol inside a word (f.ck, sh-t), v for u and words cut in 3 to 5 pieces, and no longer blocks normal words that contain a blocked one (the name Dick, Scunthorpe, shitake, pussycat).
- **Version 5:** a game or use while the host panel is stopped is no longer lost: the app keeps up to 50 reports and sends them as soon as a host panel runs (as long as this app keeps running).
- **Version 6:** simpler settings: the settings page shows the few that matter first (the rest under ⚙️ More settings), the "🎉 When someone wins or loses" block folds away and shows each detail only when it applies, and the settings that only narrowed what visitors already choose on the phone are gone (the phone offers everything; a value saved before is ignored); the frames per second are the app's own.
- **Version 7:** 🔍 from a deep test of every app: when the leader leaves, a player with 0 points no longer wins ("Nobody hit a note"). A player name that is not text is ignored instead of stalling the game. The ending's number settings take only real numbers (true, false or a list give the default). The word filter reads look-alike letters (fullwidth, Cyrillic, Greek) as Latin and blocks a few more misspellings. The settings page shows a saved value of the wrong type as the default, and saving keeps a 0 where the minimum is below 0.
- **Version 8:** the end of a game no longer covers the show: everyone leaving gives the lights back to the show at once, and a song nobody scored in shows its shower for 3 s and fades out (before, both stayed for the party seconds); a real end's party fades out in its last second. The phones still show the result.
- **Version 9:** the words said out loud (When someone wins or loses) use the newer Windows voices too: the voice of the language set (for example Microsoft Helia for Portuguese, "pt", or any voice added in Windows Settings, Time & language, Speech); before, only the older desktop voices were found, so Portuguese words were said by the English voice.
- **Version 10:** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 11:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone.
- **Version 12:** 💓 a phone that opened a game and closed its page (or locked the phone) no longer keeps the game waiting: while the game waits for players, the page says "here" every 5 s, and a waiting player not heard from for 30 s is taken out as if they had pressed Leave (before, the game waited until the wait for a friend was over, up to 5 minutes).
- **Version 13:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 14:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); a waiting player whose page is closed is taken out when the player says the page is gone (the phones no longer say "here" every 5 s); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 15:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
