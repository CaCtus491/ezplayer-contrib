// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

// The theme of this app: empty for Christmas (ivory dice with red pips on a dark green table, written in game.mjs and
// page.js). A theme pack puts its own here (colours are "rrggbb"):
//   dieBody / diePip: the dice and their pips on the lights; heldBody: a die kept (its colour, mixed in when the dice are
//     big, the whole die when they are tiny); felt: the table behind the dice; accent: the lobby's title
//   phoneDie / phonePip: the dice on the phones (default: dieBody and diePip)
//   seats: [6 colours] the players' colours; cpu: [6 names] the computer players
//   cats: { c1, c2, c3, c4, c5, c6, three, four, house, small, big, five, any } the names of the boxes of the sheet
//     (Ones … Sixes, Three alike, Four alike, Full house, Small run, Big run, Lucky five, Any)
//   winWord / tieWord / bestWord / recordWord: the words on the lights at the end (WINNER, A TIE, BEST!, RECORD!)
//   rollWord: the phone's roll button ("Roll"); title: the phone's greeting
//   endWinText / endLoseText / endRecordText: the default words of the ending (the settings can change them)
export const THEME = {};
