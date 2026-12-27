# Jokes

*Made by Gregório Ribeiro (coristina).*

Visitors tap **😂 Tell me a joke!** on their phone and the show tells one. A **narrator** introduces it ("A joke for
Ana!"), then **two characters** talk (the set-up, the reply, the punchline) and everybody laughs ("Ba-dum-tss!").
Each line **scrolls on a matrix** in the speaker's colour while the speaker's **mouth moves**. The phone shows the lines
too, as the lights tell them (never the punchline before its time). Every line is also **said out loud** on the show's
speakers, each character in its own voice.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile, **Install** and point it at this folder (the one holding `ezapp.json`), then add an
instance. Open the instance's settings page on the home network, pick the **matrix** and Save. That is all it needs:
everything else has a sensible default (under **⚙️ More settings**).

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## Two ways to tell the jokes

**1. With the show's singing props.** In the settings, pick a model for **Character A**, **Character B** and the
**Narrator** (tap one in the list under each box):

- a **singing model** (a model with a face of the "node range" type with mouths in xLights: a singing tree, a pumpkin, a
  bulb…) moves its **mouth** with the letters of its line, its outline and eyes on, blinking now and then; the ones not
  speaking keep a closed mouth, a little dimmer;
- **any other model or group** (an arch, a star, "All Canes") **glows** in the character's colour while it speaks,
  brighter on the open vowels;
- a **second matrix** picked for a character shows that character drawn big.

The singing faces are read from `xlights_rgbeffects.xml` in the show folder (like the **sing** app).

**2. Only a matrix.** Leave a box empty and that character is **drawn on the matrix**, looking like its **kind of
voice**: 👩 a woman (long blond hair, lipstick, lashes), 👨 a man (short hair, moustache), 👧 a girl (bunches with bows
in its colour, big eyes), 👦 a boy (a cap in its colour, freckles, big eyes), 🎅 Santa (red hat, white beard), 🧝 an elf (green hat with a bell, pointed ears) or 🤖 a robot
(square head, antenna, LED eyes, a mouth grille that lights with the voice), each with shoulders in the character's
colour. The mouth moves with the voice (or the letters, with the voice off), the eyes blink, and the ones not speaking
are dimmer. With all three boxes empty, all three stand side by side above the text (a tall, narrow matrix: one above
the other). A matrix lower than 20 pixels shows only the one speaking, on the left, with the text next to it; a very
small one (16 x 8) only the text.

**The text** stays still when it fits, broken into rows (a big matrix gets two rows of big letters); a line too long
for that scrolls once, quicker when it is said out loud, so the text and the voice end together. A line lasts as long
as its voice (or as long as it takes to read).

Both can be mixed: e.g. two singing trees as A and B, the narrator drawn on the matrix.

## The voices

Each line is said out loud, all the lines of a joke made at once (a second or two) and played as one sound, so the voice
keeps time with the lights; the scene starts when EZPlayer says the sound is heard. The mouths (singing models, drawn
faces) and the glowing props then follow the **sound** instead of the letters.

- **A voice for each character**: 👩 Woman, 👨 Man, 👧 Girl, 👦 Boy, 🎅 Deep (Santa), 🧝 Elf (very high), 🤖 Robot, each
  **🇺🇸 American or 🇬🇧 British**. By default the narrator is a British woman, A an American man and B an American girl. A
  character drawn on the matrix also **looks** like its voice.
- **Natural voices (recommended): Piper**, a free, open-source neural voice (MIT licence) that runs on the player
  computer, with **no internet**: https://github.com/rhasspy/piper. Set-up, once:
  1. Download `piper_windows_amd64.zip` (about 22 MB) from the project's releases
     (https://github.com/rhasspy/piper/releases, version 2023.11.14-2) and unzip it into `<your user folder>ShowPlay`, so
     that `<your user folder>ShowPlaypiperpiper.exe` exists (macOS and Linux: the matching archive, `piper`).
  2. Make a folder `voices` inside it and put the voices there, each as its `.onnx` and `.onnx.json` (about 63 MB each) from
     https://huggingface.co/rhasspy/piper-voices (folder `en`):
     - `en_US-lessac-medium` (an American woman) and `en_US-ryan-medium` (an American man);
     - `en_GB-jenny_dioco-medium` (a British woman) and `en_GB-northern_english_male-medium` (a man from the north of England).
     Every kind comes from the woman's or the man's voice of its accent: the woman, the girl (a little higher) and the elf
     (much higher) from the woman's; the man, the boy (much higher), Santa (deeper and slower) and the robot from the
     man's. Any of them is enough to start: a missing voice is taken from the other accent, then from the other voice. Each voice has its own
     licence (see its MODEL_CARD).
  3. That is all: the app finds the folder by itself (or set **Piper's folder** in the settings), with every joke, so new
     voices are used at once. **Which voices** can be set to the computer's own voice instead.
- **Without Piper**, the computer's own voice (Windows: System.Speech; macOS: say; Linux: espeak-ng, espeak or pico2wave).
  Windows often has only one (Microsoft Zira, a woman): the man, the girl, the boy, Santa, the elf and the robot are made from it,
  deeper or higher (it sounds robotic). A man's voice installed in Windows (one System.Speech can use) is used for the man,
  Santa and the robot.
- The girl, the boy, Santa, the elf and the robot are made deeper or higher than the voice they come from, and the voice is
  asked to speak slower or quicker so the words keep their speed.
- **Where the voice plays**: EZPlayer's show speakers at once (default), mixed with the show's music, or this computer's own
  speaker (another computer can play EZPlayer's audio as a listener of that bus). If EZPlayer cannot play it, it plays
  on the computer. **Volume** 5 to 100.
- **Voice language**: `en` (the jokes are in English; Piper's voices here are English); another language uses the
  computer's voice of that language if it has one.
- **🗣️ Say the jokes out loud** can be switched off: then the jokes are silent, the mouths move with the letters.
- No voice at all, or it fails: the joke is told anyway, silent.

## The jokes

- **Built-in** (about 70, family-friendly, in English): 🎄 Christmas, 🐾 Animals, 🍪 Food, 🤪 Silly — questions with an
  answer and knock-knock jokes. A or B tells it (at random) and the other one guesses or asks "Who's there?". Every joke
  of a category is told once before any comes back.
- **Yours**: the box **Your own jokes**, one joke per block, an empty line between two jokes, each line starting with
  `A:`, `B:` or `N:` (the narrator), up to 12 lines a joke:

  ```
  A: What do you call a reindeer with no eyes?
  B: I don't know!
  A: No-eye-deer!

  N: A joke about our street!
  A: ...
  ```

  They show up on the phones as ⭐ Our jokes. **Only yours** tells nothing else.
- **From the internet** (optional, "Built-in, yours, and new ones from the internet"): **JokeAPI**
  (https://v2.jokeapi.dev), free and with no account, in its **safe mode**, only the Christmas, Pun and Misc categories,
  only two-part jokes, every flag (nsfw, religious, political, racist, sexist, explicit) left out, and each joke also
  through the app's **word filter** (Portuguese and English, plus your **Extra blocked words**). A few are fetched ahead;
  each is told once. **Offline** (or when JokeAPI does not answer) the built-in jokes are told instead, and it tries again
  after 5 minutes. Nothing about the show or the visitors is sent: it is a plain request for jokes.

## On the phone

The visitor's **name** (optional; through the word filter) goes in the narrator's introduction. **What kind of joke?**
picks a category (🎲 Any; can be switched off). Then **😂 Tell me a joke!** Each phone waits **60 s** before asking
again (kept by the app, not the phone); at most **5** jokes wait in line, and the phone says when its joke is next or on
the lights.

## Configure

- **The matrix** (required, at least 16 x 8).
- **Character A, Character B, the Narrator**: a model or group each, or empty (drawn on the matrix).
- **Where the jokes come from**: built-in and yours / only yours / also from the internet.
- **Say the jokes out loud** and each character's **voice** and **accent**.
- More settings: the categories, whether visitors pick one, your own jokes, extra blocked words, each character's
  **name** (on the phones) and **colour**, how fast the text scrolls (slow / normal / fast), the narrator's introduction
  and the laugh at the end (on/off), the wait per phone, the most jokes waiting, **a joke by itself every … minutes**
  (0: only when asked), which voices (Piper or the computer's) and Piper's folder, where the voice plays and its volume, the voice language.
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

The leases on the matrix and the models are opened only while a joke is told (exclusive, with the app token), so the
show has its lights back in between.

## Statistics

Each joke asked for is reported to the **host panel** (`stats.mjs`, "joke"), like the other apps.

## How it is built

Plain Node (22+), no dependencies: `app.mjs` (the queue, the scenes, the props), `jokes.mjs` (the built-in jokes, your
jokes, JokeAPI), `draw.mjs` (mouth shapes, the drawn characters, where they stand, the text), `voice.mjs` (Piper and the computer's voices, one sound per joke,
mouths from the sound), `audio.mjs` (EZPlayer's audio buses or the computer's speaker; as in live-countdown), `multi.mjs` + `models.mjs`
(the shared part that lights many models at once, as in sing and props), `lights.mjs` (font and word filter), `stats.mjs`,
`theme.mjs` (empty for Christmas). The pages are built from `_src`.

## Changes

- **Version 1:** the first version.
- **Version 2:** ready for the theme packs (New Year, Wedding, Halloween…): the season's jokes and categories, the characters' names and colours and the last laugh come from `theme.mjs`; the Christmas app is unchanged. And simpler settings: the settings page shows the few that matter first (the rest under ⚙️ More settings), the "🎉 When someone wins or loses" block folds away and shows each detail only when it applies, and the settings that only narrowed what visitors already choose on the phone are gone (the phone offers everything; a value saved before is ignored); the frames per second are the app's own.
- **Version 3:** 🔍 from a deep test of every app: the word filter reads look-alike letters (fullwidth, Cyrillic, Greek) as Latin and blocks a few more misspellings. The settings page shows a saved value of the wrong type as the default, and saving keeps a 0 where the minimum is below 0.
- **Version 4:** 🌍 the jokes in Portuguese too ("The jokes' language"): about 45 family jokes of their own (Christmas, animals, food, silly, "Truz truz!"), the narrator and the laughs in Portuguese, the categories in Portuguese on the phones, jokes from the internet in Portuguese, and a Portuguese voice by itself. The voices use the newer Windows voices too (Microsoft Helia for Portuguese, any voice added in Windows Settings, Speech), and the words are said with their accents ("não", "é"); the lights still write them without accents.
- **Version 5:** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 6:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone.
- **Version 7:** The shared player and phone page are ready for the "here" heartbeat of the games that wait for players (nothing changes in how this app works).
- **Version 8:** A model with a very big grid (a matrix or a custom model over 40,000 pixels) is shrunk to the pixel limit again: the limit had stopped working with the projector update, so such a model was drawn at full size, slowly.
- **Version 9:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 10:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); the show's groups come from the player (`/api/ezp/overlays/targets?groups=1`) instead of the xLights layout file (only the singing faces' mouths are still read from it); the matrix and the model fields of the settings page use the player's model picker. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old Raspberry Pi settings are ignored.
- **Version 11:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
