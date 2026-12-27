// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

// The theme of this app: empty for Christmas (the red-nosed reindeer, chimneys, icicles and snow, written in game.mjs and
// the phones' page). A theme pack puts its own here (every key optional):
//   flyer, emoji, idle, fly        the flyer's name ("reindeer"), its emoji on the phone, the words between games
//                                  ("Fly the reindeer!") and on the big button ("FLY!")
//   small, big                     the flyer's picture, facing right: 4 x 2 and 6 x 4 rows of B body, H head, N nose
//                                  (glows; the nose colour), A decoration (the deco colour), L legs (darker body), . empty;
//                                  A and L never count for a bump
//   top, eyeSmall, eyeBig          over the small picture's head: 'antlers', 'ears' or 'none'; the eye's cell ([x, y]) or null
//   deco, head                     the A colour (hex) and a fixed head colour (hex; none: the body a little lighter)
//   colors                         the settings' default colours: { colorDeer, colorNose, colorChimney, colorIce }
//   bottomStyle, cap, lit          what rises from the bottom: 'bricks', 'stripes' or 'windows'; its cap's colour (or
//                                  'none'); the windows' colour
//   tip, ground                    the tip colour of what hangs from the top; the ground line's colour (or 'none')
//   back                           what drifts in the back: snow, bats, stars, confetti, petals, hearts, leaves or bubbles
//   endWinText, endLoseText, endRecordText    the ending's default words
//   button                         the phone's big button: { from, to, onFrom, onTo, hint, nose } (CSS colours)
export const THEME = {};
