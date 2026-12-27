// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * The little pictures of Sleigh Dash, each a shape in a box: (u, v) from 0 to 1 (v down; the vehicles drive up) -> a
 * colour [r, g, b] or null. The Christmas ones (sleigh, tree, snowman, rock, present) are the game's own; the others
 * are for the theme packs (theme.mjs names which ones a pack uses).
 *   OBSTACLES[name](main, box)  -> shape     main: the obstacle's colour (the first obstacle: the "colorTree" setting)
 *   PRIZES[name](main, box)     -> shape     main: the "colorGift" setting, already glowing
 *   VEHICLES[name](c, box)      -> shape     c: the player's colour
 * box = { sw, sh, tiny } (the sprite's size in pixels; tiny when under 3 x 3).
 */

const dot = (u, v, cx, cy, rx, ry = rx) => ((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2 < 1;
const dim = (c, k) => c.map((x) => x * k);
const lift = (c, k) => c.map((x) => Math.min(255, x + k));
const GOLD = [255, 220, 60], WHITE = [240, 240, 255], DARK = [40, 35, 45], WHEEL = [55, 45, 40];
/** a small blob for a tiny sprite (2 x 2, 3 x 2…) */
const blob = (main, sw) => (u, v) => (v < 0.5 && Math.abs(u - 0.5) > 0.3 && sw > 2 ? null : main);

export const COLOURS = {   // each obstacle's own colour (when it is not the first of the theme)
    tree: [32, 208, 64], snowman: [235, 240, 255], rock: [125, 135, 200], pumpkin: [255, 130, 20], ghost: [230, 230, 255],
    tombstone: [140, 140, 165], bush: [40, 170, 60], puddle: [60, 140, 255], haybale: [220, 175, 60], clock: [255, 210, 60],
    cone: [255, 120, 20], drum: [230, 40, 80], cloud: [150, 155, 185], ball: [255, 60, 60], scarecrow: [200, 120, 40],
};

export const OBSTACLES = {
    tree: (tree, { sw, sh, tiny }) => (tiny ? (u, v) => (v < 0.5 && Math.abs(u - 0.5) > 0.3 && sw > 2 ? null : tree)
        : (u, v) => (v > 0.8 ? (Math.abs(u - 0.5) < 0.14 ? [130, 70, 20] : null)
            : v < 0.12 && Math.abs(u - 0.5) < 0.12 && sh >= 6 ? [255, 220, 60]
                : Math.abs(u - 0.5) < 0.06 + 0.46 * (v / 0.8) ? tree : null)),
    snowman: (snow, { sw, sh, tiny }) => (tiny ? (u, v) => (v < 0.5 && sw > 2 && Math.abs(u - 0.5) > 0.3 ? null : snow)
        : (u, v) => {
            if ((u - 0.5) ** 2 + ((v - 0.68) / 1.05) ** 2 < 0.1) return snow;
            if ((u - 0.5) ** 2 + (v - 0.24) ** 2 < 0.045) return sh >= 6 && Math.abs(u - 0.62) < 0.08 && Math.abs(v - 0.26) < 0.06 ? [255, 120, 20] : snow;
            return null;
        }),
    rock: (rock, { sw, tiny }) => (tiny ? (u, v) => (v < 0.5 && u > 0.5 && sw <= 2 ? null : rock)
        : (u, v) => ((u - 0.5) ** 2 / 0.25 + (v - 0.62) ** 2 / 0.16 < 1 ? (v < 0.45 && u < 0.45 ? rock.map((x) => Math.min(255, x + 60)) : rock) : null)),
    pumpkin: (m, { sw, sh, tiny }) => (tiny ? blob(m, sw) : (u, v) => {
        if (v < 0.3 && v > 0.08 && Math.abs(u - 0.52) < 0.08) return [60, 150, 40];               // the stem
        if (!dot(u, v, 0.5, 0.62, 0.48, 0.36)) return null;
        if (sh >= 6 && (dot(u, v, 0.34, 0.56, 0.09, 0.08) || dot(u, v, 0.66, 0.56, 0.09, 0.08) || (Math.abs(v - 0.76) < 0.05 && Math.abs(u - 0.5) < 0.2))) return GOLD;   // a glowing face
        return Math.abs(u - 0.5) < 0.04 || Math.abs(Math.abs(u - 0.5) - 0.24) < 0.03 ? dim(m, 0.7) : m;   // the ribs
    }),
    ghost: (m, { sw, sh, tiny }) => (tiny ? blob(m, sw) : (u, v) => {
        const body = dot(u, v, 0.5, 0.42, 0.4, 0.34) || (v > 0.42 && u > 0.1 && u < 0.9 && v < 0.84 + 0.1 * Math.sin(u * 20));
        if (!body) return null;
        if (sh >= 6 && (dot(u, v, 0.37, 0.4, 0.07, 0.09) || dot(u, v, 0.63, 0.4, 0.07, 0.09))) return DARK;
        return m;
    }),
    tombstone: (m, { sw, sh, tiny }) => (tiny ? blob(m, sw) : (u, v) => {
        if (v > 0.88) return u > 0.05 && u < 0.95 ? [80, 60, 35] : null;                           // the earth
        if (!(dot(u, v, 0.5, 0.4, 0.34, 0.26) || (v > 0.4 && u > 0.16 && u < 0.84))) return null;
        if (sh >= 6 && ((Math.abs(u - 0.5) < 0.05 && v > 0.3 && v < 0.72) || (Math.abs(v - 0.44) < 0.04 && Math.abs(u - 0.5) < 0.17))) return dim(m, 0.45);
        return m;
    }),
    bush: (m, { sw, sh, tiny }) => (tiny ? blob(m, sw) : (u, v) => {
        if (!(dot(u, v, 0.3, 0.62, 0.28, 0.3) || dot(u, v, 0.7, 0.62, 0.28, 0.3) || dot(u, v, 0.5, 0.42, 0.3, 0.3))) return null;
        if (sh >= 6 && (dot(u, v, 0.36, 0.42, 0.08) || dot(u, v, 0.66, 0.56, 0.08) || dot(u, v, 0.42, 0.74, 0.08))) return [255, 90, 150];   // flowers
        return m;
    }),
    puddle: (m, { sw, tiny }) => (tiny ? (u, v) => (v < 0.5 && sw > 2 ? null : m) : (u, v) => {
        if (!(dot(u, v, 0.45, 0.68, 0.45, 0.24) || dot(u, v, 0.7, 0.58, 0.25, 0.16))) return null;
        return dot(u, v, 0.36, 0.62, 0.14, 0.06) ? lift(m, 90) : m;
    }),
    haybale: (m, { sw, tiny }) => (tiny ? blob(m, sw) : (u, v) => {
        if (u < 0.08 || u > 0.92 || v < 0.22 || v > 0.94) return null;
        if ((u < 0.14 || u > 0.86) && (v < 0.28 || v > 0.88)) return null;                          // round corners
        return Math.abs(v - 0.45) < 0.04 || Math.abs(v - 0.72) < 0.04 ? dim(m, 0.6) : m;
    }),
    clock: (m, { sw, sh, tiny }) => (tiny ? blob(m, sw) : (u, v) => {
        if (!dot(u, v, 0.5, 0.56, 0.46, 0.42)) return null;
        if (!dot(u, v, 0.5, 0.56, 0.34, 0.31)) return m;                                             // the gold rim
        if (sh >= 6 && ((Math.abs(u - 0.5) < 0.05 && v > 0.32 && v < 0.58) || (Math.abs(v - 0.56) < 0.04 && u > 0.5 && u < 0.72))) return DARK;   // almost midnight
        return WHITE;
    }),
    cone: (m, { sw, tiny }) => (tiny ? (u, v) => (v < 0.5 && Math.abs(u - 0.5) > 0.3 && sw > 2 ? null : m) : (u, v) => {
        if (v > 0.84) return u > 0.08 && u < 0.92 ? dim(m, 0.7) : null;                             // the foot
        if (v < 0.06 || Math.abs(u - 0.5) > 0.06 + 0.42 * v) return null;
        return Math.abs(v - 0.5) < 0.09 ? WHITE : m;
    }),
    drum: (m, { sw, sh, tiny }) => (tiny ? blob(m, sw) : (u, v) => {
        if (dot(u, v, 0.5, 0.32, 0.42, 0.14)) return [240, 230, 210];                                // the skin
        if (u < 0.08 || u > 0.92 || v < 0.32 || v > 0.92) return null;
        if (sh >= 6 && v > 0.45 && v < 0.85 && Math.abs(((u + v) * 3) % 1 - 0.5) < 0.12) return GOLD;   // the cords
        return m;
    }),
    cloud: (m, { sw, sh, tiny }) => (tiny ? blob(m, sw) : (u, v) => {
        if (dot(u, v, 0.3, 0.45, 0.25, 0.2) || dot(u, v, 0.58, 0.36, 0.3, 0.24) || dot(u, v, 0.75, 0.52, 0.22, 0.17) || (u > 0.15 && u < 0.85 && v > 0.45 && v < 0.62)) return m;
        if (sh >= 6 && v > 0.72 && v < 0.92 && [0.3, 0.52, 0.74].some((x) => Math.abs(u - x + (v - 0.72) * 0.3) < 0.05)) return [80, 150, 255];   // rain
        return null;
    }),
    ball: (m, { sw, tiny }) => (tiny ? blob(m, sw) : (u, v) => {
        if (!dot(u, v, 0.5, 0.56, 0.45, 0.42)) return null;
        if (dot(u, v, 0.35, 0.42, 0.1)) return lift(m, 80);
        return Math.abs(u - 0.5) < 0.08 || Math.abs(v - 0.56) < 0.07 ? WHITE : m;
    }),
    scarecrow: (m, { sw, sh, tiny }) => (tiny ? blob(m, sw) : (u, v) => {
        if (dot(u, v, 0.5, 0.12, 0.3, 0.08)) return [120, 80, 40];                                    // the hat
        if (dot(u, v, 0.5, 0.26, 0.15, 0.12)) return sh >= 6 && Math.abs(v - 0.26) < 0.03 && Math.abs(Math.abs(u - 0.5) - 0.07) < 0.03 ? DARK : [240, 210, 140];   // the face
        if (Math.abs(v - 0.46) < 0.07 && u > 0.04 && u < 0.96) return m;                               // the arms
        if (v > 0.38 && v < 0.72 && Math.abs(u - 0.5) < 0.18) return m;                                // the coat
        if (v >= 0.72 && Math.abs(u - 0.5) < 0.05) return [130, 90, 50];                               // the pole
        return null;
    }),
};

export const PRIZES = {
    present: (g2, { tiny }) => (tiny ? () => g2 : (u, v) => (u < 0.08 || u > 0.92 || v < 0.15 || v > 0.95 ? null
        : Math.abs(u - 0.5) < 0.1 || Math.abs(v - 0.5) < 0.1 ? [255, 220, 60] : g2)),
    candy: (g2, { tiny }) => (tiny ? () => g2 : (u, v) => {
        if (dot(u, v, 0.5, 0.55, 0.24, 0.26)) return Math.abs(((u - v) * 4) % 1) < 0.35 ? lift(g2, 90) : g2;   // the sweet, striped
        if (Math.abs(v - 0.55) < (u < 0.5 ? 0.3 - u : u - 0.7) * 1.2 + 0.05 && (u < 0.3 || u > 0.7) && u > 0.02 && u < 0.98) return GOLD;   // the twists
        return null;
    }),
    egg: (g2, { tiny }) => (tiny ? () => g2 : (u, v) => {
        if (!dot(u, v, 0.5, 0.56, 0.36, 0.44)) return null;
        if (Math.abs(v - 0.46) < 0.06) return GOLD;
        if (Math.abs(v - 0.7) < 0.05) return WHITE;
        return g2;
    }),
    apple: (g2, { tiny }) => (tiny ? () => g2 : (u, v) => {
        if (v > 0.06 && v < 0.28 && Math.abs(u - 0.52) < 0.05) return [120, 70, 30];
        if (dot(u, v, 0.68, 0.17, 0.13, 0.07)) return [60, 190, 60];
        if (!(dot(u, v, 0.36, 0.6, 0.3, 0.34) || dot(u, v, 0.64, 0.6, 0.3, 0.34))) return null;
        return dot(u, v, 0.32, 0.48, 0.08) ? lift(g2, 90) : g2;
    }),
    ring: (g2, { tiny }) => (tiny ? () => g2 : (u, v) => {
        if (dot(u, v, 0.5, 0.24, 0.17, 0.15)) return g2;                                             // the stone
        return dot(u, v, 0.5, 0.64, 0.36, 0.3) && !dot(u, v, 0.5, 0.64, 0.22, 0.17) ? GOLD : null;
    }),
    bottle: (g2, { tiny }) => (tiny ? () => g2 : (u, v) => {
        if (dot(u, v, 0.5, 0.14, 0.1, 0.11)) return [255, 205, 160];                                  // the teat
        if (v > 0.24 && v < 0.36 && u > 0.22 && u < 0.78) return g2;                                 // the collar
        if (v >= 0.36 && v < 0.95 && u > 0.27 && u < 0.73) return v > 0.6 ? WHITE : [180, 200, 230];
        return null;
    }),
    star: (g2, { tiny }) => (tiny ? () => g2 : (u, v) => {
        const x = u - 0.5, y = v - 0.55, a = Math.atan2(y, x) + Math.PI / 2;
        return Math.hypot(x, y) < 0.2 + 0.28 * Math.abs(Math.cos(2.5 * a)) ** 3 ? g2 : null;
    }),
    mask: (g2, { tiny }) => (tiny ? () => g2 : (u, v) => {
        if (Math.abs(u - 0.78) < 0.06 && v < 0.38 && v > 0.04) return GOLD;                            // a feather
        if (!(dot(u, v, 0.3, 0.55, 0.27, 0.2) || dot(u, v, 0.7, 0.55, 0.27, 0.2) || (u > 0.3 && u < 0.7 && v > 0.45 && v < 0.62))) return null;
        return dot(u, v, 0.3, 0.55, 0.1, 0.07) || dot(u, v, 0.7, 0.55, 0.1, 0.07) ? null : g2;
    }),
    heart: (g2, { tiny }) => (tiny ? () => g2 : (u, v) => {
        const x = (u - 0.5) * 2.5, y = (0.5 - v) * 2.5 + 0.15;
        if ((x * x + y * y - 1) ** 3 - x * x * y ** 3 > 0) return null;
        return dot(u, v, 0.33, 0.33, 0.08) ? lift(g2, 90) : g2;
    }),
    cake: (g2, { sh, tiny }) => (tiny ? () => g2 : (u, v) => {
        if (sh >= 6 && dot(u, v, 0.5, 0.1, 0.07, 0.09)) return [255, 180, 40];                        // the flame
        if (Math.abs(u - 0.5) < 0.05 && v > 0.18 && v < 0.4) return WHITE;                           // the candle
        if (u < 0.1 || u > 0.9 || v < 0.4 || v > 0.94) return null;
        return v < 0.5 || Math.abs(v - 0.7) < 0.04 ? WHITE : g2;                                     // icing and cream
    }),
    lollipop: (g2, { tiny }) => (tiny ? () => g2 : (u, v) => {
        if (v > 0.66 && v < 0.98 && Math.abs(u - 0.5) < 0.05) return WHITE;                           // the stick
        if (!dot(u, v, 0.5, 0.38, 0.36, 0.33)) return null;
        const a = Math.atan2(v - 0.38, u - 0.5), r = Math.hypot(u - 0.5, v - 0.38);
        return Math.sin(a + r * 28) > 0.35 ? WHITE : g2;                                             // the swirl
    }),
    coin: (g2, { tiny }) => (tiny ? () => g2 : (u, v) => {
        if (!dot(u, v, 0.5, 0.56, 0.42, 0.4)) return null;
        if (dot(u, v, 0.38, 0.44, 0.08)) return lift(g2, 90);
        return dot(u, v, 0.5, 0.56, 0.3, 0.28) && !dot(u, v, 0.5, 0.56, 0.24, 0.22) ? dim(g2, 0.6) : g2;
    }),
};

export const VEHICLES = {
    /** a sleigh seen from above, going up: a curled front, the seat, gold runners down the sides */
    sleigh: (c, { sh }, gold = [255, 200, 60]) => (u, v) => {
        if (u < 0.14 || u > 0.86) return v > 0.12 ? gold : null;                 // the runners
        if (v < 0.22) return Math.abs(u - 0.5) < 0.18 + v * 1.4 ? c : null;      // the curled front
        if (sh >= 6 && v > 0.45 && v < 0.6) return c.map((x) => x * 0.45);      // the seat's back
        return c;
    },
    /** a witch's broom: the stick, the bristles at the back and the rider's cloak in the player's colour */
    broom: (c, { sh }, acc = [230, 190, 80]) => (u, v) => {
        if (dot(u, v, 0.5, 0.5, 0.32, 0.22)) return sh >= 6 && dot(u, v, 0.5, 0.42, 0.11, 0.09) ? dim(c, 0.45) : c;   // the cloak and the hat
        if (v > 0.68 && Math.abs(u - 0.5) < 0.08 + (v - 0.68) * 1.3) return acc;                       // the bristles
        if (Math.abs(u - 0.5) < 0.07 && v > 0.02) return [150, 95, 45];                                // the stick
        return null;
    },
    /** a little wooden cart with four wheels */
    cart: (c, { sh }, acc = [160, 110, 60]) => (u, v) => {
        if ((u < 0.16 || u > 0.84) && (Math.abs(v - 0.32) < 0.11 || Math.abs(v - 0.8) < 0.11)) return WHEEL;
        if (v < 0.14) return Math.abs(u - 0.5) < 0.06 ? acc : null;                                   // the handle
        if (u < 0.16 || u > 0.84 || v > 0.96) return null;
        return sh >= 6 && u > 0.3 && u < 0.7 && v > 0.28 && v < 0.84 ? dim(c, 0.6) : c;
    },
    /** a car seen from above: windscreen, roof, rear window */
    car: (c, { sh }, glass = [150, 210, 255]) => (u, v) => {
        if ((u < 0.16 || u > 0.84) && (Math.abs(v - 0.24) < 0.1 || Math.abs(v - 0.78) < 0.1)) return WHEEL;
        if (u < 0.16 || u > 0.84 || v > 0.97) return null;
        if (v < 0.12 && Math.abs(u - 0.5) > 0.24) return null;                                        // a round nose
        if (sh >= 6 && u > 0.24 && u < 0.76 && ((v > 0.28 && v < 0.4) || (v > 0.72 && v < 0.8))) return glass;
        return sh >= 6 && v >= 0.4 && v <= 0.72 && u > 0.24 && u < 0.76 ? dim(c, 0.75) : c;
    },
    /** a round carriage with gold wheels and trim */
    carriage: (c, { sh }, gold = [255, 210, 80]) => (u, v) => {
        if ((u < 0.18 || u > 0.82) && (Math.abs(v - 0.3) < 0.11 || Math.abs(v - 0.8) < 0.11)) return gold;
        if (!dot(u, v, 0.5, 0.55, 0.32, 0.44)) return v < 0.1 && Math.abs(u - 0.5) < 0.05 ? gold : null;
        if (sh >= 6 && dot(u, v, 0.5, 0.55, 0.32, 0.44) && !dot(u, v, 0.5, 0.55, 0.24, 0.35)) return gold;
        return sh >= 6 && dot(u, v, 0.5, 0.55, 0.13, 0.18) ? lift(c, 70) : c;
    },
    /** a baby's pram: the hood in the player's colour, a white basket, small wheels */
    pram: (c, { sh }, acc = [200, 200, 215]) => (u, v) => {
        if ((u < 0.18 || u > 0.82) && (Math.abs(v - 0.22) < 0.08 || Math.abs(v - 0.78) < 0.08)) return WHEEL;
        if (v > 0.88 && v < 0.96 && Math.abs(u - 0.5) < 0.26) return acc;                              // the handle
        if (u < 0.18 || u > 0.82 || v < 0.08 || v > 0.86) return null;
        return v < 0.46 ? c : sh >= 6 ? WHITE : c;
    },
    /** a tractor: big wheels at the back, small ones at the front */
    tractor: (c, { sh }, acc = [60, 60, 60]) => (u, v) => {
        if ((u < 0.22 || u > 0.78) && v > 0.52 && v < 0.94) return WHEEL;
        if ((u < 0.26 || u > 0.74) && v > 0.1 && v < 0.28) return WHEEL;
        if (u < 0.26 || u > 0.74 || v < 0.04 || v > 0.96) return null;
        if (sh >= 6 && dot(u, v, 0.5, 0.72, 0.13, 0.1)) return acc;                                   // the seat
        return v < 0.42 ? dim(c, 0.8) : c;
    },
    /** a go-kart with the driver's white helmet */
    kart: (c, { sh }, acc = [255, 255, 255]) => (u, v) => {
        if ((u < 0.18 || u > 0.82) && (Math.abs(v - 0.2) < 0.1 || Math.abs(v - 0.8) < 0.11)) return WHEEL;
        if (sh >= 6 && dot(u, v, 0.5, 0.62, 0.14, 0.12)) return acc;
        if (v < 0.5) return Math.abs(u - 0.5) < 0.12 + v * 0.3 && v > 0.04 ? c : null;
        return u > 0.18 && u < 0.82 && v < 0.94 ? c : null;
    },
    /** a carnival float: a decorated platform with a big golden crown in the middle */
    float: (c, { sh }, acc = [255, 210, 60]) => (u, v) => {
        if ((u < 0.12 || u > 0.88) && (Math.abs(v - 0.2) < 0.08 || Math.abs(v - 0.82) < 0.08)) return WHEEL;
        if (u < 0.12 || u > 0.88 || v < 0.06 || v > 0.95) return null;
        if (sh >= 6 && dot(u, v, 0.5, 0.5, 0.2, 0.18)) return acc;
        if (sh >= 6 && [[0.28, 0.22], [0.72, 0.22], [0.28, 0.8], [0.72, 0.8]].some(([x, y]) => dot(u, v, x, y, 0.08))) return WHITE;
        return c;
    },
};
