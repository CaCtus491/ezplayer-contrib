// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

// The theme of this app (Christmas and winter here): everything of the season is in this file and nowhere else, so a
// theme pack replaces this file. Every key may be left out (game.mjs has plain defaults without a season):
//   title       the game's name on the phones
//   emoji       shown beside it ("🎄")
//   greeting    the season's greeting, in the words for a win ({greeting})
//   invite      what the phones say while no game is on
//   lights      two short words on the lights while players join (['DRAW', 'GUESS'])
//   draws       the word after the drawer's name on the lights ('DRAWS')
//   colors      8 to 12 colours to draw with, rrggbb (bright ones: a dark or brownish colour hardly shows on LEDs)
//   glow        the soft glow behind the pencil and the party, rrggbb
//   words       { easy: [...], medium: [...], hard: [...] }: the words to draw (at most 24 characters each)
//   pictures    what the pencil draws by itself while players join: a list of pictures, each a list of strokes
//               ['rrggbb', [x, y, x, y, ...]] on a square of 100 x 100 (x to the right, y down)

/** points along an oval (from angle a to b, in turns, 0 = right, 0.25 = down) */
const oval = (cx, cy, rx, ry = rx, a = 0, b = 1, n = 20) => {
    const p = [];
    for (let i = 0; i <= n; i++) { const t = (a + (b - a) * (i / n)) * 2 * Math.PI; p.push(cx + Math.cos(t) * rx, cy + Math.sin(t) * ry); }
    return p;
};

export const THEME = {
    title: 'Draw & Guess',
    emoji: '🎄',
    greeting: 'Merry Christmas!',
    invite: 'Draw on the lights, and let your friends guess!',
    lights: ['DRAW', 'GUESS'],
    draws: 'DRAWS',
    colors: ['ffffff', 'ff2020', 'ff7a00', 'ffd400', '20d040', '00c8ff', '3050ff', 'a040ff', 'ff50b0'],
    glow: '2850a0',
    words: {
        easy: [
            // the season
            'Christmas tree', 'snowman', 'star', 'candle', 'present', 'bell', 'snowflake', 'candy cane', 'stocking', 'sleigh',
            'mitten', 'scarf', 'igloo', 'ice skate', 'angel', 'bauble', 'fireplace', 'carrot', 'top hat', 'gingerbread man',
            // anything
            'sun', 'moon', 'cloud', 'rain', 'rainbow', 'house', 'door', 'window', 'tree', 'flower', 'leaf', 'mushroom', 'apple',
            'banana', 'cherry', 'pear', 'ice cream', 'pizza', 'cake', 'egg', 'cheese', 'fish', 'cat', 'snake', 'snail', 'duck',
            'butterfly', 'spider', 'bee', 'rabbit', 'heart', 'eye', 'hand', 'foot', 'nose', 'smile', 'ball', 'balloon', 'kite',
            'umbrella', 'key', 'cup', 'spoon', 'fork', 'bed', 'chair', 'table', 'lamp', 'book', 'pencil', 'clock', 'car', 'boat',
            'bus', 'ladder', 'hammer', 'sword', 'crown', 'glasses', 'flag',
        ],
        medium: [
            // the season
            'reindeer', 'Santa Claus', 'elf', 'wreath', 'snowball', 'snow globe', 'nutcracker', 'chimney', 'penguin', 'polar bear',
            'hot chocolate', 'skis', 'sledge', 'mistletoe', 'holly', 'fairy lights', 'icicle', 'turkey', 'gift bag', 'letter to Santa',
            'snow shovel', 'woolly hat', 'advent calendar', 'roast chestnuts', 'north pole',
            // anything
            'volcano', 'island', 'lighthouse', 'castle', 'bridge', 'windmill', 'tent', 'campfire', 'rocket', 'planet', 'telescope',
            'robot', 'dragon', 'dinosaur', 'giraffe', 'elephant', 'crocodile', 'octopus', 'shark', 'whale', 'owl', 'hedgehog',
            'squirrel', 'monkey', 'pineapple', 'watermelon', 'hamburger', 'popcorn', 'sandwich', 'teapot', 'guitar', 'piano', 'drum',
            'trumpet', 'bicycle', 'tractor', 'helicopter', 'submarine', 'train', 'anchor', 'treasure chest', 'pirate', 'ghost',
            'witch', 'mermaid', 'king', 'football', 'fishing rod', 'scissors', 'toothbrush', 'backpack', 'camera', 'light bulb',
            'magnet', 'cactus', 'palm tree', 'tornado', 'spider web',
        ],
        hard: [
            // the season
            'snowstorm', 'snow angel', 'carol singers', 'wrapping paper', 'Christmas dinner', 'hibernation', 'ice fishing',
            'avalanche', 'northern lights', 'snowball fight', 'wish list', 'ski lift', 'frozen lake', 'midnight', 'new year',
            // anything
            'gravity', 'echo', 'shadow', 'traffic jam', 'haircut', 'birthday party', 'bad dream', 'sunrise', 'time machine',
            'treasure map', 'roller coaster', 'orchestra', 'magic trick', 'tug of war', 'hide and seek', 'yawn', 'whisper', 'hiccup',
            'sneeze', 'toothache', 'marathon', 'balance', 'recycling', 'invisible', 'electricity', 'neighbour', 'surprise',
            'homework', 'lullaby', 'earthquake', 'photographer', 'juggler', 'tightrope', 'wind', 'jet lag',
        ],
    },
    pictures: [
        [   // a decorated tree
            ['20d040', [50, 14, 34, 38, 43, 38, 26, 60, 38, 60, 18, 84, 82, 84, 62, 60, 74, 60, 57, 38, 66, 38, 50, 14]],
            ['ff7a00', [45, 84, 45, 96, 55, 96, 55, 84]], ['ffd400', [50, 3, 50, 12]], ['ffd400', [45, 8, 55, 8]],
            ['ff2020', oval(46, 48, 3, 3, 0, 1, 8)], ['00c8ff', oval(58, 70, 3, 3, 0, 1, 8)], ['ffd400', oval(36, 74, 3, 3, 0, 1, 8)],
        ],
        [   // a snowman
            ['ffffff', oval(50, 74, 22, 21)], ['ffffff', oval(50, 38, 15)], ['3050ff', [32, 22, 68, 22]], ['3050ff', [39, 22, 39, 6, 61, 6, 61, 22]],
            ['ffffff', [44, 34, 45, 34]], ['ffffff', [55, 34, 56, 34]], ['ff7a00', [50, 39, 62, 42, 50, 43]], ['ff2020', [38, 52, 62, 52, 64, 66]],
        ],
        [   // a present
            ['ff2020', [14, 42, 86, 42, 86, 94, 14, 94, 14, 42]], ['ffd400', [50, 42, 50, 94]], ['ffd400', [14, 66, 86, 66]],
            ['ffd400', [50, 42, 34, 22, 24, 30, 30, 40, 50, 42, 66, 22, 76, 30, 70, 40, 50, 42]],
        ],
        [   // a cottage with smoke
            ['ffd400', [20, 50, 20, 92, 80, 92, 80, 50]], ['ff2020', [10, 54, 50, 18, 90, 54]], ['ff7a00', [42, 92, 42, 68, 58, 68, 58, 92]],
            ['00c8ff', [26, 60, 36, 60, 36, 72, 26, 72, 26, 60]], ['ff2020', [68, 33, 68, 16, 77, 16, 77, 41]], ['ffffff', [72, 11, 78, 7, 74, 3, 82, 0]],
        ],
        [   // a candle on a saucer
            ['ffffff', [40, 86, 40, 40, 60, 40, 60, 86]], ['ff7a00', [50, 38, 42, 26, 50, 8, 58, 26, 50, 38]], ['ffd400', [50, 34, 50, 22]],
            ['20d040', oval(50, 88, 32, 7)],
        ],
        [   // the moon and stars
            ['ffd400', [...oval(46, 50, 36, 36, 0.14, 0.86, 22), ...oval(60, 50, 27, 27, 0.78, 0.22, 18)]],
            ['ffffff', [84, 22, 84, 34]], ['ffffff', [78, 28, 90, 28]], ['00c8ff', [74, 62, 74, 70]], ['00c8ff', [70, 66, 78, 66]],
        ],
    ],
};
