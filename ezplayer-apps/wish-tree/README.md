# 🌟 Wish Tree

*Made by Gregório Ribeiro (coristina).*

A **wish tree** on the show. A visitor writes a short wish on the phone (or picks a ready one), picks a **colour** and
sends it: **a light on the tree lights up in that colour and stays lit for the evening**, so the tree fills up as the
night goes on. Right after sending, the visitor's light **sparkles** for a few seconds so they can spot it, and
**✨ Find my light** on the phone makes it sparkle again. Every few minutes comes a **wish moment**: all the wish lights
ripple from the bottom of the tree to the top. The phones show **"N wishes tonight"** and, if you allow it, the newest
wishes.

The tree can be a mega tree, any model with pixels, several models together, or a matrix. The lights are spread over
the whole tree by where its pixels really are, never next to each other.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one holding `ezapp.json`). Open the instance's settings page (the gear on
the Apps tile) on the home network, so the models can be listed, pick the tree and Save. Settings are saved to the
instance's private `settings` document and re-read every few seconds.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## On the phone

1. **Write a wish** (up to 60 letters) or tap a **ready wish**.
2. Pick **its colour**.
3. **🌟 Hang my wish.** The light sparkles on the tree for 8 seconds ("✨ Your light is sparkling on the tree!").
4. **✨ Find my light** (shown once the phone has a light on the tree) makes it sparkle again, whenever you like.

- No name is asked and nothing about the visitor is kept but the wish, its colour and a hash of the phone (to know
  which lights are its own and for the wait). The status the phones see never holds a client id.
- Each phone waits before another wish (3 minutes; kept by the app, also across a restart).
- 📱 **Shake to send** (optional, a setting): the visitor switches it on; a shake sends the wish written, or, when it is
  already on the tree, makes the light sparkle. It needs a phone with a motion sensor and the page opened in https; an
  iPhone asks once. The buttons always work.
- While the tree has no wish yet, the phone says so ("The tree is waiting for its first wish. Be the first!").

## Keeping it clean

- Wishes go through the **word filter** of Guestbook and Messages (a built-in Portuguese and English list, plus your own
  **extra blocked words**). A refused wish gets "That wish cannot go on the tree."
- The filter also applies to the wishes **already on the tree**: add a word and every wish with it goes off the tree and
  the phones (it stays in the host's list).
- **Show the newest wishes to the visitors** (on): off, each visitor sees only the count (and knows their own wish).
- **Visitors may write their own wish** (on): off, they can only pick one of the ready wishes.
- Emoji and control characters are taken out of a wish.

## The host: tonight's wishes

The settings page has a **🌟 Tonight's wishes** box: the wishes of this evening, newest first, with their colour and
time. **🗑** takes one off the tree and the phones; **🧹 Clear the tree** takes them all off (asked first). The list is
read from the instance's private `state` document; the buttons write the private `admin` document, which the app reads
twice a second.

## On the lights

- **The glow**: the whole tree glows softly between the wishes (4 % of light, a warm white; a setting), slowly
  breathing pixel by pixel, with a few slow twinkles (more while there is no wish yet): it is never dark, also before
  the first wish.
- **A wish light** is a small cluster: its pixel and 0 to 2 of the pixels next to it on the string (dimmer: a soft
  glow), gently twinkling, with a short white glint now and then. The size is worked out from the tree (about 1 pixel
  on a small prop, 2 or 3 on a mega tree) or set.
- **Where**: the places are picked once, well spread and in a pseudo-random order: each next place is the one of 24
  random pixels furthest from the places before it, so the first wishes spread over the whole tree and later ones fill
  the biggest gaps. The same tree gets the same places after a restart.
- **The sparkle** of a new wish and of "Find my light": the light blinks white and its colour (2.5 times a second) with
  sparkles round it, then settles (8 seconds; a setting).
- **The wish moment** (every 5 minutes, once the tree has 2 wishes; 0: never): a faint band of light rises from the
  bottom of the tree to the top, and each wish flares as it passes.
- **When the tree is full** (60 wishes, or fewer when the tree has few pixels), a new wish takes the place of the oldest.
- **When the tree shows the wishes**: **all the time** (the tree is the wish tree all evening), or **only for a new
  wish, "Find my light" and the wish moments** (then the show plays on it in between).
- Colours go through a gamma curve (2.2; 1.0 = off) so a gold stays gold on LEDs.

## The evening

Wishes are kept in the instance's private `state` document, so they survive a restart of the app or of the computer,
but **only for the evening**: a new evening, with an empty tree, starts at the **reset hour** (12, noon: the wishes of
an evening stay until the next day at noon). The count "N wishes tonight" also counts the wishes that were replaced.

## Settings

- **The tree**: a tree, any model with at least 20 pixels, or a matrix; **more models** lit with it (optional, models
  or groups).
- **When the tree shows the wishes** (all the time).
- **The wishes**: the most on the tree (60), the size of a light (auto), **the colours visitors pick from** (the
  season's colours, warm, cool, rainbow, or your own hex codes), twinkle (on), the sparkle (8 s), the wish moment every
  … minutes (5), the glow (4 %) and its colour, gamma (2.2).
- **On the phones**: show the newest wishes (on), own wishes allowed (on), the ready wishes, extra blocked words, the
  wait between wishes (3 minutes), shake to send (on).
- **The evening**: the reset hour (12).
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## Themes

`theme.mjs` holds the season: the colours offered with "The season's colours", the glow's colour, the ready wishes, the
emoji, the send button's words and the example in the wish box. Its header lists the keys (e.g. Halloween: orange,
purple and green lights, a purple glow, "🎃 Cast my wish").

## Sensors

- 📱 **Shake to send**: yes (see On the phone); a natural gesture for "sending a wish off", and the same shake finds the
  light again.
- 🧍 **The body sensor**: not used. The sensor sees where people stand, not who wrote which wish, and a wish is written
  on the phone anyway; walking up to the tree would only light someone else's light.

## How it is built

Plain Node (22+), no dependencies.
- `app.mjs`: the wishes (the word filter, the waits, the full tree, the evening), the places on the tree
  (`makeSlots`), the drawing of the glow, the wish lights, the sparkles and the wish moment, the host's `admin`
  document (`onLive`), the state kept across restarts;
- `models.mjs`: where each pixel of the models is (EZPlayer's overlay targets with `detail=nodes`, as the props apps and
  Decorate the tree);
- `multi.mjs`: the part that talks to the player, the same as in the props apps: settings, the phones' events, one
  exclusive overlay lease per model while the tree is lit, the status, the private `state` and `admin` documents;
- `owner.mjs`: the hash of a phone shown in the status instead of its client id (the page includes it);
- `lights.mjs`: the word filter; `theme.mjs`: the theme;
- `page/` is the phones' page and `config/` the settings page (`_src/host.mjs` adds the host's list of wishes after each
  build).

## Events

The page sends `wish` (`text`, `color`: the index of the colour in the status's `colors`) and `find`. The status has
`count` (lights on the tree), `tonight`, `room`, `full`, `colors`, `suggestions`, `latest` (`[{ t, c }]`, or null when
the wishes are not shown to others), `owners` (`{ hash: { k: lights, at: last wish } }`), `waitSecs`, `sparkleSecs`,
`shake`, `moment`. The statistics count wishes and finds.

## Changes

- **Version 1:** the first version: wishes from the phones lit on a tree, any model or a matrix (spread by the real
  pixel positions), the sparkle and "Find my light", the wish moment, the full tree, the evening's reset, the word filter
  and "show wishes to others", the host's list (take one off, clear), shake to send, theme packs.
