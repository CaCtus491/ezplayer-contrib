# Show effects

*Made by Gregório Ribeiro (coristina).*

The show's machines (bubbles, fog, snow, confetti, their own lights) in one app, started by **show inputs**: a game
posts `win` when someone wins, fun posts `snow` when a visitor asks for snow, a button on a show board posts `trigger`.
On the Apps card you say which senders drive this app's inputs; here you say what each input starts: which machine, in
which mode and colour, for how long. The machines' addresses, DMX channels and safety limits live here only, once,
instead of in every game.

It has nothing for visitors: set its instance to **Local only**. Its visitors' page only shows whether each machine is
ready.

## Install

In the player (EZPlayer with the apps framework), open the Apps tile and install from the contrib repository, or point
it at this folder (the one holding `ezapp.json`). Open the instance's settings page (the gear on the Apps tile) on the
home network, set up **Machine 1** (a web address is the easiest) and Save. Then map the inputs (below).

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: those players have no show inputs, so the games send theirs straight to this app (no mapping needed) and there are no Inputs on the Apps card; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## Quick start: a win in any game starts the bubble machine

1. **Machine 1**: how the app reaches it (for example a smart plug's two web addresses) and the seconds it runs.
   Save, then press **▶ Test it**: the machine must start and stop.
2. **Rules**: rule 1 is on by default, `win` → Machine 1 (rule 2: `snow` → Machine 1).
3. **The Apps card**: in this instance's settings, under **Inputs**, give the input **win** its senders: each game
   posts `<its instance name>/win` (for example `snake/win`). The easiest way: play a game once, so the player has
   heard its input, then pick it from the list. The **Inputs** section under **Options** shows every sender heard,
   with the instance that sent it.

## The inputs

| Input | Kind | Who sends it | Its value |
| --- | --- | --- | --- |
| `win` | object | the games, when someone wins; fun (the treasure hunt, guess the song); raffle, for each winner | `{ app, game, kind, winner, colour, score }` |
| `lose` | object | the games, when the player loses (or the computer wins) | the same |
| `record` | object | a game, for a new best score (bingo: a LINE) | the same |
| `end` | object | the games, when a game ends: after a win or a loss, or with nobody winning (`kind: "none"`) | the same |
| `snow` | object | fun's 🌨️ snow on request | `{ app, game, mode, modeName, colour, rainbow, strobe, light }` |
| `trigger` | event | a button on a show board (`POST` or `GET http://<player>:3000/api/ezp/inputs/<board>/<button>`) | anything |

`game` is the sender's instance name (also the input's source), `colour` the winner's colour as a word (Red, Blue…)
when the game has one. Every game posts its inputs whatever its own 🎉 settings say, with its app token, so the player
knows which instance sent each one; nothing listening is fine. Only real show inputs count: a visitor's page cannot
start a machine.

## Rules

Eight rules, two on at first. Each says: **when the input** (one of the above, or **any of them** but snow) comes,
**only from** a sender (an instance name; empty: any), **start** a machine, in a **mode** (its name or number; empty:
what the input asks, else the first), for some **seconds** (0: the machine's own), with **its lights** (what the input
says, the machine's own setting, the rainbow or a colour). An input can start several machines (one rule each); a
machine runs once for one input.

A machine that is on already, resting, out of its hours or done for the night does not start; the log says why.

## Machines

Up to four. Each has a **name**, **how the app reaches it** (a web address, or DMX through EZPlayer, DDP, Art-Net or
E1.31), its channels or modes and lights for DMX, and its limits: **seconds it runs**, **rest between two runs**,
**most runs a night** (0: no limit; a night runs from noon to noon) and the **hours** it may run (from = until: always).
**▶ Test it** runs it for 3 s at most (in its first mode), past the rest, the nightly most and the hours: save first.

The **Status** at the top of the settings page shows each machine (ready, on, resting, closed, done tonight, not set up
and why), the rules that are on and the app's latest log lines (each input, what it started or why not).

## Five ways to reach the machine

| Way | What you need | Good for |
| --- | --- | --- |
| **Web address** | a smart plug or relay with a web address (Shelly, Tasmota, an ESP32 relay…) | snow and bubble machines that start by themselves when they get power |
| **DMX through EZPlayer** | the machine on a DMX port of a show board that EZPlayer already drives, and a model of it in the layout | a show that already has DMX through EZPlayer |
| **DMX by DDP** | a board that takes DDP and has a DMX output: WLED built with DMX output plus a MAX485, or an FPP board with a DMX port | a cheap ESP32 next to the machine |
| **DMX by Art-Net** | an Art-Net to DMX node (or a show board's DMX port set to Art-Net) | an existing Art-Net node |
| **DMX by E1.31 (sACN)** | an E1.31 to DMX node (or a show board's DMX port on an E1.31 universe) | Falcon, Kulp and other show boards |

**URL or DMX, what is the difference?** With a web address the app only switches the **power** on and off: the
machine must start making snow as soon as it gets power. With DMX the machine stays **plugged in all the time** and
the app sends it a **value** (for example "channel 1 = 255" for full output): it starts at once, can run at half
power, and a fog machine keeps its heater warm. DMX needs the machine to have a DMX input (a 3- or 5-pin XLR socket)
and an RS-485 line driver somewhere: show boards and DMX nodes have it built in; an ESP32 needs a MAX485 module.

In every way the app keeps the same safety rules: seconds it runs, rest between runs, most runs a night, the hours it
may run, and a **Test** button on the settings page.

## Web address (smart plug or relay)

1. **Give the plug a fixed IP address** (a DHCP reservation in the router), so the address never changes.
2. **Put the machine in "always on" mode** (the switch on the machine, or its remote set to continuous), so it makes
   snow as soon as the plug gives it power. Try it by hand: switch the plug on in its own app; the machine must start.
3. **Fill in the two addresses** and press **Test**:

| Device | Switch on | Switch off |
| --- | --- | --- |
| Shelly Gen 1 (Shelly 1, Plug S) | `http://192.168.1.50/relay/0?turn=on` | `http://192.168.1.50/relay/0?turn=off` |
| Shelly Plus / Gen 2 and 3 | `http://192.168.1.50/rpc/Switch.Set?id=0&on=true` | `http://192.168.1.50/rpc/Switch.Set?id=0&on=false` |
| Tasmota | `http://192.168.1.50/cm?cmnd=Power%20On` | `http://192.168.1.50/cm?cmnd=Power%20Off` |
| ESP32 with your own sketch | whatever address your sketch answers | |

4. **Set an auto-off on the plug itself**, a little longer than the run (for example 30 s): Shelly "Auto off",
   Tasmota `PulseTime`. If the computer, the network or the app stops in the middle of a run, the plug still
   switches off by itself.

The plug must not need a password for these addresses (or put it in the address, as the device allows), and it must
be on the same network as the computer that runs the app.

**Machines that do not start by themselves** (they need a button pressed after power on):
- **A relay on the remote's button:** a dry-contact relay such as the Shelly 1 (or a relay on an ESP32), its
  contacts wired **in parallel with the button** inside the remote. Closing the relay is like pressing the button.
  Only on remotes that run on a battery or low voltage.
- **Radio remotes (433 MHz):** the same relay inside the remote, or an ESP32 with a 433 MHz transmitter that learns
  the remote's code (Tasmota or ESPHome can send it from a web address).
- **A button pusher** (SwitchBot Bot and the like): it needs its hub and something that gives it a plain web address
  (for example Home Assistant); the app can only open plain addresses.
- **Buttons that toggle** (press = on, press again = off): use **pulse mode**. Set the relay's auto-off to about half
  a second and put the "switch on" address in **both** boxes: each run presses the button once to start and once to
  stop. If a press is ever missed the machine stays in the wrong state, so watch the first few runs.

## DMX: the channels

All DMX ways use the **channels** box: `channel=value` pairs, for example `1=255` (channel 1 at full) or
`1=200, 2=255` (output at 200, fan at full). Every other channel is 0, and all of them go back to 0 when the run
ends. Look in the machine's manual for its DMX channels (many snow machines have one: 0 = off, 255 = full) and set
its DMX address to 1 (or count from the address you set). While it runs, the values are sent again every 0.4 s, so
a board that forgets after a few seconds (WLED does) keeps them; at the end zeros are sent three times.

## DMX through EZPlayer

1. Wire the machine's DMX input to a DMX port of a board that EZPlayer already drives (a Falcon, Kulp or other show
   board, or a DMX node set up as a controller in EZPlayer).
2. In xLights add a **model on the machine's channels** and copy the layout to EZPlayer as usual. Use a plain model
   of RGB nodes (for example a single line of 1 node for 3 channels, 2 nodes for 6 channels), starting at the
   machine's first DMX channel: node 1 red = channel 1, green = channel 2, blue = channel 3, node 2 red = channel 4…
   EZPlayer counts an xLights **DMX model** as a single node, so it only reaches that model's **first 3 channels**:
   fine for a machine on channels 1 to 3, otherwise use the plain model. Give it a clear name, for example
   `SnowMachine`.
3. Pick **DMX through EZPlayer**, pick that model, fill in the channels, Save and press **Test**.

While it runs, the app holds an overlay lease on that model (replacing what the sequence sends there) and releases it
after the zeros, so the show gets the model back.

## DMX by DDP (ESP32 with WLED, or FPP)

**ESP32 with WLED:** WLED can send its pixels out as DMX, but only when it is **built with DMX output** (the
`WLED_ENABLE_DMX` build option; the normal downloads do not have it). Wire a **MAX485** module (or another RS-485
module) to the ESP32:

| MAX485 | ESP32 |
| --- | --- |
| VCC | 3.3 V (or 5 V for 5 V modules) |
| GND | GND |
| DI | the DMX output pin set in WLED (GPIO 2 by default) |
| DE and RE (joined) | 3.3 V (always sending) |
| A / B | XLR pin 3 (DMX+) / pin 2 (DMX−); XLR pin 1 to GND |

In WLED: under **Sync**, keep **Receive UDP realtime** on (DDP); under **DMX Output**, 3 channels per fixture set to
red, green and blue, start address 1, spacing 3; set the LED count to at least the channels divided by 3. Then
channel 1 = the first byte the app sends, channel 2 the second, and so on. Pick **DMX by DDP**, put in the ESP32's IP
address and the channels, and press **Test**. Check with the machine: the mapping depends on WLED's DMX
output settings.

**FPP boards** (a Kulp or a Pi with FPP and a DMX port or USB DMX dongle): DDP starts at FPP channel 1; set the DMX
output to start at channel 1.

## DMX by Art-Net or E1.31

Wire the machine to the node's DMX output and set the node's universe. Pick **Art-Net** or **E1.31**, put in the
node's IP address and the **universe** (Art-Net counts from 0, E1.31 from 1), fill in the channels and press **Test**. The app sends straight to the node's address (not broadcast or multicast). If EZPlayer or xLights also
sends that same universe to the node, the two fight: give the machine a universe of its own, or use **DMX through
EZPlayer** instead.

## Machines with several functions (DMX)

Some machines do more than one thing: bubbles, fog, a fan, and their own lights, each on its own DMX channel. Two
options, both off by default (a simple machine stays exactly as above), make the most of them. They work with the
four DMX ways; a web address can only switch the power, so they do not apply there.

**🫧 It has several functions:** write its **modes** one a line, up to 8: `name | channels | at most seconds` (the
seconds are optional; without them the mode runs as long as the "seconds it runs" setting). Which mode runs: the one a
rule names (by name or number); else the one the input asks for (fun sends the name the visitor picked, so name fun's
choices as these modes, or keep them in the same order); else the first. **Channels sent in every mode** are added to all of them, for example `4=0` to keep a
cleaning mode off (a mode's own channels win).

**💡 The machine has lights:** say which channel does what, from the machine's manual; 0 means the machine does not
have it: **dimmer**, **red**, **green**, **blue**, **amber**, **white**, **colour changes** (the machine's own colour
macro: the value for the rainbow, and its speed channel and value) and the **strobe** (its value and a "never faster
than" limit). The colour of a run comes from the rule: **what the input says** (a game's winner colour, Red, Blue…; the
colour a visitor picked in fun, or the rainbow), **the machine's own setting**, the **rainbow** or one of 8 colours.
Then:
- 🎨 **a colour**: the app sets the dimmer and the red, green, blue, amber and white channels for it;
- 🌈 **the rainbow**: the machine's own colour changes;
- ⚡ **the strobe**, only when an input asks for it (fun: the visitor's switch) and **The strobe may be used** is
  ticked here, and never faster than its limit (some people are sensitive to flashing lights);
- 💡 **only the lights**, with no bubbles or fog (fun: "Only the lights"): allowed while the machine rests and out of
  hours, and not counted in the night's runs.

**When the lights are on:** during a run, the colour the rule or the input gives; when there is none, **the colour you set**,
the **rainbow** or **off**. **Between runs:** off, or **a colour you set** that stays on all the time (a dark colour
is dim). A colour between runs keeps the machine's DMX taken all the time (through EZPlayer: its model's lease); it
goes dark when you switch it off.

Every channel you do not set is 0. The light channels you name are always sent (0 when not used), so a colour from an
earlier run never stays on by mistake.

**How many channels:** any number, from 1 to 512, as the machine needs. Through EZPlayer the model needs enough RGB
nodes: the channels divided by 3, rounded up (12 channels: 4 nodes; 20 channels: 7 nodes); the log warns when the
model is too small. DDP, Art-Net and E1.31 need nothing more.

**Examples to copy** (set the machine's DMX address to 1 on its display):

| Machine | Modes | Every mode | Lights |
| --- | --- | --- | --- |
| Snow machine, 1 channel (0 off, 255 full) | not needed: Channels `1=255` | | |
| Fog machine, 2 channels (1 fog, 2 fan) | `🌫️ Fog \| 1=200, 2=150 \| 8` and `💨 Big fog \| 1=255, 2=255 \| 5` | | |
| Bubble / fog / wind machine with lights, 12 channels (1 bubbles, 2 fog, 3 wind, 4 cleaning, 5 dimmer, 6 red, 7 green, 8 blue, 9 amber, 10 colour macro, 11 strobe, 12 macro speed) | `🫧 Bubbles \| 1=255, 3=200`, `🌫️ Fog \| 2=200, 3=150 \| 8`, `🎉 Everything \| 1=255, 2=180, 3=220` | `4=0` | dimmer 5, red 6, green 7, blue 8, amber 9, white 0, colour changes 10 (rainbow 200), speed 12 (128), strobe 11 |

On many machines a value from 0 to 10 means "off" or "no function", so use 11 or more for anything you want on. On
the 12-channel machine the colours and the strobe only work while the dimmer (channel 5) is on: the app does that
for you whenever a light is on.

## Fog machines

Use DMX for a fog machine: it must stay plugged in to keep its heater hot, so cutting the power (a smart plug) means
waiting minutes before the next run. With DMX it stays hot and fires at once.

## Safety

- **Some wired fog-machine remotes carry 230 V** inside. Never put a relay into a remote unless you know it is low
  voltage; when in doubt use DMX, or ask an electrician.
- Keep the **run short** (5 s by default, 120 s at most) and the **rest** long enough for the machine; set the **most
  runs a night** and the **hours**.
- Set an **auto-off** on the plug or relay, so it stops even if the computer or the network does not.
- Keep the machine, its plug and its cables dry and out of reach of children; snow fluid makes the ground slippery.

## How it is built

Plain Node (22+), no dependencies.
- `effects.mjs`: the settings, the rules, the limits and the status, with nothing about the player's API;
- `machine.mjs`: reaches a machine (a web address; DMX over UDP by DDP, Art-Net and E1.31; or an EZPlayer overlay
  lease on the machine's model, exclusive, with the app token) and always switches it off, also when the app stops;
- `main.mjs`: the player's app library: the settings, the show inputs (events whose source is `input:<sender>`), the
  private document `test` the settings page writes, and the status;
- `_src/`: the pages, built with the other ShowPlay apps (`_src/panel.mjs` adds the status and the Test buttons).

## Changes

- **Version 1:** the first version: the machines of the games' endings and of fun's snow on request moved here, started
  by show inputs, with rules, four machines, the five ways to reach one, modes and lights, the limits, a status with a
  log and a Test button per machine.
- **Version 2:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). Those players have no show inputs: there the games send their inputs straight to this app (no mapping on the Apps card; the rules still say which machine runs), each with a key only programs on this computer can read (`inputs.key` in this instance's data folder), so a visitor's page cannot fake one.
