// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

// The theme of this app: empty for Christmas (every key has a Christmas default in game.mjs). A theme pack may set:
//   title      the game's name on the lights and the phones ('Dominoes')
//   tile       the tiles' face colour, rrggbb ('f4efe0', ivory)
//   pip        the pips' colour when they are not coloured by number ('141414')
//   numCols    seven colours, one for each number 0 to 6: the pips (coloured pips, the default) and, on very small
//              matrices, the whole half of a tile (['5a5a5a', 'ff3b3b', 'ff9a1a', 'ffd23f', '39d353', '2bb7ff', 'b36bff'])
//   cols       the four seats' colours; with two pairs, the first two are the pairs (['ff3b3b', '39d353', 'ffd23f', '2bb7ff'])
//   leftCol    the colour of the line's left end, on the lights and the phones' ◀ button ('00e5ff')
//   rightCol   the colour of the line's right end and the ▶ button ('ff4fd8')
//   felt       the table under the tiles ('0b2a18')
//   win        the winners' colour in the party ('ffd23f')
//   names      the computer players' names (['Holly', 'Jingle', 'Tinsel', 'Sprout', 'Cocoa', 'Frost'])
//   words      words on the lights: { domino: 'DOMINO', blocked: 'BLOCKED', win: 'WIN', to: 'TO' }
//   endWinText, endLoseText   the default ending words ('{winner} win the dominoes! {score}', 'The computer wins the dominoes!')
export const THEME = {};
