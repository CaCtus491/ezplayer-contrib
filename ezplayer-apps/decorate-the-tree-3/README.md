# Decorate the tree 3.0

*Made by Gregório Ribeiro (coristina).*

EZPlayer's built-in **Decorate the Tree** game (commit `5584e32` of
[ezpixelplayer/ezplayer](https://github.com/ezpixelplayer/ezplayer/commit/5584e32b4e9b1354dbbba7329dbc95a4de3ef374),
AGPL 3.0 or later), made into an app that runs on the real tree of the show with the engine of **Decorate the tree 2.0**.

Visitors **tap the tree** on their phone and their decoration **hangs there at once**: bauble, candy cane, star, bell,
present, snowflake or heart (the built-in game's shapes), in one of 8 colours, a size and an effect. Then they can **tap
it to change it** (colour, shape, size, effect: the real tree follows at once), **drag it** to another place (while the
finger moves it blinks on the real tree) or **take it off** with its ✕. Each visitor touches **only their own**
decorations. A star on top, if you pick one, and the tree's colour can be changed by visitors too. When the tree is full:
a rainbow party, then it starts again empty.

It installs next to **Decorate the tree** and **Decorate the tree 2.0**, which are not changed.

## What it takes from each

| | EZPlayer's built-in game | Decorate the tree 2.0 | **3.0** |
|---|---|---|---|
| Hang a decoration | tap the picture | drag, then "Hang them" | **tap (or drag the tile)** |
| Change / move / take off a hung one | anyone, any decoration | no | **only your own** |
| Shapes | 7, drawn as on the phone | 7, coarse | **the built-in game's 7** |
| Models | a matrix (grid) only | any model, by real pixel positions | **any model, by real pixel positions** |
| 360° / Tree 180 mega tree | no | yes, with the front set on the tree | **yes** |
| Colours for LEDs (gamma, balance, colour test) | no | yes | **yes** |
| Wait between decorations, kept by the app | no | yes | **yes** (changes and moves: no wait) |
| Star and tree colour for visitors, party, 🧹, statistics, theme packs | tree colour only | yes | **yes** |

**Only your own.** In the built-in game any visitor can move, change or delete anyone's decorations, and clear the whole
tree. Here the app keeps who hung each decoration and refuses the others ("That is someone else's decoration: you can
change only yours"); emptying the tree is the owner's 🧹 on the settings page. The status the phones see never contains a
client id (a phone sends its own with every event, so a visible one would let a phone act as another): each decoration
carries a hash of its owner (`owner.mjs`), which each phone works out for itself; the waits and the notices use it too.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). Open the instance's settings page (the gear on the Apps tile) on the home network so the models
can be listed, pick the tree and Save. Settings are saved to the instance's private `settings` document.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## Use

1. **Pick** a colour, a shape, a size and an effect in the dock under the tree (the tile shows your decoration).
2. **Tap the tree** where it should hang (or drag the tile onto it: it blinks on the real tree while you hold it). It
   hangs at once. Yours have a dashed ring and a ✕.
3. **Tap yours** to change it: it gets a gold ring and every pick in the dock goes to it at once. **✔ Done** (or a tap on
   the tree) finishes. **Drag yours** to move it; **✕** (or **✕ Take it off**) takes it off.

Each phone can have up to 3 decorations on the tree at once (setting), and waits 30 s between new ones (setting; the
wait is kept by the app, so reloading the page does not start it again). Changing, moving or taking off your own: no
wait. **🎄 Tree colour** and **⭐ Star** (or a tap on the star) open their colours. On a round tree the middle of the phone
is the front of the real tree; in the 360° view, ◀ ▶ turns it.

## How it is built

- `app.mjs`: the tree (the built-in game's shapes in `shapeAt`): where each pixel is on the phone's drawing, the decorations, the ghosts, the star, the party, the
  colour test; `colour.mjs`: the colour pipeline; `multi.mjs`: the talking to the player (shared with the apps that light
  props: settings, events, one exclusive overlay lease per model while it is lit, status, saved state);
  `_src/`: the pages' sources (built by the build step; `_src/config.mjs` adds the front and colour-test controls
  to the settings page).

**From the phone to the tree.** The app asks EZPlayer for the real position of every pixel of the tree (overlay targets
with `detail=nodes`) and works out, once, where each pixel is on the phone's drawing (a round tree: the angle from the
front and the height; a tree drawn on a matrix: across and down the triangle; any other flat model: x and y). A point
the phone sends (`u` across, `v` down) goes to the nearest pixel on the drawing; the decoration's middle is that pixel's
real 3D position, and it is painted over the real pixels within its radius by real distance, with its shape (round trees:
along the surface, not mirrored). The radius at 100 % is what it would be with "Decorations on the tree" spread evenly
over it. Two decorations may not be closer than the sum of their radii times "Space between decorations".

The decorations are saved by their place on the phone's drawing (`{id, o, u, v, k, c, f, s}`: its number, its owner's hash, kind, colour, effects, size; a 2.0 state is read too) in
the instance's private `state` document, so they survive a restart, and a change of layout (the front, the 180°/360°
view, the tree) puts them on the tree again where they were on the phones.

## Configure

- **Tree**: a mega tree, a matrix or any model with a grid. **On a matrix**: draw a tree on it (decorate only the
  triangle) or decorate the whole matrix.
- **The star on top** (optional, a model, a group or several), **its colour**, **effect**, the effects visitors can
  choose, **visitors may change it**, and **each phone waits** between star or tree colours.
- **Decorations on the tree** (30; 8 to 80): when there are this many, or no room is left for one more: the party.
- **Space between decorations** (100 %: they just do not overlap; less lets them touch).
- **Decorations visitors can hang**, **how many one phone can have on the tree at once** (3), **effects** (3 at once).
- **The size of the decorations** is worked out from the tree's own pixels (no setting): as if the most decorations were
  spread evenly over it, and bigger (up to 1.5 times) on a coarse tree, so each lights about 12 pixels. Visitors pick
  Small, Medium or Large on the phone.
- **Visitors placing at the same time** (3): ghosts on the tree at once.
- **Each phone waits** between new decorations (30 s; changing, moving or taking off its own: no wait), **show the tree for** after each new or changed one (30 s), **all the time**.
- **The tree between the decorations**: lit dim in **the tree's colour**, or **off** (the most contrast);
  **visitors may change the tree's colour**.
- **🎨 Colours for the LEDs**: the colour test, **gamma** (2.2), **the tree's dim level** (6 % of light), **red, green,
  blue** (100 % each). See below.
- **A round mega tree (360°)**: see below.

## Colours and gamma

A phone's colours are **sRGB**: a screen applies a curve, so 128 looks like "half" and #ffc83c looks gold. LEDs are
**linear**: 128 gives half the light, which the eye sees as almost full. EZPlayer sends the app's bytes straight to the
controller (its API has only brightness and colour temperature, no gamma), so the first app sent phone colours as they
were: every mixed colour came out washed out (gold turned pale yellow-white, a pink went whitish), and the dim green
tree (5, 27, 10) showed cyan, because its small blue part is far too strong on a linear LED.

So every colour sent goes through `colour.mjs`:

1. sRGB → linear light: `(v / 255) ^ gamma` (gamma 2.2 by default; **1.0 = off**, for a controller or xLights output
   that already corrects). Gold #ffc83c becomes 255, 149, 11.
2. Dimming **in linear light**: the tree's dim level, fades, effects, white mixes multiply the light, so a dim colour
   stays the same colour. The dim level is in % of light: 6 % looks about like the old "17 %" did on the phone
   (#1e9e3c → 0, 5, 1: green, not cyan).
3. **Balance** per channel (R/G/B %): LEDs often look green or blue at full white; lower that channel.
4. × 255, rounded. The model's own brightness, set in the player, applies after that.

This applies to the decorations, the ghosts, the tree's colour, the star, the drawn trunk and star on a matrix, the
party and the stripes.

**The 🎨 colour test** (settings page): **Show the colour test** lights the tree for 2 minutes in bands, from the top:
**pure red, pure green, pure blue** (sent as they are, no gamma, no balance), the 8 decoration colours, white, a 50 %
grey and the tree's dim colour; the star (if any) goes red, green, blue, 2 s each. **If the red band is not red, the
model's colour order (RGB/GRB/BRG…) is wrong in xLights or the controller — fix it there, not here** (the same for the
star: a gold star that looks pink is usually a colour-order problem). Then change the gamma, the balance and the dim
level: while the test shows, the tree follows at once (the page writes them with the test in the live `calib`
document; the app uses them for the test only); **Save** keeps them.

## A round mega tree (360°)

On the phones, **the middle of the tree is the front of the real tree**, as the visitors see it: a decoration dropped on
the left of the phone lights up on their left. Set it once on the settings page, standing where the visitors stand:

1. **The front of the tree**: press **💡 Show the front on the tree**. A white stripe lights the tree from top to bottom
   (the rest goes dim) where the app takes the front to be. Turn it with **◀ 15°** and **15° ▶** until it faces the
   visitors (the street, the door). If ▶ moves it to the left as you look at the tree, press **⇄ Invert left and
   right** (a layout whose left and right are the other way round). Then **Save**. The stripe goes off by itself after
   2 minutes, or with ⏹.
2. **What the phones show of a round tree**:
   - **Only the front (180°)** (the default): decorations go only on the half the visitors see, and the phone shows that
     half. For a tree by a wall or a window, seen from one side.
   - **All the way round (360°)**: decorations all round the tree; on the phone, **◀ ▶** (or a swipe) turns the tree, with
     where you are on top (Front, Right side, Back, Left side…). For a tree in the middle of a garden or a square.
3. **360°: a thin gold stripe** (off by default): while a visitor turns the tree on the phone, a gold stripe shows for
   2 s where the middle of their drawing is, so they can find their side on the real tree.

Changing the front or the 180°/360° choice puts the decorations hung so far on the tree again, where they were on the
phones' drawing (a decoration on the back of the tree is kept but not shown in the 180° view). A matrix or a flat model is not changed by any of this.


## Events

The page sends `add` (`u`, `v` the place on the drawing, `k` the decoration, `c` its colour 1 to 8, `f` up to 3 effects,
`s` the size 0 to 2), `edit` (`id` and any of `k`, `c`, `f`, `s`), `move` (`id`, `u`, `v`), `remove` (`id`), `preview`
(like `add`, with `id` when one of yours is being moved) at most 5 times a second while dragging, `star` (`c`, `f`),
`tree` (`c`) and `look` (`a`, 360° view). The status lists the decorations as `[u, v, k, c, f, s, id, owner hash]`.
The statistics count decorations hung, star and tree colours.

## Changes

- **Version 1:** first version: EZPlayer's built-in Decorate the Tree (commit 5584e32: tap to hang, tap to change, drag
- **Version 2:** simpler settings: the settings page shows the few that matter first (the rest under ⚙️ More settings), the "🎉 When someone wins or loses" block folds away and shows each detail only when it applies, and the settings that only narrowed what visitors already choose on the phone are gone (the phone offers everything; a value saved before is ignored); the frames per second are the app's own.
- **Version 3:** 🔍 from a deep test of every app: the front angle is always one of the 15° steps, even from an absurd saved value. The settings page shows a saved value of the wrong type as the default, and saving keeps a 0 where the minimum is below 0.
  to move, ✕ to take off, its seven shapes and its phone page) on the engine of Decorate the tree 2.0 version 7 (real
  pixel positions, round trees and the front, colours for LEDs, waits kept by the app, star and tree colours, party, 🧹,
  statistics, theme packs); each visitor changes only their own decorations; no client ids in the status.
- **Version 4:** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 5:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone.
- **Version 6:** The shared player and phone page are ready for the "here" heartbeat of the games that wait for players (nothing changes in how this app works).
- **Version 7:** A model with a very big grid (a matrix or a custom model over 40,000 pixels) is shrunk to the pixel limit again: the limit had stopped working with the projector update, so such a model was drawn at full size, slowly.
- **Version 8:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 9:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); the size of the decorations is worked out from the tree's own pixels (the **Size** setting is gone), and besides the matrices any model with enough pixels can be picked as the tree; the show's groups come from the player (`/api/ezp/overlays/targets?groups=1`) instead of the xLights layout file; the matrix and the model fields of the settings page use the player's model picker.
- **Version 10:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
