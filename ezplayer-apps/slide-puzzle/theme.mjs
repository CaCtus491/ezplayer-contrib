// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

// The theme of this app: empty for Christmas (the 13 Christmas pictures of pictures.mjs: a decorated tree, a snowman,
// a sleigh of presents, a gingerbread house, a candle wreath, stockings on a fireplace, a starry village, a penguin
// family, a reindeer in the snow, a pile of presents, shiny baubles, a winter cabin, golden bells; gold sparkles).
// A theme pack puts its own here (every key optional):
//   pictures      the season's pictures: a list of keys of the library in pictures.mjs, in the order the settings show
//                 them. The library also has, ready for packs: pumpkin, batmoon (bats and the moon), eggs (painted eggs),
//                 bunny, heart, cake (birthday cake with candles), fireworks, stars (a stars and stripes pattern, no
//                 flag), flowers (tulips), weddingbells, dove, mask (a carnival mask), turkey (a harvest turkey); and
//                 the Christmas ones: tree, snowman, sleigh, gingerbread, wreath, stocking, village, penguins, reindeer,
//                 presents, ornaments, cabin, bells. Unknown keys are left out; none left: the Christmas set.
//                 A pack should also change the settings fields "pictures" and "fixedPicture" (make_pack's "fields":
//                 { "pictures": { "options": [[key, name]...], "default": [keys] }, "fixedPicture": { "options": ...,
//                 "default": key } }) so the settings page lists the same pictures.
//   picNames      { key: 'name' } a picture's own name in this season (shown on the phones and the projector)
//   emoji         the game's emoji on the phones ('🧩')
//   idle          the words between games ('Slide the tiles and make the picture whole!')
//   cols          the players' four colours (rrggbb: ['ff3b3b', '39d353', 'ffd23f', '2bb7ff'])
//   sparkle       the colours of the celebration's sparkles (rrggbb list)
//   hint, shine   the settings' default colours of the hint / peek and of the celebration ('ffffff', 'ffd23f')
//   endWinText, endLoseText, endRecordText    the ending's default words
export const THEME = {};
