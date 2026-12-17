# Star Map

*Made by Gregório Ribeiro (coristina).*

A **night sky** on a matrix of the show, drawn by the visitors. Each visitor hangs **one star with their first name**:
they pick a free spot on a small map of the sky on their phone, a kind of star and a colour. The new star **flies in**,
flares, and its name scrolls by once. The stars of the same night are joined by **faint constellation lines** (each
new star to the nearest star that arrived before it that night), so the street draws its own constellation. Every few
minutes the sky **shows tonight's constellation**: the lines glow one by one and its title scrolls ("Our street's
constellation"), while a little sleigh crosses the sky. In between, the show plays.

The sky is **kept from night to night**: the older nights are dimmer, and the oldest go.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). Open the instance's settings page on the home network, pick the matrix and Save.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## On the phone

Write your **first name**, **tap a free spot** on the map of the sky (or 🎲 let the phone pick one), choose your star
(**small**, **bright**, **twinkling** or a **shooting star**) and its **colour**, then **Hang my star!**

- A spot too close to one of tonight's stars, or on the moon, is refused (the phone shows the space kept round each of
  tonight's stars). A star of an **earlier night** never blocks a spot: it makes way for tonight's.
- 📱 **Tilt and shake** (optional, a setting): lean the phone to move your star around the map, then shake it (or tap
  the button) to hang it. It needs a phone with a motion sensor and the page opened in https; an iPhone asks once.
- ⌨️ The map also works with the arrow keys and Enter.
- Each phone waits before adding another star (300 s).

## Keeping it clean

- Names go through the **word filter** (a built-in Portuguese and English list, plus your own words).
- The filter also applies to the stars **already in the sky**: add a word or a name to **Extra blocked words** and that
  star disappears from the lights and the phones (and its spot is free again).

## The sky

- Kept in the instance's private `state` document, so it survives a restart of the app or of the computer (and is
  never overwritten with an empty sky when the player was not ready at start).
- A **night** runs from noon to noon, so a star hung after midnight belongs to the evening's constellation.
- **How many nights are kept** (30) and the **most stars kept** (300): the oldest go first.
- **Sky number**: change it (e.g. from 1 to 2 at the start of a season) to start a new, empty sky.

## Configure

- **Matrix**: any model at least 12 x 6.
- **Title** of the constellation ("Our street's constellation"; empty: no title) and its colour.
- **Show each new star at once** (on), **show tonight's constellation every … minutes** (5; 0: never), and the
  **words shown at those times while tonight has fewer than 2 stars** ("Add your star from your phone!"; empty: the
  lights stay with the show then).
- **The sky**: a moon (on), the sky slowly drifting from side to side (on), the faint lines all the time (on; off: only
  while the constellation is shown), the least space between two of tonight's stars (10 hundredths of the sky's height).
- **On the phone**: tilt and shake allowed (on), the waiting time.
- 📽️ **How the matrix is seen**, like the other apps.
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## Themes

`theme.mjs` holds the season: the sky's colours, the lines, the moon (crescent, full or none), what crosses the sky
(a sleigh, bats or nothing), the star colours, the names and emoji of the four kinds, the title and the words. Its
header lists the keys (e.g. Halloween: a full orange moon, bats, a purple sky).

## The body sensor

Not used: the sensor sees where people stand (across and how far), not their arms, so "reaching up to hang a star" can
not be seen, and walking to a spot is slower and less exact than a tap for a one-off choice.

## How it is built

Plain Node (22+), no dependencies: `game.mjs` (the sky, the rules, the drawing), `player.mjs` (the talking to the
player; the lease is only open while something is on the lights), `main.mjs`, and the shared modules.

## Changes

- **Version 1:** the first version.
- **Version 2:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are ignored); the matrix and the model fields of the settings page use the player's model picker. 🫧 At the end of a game it posts EZPlayer show inputs (`win`, `lose` and `end`, and `record` for a new best score) for the new **Show effects** app (bubbles, fog, snow…): on the Apps card, map Show effects' inputs to them.
- **Version 3:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
