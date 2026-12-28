# ⚔️ Light sabres

Each visitor takes one of the show's **moving heads**, picks a colour and steers its beam across the sky with their
phone, tilting it or with a finger on a pad, for a turn. One visitor a head: the others take a free one or wait in line
for theirs. Every beam stays inside the box the host set for its head, so no beam reaches the neighbours' windows.
Between turns the heads go back to the show.

## Install

Install the folder (or the contrib archive) from EZPlayer's Apps card, add an instance, and open its settings.
Made for EZPlayer with the apps framework (0.7.0-dev.6 or newer): moving heads need alpha (RGBA) overlays.

## How it is built

- `app.mjs`: the turns, the lines, the beam following the phone inside its box, the aim tool's head.
- `heads.mjs`: the heads from the player (`GET /api/ezp/moving-heads`: pan and tilt channels, colour wheel, dimmer,
  shutter) and from the layout (the channels' names, for the gobo and the prism; models that sit on a head's channels).
- `multi.mjs`: the player (settings, events, leases, status), on the player's app library. The app's own copy of
  `_shared/multi.mjs`, plus RGBA leases and the `limits` document (its header lists the differences).
- `_src/`: the pages' parts, built by `node build.mjs light-sabres` (see `../BUILDING.md`); `_src/aim.mjs` then adds the
  aim tool (`_src/aim.js`) to the settings page.

**How a head is written.** EZPlayer gives an xLights DMX moving head as a model of one node per channel (16 channels:
16 nodes; a node's first byte is the channel's value). The app holds an RGBA lease on the head while a visitor has it,
and holds every channel: those it steers, the host's fixed values, 0 for the rest, so the sequence cannot change the
focus or the frost mid turn. The channels left to the show (the lamp, by default) are clear (alpha 0) and keep what the
sequence gives them: the show can still turn the lamp off at the end of the night, mid turn too. Pan and tilt are
16-bit (coarse and fine channels). A model that sits on the same channels (a single
colour line on `@MH1:1`, `@MH2:1`... made to sequence the heads by hand) is written with the same values, or the later
one would win.

## Configure

- **🎯 Aim and limits** (on the settings page, on the home network): pick a head, press **Start aiming** (it lights
  white, or in the colour picked), drag on the square or use the arrows, and press **Left / Right / Top / Bottom edge
  here** where the beam should stop. **Trace the box** goes round it once. The box is saved at once (the private
  document `limits`, in pan and tilt values, not degrees: aiming the real head means no fixture's way of counting
  degrees matters). **A head without all four edges is not offered to visitors.** Left is where the visitor's finger
  at the left of the pad points the beam, top where the top does. **Try a channel** sets one channel while aiming, to
  find the values of the gobos, the prism and the flash.
  **Heads that should share a box** (the same fixture, hung the same way): tick them under **Aim together with**.
  They follow the aim tool as one, and every edge set goes to them all. **Copy this box to the ticked heads** copies a
  box already set. Trace the box on each afterwards: a head hung a little differently points a little differently.
  The page says whether the head is following: the edges can be set only while the app confirms it moves that head
  (the app runs only while its instance is enabled and inside its schedule; the default is 19:00 to 23:59).
- **Lights visitors can take**: one a line, `name | moving head`; empty: every moving head, named Beam 1, Beam 2...
- **Turns**: seconds of a turn (60), a turn ends when the light stands still (20 s), each phone waits before taking
  a light again (10 s), most waiting for one light (5; 0: no line).
- **How visitors steer**: inside the box (above), or **the sky seen from above**: the middle of the round pad is
  straight up, the top leans the beam away from someone in front of the show, and it leans up to the degrees set (45), the
  same in every direction; a phone held as a hilt leans the beam degree for degree. The directions come from the layout
  (**Turn the directions** corrects them) and the boxes are not used. The head takes the shortest way and can circle, but
  its pan has an end: circle after circle, it swings round once when it gets there.
- **The beam**: brightness (the dimmer channel), how quickly it follows the phone, the **shutter value for a steady
  beam** (255; if the beam flashes, the value is in the fixture's strobe range), **channels held at a value**
  while a visitor has a light (`5=0, 13=128`: the speed at its fastest, the focus; every other channel the app does not
  steer is held at 0), and **channels left to the show** (`Lamp`: names as in xLights, or numbers).
- **Extras for visitors**, each off until switched on: ⚡ **flash** (the shutter channel at a value while a button is
  held), **patterns** (gobos: `name = value` lines), 🔷 **prism** (a value on the prism channel).

## A wand takes the lights

Two show inputs (map them on the Apps card) let a magic wand take the heads:

- `takeover` (object) `{ models?, colour?, secs? }`: takes those heads (all of them without `models`) in the wheel colour
  nearest `colour` (white by default), with a steady beam, for `secs` seconds (15). A visitor's turn on them ends with a
  note, and their lines wait. Another takeover while one lasts makes it longer. The Spells app sends this when a spell
  hits the heads (a rule there, e.g. circle-flick on the `Garage MH` group, sending `spells/sabres` with the group's models).
- `pose` (object) `{ yaw, pitch, on }`: the wand, from UWB Wand or the Wand Simulator (`wand/pose`, `wand-sim/pose`).
  While a takeover lasts, every head it holds points the way the wand points: parallel beams, steered as the sky from
  above (yaw 0 is towards the show, **Turn the directions** applies), never leaning past **the most lean** and never
  outside a head's box when it has one. A wand not heard from for 2 s leaves the beams where they point.

Only heads the layout says how they point can follow the wand (as for the sky from above), in either way of steering.

## Events

- `{ type: 'take', h: '<head>', c: <colour> }`: take a head (or wait in line for it).
- `{ type: 'aimAt', x, y }`: where the beam goes, 0..1 across and down the box (about 12 a second at most).
- `{ type: 'fx', c?, strobe?, gobo?, prism? }`: the colour, the flash (held), a pattern, the prism.
- `{ type: 'leave' }`: let go of the head, or leave the line.

The status has the heads (`id`, `n`, `ok`, `setup`, `now: { id, left, until }`, `queue`, `colours`), the extras on,
and `notes` (a note for a phone: the turn ended, the host took the light).

## Changes

- **Version 11:** a wand can take the lights: the `takeover` and `pose` show inputs (above). Up to 30 events a second from
  one sender, for the wand's 20 poses a second.
- **Version 10:** **Centre** makes the way the phone is held now straight up (seen from above), and the seconds left are next
  to **Let go**.
- **Version 9:** while a visitor has a light, the lights to pick give way to its name and **Let go**, at the top.
- **Version 8:** a second way to steer, the sky seen from above. In a box that crosses straight up, left and right turned
  the head on the spot in the middle and were swapped between the top and the bottom.
- **Version 7:** the phone is the hilt: the beam goes the way its top edge is swung, left and right too (it was the
  phone's roll), and twisting it in the hand does nothing. **Centre my sabre** is above the pad.
- **Version 6:** tilting the phone 60° (not 25°) from the middle reaches the edge of the box, and the beam no longer
  jumps when the phone passes upright.
- **Version 5:** on EZPlayer's apps framework (the player's app library, the shared build; the frame rate and where
  visitors can use the app are the player's settings now). The beam stays on instead of flashing: the shutter is held at
  its own setting (255), not at the layout's "on" value, which was a strobe speed on the show's heads. A visitor whose
  page closes gives the light to the next in line at once.
- **Version 4:** the app holds every channel of a head during a turn (0 unless steered or fixed), so the sequence no
  longer changes the focus, frost or gobo under a visitor; only the channels left to the show (the lamp) follow it.
- **Version 3:** aim several heads together (one box for them all), and copy a head's box to others.
- **Version 2:** the aim tool sets an edge only while the app confirms the head follows it, and says when the app
  is not running (the instance off, or outside its schedule): edges set with the app stopped were set blind. The
  head follows the aim tool closely (10 times a second). A box with only some edges set no longer sends a broken
  position, and the app ignores one.
- **Version 1:** the first: moving heads steered by tilting the phone or a finger on a pad, a colour from the head's
  wheel, a turn each with a line per head, the aim tool and its boxes, flash, patterns and prism.
