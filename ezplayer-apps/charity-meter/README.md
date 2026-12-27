# 💝 Charity Meter

*Made by Gregório Ribeiro (coristina).*

A goal meter on the lights for a charity collection the show's host runs: a donation box at the gate, a table, a
collection for a local cause. The meter fills on the house's real models and / or a matrix; every new amount and
every milestone (25, 50, 75 %) is celebrated, and at 100 % there is a big party with "Thank you!". Visitors see the
cause, the goal and where to give on their phones, and can send a "💖 I gave!" sparkle to the lights.

**The app handles no money at all.** There are no payments, no payment links and no card fields anywhere. The host
types the amounts given in person on the settings page; visitors never type an amount, and nothing about them is kept.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at
this folder (the one holding `ezapp.json`). The player creates an instance and gives it a token. Open the instance's
settings page (the gear on the Apps tile) on the home network, so the models can be listed, pick the models and / or
a matrix, and Save. Settings are saved to the instance's private `settings` document and re-read every few seconds.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## The host: given so far

The settings page has a **💶 Given so far** box: type an amount and **➕ Add** (or Enter), or tap a quick button
(**➕ €5**, **➕ €10**… from the *quick buttons* setting). **✎ Set the total** corrects it (asked first; no
celebration when it goes down), **↶ Undo** takes back the last change. The box shows the total, the percent and the
cheers of the night. The buttons write the private `raised` document (`{ total, prev, add, n }`, read again just
before each change, so two pages open at once add up); the app reads it twice a second and keeps it across restarts
(a restart celebrates nothing again).

## On the lights

- **The models** (optional): one progress bar left to right across all the models picked, as in the layout (as in
  Light DJ). Empty is a dim glow in the *empty* colour, given is the meter's colour with a soft shimmer and a bright
  front; the 25 / 50 / 75 % marks glow faintly.
- **A matrix** (optional): the meter in one of five looks: 🎄 a **tree** filling with lights from the bottom (its
  star shines at the goal), 🌡️ a **thermometer**, a row of ❤️ **hearts** or ⭐ **stars** filling one by one, or a
  **bar**; with the percent (or the amount) beside it when there is room. A matrix 24 pixels high or more scrolls
  "cause: €450 of €1000 (45%) * where to give" under the meter; a lower one scrolls it over the meter at the start
  of a showing and then once a minute. On the lights € is written EUR (£ GBP, ¥ JPY…): the lights' font has plain
  letters only.
- The meter always **fills smoothly**: from empty when it comes on, and from the old amount to the new one.
- **Celebrations**: a new amount: the light runs up the meter, sparkles, and "+€50! Now €450 of €1000" scrolls; a
  milestone: colour bursts, a band of colours sweeping the models, confetti and "50% of the goal! €500 raised for…";
  the goal: fireworks, a rainbow meter breathing softly, confetti and "Thank you! Goal reached! €1000 raised for…".
  Celebrations come one after another; amounts typed during one are added up into the next. No flashing: the party
  breathes once a second at most.
- **When it shows**: every few minutes (5) for some seconds (30), or all the time (0 minutes). Celebrations and cheers
  show it at once, and the next showing then waits its minutes. Models and the matrix are only leased while the meter
  shows (exclusive overlay leases, as in every ShowPlay app), so the show plays meanwhile.

## On the phones

The cause, a progress bar, "€450 of €1000" and the percent (only what the settings allow), the celebration of the
moment, **📍 Where to give** (the host's plain text, never a link: a web address typed there is taken out), and:

- **💖 I gave!**: a short sparkle on the lights (pink and white twinkles; many cheers close together make one bigger
  sparkle). Each phone waits 30 s before cheering again. Nothing is sent but `{ type: 'cheer' }`: no name, no amount.
  When the meter is off, a cheer shows it for 6 seconds (a setting).
- **📱 Shake to cheer** (a setting, the visitor switches it on): a shake is the same cheer. Phones only give their
  motion sensor to a page opened in https (the show's cloud link); on an iPhone the visitor allows Motion once.
- **🧍 The body sensor** (a setting, with a sensor's address): a step towards the lights is a cheer, at most one every
  5 seconds. It is the natural gesture of walking up to the lights or the box after giving, it needs no phone at all,
  and it stays anonymous: the radar sees only where people stand. (Moving left and right does nothing here: a meter has
  nothing to steer.)

## Settings

- **The collection**: the cause's name, the goal, the currency symbol (€) and whether it goes before or after the
  amount, **what is shown** (the amount and the percent, only the amount, or only the percent: then the amounts never
  reach the phones or the lights), **where to give**, the host's box, the quick buttons.
- **On the lights**: the models (lines `icon name | models or groups`, as in the props app; tap the show's models
  and groups under the box), the look on the matrix, the colours (meter, empty part, words), the words of the party
  ("Thank you!").
- **Celebrations**: every new amount (on), the milestones 25 / 50 / 75 %, the big party at 100 %, seconds of a
  celebration (8) and of the party (30).
- **When the meter shows**: every … minutes (5; 0 = all the time), for … seconds (30).
- **Cheers**: on or off, the wait per phone (30 s), a cheer shows the meter, 📱 shake, 🧍 the body sensor, and the
  body sensor's address and area.
- **How the matrix is seen**.
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## How it is built

Plain Node (22+), no dependencies.
- `game.mjs`: the meter: the host's document (`onLive`), the celebrations, the showings, the cheers, the smooth fill,
  the drawing on the models (`modelBytes`) and on the matrix (`render`); no player API;
- `app.mjs`: the meter on the show's models: where each pixel is (`models.mjs`, as the props app), and the frames;
- `multi.mjs`: the part that talks to the player, the same as in the props apps: settings, the phones' events, one
  exclusive overlay lease per model while the meter shows (closed when it goes off), the status, the private `raised`
  document;
- `lights.mjs`: the scrolling words and the party effects; `sensor.mjs`: the body sensor; `theme.mjs`: the theme (see
  its header for the keys: the name, the cause, the default look and colours, the sparkles' palette, the party's
  effects, the words);
- `page/` is the phones' page and `config/` the settings page (`_src/host_buttons.mjs` adds the host's box after each
  build).

## Events

The page sends `cheer` with `how`: `tap` or `shake`. Nothing else.

## Changes

- **Version 1:** the first version: a goal meter on the models and / or a matrix (tree, thermometer, hearts, stars,
  bar), the host's box for the amounts given, celebrations at each amount and milestone, a party at 100 %, showings
  every few minutes, and the phones' cheer (tap, shake, the body sensor).
- **Version 2:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame
  rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the
  settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are
  ignored); the show's groups come from the player (`/api/ezp/overlays/targets?groups=1`) instead of the xLights layout
  file; the matrix and the model fields of the settings page use the player's model picker.
- **Version 3:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
