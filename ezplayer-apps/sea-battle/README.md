# Sea Battle

*Made by Gregório Ribeiro (coristina).*

The pencil-and-paper sea battle on a matrix of the show, played from phones: each player hides a fleet of ships (Santa's
ships at Christmas) on their own phone and takes turns firing at the other sea, against the computer (easy, normal or hard) or against a
friend whose phone joins from the same page. Anyone else who opens the page watches the game.

## Install

In the player (EZPlayer with the apps framework, 0.7+ built-in games), open the Apps tile and install from the contrib
repository, or point it at this folder (the one
holding `ezapp.json`). The player creates an instance and gives it a token. Open the instance's settings page (the
gear on the Apps tile) on the home network so the models can be listed, pick the matrix and Save. Settings are saved
to the instance's private `settings` document and re-read between games.

Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer).

## How it is built

Plain Node (22+), no dependencies.
- `game.mjs`: the rules, the computer and the drawing, with nothing about the player's API;
- `theme.mjs`: everything that changes with the season (empty for Christmas): the ships' names, the colours, the
  splash and the blast, the party and the words; a theme pack fills it in;
- `fleet.mjs`: the fleets and how ships may lie on a sea, shared by the app and the phones' page (the page includes it
  when it is built), so both check a fleet by the same rules;
- `player.mjs`: the part that talks to the player, the same in every ShowPlay game app;
- `main.mjs`: starts the two together; `page/` is the phones' page and `config/` the settings page.

**The fleets stay secret.** The app's status goes to every phone, so it never holds a ship that is still hidden: it
carries only the shots on each sea (not shot, a miss, a hit, a sunk ship, known water). A phone places its fleet itself
and sends it once, with `new` or `join`; the app keeps it and checks every shot against it. The phone keeps its own
fleet (also across a reload of the page) to draw "Your sea". The computer's fleet never leaves the app, and the computer
only sees what a player sees.

## Configure

- **Matrix**: any model at least 8 x 8 pixels. Both target seas are drawn side by side (or one above the other on a
  tall matrix), as big as fit, each framed in the colour of the player shooting at it, the frame pulsing on the sea
  being shot at. When two seas do not fit, only the sea being shot at is shown. A 10 x 10 game is played 8 x 8 on a
  matrix smaller than 10 x 10.
- **The sea**: 10 x 10 (classic) or 8 x 8 (quicker). **The fleet**: classic (ships of 5, 4, 3, 3 and 2 squares) or
  small (4, 3, 2 and 2).
- **Ships may touch each other** (off: a square of water around every ship, and the water around a sunk ship is shown
  as known). **Another shot after a hit** (on).
- **Colours** of player 1, player 2 (or the computer), the sea, a miss, a hit and a sunk ship.
- **Against the computer** and/or **a friend**, and the computer **levels**: easy shoots at random, normal hunts
  around a hit (and along a line of hits), hard works out on every square how many ways the ships still afloat could
  lie there (about 87, 45 and 40 shots to sink a classic fleet).
- **Seconds for a shot** (30; when the time runs out a shot is fired at random, and three in a row lose the game),
  **to wait for a friend** (90) and **of party at the end** (8).
- **Frame rate, brightness and who can use it** are set in the player: the frame rate under Options → Defaults for
  apps, the model's own brightness, and the instance's exposure on the Apps card (public, unlisted or local).

## Play

Type a name. Under the fleet (**Santa's fleet** at Christmas) the ships are already placed: tap **🎲 Random** until you like them, or tap a ship
to pick it, tap it again to turn it, and tap the sea to move it there. Pick **The computer** (and how hard) or
**A friend** and tap **New game**; a friend places their fleet and taps **Join the game** on their phone.

On your turn tap a square of the enemy sea. Your phone shows the enemy sea (misses, hits, sunk ships and which enemy
ships are still afloat) and your own sea with your ships and the shots on it; it buzzes on a hit. On the lights the
square blinks, then a splash for a miss or a blast for a hit (a bigger one when a ship sinks). Sink the whole fleet to
win; the matrix turns into a party in the winner's colour, with snow
(in a theme pack: its own confetti, petals, bubbles, bats, leaves or stars).

Only one game at a time; while it is on, other phones see both seas and can start the next game when it ends. Between
games the matrix goes back to the show.

## Events

The page sends `new` (`mode`, `level`, `name`, `fleet`), `join` (`name`, `fleet`), `shoot` (`i`: the square,
row * size + column, `game`, `n`), `quit`. A fleet is a list of `[row, column, vertical 0/1]`, one per ship in the
fleet's order.

## When someone wins or loses

A section of the settings, **🎉 When someone wins or loses**, all off by default, the same as in the other games: a
sound (built in or your own WAV files, on the show's speakers or this computer), the words said out loud
and/or written across the lights, and the show inputs for the Show effects app (bubbles, fog, snow…). The words can use
`{winner}`, `{colour}` and `{score}` (the winner's number of shots).

**In this game:** a win is a person sinking the other fleet (the computer's or a friend's); a loss is the computer
sinking yours. A player who leaves ends the game with no winner and nothing fired.

## Changes

- **Version 1:** first version: against the computer (three levels) or a friend, 10 x 10 or 8 x 8 seas, two fleets,
  ships touching or not, another shot after a hit, fleets kept secret from the other phones, both target seas on the
  matrix with a splash or a blast on every shot.
- **Version 2:** Uses EZPlayer's apps framework: frame rate, brightness and exposure come from the player (the frame
  rate under Options → Defaults for apps, the model's own brightness, the instance's exposure on the Apps card), so the
  settings **frames per second**, **brightness** and **🌐 Where visitors can use it** are gone (values saved before are
  ignored); a waiting player whose page is closed is taken out when the player says the page is gone (the phones no
  longer say "here" every 5 s); the matrix and the model fields of the settings page use the player's model picker. 🫧 The machines (bubbles, fog, snow…) of the 🎉 ending moved to the new **Show effects** app: the game now posts EZPlayer show inputs `win`, `lose` and `end` (and `record` for a new best score) with the winner, their colour and the score; on the Apps card, map Show effects' inputs to them and its rules say which machine runs. 🔈 Sound no longer goes to a Raspberry Pi: another computer can play it as an EZPlayer listener of the audio bus. The old machine and Raspberry Pi settings are ignored.
- **Version 3:** 🧩 Also runs on EZPlayer 0.7.0-dev builds from before the apps framework (dev.2 to dev.5), in compatibility mode: the frame rate is 20 frames per second, the idle time 15 minutes and the settings page shows a plain list of the models; everything else works. Full features with the apps framework (EZPlayer 0.7.0-dev.6 or newer). The app carries its own copy of EZPlayer's app library (`ezp-fallback.mjs`, loaded by `ezp.mjs` only when the player gives none); on those players the phone page says "here" every few seconds so a phone that was closed is still taken out.
