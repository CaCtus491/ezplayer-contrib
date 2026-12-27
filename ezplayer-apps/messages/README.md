# Messages on the lights

*Made by Gregório Ribeiro (coristina).*

Visitors send a message (their own words or one you wrote), an effect of the season, or a drawing of their own, and
each is shown in turn on a place of the show: one or more matrices, and the house (messages along its icicles), all at
the same time, each with its own line. Between requests each place goes back to the show.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). The player creates an instance and gives it a token. Open the instance's settings page (the
gear on the Apps tile) on the home network so the models can be listed, add the places and Save. Settings are saved
to the instance's private `settings` document and re-read every few seconds.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## How it is built

A port of the feature in ShowPlay to the EZPlayer app runtime. Plain Node (22+), no dependencies.
- `game.mjs`: the rules and the drawing, with nothing about the player's API, so it can move to another way of talking
  to phones by changing only the other files;
- `setup.mjs`: the places (also turns older settings into places; the settings page uses the same file);
- `places.mjs`: each matrix place's model and lease; `house.mjs` and `ribbon.mjs`: the house places;
- `lights.mjs`: the font, the colours and the effects shared by the ShowPlay apps that draw on a matrix;
- `player.mjs`: the part that talks to the player, the same in every ShowPlay app (settings, the phones' events, the
  app's status, the statistics); here each place keeps its own leases, so it opens none itself;
- `main.mjs`: starts the two together; `page/` is the phones' page and `config/` the settings page.

The status carries `notices`: why a phone's last request was refused, keyed by its client id, so only that phone
shows it.

## Configure

- **Places**: the matrices (any model at least 8 x 5 pixels) and the house, each with its name, emoji and what it
  takes, and **✨ Everywhere** (see "Places").
- **Effects of**: Christmas, Halloween or other celebrations (17 effects in all, the ones of ShowPlay).
- **Pictures of every theme** (off: only the pictures of the theme above).
- **Visitors may write their own message**: on, with a word filter; off, they only pick from **Messages to pick
  from** (one a line, up to 40 letters).
- **Seconds** for a message (at least one full scroll), an effect and a drawing (15 each), and a picture (10).
- **Each phone waits** (20 s, whatever the place) and **most requests waiting** (10 in each place).
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## Use

The phone picks the place (when there are several) and a tab: **Message** (type or tap a ready message, pick a colour), **Picture** (one of 73 animated
GIFs: 29 for Halloween, 27 for Christmas, 17 for other celebrations), **Effect** (tap one) or **Draw** (paint
on a small grid with 9 colours, at most 32 x 32, stretched to the matrix). **Show it on the lights!** puts it in line;
the page says when it is next and when it is on.

## Places

One instance of the app lights **several places at the same time**, so there is no need to install it twice: up to
**8 places**, each a **matrix** (one model) or **the house** (icicle and outline models, see "Along the house"). Each
place has:
- a **name** and an **emoji** that visitors see (the name comes from the model, "MainMatrix" becomes "Main matrix";
  the house is "🏠 The house"), both easy to change;
- **what it takes**: a matrix messages, pictures, effects and/or drawings (tick them); the house messages only;
- **its own line of requests** and its own overlay lease(s): a long message going along the house never holds up a
  picture on a matrix. A matrix place holds one grid lease on its model, the house one lease per model (all
  exclusive, with the app token), only while that place shows something.

Two places can never share a model: the settings page will not save it, and the app does not run the second place
(its status says why). A place whose model is missing, too small or used by another app shows the problem in the status
(and on the settings page); the other places go on working.

On the phones, with more than one place, **Where** at the top lists the places (emoji, name, how many are waiting),
remembered on the phone; the tabs show only what that place takes. **✨ Everywhere** (a setting, off unless the
settings came from "both at once") puts one message in the line of every place that takes messages. With one place
the page looks as before. The wait between requests and the word filter are the same for the phone whatever the
place, and a request counts once in the statistics (the same keys as before).

On the settings page, **➕ Add a matrix** / **➕ Add the house**, ↑ ↓ to change the order (the order on the phones),
✕ to remove; each house place has its own **🏠 Show a test on the house**.

**Older settings** (version 8 and before) become places by themselves when the app reads them, with nothing to do:
"on the matrix" becomes one matrix place, "along the house" one house place with the same models and settings, "both at
once" a matrix place and a house place with **Everywhere** on. The settings page shows them as places; Save writes the
new form.

## Along the house

Messages can also scroll **along the house**: along the icicle models under the eaves, following the roofline, up and
down a gable and on along the garage, like the houses that write "MERRY CHRISTMAS" on their icicles. The house is a
place (see "Places"). Along the house only messages are shown (pictures, effects and drawings need a matrix); with the
house as the only place the phones' page says "🏠 Showing along the house".

- **The house: icicle models**, in order left to right (tap them in the list), and optional **outline models** one
  pixel high, which light in the colour of each letter passing under them. **Order**: by where they are (the default),
  or as listed (a list tapped from right to left is read from its other end). Every model reads left to right seen from
  the street, whichever way it is wired. **Swap left and right** only if the layout itself is drawn mirrored.
- **Parts that go back** (a side of the house, the corner of a porch): *every drop a letter column* (the default: the
  letters follow the eaves round the corners), or *squeezed as seen from straight in front* (only as wide as they look
  from the front; for a long side seen only from the front).
- **Letters**: the visitors pick the font (Classic, Blocky, Small, Wide, Tall) and the style (Normal, Bold, Italic,
  Outline, Underline) next to the colour; on a matrix and along the house. **Fonts visitors can pick** and **Styles visitors
  can pick** (More settings) keep only the ones you tick, everywhere; with one ticked the phones do not ask. Letters too tall for the lights use the next
  smaller font; hollow (outline) letters need 14 rows (a matrix of 16 rows or more) and are bold below that.
- Nothing to count or measure: the app reads where every pixel is (`targets?detail=nodes`), splits each icicle model
  into its drops, puts them in order along the house (a gap, like a door or the space before the garage, stays dark
  while the letters cross it) and counts each drop's rows from its own top, so the text follows the roofline.
- **Letter height**: the most common drop length (shorter drops show only the top rows of the letters), the shortest
  drop (letters always whole), or 3 to 12 rows. 7 rows or more use the big 5 x 8 letters (about 5 drops a letter),
  5 or 6 rows small 3 x 5 letters, 3 or 4 rows "dots".
- **Letter colours**: two colours, one letter each (red and green by default), one colour (the one the visitor
  picked) or rainbow.
- **Capital letters only** (off by default): every message along the house in capitals, however it was typed;
  capitals are easier to read on icicles, and visitors seldom think to type them.
- **Background on the icicles**: falling snow (flakes running down each drop), twinkle, rainbow, a steady colour or
  none, at a lower **brightness while a message goes by** (35 %) and full between messages.
- **While a message goes by**: the whole house shows it (the default), or **only the drops near the message**: the
  rest of the icicles go on with the show, and the message fades in and out over a few **drops each side** (10).
  The lights get the message with an alpha channel (RGBA leases, EZPlayer with alpha overlays; an older player shows
  it on the whole house). Keep **Between messages** on going back to the show with it.
- **Between messages**: the house goes back to the show (no lease), the background goes on, or the background with a
  rainbow sweeping along the house every 12 seconds.
- **Speed** (8 drops a second) and **times each message goes along the house** (once): a message goes from the right
  end to the left end and then the next one comes.
- **🏠 Show a test on the house** (settings page, on each house place, with its settings on the page, saved or not): for 60 seconds each
  icicle model lights in its own colour with its number (to check the order and that none is missing), then a sample
  text goes by; **⏹ Stop** ends it.

The app holds one overlay lease per house model (exclusive, with the app token) only while the house shows something.
A message counts once in the statistics wherever it shows.

## 🤖 AI check

Under ⚙️ More settings, **Check visitors' own messages with AI** sends each message a visitor wrote themselves (not the
show's ready messages) to Claude, Anthropic's AI, once it has passed the word filter. Claude is given your instructions
(the setting **What the AI is told**, a sensible default for a family Christmas show) and answers ok or not with a short
reason; anything that is not a clear ok is a no. Meanwhile the phone shows "🔎 Checking your message…", and its wait
before the next request has already started. An ok message goes in line; a refused one gets "That message cannot be
shown" on the phone, and the host panel's log (version 8 or later) shows the AI's reason. The same words sent again get
the same answer without asking again.

- **Anthropic API key**: made at console.anthropic.com. Give it a spending limit: the player's app settings can be read
  by anyone who reaches the player, so the key is not secret there.
- **Model**: `claude-opus-5-5` judges best; `claude-haiku-5-5` answers faster and costs far less.
- **Seconds to wait for its answer** (8) and **When the AI gives no answer**: refuse the message (the phone is asked to
  try again later) or show it on the word filter alone.
- **API address**: Anthropic's Messages API, or a proxy that speaks it.

The call is in `ai.mjs` (plain fetch, no SDK, so the app still needs no installing). Pictures, effects and drawings are
not checked: the first two are the show's own, and drawings would need an AI that looks at pictures.

## Events

Each carries `place` (a place id, or `all` for Everywhere; a page of an older version sends none: the first place that takes it). The page sends `text` (`text`, `color`), `gif` (`f`: a file name from `page/gifs/pack.json`), `fx` (`fx`), `draw` (`w`, `h`, `px`: one digit 0 to 8 a pixel).

## Pictures

The GIFs are the ones of the ShowPlay page, in `page/gifs/` with their list `pack.json` (name, theme, file), so the
phones load the thumbnails from the app's own page. The app reads the same files with `gif.mjs`, a small GIF reader
(animation, transparency, frame disposal; checked against Pillow on all 73 files), and shows the picture as big as fits
on the matrix, keeping its shape, in the middle, looping. A GIF added to the folder and to `pack.json` appears too.

## Left out of the original

Picking up to 3 pictures in a row (ShowPlay's page could queue three at once); here it is one at a time.

## Changes

- **Version 9:** 📍 **Places**: one instance lights several places at the same time, up to 8 matrices and the house, each with its own line of requests, its own leases, a name and an emoji for visitors and what it takes; a **Where** picker on the phones (with how many are waiting) and **✨ Everywhere** (one message in every place); two places can never share a model; a missing model only stops its own place. Older settings become places by themselves ("both at once": a matrix, the house and Everywhere). Along the house: every icicle model now reads left to right seen from the street (before, models listed from right to left came out mirrored and the text seemed to start at the far end), and parts going back are as wide as they look from the street.

- **Version 8:** 🏠 **Along the house**: messages can also scroll along the house's icicle models, following the roofline (gables included), with falling snow on the icicles and outline models lighting in the letters' colours; letter height found from the drops (most common, shortest, or fixed), two colours one letter each, rainbow sweeps between messages, and a **🏠 Show a test on the house** button on the settings page. "Where messages show": the matrix, along the house or both.

- **Version 7:** 📊 statistics: each use by a visitor is reported to the host panel, which keeps them night by night (the most used apps of the night).

- **Version 6:** bug fixes: no request to EZPlayer can freeze the game any more (each has a time limit, and the lease is opened again when frames are refused), and an error in one frame starts the game again instead of stopping the app; the word filter no longer blocks normal sentences ("as", "às", "kkkkk", "Nigeria"…) and catches "f*ck", "sh|t", "fu ck". The overlay leases stay exclusive (PR #21).

- **Version 5:** the overlay leases are **exclusive** again, with the app token, as PR #21 made them (a later upload had undone it: "Could not light …: overlay: mode must be 'exclusive' or 'layer'"). A model another app is using is refused with that app's name.

- **Version 4:** ready for the theme packs (New Year, wedding, baptism, Easter, Halloween, Thanksgiving): a `theme.mjs` next to the app (empty here, so this Christmas app looks and plays exactly as before) and the small pictures of `sprites.mjs`.

- **Version 2:** the **Picture** tab: the 73 animated GIFs of the ShowPlay page, filtered by the theme.

- **Version 3:** the word filter is much longer (Portuguese and English), sees through letters spaced out (`m e r d a`) and repeated letters (`fuuuck`), no longer joins separate words (so "por nossa senhora" passes), and a new setting **Extra blocked words** adds your own words (commas or one a line).
- **Version 10:** ✍️ the visitors pick the **letters**: font (Classic, Blocky, Small, Wide, Tall) and style (Normal, Bold, Italic, Outline, Underline), on a matrix and along the house (the classic letters are exactly as before). Along the house, **every drop is a letter column again by default**: version 9 squeezed the parts going back to the width they have seen from straight in front, so on a real house the porch corners went dark but one column and the text jumped over them; that is now the option *squeezed*, and every saved house goes back to every drop a column by itself.
- **Version 11:** 🔍 from a deep test of every app: a house model another app holds is reported on the settings page (it stayed dark in silence); a house lease given up after an error is closed at once (the model stayed dark ~10 s); the house test on a place not saved yet ends when the place is saved (two houses fought over the models); the test shows the number of a squeezed model; letters no longer repeat lower down on drops longer than 32 pixels; a ready message with two spaces in a row can be sent; the word filter catches a symbol inside a word (f.ck, sh-t), v for u and words cut in 3 to 5 pieces, and no longer blocks normal words that contain a blocked one (the name Dick, Scunthorpe, shitake, pussycat).
- **Version 12:** along the house the letters use at most 30 rows, so a 32-row drop keeps its underline or outline whole.
- **Version 13:** a game or use while the host panel is stopped is no longer lost: the app keeps up to 50 reports and sends them as soon as a host panel runs (as long as this app keeps running).
- **Version 14:** simpler settings: the settings page shows the few that matter first (the rest under ⚙️ More settings), the "🎉 When someone wins or loses" block folds away and shows each detail only when it applies, and the settings that only narrowed what visitors already choose on the phone are gone (the phone offers everything; a value saved before is ignored); the frames per second are the app's own.
- **Version 15:** 🔍 from a deep test of every app: a player name that is not text is ignored instead of stalling the game. The word filter reads look-alike letters (fullwidth, Cyrillic, Greek) as Latin and blocks a few more misspellings. The settings page shows a saved value of the wrong type as the default, and saving keeps a 0 where the minimum is below 0.
- **Version 16:** 📽️ a projector or a screen: the new setting "How the matrix is seen" (Auto, LED lights, a projector or a screen). When EZPlayer's Virtual Matrix (EZPlayer 0.7 and later: Settings, Virtual Matrix) shows the matrix as a picture, on a projector or a TV over HDMI, a window for LED panel software or a browser, Auto sees it by itself; the app then draws with more pixels and with smooth letters instead of the square blocks that suit LEDs.
- **Version 17:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone.
- **Version 18:** The shared player and phone page are ready for the "here" heartbeat of the games that wait for players (nothing changes in how this app works).
- **Version 19:** 🌐 a new setting, **Where visitors can use it** (under Access): both (as before), only phones on the show's Wi-Fi, or only through the show's page on the internet. Phones on the other one see a note saying where to open it, and what they send is not taken.
- **Version 20:** 💬 a **log of what visitors send** on the host panel (version 8 or later): every message, picture, effect and drawing, with the time, the phone (its page's own id; apps do not get the address), whether it came on the home network or through the internet, where it was asked for and what happened to it (sent to the lights, or the reason the phone was told). Messages are logged as typed, before the word filter. While no panel runs the app keeps the latest 200 and sends them when one does, apart from the 50 statistics reports.
- **Version 21:** 🤖 the **AI check** (under ⚙️ More settings): visitors' own messages that pass the word filter can be judged by Claude before they go in line, with your own instructions; the phone shows "🔎 Checking your message…" meanwhile, and the host panel's log shows the AI's reason. What to do when it gives no answer is a setting (refuse, or the word filter alone). Off by default.
- **Version 22:** what a phone is told is up to you: **What a phone is told when its message is blocked** (by the word filter or the AI check) and, with the AI check, **when the AI gave no answer** (for example "🎅 That one's on Santa's naughty list!" and "🧝 The elves are too busy to check messages right now"). The host panel's log still says which check blocked it.
- **Version 23:** **Capital letters only** on each house place: messages along the house in capitals, easier to read on icicles (off by default).
- **Version 24:** along the house, a message can take **only the drops near it**: the rest of the icicles go on with the show, and the message fades in and out over 10 drops (a setting) each side, instead of the whole house going dark while it goes by.
- **Version 25:** **Fonts visitors can pick** and **Styles visitors can pick**: only the ticked ones are offered (all by default); with only one, the phone does not ask (for example Classic Normal, the easiest to read on icicles).
- **Version 26:** a place's name made from its model's name is cleaned like a typed one (no < or >), so saving the settings twice gives the same.
- **Version 27:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); the matrix and the model fields of the settings page use the player's model picker.
- **Version 28:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
