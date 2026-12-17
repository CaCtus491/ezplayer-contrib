# Decorate the tree

*Made by Gregório Ribeiro (coristina).*

Visitors decorate a tree of the show: each phone picks a free spot, a decoration (bauble, candy cane, star, bell,
present, snowflake or heart) and one of 8 colours. The spots are placed by
where the tree's pixels really are in the layout, so on a 360° mega tree they go all the way round it and the baubles
come out round, and on a matrix they are spread over it. The tree shows every bauble hung so far for a while after each
new one (or all the time). A star on top, if you pick one, twinkles (gold, or the colour a visitor picked by tapping it on the
phone), shines at each new decoration and joins the party. When the tree is full: a rainbow party, then it starts again empty.
The colours are corrected for LEDs (gamma and colour balance), with a colour test on the settings page.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). The player creates an instance and gives it a token. Open the instance's settings page (the
gear on the Apps tile) on the home network so the models can be listed, pick the model and Save. Settings are saved
to the instance's private `settings` document and re-read every few seconds.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## How it is built

A port of the feature in ShowPlay to the EZPlayer app runtime. Plain Node (22+), no dependencies.
- `app.mjs`: the tree: where the spots go, the baubles, the star and the party;
- `colour.mjs`: the colours for LEDs (gamma, dimming in linear light, red/green/blue balance);
- `multi.mjs`: the part that talks to the player, shared with the apps that light props: settings, the phones' events,
  one overlay lease per model while it is lit (the tree and the star), closed between, and the app's status;
- `main.mjs` starts the two together; `page/` is the phones' page and `config/` the settings page.

**Where the spots go.** The app asks EZPlayer for the position of every pixel of the tree (overlay targets with
`detail=nodes`) and spreads the spots evenly by the real distances between pixels (farthest-point), leaving out the
bottom 5 % of the height and, on a flat model, the top 10 %. A round tree has no fixed top (where the strands meet a
bauble could be a ring round the whole top): the spots are spread once, the places where the tree is less than 0.9
decoration radii from its trunk are dropped, and the spots are spread again, so they cover the whole tree up to the
star's place, which the phone shades. Each pixel near a spot belongs to its bauble. The tree is lit with one colour per pixel (`nodes`
lease). On the phone a round tree is drawn unrolled: across is the angle round the trunk. When the player gives no
positions for the model, the app uses its grid instead (`grid` lease), as before.

## Configure

- **Tree**: a mega tree, a matrix or any model with a grid.
- **On a matrix**: draw a tree on it (a green triangle, a brown trunk and a star on top, which visitors can colour
  like a star model) and decorate only the triangle, or decorate the whole matrix.
- **The star on top** (optional): the star's model, a group of the show (all its models are lit as the star), or
  several separated by commas; the list of the show's models and groups under it puts a name in the box.
  **The star's colour** (gold), **visitors may change it** (tap the star on the phone, pick a colour) and **each phone
  waits** between star colours (30 s). After the party the star goes back to its colour.
- **The star's effect** (twinkle) and **the star's effects visitors can choose**: twinkle, steady, blink, pulse, spin
  (a bright band turning round the star), sparkle (white glints), rainbow.
- **Decorations visitors can hang**: bauble, candy cane, star, bell, present, snowflake, heart (all by default).
- **Decorations a visitor can hang at once** (5; from 1 to 10): the visitor taps several spots, each with its own
  decoration, colour and effects, then presses one button and they all appear together.
- **Effects a visitor can pick** (3; from 1 to 6), for a decoration and for the star. Several effects take turns on
  the lights (2.5 s each), so each one is seen clearly.
- **Effects visitors can choose for their decoration**, each clearly different: glow (breathes slowly from dim to
  bright), steady (always on), blink (fully on, fully off), twinkle (white sparkles pixel by pixel), pulse (a heartbeat:
  two quick beats, dark between), rainbow (runs through the colours). Nothing flashes faster than about 3 times a second.
- **The size of the decorations** is worked out from the tree's own pixels (no setting): from the space between the
  spots, and bigger (up to 1.5 times) on a coarse mega tree, so each lights about 12 pixels. A decoration whose spot
  covers fewer than about 12 pixels is lit as one solid patch of its colour (no white shine, stripes or ribbon), so it keeps its colour.
- **Baubles** (30), **each phone waits** between baubles, **show the tree for** after each new one.
- **Show the decorated tree all the time** (off: the show's sequence plays between baubles).
- **When the tree is full**: a party on the lights, then it starts again.
- **The tree between the baubles**: lit dim in **the tree's colour** (green by default), or off. **Visitors may change
  the tree's colour** (on): they tap the tree on the phone and pick one of 8 colours.
- **🎨 Colours for the LEDs**: the colour test, **gamma** (2.2), **the tree's dim level** (6 % of light), **red, green,
  blue** (100 % each). See "Colours and gamma" below.
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## Use

The phone shows the tree as a triangle with the spots on it. Tap a free spot and pick its decoration, colour and
effects (up to 3, for example rainbow and blink; Steady goes alone); tap more spots for more decorations (up to 5 by
default), each with its own choices. The one with the white ring is the one being changed: tap another chosen one to
change it, or tap it twice to take it off. Then **Show it on the tree!** hangs them all at once. A spot taken by
someone else in the meantime is skipped with a note, and the others are hung. Tap the star to change its colour and effects (also up to 3 mixed, for example spin and sparkle).
While a phone waits before its next decorations (**each phone waits**), its spots cannot be picked: a tap says how many
seconds are left (the decorations, colours and effects can still be chosen). The wait survives reloading the page.

On the lights each decoration is drawn in its spot: a candy cane with red and white stripes, a present with a gold
ribbon and bow (white on a gold present), a bell with its clapper, a five-pointed star, a six-armed snowflake, a heart,
a bauble with a shine. On a matrix the shapes read well; on a mega tree a decoration is a handful of pixels, so a
spot too small for its shape keeps what tells it apart (a cane's stripes, a present's ribbon).

## Events

The page sends `hang` with `d`: a list of up to `maxDeco` decorations, each `[spot, colour 1 to 8, decoration, effects]`
(the older single form `i`, `c`, `k`, `f` still works), and `star`
(`c`: the colour, `f`: an effect or a list of up to 3).

## Left out of the original

Nothing. The decorations, their effects and the star's colour and effect are kept in the instance's private `state` document, so they survive a restart of the app or
the player (while the number of spots stays the same). They are kept by spot number: version 19 places the spots of a round
tree again (higher and further round the sides), so decorations saved before the update keep their numbers and may show
at other places of the tree until the next party.

## Colours and gamma

A phone's colours are **sRGB**: a screen applies a curve, so 128 looks like "half" and #ffc83c looks gold. LEDs are
**linear**: 128 gives half the light, which the eye sees as almost full. EZPlayer sends the app's bytes straight to the
controller (its API has only brightness and colour temperature, no gamma), so up to version 18 every mixed colour came
out washed out on the lights (gold turned pale yellow-white, a pink went whitish) and the dim green tree showed cyan.

So every colour sent goes through `colour.mjs` (the same as in Decorate the tree 2.0):

1. sRGB → linear light: `(v / 255) ^ gamma` (gamma 2.2 by default; **1.0 = off**, for a controller or xLights output
   that already corrects). Gold #ffc83c becomes 255, 149, 11.
2. Dimming **in linear light**: the tree's dim level, the effects and the white shine multiply the light, so a dim
   colour stays the same colour. The dim level is in % of light: 6 % (the default) gives #1e9e3c → 0, 5, 1: green, not cyan.
3. **Balance** per channel (R/G/B %): LEDs often look green or blue at full white; lower that channel.
4. × 255, rounded. The model's own brightness, set in the player, applies after that.

This applies to the decorations, the tree's colour, the star, the tree, trunk and star drawn on a matrix, the party and
the stripes.

**The 🎨 colour test** (settings page): **Show the colour test** lights the tree for 2 minutes in bands, from the top:
**pure red, pure green, pure blue** (sent as they are, no gamma, no balance), the 8 decoration colours, white, a 50 %
grey and the tree's dim colour; the star (if any) goes red, green, blue, 2 s each. **If the red band is not red, the
model's colour order (RGB/GRB/BRG…) is wrong in xLights or the controller — fix it there, not here** (the same for the
star). Then change the gamma, the balance and the dim level: while the test shows, the tree follows at once (the page
writes them with the test in the live `calib` document, the one the front calibration uses; the app uses them for the
test only); **Save** keeps them.

## A round mega tree (360°)

On the phones, **the middle of the tree is the front of the real tree**, as the visitors see it: a decoration tapped on
the left of the phone lights up on their left. Set it once on the settings page, standing where the visitors stand:

1. **The front of the tree**: press **💡 Show the front on the tree**. A white stripe lights the tree from top to bottom
   (the rest goes dim) where the app takes the front to be. Turn it with **◀ 15°** and **15° ▶** until it faces the
   visitors (the street, the door). If ▶ moves it to the left as you look at the tree, press **⇄ Invert left and
   right** (a layout whose left and right are the other way round). Then **Save**. The stripe goes off by itself after
   2 minutes, or with ⏹.
2. **What the phones show of a round tree**:
   - **Only the front (180°)** (the default): the spots are only on the half the visitors see, and the phone shows that
     half. For a tree by a wall or a window, seen from one side.
   - **All the way round (360°)**: spots all round the tree; on the phone, **◀ ▶** (or a swipe) turns the tree, with
     where you are on top (Front, Right side, Back, Left side…). For a tree in the middle of a garden or a square.
3. **360°: a thin gold stripe** (off by default): while a visitor turns the tree on the phone, a gold stripe shows for
   2 s where the middle of their drawing is, so they can find their side on the real tree.

**The top of a round tree**: there is no fixed part kept for the star. A spot may be as high as the tree is still
0.9 decoration radii from its trunk, so a decoration there never wraps round the tree; bigger decorations (a tree with fewer pixels) keep the
spots lower. On the phone the part above the highest spot is shaded ("the star’s place"). In the 180° view the spots reach
0.3 turn each way from the front, a little past the sides, so the sides of the tree are decorated too.

Changing the front or the 180°/360° choice places the spots again (the decorations hung so far stay on the same spot
numbers). A matrix or a flat model is not changed by any of this.

## Changes

- **Version 19:** the fixes of Decorate the tree 2.0, keeping the fixed spots: the whole round tree is used: the top fifth is no longer always kept for the star — a spot may go as high as the tree is wide enough for a decoration of that size (the phone shades the part above, "the star’s place"), and the front half (180°) reaches a little further round the sides (0.3 turn each way); on the krlights Megatree (an xLights Tree 180, 42 × 116) the highest spot went from 20 % to 5 % below the top, and the top fifth of the tree from 7 % to 27 % covered by decorations. **Colours for LEDs**: every colour goes through a gamma curve (2.2; 1.0 = off), dimming in linear light and a red/green/blue balance, with a 🎨 colour test on the settings page; the tree’s dim level is a setting (6 % of light). **Small decorations** (under about 12 pixels) are lit as one solid patch of their colour, and the size goes up to 200 %. **The wait**: while a phone waits before its next decorations it cannot pick spots, and the wait survives reloading the page. Decorations saved before the update keep their spot numbers (the spots of a round tree are placed again, so they may show at other places until the next party).

- **Version 18:** trees made as an xLights **Tree 180 / 270 / 90** get the right trunk (the centre of the circle through the lower pixels, not the middle of the box round them), so the spots go to the sides and higher up the tree, and the front and the round-tree drawing on the phones are right; a Tree 360 is unchanged.

- **Version 17:** 📊 statistics: each use by a visitor is reported to the host panel, which keeps them night by night (the most used apps of the night).

- **Version 16:** a round mega tree: the middle of the phone is the front of the real tree, with the visitors' left and right (the spots were turned a quarter round and mirrored); the front is set on the settings page while a white stripe shows it on the tree; the phones show only the front half (180°) or the whole tree with ◀ ▶ to turn it (360°), with an optional gold stripe where a visitor is looking; decorations are no longer mirrored on a round tree.

- **Version 15:** bug fixes: no request to EZPlayer can freeze the tree any more (each has a time limit, and the lease is opened again when frames are refused), and an error in one frame starts the game again instead of stopping the app; the decorations are never overwritten with empty ones when the show is still loading, and setting up is tried again. The overlay leases stay exclusive (PR #21).

- **Version 14:** the overlay leases are **exclusive** again, with the app token (as PR #21 made them; a later upload
  had undone it, giving "Could not light …: overlay: mode must be 'exclusive' or 'layer'"). A model another app is
  using is refused with that app's name.

- **Version 13:** ready for the theme packs (New Year, wedding, baptism, Easter, Halloween, Thanksgiving): a `theme.mjs` next to the app (empty here, so this Christmas app looks and plays exactly as before) and the small pictures of `sprites.mjs`.

- **Version 2:** the Hang button stays off until the app answers (3 s at most), so a status arriving in between cannot let a phone send a second bauble.

- **Version 3:** the spots are placed by the real positions of the tree's pixels, so a 360° mega tree is decorated
  all the way round with round baubles (before, the tree's grid was treated as a flat matrix, and a bauble could cover
  many strands). An optional star on top. Bauble size setting. Fixed: the countdown before the next bauble could
  freeze the phone's page (it drew itself in a loop).

- **Version 4:** a choice of decorations (bauble, candy cane, star, bell, present, snowflake, heart), drawn as shapes on
  the lights and on the phone; visitors can change the star's colour; the star's own colour is a setting.

- **Version 5:** effects: each decoration can glow, stay steady, blink, twinkle, pulse or turn rainbow; the star can
  twinkle, stay steady, blink, pulse, spin, sparkle or turn rainbow, chosen by the visitor who taps it.

- **Version 6:** the star can be a group of the show (for example "All Stars") or several models; before, only a single
  model worked, and with a group the star could not be changed from the phones.

- **Version 7:** a group made of submodels (for example the stars of two Baby Grand Illusions) lights only those submodels, not the whole models.

- **Version 8:** on a matrix the app draws a tree (triangle, trunk and star) and hangs the decorations on it, sized by
  the real distances so a wide matrix still gets a tree of tree shape, with no more decorations than fit. A flat model
  turned at an angle in the 3D layout (for example a matrix at 45°) is now seen as flat; before, it was taken for a round
  mega tree and its decorations were scattered.

- **Version 9:** up to 3 effects together, on a decoration and on the star (for example rainbow and blink, or spin and
  sparkle): their brightness multiplies, the glints add up and rainbow gives the colours. Tapping an effect on the phone
  adds it or takes it away.

- **Version 10:** a setting for how many effects a visitor can mix at once (1 to 6, 3 by default).

- **Version 11:** several decorations at once: tap several spots (up to **Decorations a visitor can hang at once**, 5
  by default), each with its own decoration, colour and effects, then one button hangs them all. The effects are now
  clearly different on the lights (blink fully off, pulse as a heartbeat, twinkle with white sparkles, glow breathing
  slowly), and several effects on one decoration or on the star take turns instead of multiplying (which made them
  look alike).

- **Version 12:** the tree's own colour: a setting for the colour the tree is lit in between the decorations (green by
  default; dim), and visitors can tap the tree on the phone to pick its colour (green, red, blue, white, gold, pink,
  purple, ice blue), waiting between changes like for the star. After the party it goes back to the settings' colour.
- **Version 20:** a tree drawn as a custom model can now be picked: the settings page lists every model (the matrices first, then the other models, decorated by where their pixels are) instead of saying "No matrix found"; a custom model drawn as a grid counts as a matrix too (the idea of PR #41).
- **Version 21:** reloading the page (pulling down by mistake) no longer starts the wait again: the phone now takes it from the app (when this phone may hang again, and when the star or the tree's colour was set), so it only shows the seconds really left. And **🧹 Empty the tree** on the settings page (under the colour test): every decoration off and the star and the tree back to their own colours, at once or after a party on the lights; the visitors may start again at once.
- **Version 22:** 🔍 from a deep test of every app: a full tree restored after a restart during its party now parties and starts again (it refused everyone for good); 🧹 Empty the tree also ends the star and tree-colour waits, and open phones drop their countdowns; a prop or group named like a built-in no longer breaks the setup.
- **Version 23:** during the owner's 🧹 party the status no longer says "The tree is full!": it says "Party on the lights, then the tree starts again empty." (seen in a live test on a real Megatree).
- **Version 24:** a game or use while the host panel is stopped is no longer lost: the app keeps up to 50 reports and sends them as soon as a host panel runs (as long as this app keeps running).
- **Version 25:** simpler settings: the settings page shows the few that matter first (the rest under ⚙️ More settings), the "🎉 When someone wins or loses" block folds away and shows each detail only when it applies, and the settings that only narrowed what visitors already choose on the phone are gone (the phone offers everything; a value saved before is ignored); the frames per second are the app's own.
- **Version 26:** 🔍 from a deep test of every app: the front angle is always one of the 15° steps, even from an absurd saved value; the settings page has its 💡 front, 🎨 colour test and 🧹 empty controls again (lost in the last version). The settings page shows a saved value of the wrong type as the default, and saving keeps a 0 where the minimum is below 0.
- **Version 27:** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 28:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone.
- **Version 29:** The shared player and phone page are ready for the "here" heartbeat of the games that wait for players (nothing changes in how this app works).
- **Version 30:** A model with a very big grid (a matrix or a custom model over 40,000 pixels) is shrunk to the pixel limit again: the limit had stopped working with the projector update, so such a model was drawn at full size, slowly.
- **Version 31:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 32:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); the size of the decorations is worked out from the tree's own pixels (the **Size** setting is gone), and besides the matrices any model with enough pixels can be picked as the tree; the show's groups come from the player (`/api/ezp/overlays/targets?groups=1`) instead of the xLights layout file; the matrix and the model fields of the settings page use the player's model picker.
- **Version 33:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
