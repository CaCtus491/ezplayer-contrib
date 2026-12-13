// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

// The theme of this app: empty for Christmas (its own colours and words, written in game.mjs and the page). A theme pack
// puts its own here:
//   colors      the default colours on the lights: [white pieces, black pieces, light squares, dark squares] (rrggbb)
//   kindColours the colour of each kind of piece on the lights (the dot of a small piece, the accent of a drawn one):
//               { K: king, Q: queen, R: rook, B: bishop, N: knight } (rrggbb)
//   lastColour, checkColour, pickColour   the last move's squares, a king in check (flashing), the picked piece and
//               where it can go
//   phoneSquares [light, dark] the squares of the board on the phones (rrggbb)
//   white, black  the names of the two sides (White, Black)
//   cpu / cpuThe / cpuIcon  the computer's name; idle (the words between games); youWin (a phone that won)
//   back        what falls in the party at the end: confetti, petals, bubbles, bats, leaves, stars or snow (none: the
//               Christmas twinkle only)
//   winText / loseText  the end words' defaults ("When someone wins or loses")
//   endings     how a game ends, in words: { checkmate, stalemate, repetition, fifty, material, resigned, time, timeDraw,
//               agreed, left } ({name} is the player's name where it fits)
export const THEME = {};
