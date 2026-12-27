# Host panel

*Made by Gregório Ribeiro (coristina).*

One page for **whoever runs the show**: every app of the player on one screen, what it is doing, how many people
play it right now, and buttons to switch it. Plus the **theme of the night**: one tap to switch on the apps of a theme
(Christmas, Halloween, Wedding...) and switch off the ShowPlay apps of the other themes.

The panel is the instance's **settings page** (the gear on the Apps tile, or `/apps/<instance>/config/`), which the
player serves even while the instance is stopped. There is no visitors' page. The same page opened as
`/apps/<instance>/config/#projector` is the **📽️ projector screen** (below).

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). Open the instance's settings page **on the home network**: the panel uses the player's owner
API (`/api/ezp/apps`), which is only offered there. Through the show's cloud page it only says "Open this page on the
home network". Bookmark it on the phone or tablet you use to run the show.

## On the panel

- A **summary**: how many apps are running, stopped, and not scheduled now (on, but outside their schedule).
- A **card per app instance**: icon, title, app name, its theme, a coloured **state** (Running, Starting, Stopped,
  Failed, App missing, Off, Not scheduled now), **players now** (from the app's own status), its status message and
  when it last said something. Buttons: **Switch on / off** (whether the player runs it at all), **Start**, **Stop**,
  **Restart**, **Visitors' page** and **Settings**. The last lines of its log are under the card.
- A **filter**: all apps, running, not running.
- Everything updates every 3 seconds.

## Theme of the night

Pick a theme and tap **Show what changes**: the panel lists the apps it will switch on and off, and the apps it
leaves alone. Nothing happens until **Yes**. It switches on the ShowPlay apps of that theme and switches off the
ShowPlay apps of the other themes (a pack app's id starts with the pack's name, e.g. `halloween-pong`; the Christmas
apps have no prefix). Apps that are not part of a theme are never touched: this panel, the agenda, and any app that
is not from ShowPlay. Switched-on apps start by themselves (inside their schedule).

The ShowPlay app ids are put into the page when it is built (see below), so build it again when a ShowPlay app is added.

## 📽️ Projector screen

A big screen for a **projector or a TV beside the lights**, made to be read from the street: tap **📽️ Open the projector
screen** on the panel, or open `http://127.0.0.1:3000/apps/<instance>/config/#projector` on the computer connected to the
projector (usually the EZPlayer computer itself, over HDMI), move the window to that display and press F11 (or click it).
It needs no one at it:

- It **follows the app being played**: the running app with the most people in it now (a game just over stays about 40
  seconds, for its results; another app takes the screen only when it is clearly busier). The host can also **pin** one app.
- For that app: its icon and name, what it is doing (join now, playing, game over), its message, **who plays**, **whose
  turn**, the **scores**, the **winner**, the **waiting line** and "starts in … s", and a **big QR code** with the short
  address of its visitors' page, so phones join from the street. The card and table games get their own table: poker
  (chips, bets, folded, the pot and the cards on the table), sueca, briscola and hearts (cards left, the trick, trumps, the
  team scores), scopa, donkey, crazy eights (the card on the pile, the suit), blackjack (chips, bets, the dealer's cards),
  lucky dice (the dice), memory and tug of war (the teams), ladders and slides, race to the star, the charity meter (a bar)…
  Any other app shows the common parts of its status: players, names, scores, turn, line, message.
- Optionally the **lights' own picture** beside it: EZPlayer's Virtual Matrix of a model (`/matrix?model=NAME`, EZPlayer
  0.7 or later; pick the model in the settings below).
- When **nothing is played**: "Play with the lights tonight!" and the apps on now, each with its QR code, a page at a
  time (6 on a wide screen, 4 on a 4:3 one), changing every 12 seconds.
- The **look of the night**: the colours, greeting and falling snow (confetti, petals, bats, leaves…) of the theme of the
  night, which is the theme most of the switched-on apps are from (or the one picked below).
- 16:9 and 4:3 layouts (picked from the screen, or set), huge letters, high contrast, a clock. If the player stops
  answering it says "Reconnecting…", keeps what it shows and goes on by itself when the player is back.
- **Nothing private**: only what the app's status already shows every phone, and only the parts listed above; never a
  phone's id, a hand of cards (they are scrambled for their phone anyway), a phone's own notices or a photo. Names are
  shown as text, cut to 24 characters.

**Projector screen settings** (on the panel, kept in the private document `projector`):

- **The address phones open**: the QR codes open `<address>/apps/<app instance>/`. Give the player's address on the
  show's Wi-Fi as phones reach it, e.g. `http://192.168.1.10:3000`; empty means the projector page's own address, which is
  not usable when it was opened as `127.0.0.1` (the screen then says to set it, instead of showing a useless code).
- **It shows**: automatic (the app being played) or always one app.
- **Look**: the theme of the night (from the apps switched on) or a theme picked.
- **The lights' picture beside it**: none, or a model (the list comes from the player).
- **Screen shape**: automatic, wide 16:9 or 4:3.

A screen that is open takes new settings within 10 seconds. The QR codes are made by `qr.mjs` (the same file as the photo
wall's) and the statuses are read by `projview.mjs`; both are put into the page when it is built.

## 💬 Messages from visitors

The Messages app (version 20 or later) reports every request a visitor sends: a message, a picture, an effect or a
drawing, sent to the lights or refused, and the panel keeps the latest 2000 in its private document `msglog`
(`msglog-store.mjs`). The page shows them newest first, refreshing every few seconds: the time, the phone, 🏠 home network
or ☁️ through the internet, what was sent (the words as typed, before the word filter, or the drawing itself), where it was
asked for and what happened (the reason the phone was told when it was refused). **All / Sent to the lights / Refused**
filter the list, a tap on a phone shows only that phone, and **⬇️ Download (CSV)** gives the whole log.

A phone is the visitor's browser: the id its page keeps (a new one after clearing the site's data or in a private
window). Apps are not given the visitor's address, so the log cannot show it.

## 📊 Statistics

While the panel runs, every ShowPlay app reports to it (`stats.mjs` in each app): **a game played** (its players, the winner,
whether the computer won, and the scores) and **each use of an app** (a message, a picture, a decoration, a photo, a door of the
calendar, a song…). The panel keeps them in its private document `stats`, night by night, and the settings page shows:

- for any night ("Tonight" first): games played, players, uses, and **the most used apps** in order, with each game's **top score of
  the night** and who made it, and how many games people and the computer won;
- **when it was busy**: games and uses per hour, in the order of the night;
- **the whole season**: totals per app, the nights each was used and the **record of the season**;
- **⬇️ Download (CSV)**: every night and app, for a spreadsheet.

Under **Statistics settings**: when a night ends (06:00 by default, so a show past midnight is one night), whether to keep the
players' names (off: only the scores), and **Start a new season** (clears everything, asked inside the page).

Keep the panel **on during the show**: what happens while it is off is not counted (the games themselves are never slowed: a
missing panel is simply skipped). It counts the apps' reports only (events from `app:<instance>`), on the home network.
The last 400 nights and the latest 300 games in detail are kept.

## The app itself

`main.mjs` does almost nothing: it publishes the status `{ phase: 'idle', message: 'Host panel ready', players: [] }`
every 30 seconds and stops on SIGTERM. No lease, no events, no lights.

## Building

The panel is not the usual field form, so `config/index.html` is made from `_src/panel.html` by `_src/make_panel.mjs`,
which the build runs after its own step (that writes a field form there, and a `page/` that make_panel removes). From
`ezplayer-apps/`:

```
node build.mjs host-panel
```

make_panel puts in the title and icon (from `_src/config.json`), the accent colour and the theme picked first (from
`theme.mjs`: `key`, `colour`), the themes with their colours and greetings and the ids of every ShowPlay app that is
part of a theme (from `_src/catalog.json`; add a new app's id there so the theme of the night switches it too), and
the projector screen (`_src/projector.css`, `_src/projector.js`, `qr.mjs`, `projview.mjs`).

## Theme packs

Each pack version (`ezplayer-apps-<pack>/<pack>-host-panel`) is the same panel with the pack's title, icon and
colour; its theme of the night starts on its own pack.

## Changes

- **Version 3:** the theme of the night knows Decorate the tree 2.0 (decorate-the-tree-2 and its pack versions).

- **Version 2:** 📊 statistics: every app reports games (players, winner, scores) and uses; the panel keeps them night by night and shows the most used apps, the top scores of the night, when it was busy, the season and a CSV download.

- **Version 1:** first version.
- **Version 4:** 🔍 from a deep test of every app: the CSV no longer turns a name starting with = + - @ into a spreadsheet formula; a damaged statistics document is repaired on reading (a damaged entry stopped every later count), and old nights are pruned on every event.
- **Version 5:** the panel page warns when the panel's own process is stopped (then nothing is counted), with a button to start it; the apps now keep the reports they could not send while the panel was stopped and send them when it runs, and those count at the time they happened.
- **Version 6:** 🔍 from a deep test of every app: statistics no longer break on an app named "constructor" or a "what" like "toString" (new or saved); the theme of the night lists jokes too.
- **Version 7:** the statistics know the new card games (blackjack, crazy-eights, memory, sueca, briscola, hearts, scopa, donkey, poker) and their theme packs.
- **Version 8:** 💬 **Messages from visitors**: what visitors send to the Messages app (version 20 or later), newest first: time, phone, 🏠 home network or ☁️ internet, the words (as typed, before the word filter), picture, effect or the drawing itself, where it was asked for and what happened (sent to the lights, or why not). Filter by sent / refused, tap a phone to see only that phone, and a CSV download. Kept in the private document `msglog` (the latest 2000, `msglog-store.mjs`).
- **Version 9:** 📽️ **Projector screen** (`config/#projector`, a button on the panel): a full-screen page for a projector or a TV beside the lights, with no one at it. It follows the app being played (or one the host pins) and shows, big enough to read from the street, its icon and name, who plays, whose turn, the scores, the winner and the waiting line (per-game tables for the card and table games), a big QR code and short address to its visitors' page, and optionally the lights' own picture from EZPlayer's Virtual Matrix beside it; when nothing is played, the apps on tonight with their QR codes. The look follows the theme of the night; 16:9 and 4:3; reconnects by itself; shows only what every phone already sees. Settings: the address phones open, follow or pin, look, matrix model, screen shape.
- **Version 10:** Uses EZPlayer's apps framework, like every ShowPlay app now (nothing changes in how the panel works); the README and the comments no longer point to build tools that are not in this repository.
- **Version 11:** the theme of the night also knows the four new apps: 🎶 **Beat Catcher**, 🎤 **Sing-Along Lyrics**, 🌟 **Wish Tree** and 🎁 **Present Stack** (and their season versions).
- **Version 12:** the theme of the night also knows ✏️ **Draw & Guess**.
