// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

// The theme of this app: empty for Christmas (a red-nosed reindeer running over snowy roofs, presents, snowmen,
// chimneys, icicles, fir branches and garlands, golden bells, snow in the back, written in game.mjs and the phones' page).
// A theme pack puts its own here (every key optional):
//   runner, emoji, idle            the runner's name ("reindeer"), its emoji on the phone, the words between games
//                                  ("Run, reindeer, run!")
//   jumpWord, duckWord             the phone's two buttons ("JUMP!", "DUCK")
//   small, smallDuck               the runner's picture, facing right: 4 x 3 rows standing and 5 x 2 ducking, of B body,
//                                  H head, N nose (glows; the nose colour), A decoration (the deco colour), L legs (they
//                                  run; darker body), . empty. They are also its shape for bumps: A never counts.
//   big, bigDuck                   the same drawn on a big matrix or a screen: 8 x 6 and 10 x 4 (only drawn; the small
//                                  ones are the shape)
//   deco, head                     the A colour (hex) and a fixed head colour (hex; none: the body a little lighter)
//   colors                         the settings' default colours: { colorDeer, colorDeer2, colorNose, colorLow, colorHigh,
//                                  colorBell }
//   low, long, high                what is in the way, from these kinds: low (jump over) 'present', 'snowman',
//                                  'chimney', 'pumpkin', 'rock'; long (a double jump) 'presents', 'fence', 'logs';
//                                  high (duck under) 'icicles', 'branch', 'garland', 'web'
//   prize, prizeWord               what is picked up for points: 'bell', 'star', 'heart', 'coin' or 'candy'; its word
//   back                           what drifts in the back: snow, bats, stars, confetti, petals, hearts, leaves or bubbles
//   roofs, ground                  the far rooftops' colour (hex, or 'none'); the ground's colour (hex)
//   endWinText, endLoseText, endRecordText    the ending's default words
//   button                         the phone's big button: { from, to, onFrom, onTo, hint, nose } (CSS colours)
export const THEME = {};
