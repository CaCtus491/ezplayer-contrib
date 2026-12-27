# Beat Catcher

*Made by Gregório Ribeiro (coristina).*

A rhythm game on the music the show is **already playing**. EZPlayer listens to the show's audio; every beat, and every
jump in a band of the sound, makes a note in the lane of that sound (the bass on the left, the treble on the right).
The note falls down a matrix of the show and reaches the line near the bottom a few beats later, in time with the
song, and visitors tap the matching pad on their phone (or shake the phone) when it gets there. Up to 4 phones play the
same song at once. The app makes no sound of its own: the song is whatever the show plays, so every game is
different. (The **Rhythm on the lights** app is the other way round: it makes its own music.)

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). Open the instance's settings page (the gear on the Apps tile) on the home network, pick the
matrix and Save. Settings are re-read between games.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models. Those players have **no live audio analysis**, so there the notes follow a **steady beat** at the speed set in the settings (the phones say so: "This player has no live audio analysis…"), not the show's music; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## Play

Type a name, pick **🎵 Alone** or **👥 With friends** and tap **New song**. With friends, the others open the page and
tap **Join the game** while the lobby is open (15 s by default); anyone in the game can tap **Start now**, and the song
starts by itself when the lobby is full or its time is up.

When no music is playing, the phones say **"Waiting for the show's music…"** and the matrix shows a gentle look (slow
waves of the lane colours, a little brighter with any sound there is). The game starts counting with the first sound.
Tap a lane's pad (or D F J K on a keyboard; with 3 lanes F, space and J) when its note reaches the line:
- **Perfect** (within 70 ms): 3 points;
- **Good** (within 140 ms): 1 point;
- a **run** of notes hit in a row adds a bonus to each hit: +1 from 8 in a row, +2 from 16, up to +4. A missed note
  starts the run again.

The phone shows the falling notes, the pads, every player's score live, and at the end a **results** table: each
player's points, perfect, good and missed notes and best run. The matrix shows the same notes, its background breathing
softly with the bass, the line flashing on each beat, and a flash on a lane when any player hits it. The highest score
wins; alone, the song ends with your score (and 🏆 when it is the best of the day). The 5 best scores of the day are
shown on the phones and kept across restarts.

### 📱 Shake on the beat

Before **New song** (or **Join**), a phone can pick **Play with: 👆 Pads** or **📱 Shake** (shown only when the owner
allows it, the phone has a motion sensor and the page is opened in **https**; on an iPhone the visitor allows it once).
With Shake, a sharp shake of the phone catches the note reaching the line in **any** lane (the nearest one), so a
child or someone dancing can play without looking at the pads; the pads still work. A shake is felt a moment after the
wrist moves: the phone allows 50 ms for it. The choice is kept on the phone and can be changed during the song.

The 🧍 **body sensor** (the radar some other games use) is not offered: it is read 20 times a second over the network,
too slow and uneven for a game judged to 70 ms.

## Configure

- **Matrix**: any model at least 8 x 8 pixels (each lane is a quarter of its width, a third with 3 lanes; a tall matrix
  gives the notes more room to fall).
- **Where the notes come from**: **the show's music** (default; EZPlayer 0.7.0-dev.6 or newer), or **a steady beat** at
  the speed below (no music needed). If the player does not answer the audio analysis within 8 s, the song goes on to
  the steady beat and the phones say so.
- **How long a game lasts**: **the song playing** (default: until the show's sequence changes or the music stops for
  5 s; at least 30 s, so a song that is nearly over carries on into the next one, and at most 6 minutes), or 30 s to
  3 minutes. The time counts from the first sound. With a steady beat, "the song playing" is 60 s. No music within 2
  minutes of the start: the game ends ("The show's music did not start").
- **Difficulty**: easy (up to 2 notes a second, falling slowly), normal (up to 3), hard (up to 5, two lanes at once
  now and then).
- **Lanes**: 4 (bass, low, high, treble) or 3 (bass, middle, treble).
- **Speed of the steady beat** (110 beats a minute) and the **sound delay** (ms): if the notes reach the line before
  the beat is heard (speakers far from the lights, an FM transmitter), make it bigger.
- Players on the same song (1 to 4), seconds friends have to join (15), seconds of result (8).
- **📱 Phones can play by shaking on the beat** (on).
- **Colours** of the 4 lanes (red, green, gold and blue at Christmas).
- **📽️ How the matrix is seen** (Auto, LED lights, a projector or a screen).
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## How it is built

Plain Node (22+), no dependencies, the same parts as every ShowPlay game app:
- `ear.mjs`: listens to EZPlayer's audio analysis (`ws://<player>/api/ezp/audio/analysis`: a frame every ~43 ms with the
  level, the peak, 8 bands from low to high and an onset flag, stamped with the time it will be heard, and sent a little
  before). The app library's `audio()` hands out only the frame playing now and drops the ones between two calls (onsets
  with them), so the app keeps every frame itself. It also asks `GET /api/fppd/status` every 2 s which sequence plays,
  for "the song playing". It listens only while a game is on.
- `notes.mjs`: the notes. The 8 bands are grouped into the lanes; a lane gets a note when its energy jumps (an onset is
  the bass), at most as often as the difficulty allows, never the same lane again too soon, and a lane that had most of
  the last notes gives the next one to the loudest other lane. The tempo is followed from the onsets (the period whose
  multiples fit the gaps between them best), so a note arrives a **whole number of beats** after the sound that made it
  (about 1.3 to 2 s, by difficulty), snapped to the half-beat grid: it lands on a later beat of the song. Without a
  tempo it falls for the difficulty's time. The steady beat makes the same kind of frames (a kick on 1 and 3, a snare
  on 2 and 4, hats between), so it plays through the same code.
- `game.mjs`: the rules, the checks, the scores and the drawing; `theme.mjs`: the season (the lane colours' defaults,
  title, greeting).
- `player.mjs`, `ending.mjs`, `audio.mjs`, `inputs.mjs`, `lights.mjs`, `stats.mjs`, `screen.mjs`: the parts shared by
  every ShowPlay game; `main.mjs` starts them and gives the game its ear (none in compatibility mode).

The taps are judged **on the phone**: the delay through the network (and the cloud) would ruin the timing. The status
carries the notes near now (`notes`: `[id, ms after t0, lane, fall ms]`) and the start `t0` on the player computer's
clock; the phone keeps its clock in step with the player's (from the time on each status, keeping the least delayed of
the last 20 s), draws the notes and judges each tap against the nearest note in that lane (a shake: in any lane). It
sends what it hit every 300 ms. The app checks every hit before counting it: the note exists, the lane matches (or the
player plays with Shake), it was not counted before for that phone, it is at most 140 ms off, and it arrives no sooner
than 1 s before the note's time and no later than 3 s after. A forged, repeated or late hit is simply not counted.

## Events

The page sends `new` (`mode`: `solo` or `group`, `name`, `control`: `pads` or `shake`), `join` (`name`, `control`),
`start` (start the lobby now), `control` (`control`: change pads / shake), `hits` (`h`: `[[note, deltaMs, lane], ...]`,
lane -1 for a shake; every 300 ms while there is something to send) and `quit`. The manifest asks for 1500 events a
minute and 8 a second per phone. The status also carries `music` (`waiting`, `on`, `paused` or `beat`), `source`
(`show` or `beat`), `compat`, `bass` (for the phone's lanes to breathe), `miss` and `notesSoFar`.

## When someone wins or loses

The shared section **🎉 When someone wins or loses** (all off by default): a sound, the words said out loud and/or
written across the lights, and the show inputs for the Show effects app (bubbles, fog, snow…); see the pong README for
each part. **In this game:** a win is the top player of a song with friends, or a new best of the day alone (the
"record" words); a song played alone with no record is a "loss" (the words "Song over: {score} points."). The words can
use `{winner}`, `{colour}`, `{score}` and `{greeting}`. A song nobody scored in, or that everyone left, does nothing.

## Theme packs

`theme.mjs` (empty here: Christmas) can give the lane colours' defaults (`colors`: `colorLane1` to `colorLane4`), the
`title` and the `greeting`. The rules, the settings and the ways to play stay the same.

## Changes

- **Version 1:** first version: notes from the show's own music (EZPlayer's live audio analysis), lanes from the bands,
  arrivals on the song's beat, 3 or 4 lanes, three difficulties, a game as long as the song playing or a set time,
  "Waiting for the show's music…" with a gentle look on the lights, the background breathing with the bass, up to 4
  phones, 📱 shake on the beat, the results table, the best of the day, the 🎉 ending, and a steady beat on players
  without audio analysis (compatibility mode) or by choice.
- **Version 2:** if the player's audio analysis goes quiet (EZPlayer 0.7.0-dev.6 can do so when its playback restarts
  during a game), the app connects again by itself, so the notes come back after a few seconds.
