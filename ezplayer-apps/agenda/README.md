# 🗓️ Agenda

*Made by Gregório Ribeiro (coristina).*

**One page to give every app its times.** Agenda's settings page lists the player's default times and every app
instance, and sets each one's times with the player's **own schedules** (the same ones as on the Apps card). So the
times keep working even when Agenda itself is off. On top of that, Agenda adds **dates**: an app only from 1 Dec to
6 Jan, every year. Dates are Agenda's own, so they only work while Agenda runs.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). Make an instance, set it to **Always** and switch it on, then open its settings page **on the
home network** (through the cloud the page says so: the apps and their schedules are only reachable at home).

## The settings page

- **Quick presets**: *Evenings 18:00–23:00 every day* and *Weekends 10:00–22:00* fill in the default times;
  *Every app follows the default* sets every app back to the default. Nothing changes until you Save.
- **Default times**: rows of days (every day, Fri and Sat, Sat and Sun, Mon to Fri, Sun to Thu or one day), from and
  until. **Save the default**. No rows means always.
- **Apps**: one card per instance, with its icon, title and state (running, not scheduled now, disabled…), an **On**
  box, and **Follows the default**, **Always** or **Its own times** (rows like the default's). **Copy these times to
  all apps** gives the same times to every other app. **Save** per app, or **Save all** at the bottom.
- **Only from … to …** (per app): the dates, every year, both days included; a range may cross the new year
  (1 Dec to 6 Jan). Not offered for Agenda itself.
- **This week**: a bar per app for each day, Monday to Sunday, with the times on the page (also the ones not saved
  yet); an app that is off is shown faded.
- Times are 00:00 to 24:00. A window past midnight (18:00 to 02:00) is saved as two: 18:00–24:00 on its days and
  00:00–02:00 on the next days (the player's type for app windows does not promise times past 24:00).

## Dates

Every minute the Agenda process reads its private document `plan` and switches each app listed there **on** when
its dates start and **off** when they end, by the local date of the player computer. It acts only when what the dates
say **changes** (the day a range starts or ends, or when you change an app's dates): an app you switch on or off by
hand inside its dates (the host panel, the theme of the night, the Apps card) stays as you put it until its next date
change, and Agenda's status names it. What it applied last is kept in its private document `applied`, so a restart
does not undo a change made by hand. It logs each change, never touches an app that has no dates and never touches
itself. Keep Agenda on **Always** (the page warns when it is not), or the dates are only kept while
Agenda happens to be on.

Agenda's status says how many apps have dates and when the next change is ("Agenda: 2 apps with dates, next change
Tue 1 Dec (pong on)"). Its page for visitors shows **What's on today**: each app that is on today and its times.

## 🤖 Automatic mode (show scheduler)

Instead of fixed times only, Agenda can pick **which app is on**, by the time of night and how busy the street is.
Under **🤖 Automatic** on the settings page:

- **Automatic mode** on or off (off by default; settings saved before version 6 behave exactly as before).
- **The rotation**: tick the apps that take part. Each has a **weight** (1–10: an app of weight 3 is picked three times
  as often as one of weight 1), **good for groups**, **only between hh:mm and hh:mm** (may cross midnight) and **at
  least N phones** (only picked when that many phones are playing). Agenda itself and the host panel are never in it.
- **Keep each app on for at least N minutes**, **switch to the next app after N minutes** (0 = never; while people
  are playing it waits up to 5 minutes more for them to finish), **when nobody plays the app for N minutes, the next
  one**, **busy from N phones** (then the apps good for groups come first, and a game that is not one gives way to one
  that is), and **quiet hours** (no app of the rotation).

How busy the street is: the number of phones playing each running app, from the apps' own statuses (the same
"players now" the host panel shows), all apps together. Every 15 seconds Agenda keeps **one** app of the rotation on and
the others off (the player's own on/off switch, like the host panel's), picking by the weights in turn (a smooth
weighted round robin, so the turns are even and predictable).

- **Fixed times win**: while an app that is *not* in the rotation is on and has **its own times** that say now, every
  rotation app is off; the rotation only fills the free time. (Apps that follow the default or are on Always do not count,
  nor do Agenda and the host panel.) A rotation app is also only picked inside its own times and dates.
- **By hand**: switching a rotation app on by hand (the host panel, the Apps card) makes it the current app; switching the
  current app off skips it. During the quiet hours and fixed times the rotation apps stay off.
- **Turned off** (or an app taken out of the rotation): every app gets back the on/off it had before the automatic mode
  first switched it (unless it was switched by hand since), and Agenda works as without it. While the mode is on, the
  dates of a rotation app only say when it may be picked.
- The box at the top of the section shows **what it does now and why, and what comes next, at about what time and why**
  (e.g. "Next: 🎲 Snake at about 21:40, when it was on for 30 min"), and how many phones are playing. Agenda's status says
  the same.

It keeps what it needs in its private document `autoState` (the settings are in `auto`). Like the dates, it only works
while Agenda runs.

## Building

The visitors' page is built like every app's; the settings page is Agenda's own (`_src/agenda.html`), so after the
usual build run the second step, which replaces the generic settings page with it (filled in with the name and icon
of `ezapp.json`, the colours of `theme.mjs` and the rules of `plan.mjs` and `auto.mjs`; the build step runs it by itself):

```
node agenda/_src/config.mjs agenda
```

(from the `ezplayer-apps` folder). Do the same for each theme-pack copy, e.g. `node agenda/_src/config.mjs ../ezplayer-apps-halloween/halloween-agenda`.

## Files

- `main.mjs`: the date enforcer and the status.
- `plan.mjs`: the rules (time windows, dates), shared by the process, the settings page and the tests.
- `auto.mjs`: the automatic mode (its settings and the choice), shared the same way.
- `theme.mjs`: title, icon and colours (empty for Christmas; a theme pack sets its own).
- `_src/agenda.html`, `_src/config.mjs`: the settings page and its build step; `_src/page.*`, `_src/config.json`:
  the visitors' page.

## Changes

- **Version 1:** first version.
- **Version 2:** Agenda no longer fights the host panel: it switches an app only when its dates say so change (the day a range starts or ends, or a change of its dates), so an app switched on or off by hand inside its dates (the host panel, the theme of the night) stays as it was put until its next date change, also after a restart of Agenda (what it applied is kept in the private document `applied`); the status names such apps.
- **Version 3:** 🔍 from a deep test of every app: settings page rebuilt (it was missing a part of the agenda code).
- **Version 4:** 🔍 from a test of everything: the settings page no longer shows or saves an odd saved matrix as "[object Object]", and long model names or long words no longer make the pages wider than a phone; app names such as "constructor" no longer hide an app from What's on today.
- **Version 5:** The shared player and phone page are ready for the "here" heartbeat of the games that wait for players (nothing changes in how this app works).
- **Version 6:** 🤖 **Automatic mode** (a show scheduler, off by default): Agenda picks which app of a rotation is on by the time of night and how many phones are playing: weights, "good for groups", "only between" and "at least N phones" per app, keep on for at least / switch after N minutes, nobody playing → the next app, busy → group games first, and quiet hours. Fixed times of the other apps win (the rotation fills the free time); turned off, every app gets back what it was. The settings page shows what it does now, what comes next and why. Settings saved before behave exactly as before.
- **Version 7:** Uses EZPlayer's apps framework: who can open it is the instance's exposure on the Apps card, and the **frames per second** setting is gone (a value saved before is ignored); nothing changes in how agenda works.
- **Version 8:** The page is built in the same shell as the other apps (it says "here" only on EZPlayer builds from before the apps framework, where the player does not tell the apps which pages are open); nothing changes in how this app works.
