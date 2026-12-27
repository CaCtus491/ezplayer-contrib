// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

// The theme of this app: empty for Christmas (its own candy canes, ice, star and words, written in game.mjs and page.js).
// A theme pack puts its own here (colours are "rrggbb"):
//   up / down: the words for a ladder and a slide in the news ("a candy cane", "an icy slide")
//   ladder: [stripe 1, stripe 2, rung] the ladders' rails and rungs; slide: [top, bottom, shine] the slides' colours
//   squares: [a, b] the board's squares on the lights; phoneSquares: [a, b] the same, brighter, on the phones
//   goal: { hue, sat (0 to 1), mid, shape: cross | heart | diamond | ring | x, phone } the twinkling last square
//   sparkle: the sparkles of the party at the end; tokens: [4 colours] the players' default colours
//   cpu: [3 names] the computer players; go: the news at the start; endWinText / endLoseText: the default end words
export const THEME = {};
