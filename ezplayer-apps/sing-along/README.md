# 🎤 Sing-Along Lyrics

*Made by Gregório Ribeiro (coristina).*

While the show plays a song, the visitors' phones show its **lyrics in time**, karaoke style: the line being sung
big, the word being sung lighting up as it is sung, the next line dimmer below. When the host wants, a **matrix of
the show** shows the word or the line being sung too, with a gentle glow between songs. No login, no name: visitors
open the page and sing along.

The lyrics come **by themselves** from the lyric timing track of each song's xLights sequence (the `.xsq` in the show
folder), or from lyrics the host pastes in the settings (LRC with times, or plain text).

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one holding `ezapp.json`). Open the instance's settings page on the home
network and Save; pick a matrix only if the words should be on the lights too. When your sequences have lyric
tracks there is nothing else to set up.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second and the settings page shows a plain list of the models; everything else works (what the show plays comes from EZPlayer's FPP-compatible status, there since 0.6.5, and those players give the app the show folder too). Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## On the phone

- **Waiting for the next song…** with a few bobbing notes between songs.
- During a song: **Now playing** and the song's name, then the lyrics: the line before (faint), the line being sung
  (big; the words already sung in gold, the word being sung filling with gold from left to right), the next two
  lines (dimmer). A few seconds before a line starts it shows, not lit yet; in long music parts the phone shows
  ♪ ♪ ♪ and the next line.
- Plain lyrics (no times) are shown whole, to read along, without the highlight.
- A song without lyrics: "No lyrics for this song: enjoy the show!".
- **🔠 Text size** (S, M, L, XL), kept on the phone.
- "🎤 5 phones singing along" when more than one phone follows the song.

The phones get the lyrics **once per song** (the instance's public `lyrics` document) and then only small updates of
where the song is, about once a second; the words move on smoothly on the phone in between. A phone that cannot
read the document (for example through a relay that does not pass it) asks, and the lyrics come in the status for a
few seconds. Many phones at once cost the player little.

## On the lights

Optional: pick a matrix and what it shows while a song with lyrics plays:

- **The word being sung**, as big as it fits (a word too long even in small letters slides by as it is sung);
- **The line being sung**, wrapped on as many rows as fit, at the biggest size that holds it, the sung part filling
  with colour like a karaoke screen (a line too long for one matrix follows the word being sung);
- **Nothing**: the lyrics are only on the phones.

The matrix is taken (an exclusive overlay lease, as in every ShowPlay app) only while there are words to sing; during
the intro, long music parts (more than a few seconds) and songs without lyrics or with plain lyrics, the show plays on
it as usual. Between songs, when nothing plays, a **gentle glow** (a soft moving light in the glow's colour with a few
slow twinkles) with "Sing along!" scrolling by now and then, so the matrix is never dark while waiting; it can be
switched off.

## Where the lyrics come from

1. **Your own lyrics** in the settings (they come first): each song starts with a line `# Song name`, matched with the
   name of the sequence or of the song playing (letters and digits only, without case; "Jingle Bells" matches
   `01 - Jingle Bells.fseq`). Then:
   - LRC: `[mm:ss.xx] a line`; a word's own time can follow as `<mm:ss.xx>word`; a line with two times is sung twice;
     an empty line with a time ends the line before; `[offset:+200]` and `[ti:Name]` (a name when there is no `#`
     line) are understood. Lines without word times get their words spread over the line.
   - Plain text, with no time anywhere: shown whole on the phones, without the highlight and not on the lights.
2. **The xLights sequence**: the `.xsq` with the same name as the `.fseq` playing, in the show folder or a folder in
   it (the one nearest the show folder wins). In it, the timing track with the lyrics: the one named in the settings,
   else one named like "Lyrics" (or Vocals, Words…), else the one with the most words. Layer 1 gives the lines,
   layer 2 the words (layer 3, the phonemes for singing faces, is not used); a track with lines only gets its words
   spread over each line, and a track of single words is cut into lines at the pauses. Beat tracks (numbers) and song
   part tracks (Intro, Verse, Chorus…) are never taken for lyrics. The song's name and artist come from the
   sequence too.

Only `.xsq` files are opened in the show folder, read as a stream (a big sequence is never held whole; the models'
effects are skipped), and each is read again only when its file changes. `Backup` folders are skipped, and nothing
in the show folder is ever changed.

## Settings

- **On the lights**: the matrix (optional), what it shows (the word, the line, nothing), the colours of the word being
  sung and of the rest of the line, the glow between songs (on), its colour and its words ("Sing along!").
- **The lyrics**: the timing (show the lyrics earlier by … ms, or later with a minus number), read the lyrics from
  the sequences (on), your own lyrics, the timing track's name (empty: found by itself), the show folder (empty: the
  one EZPlayer has open).
- **How the matrix is seen**.
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

No 📱 tilt or shake and no 🧍 body sensor: singing along is reading and singing, the phone is held still to read the
words and there is nothing to steer or catch; a gesture would only distract from the words.

## How it is built

Plain Node (22+), no dependencies.
- `nowplaying.mjs`: what the show plays, from EZPlayer's FPP-compatible `GET /api/fppd/status` (`current_sequence`,
  `current_song`, `milliseconds_elapsed`, `status_name`), asked once a second; the song's clock runs on in between and
  each answer puts it right (a small drift is eased out; a jump, a pause or a new song is taken at once);
- `lyrics.mjs`: finding the `.xsq` and reading its lyric track, LRC and plain text, matching the host's songs;
- `timeline.mjs`: which line and word are sung at a given time, the same code on the app and on the phones (the page
  takes it in at build time);
- `matrix.mjs`: the word or the line on the matrix and the idle glow (the letters of the shared `lights.mjs`);
- `app.mjs`: the settings, the lyrics of the song playing, what the matrix shows, the status;
- `runner.mjs`: the talking to the player: the settings, the events, the public `lyrics` document, the status, the
  lease (open only while the matrix shows something);
- `theme.mjs`: the theme (the colours and the idle words);
- `page/` is the phones' page and `config/` the settings page.

## Events

The page sends `with` (`{ play }`, once per song while the lyrics are on the screen: counted for "phones singing
along" and the host panel's statistics) and `need` (when it cannot read the lyrics document). Nothing else: no name,
nothing typed.

## Changes

- **Version 1:** the first version: the lyrics of the song playing on the phones in time (from the sequence's lyric
  track or the host's LRC or plain lyrics), the word or the line on a matrix, the gentle glow between songs.
