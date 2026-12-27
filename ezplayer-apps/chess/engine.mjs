// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Chess: the rules and the computer, with nothing about the lights or the player (game.mjs draws and runs the game).
 *
 * Squares are 0..63, row by row from the top left: 0 is a8 (black's corner), 7 is h8, 56 is a1, 63 is h1.
 * Pieces: 0 empty; white positive, black negative: 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king.
 * A move is one integer: from | to << 6 | promotion piece << 12 | kind << 15 (kind 0 normal, 1 a pawn's double step,
 * 2 en passant, 3 castling). Positions are changed in place with make() / unmake().
 */

export const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
export const WHITE = 1, BLACK = -1;
export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const LETTERS = '.pnbrqk';

export const mFrom = (m) => m & 63;
export const mTo = (m) => (m >> 6) & 63;
export const mPromo = (m) => (m >> 12) & 7;
export const mKind = (m) => (m >> 15) & 3;
const mk = (from, to, promo = 0, kind = 0) => from | (to << 6) | (promo << 12) | (kind << 15);

export const sqName = (sq) => 'abcdefgh'[sq & 7] + (8 - (sq >> 3));
export function sqParse(s) {
    const m = /^([a-h])([1-8])$/.exec(String(s));
    return m ? (8 - +m[2]) * 8 + 'abcdefgh'.indexOf(m[1]) : -1;
}

// ---- tables made once: where a knight or a king reaches from each square, the rays of the sliding pieces, the
// squares a pawn attacks a square from
const inside = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
const around = (sq, steps) => steps.map(([dr, dc]) => [(sq >> 3) + dr, (sq & 7) + dc]).filter(([r, c]) => inside(r, c)).map(([r, c]) => r * 8 + c);
const KNIGHT_TO = [...Array(64)].map((_, sq) => around(sq, [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]));
const KING_TO = [...Array(64)].map((_, sq) => around(sq, [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]));
const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]];   // 0-3 straight, 4-7 diagonal
const RAYS = [...Array(64)].map((_, sq) => DIRS.map(([dr, dc]) => {
    const out = [];
    for (let r = (sq >> 3) + dr, c = (sq & 7) + dc; inside(r, c); r += dr, c += dc) out.push(r * 8 + c);
    return out;
}));
// a white pawn on (r, c) attacks (r - 1, c ± 1): the squares a white pawn attacks sq from are (r + 1, c ± 1)
const PAWN_FROM = { 1: [...Array(64)].map((_, sq) => around(sq, [[1, -1], [1, 1]])), [-1]: [...Array(64)].map((_, sq) => around(sq, [[-1, -1], [-1, 1]])) };
const PAWN_HITS = { 1: [...Array(64)].map((_, sq) => around(sq, [[-1, -1], [-1, 1]])), [-1]: [...Array(64)].map((_, sq) => around(sq, [[1, -1], [1, 1]])) };
// castling rights kept after a move from or to a square (a king or a rook moved, or a rook taken)
const CASTLE_KEEP = new Uint8Array(64).fill(15);
CASTLE_KEEP[60] = 15 & ~3; CASTLE_KEEP[63] = 15 & ~1; CASTLE_KEEP[56] = 15 & ~2;
CASTLE_KEEP[4] = 15 & ~12; CASTLE_KEEP[7] = 15 & ~4; CASTLE_KEEP[0] = 15 & ~8;

// ---- Zobrist keys (two 32-bit halves), from a fixed seed so a position always has the same key
function rng(seed) {
    return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (t ^ (t >>> 14)) | 0; };
}
const R32 = rng(20261213);
const ZP = [...Array(13)].map(() => [...Array(64)].map(() => [R32(), R32()]));   // [piece + 6][square]
const ZSIDE = [R32(), R32()];
const ZCASTLE = [...Array(16)].map(() => [R32(), R32()]);
const ZEP = [...Array(8)].map(() => [R32(), R32()]);

export class Position {
    constructor(fen = START_FEN) {
        this.b = new Int8Array(64);
        this.side = WHITE; this.castle = 0; this.ep = -1; this.half = 0; this.full = 1;
        this.kings = { 1: -1, [-1]: -1 };
        this.lo = 0; this.hi = 0;
        this.stack = [];   // what unmake() needs: [captured, castle, ep, half, lo, hi]
        this.setFen(fen);
    }

    clone() {
        const p = Object.create(Position.prototype);
        p.b = this.b.slice(); p.side = this.side; p.castle = this.castle; p.ep = this.ep; p.half = this.half; p.full = this.full;
        p.kings = { 1: this.kings[1], [-1]: this.kings[-1] }; p.lo = this.lo; p.hi = this.hi; p.stack = [];
        return p;
    }

    /** a position from FEN; throws on a FEN it cannot read */
    setFen(fen) {
        const parts = String(fen).trim().split(/\s+/);
        const rows = (parts[0] || '').split('/');
        if (rows.length !== 8) throw new Error('FEN: 8 rows expected');
        this.b.fill(0);
        rows.forEach((row, r) => {
            let c = 0;
            for (const ch of row) {
                if (/[1-8]/.test(ch)) { c += +ch; continue; }
                const t = LETTERS.indexOf(ch.toLowerCase());
                if (t < 1 || c > 7) throw new Error('FEN: bad row ' + row);
                this.b[r * 8 + c] = ch === ch.toUpperCase() ? t : -t;
                c++;
            }
            if (c !== 8) throw new Error('FEN: bad row ' + row);
        });
        this.side = parts[1] === 'b' ? BLACK : WHITE;
        const cs = parts[2] || '-';
        this.castle = (cs.includes('K') ? 1 : 0) | (cs.includes('Q') ? 2 : 0) | (cs.includes('k') ? 4 : 0) | (cs.includes('q') ? 8 : 0);
        this.ep = parts[3] && parts[3] !== '-' ? sqParse(parts[3]) : -1;
        this.half = Number.isFinite(+parts[4]) ? +parts[4] : 0;
        this.full = Number.isFinite(+parts[5]) && +parts[5] > 0 ? +parts[5] : 1;
        this.kings = { 1: this.b.indexOf(KING), [-1]: this.b.indexOf(-KING) };
        if (this.kings[1] < 0 || this.kings[-1] < 0) throw new Error('FEN: a king is missing');
        this.stack = [];
        this.rehash();
    }

    fen() {
        let s = '';
        for (let r = 0; r < 8; r++) {
            let e = 0;
            for (let c = 0; c < 8; c++) {
                const v = this.b[r * 8 + c];
                if (!v) { e++; continue; }
                if (e) { s += e; e = 0; }
                s += v > 0 ? LETTERS[v].toUpperCase() : LETTERS[-v];
            }
            if (e) s += e;
            if (r < 7) s += '/';
        }
        const cs = (this.castle & 1 ? 'K' : '') + (this.castle & 2 ? 'Q' : '') + (this.castle & 4 ? 'k' : '') + (this.castle & 8 ? 'q' : '');
        return `${s} ${this.side === WHITE ? 'w' : 'b'} ${cs || '-'} ${this.ep >= 0 ? sqName(this.ep) : '-'} ${this.half} ${this.full}`;
    }

    rehash() {
        let lo = 0, hi = 0;
        for (let sq = 0; sq < 64; sq++) if (this.b[sq]) { const z = ZP[this.b[sq] + 6][sq]; lo ^= z[0]; hi ^= z[1]; }
        if (this.side === BLACK) { lo ^= ZSIDE[0]; hi ^= ZSIDE[1]; }
        lo ^= ZCASTLE[this.castle][0]; hi ^= ZCASTLE[this.castle][1];
        if (this.ep >= 0) { lo ^= ZEP[this.ep & 7][0]; hi ^= ZEP[this.ep & 7][1]; }
        this.lo = lo; this.hi = hi;
    }

    /** the position's key, a whole number (53 bits) */
    key() { return (this.hi & 0x1fffff) * 4294967296 + (this.lo >>> 0); }

    /** is square sq attacked by side `by`? */
    attacked(sq, by) {
        const b = this.b;
        for (const s of PAWN_FROM[by][sq]) if (b[s] === by * PAWN) return true;
        for (const s of KNIGHT_TO[sq]) if (b[s] === by * KNIGHT) return true;
        for (const s of KING_TO[sq]) if (b[s] === by * KING) return true;
        const rays = RAYS[sq];
        for (let d = 0; d < 8; d++) {
            const ray = rays[d];
            for (let i = 0; i < ray.length; i++) {
                const v = b[ray[i]];
                if (!v) continue;
                if (v === by * QUEEN || v === by * (d < 4 ? ROOK : BISHOP)) return true;
                break;
            }
        }
        return false;
    }

    inCheck(side = this.side) { return this.attacked(this.kings[side], -side); }

    /** the moves of the side to move that follow how the pieces go, before looking at its own king (captures only: for the quiet search) */
    pseudo(out = [], capturesOnly = false) {
        const b = this.b, us = this.side;
        for (let sq = 0; sq < 64; sq++) {
            const v = b[sq] * us;
            if (v <= 0) continue;
            if (v === PAWN) {
                const fwd = us === WHITE ? -8 : 8, r = sq >> 3, last = us === WHITE ? 1 : 6, first = us === WHITE ? 6 : 1;
                const t = sq + fwd;
                if (b[t] === 0) {
                    if (r === last) for (const p of [QUEEN, ROOK, BISHOP, KNIGHT]) out.push(mk(sq, t, p));
                    else if (!capturesOnly) {
                        out.push(mk(sq, t));
                        if (r === first && b[t + fwd] === 0) out.push(mk(sq, t + fwd, 0, 1));
                    }
                }
                for (const t2 of PAWN_HITS[us][sq]) {
                    if (b[t2] * us < 0) {
                        if (r === last) for (const p of [QUEEN, ROOK, BISHOP, KNIGHT]) out.push(mk(sq, t2, p));
                        else out.push(mk(sq, t2));
                    } else if (t2 === this.ep && b[t2] === 0) out.push(mk(sq, t2, 0, 2));
                }
                continue;
            }
            if (v === KNIGHT || v === KING) {
                for (const t of (v === KNIGHT ? KNIGHT_TO : KING_TO)[sq]) {
                    const w = b[t] * us;
                    if (w > 0 || (capturesOnly && w === 0)) continue;
                    out.push(mk(sq, t));
                }
                if (v === KING && !capturesOnly) this.castles(sq, out);
                continue;
            }
            const d0 = v === BISHOP ? 4 : 0, d1 = v === ROOK ? 4 : 8;
            for (let d = d0; d < d1; d++) {
                const ray = RAYS[sq][d];
                for (let i = 0; i < ray.length; i++) {
                    const t = ray[i], w = b[t] * us;
                    if (w > 0) break;
                    if (w < 0) { out.push(mk(sq, t)); break; }
                    if (!capturesOnly) out.push(mk(sq, t));
                }
            }
        }
        return out;
    }

    /** castling: the rights still there, the king and rook in place, the squares between empty, and the king not in
     * check, not passing over nor landing on an attacked square */
    castles(sq, out) {
        const b = this.b, us = this.side, them = -us;
        if (us === WHITE && sq === 60) {
            if (this.castle & 1 && b[63] === ROOK && !b[61] && !b[62] && !this.attacked(60, them) && !this.attacked(61, them) && !this.attacked(62, them)) out.push(mk(60, 62, 0, 3));
            if (this.castle & 2 && b[56] === ROOK && !b[59] && !b[58] && !b[57] && !this.attacked(60, them) && !this.attacked(59, them) && !this.attacked(58, them)) out.push(mk(60, 58, 0, 3));
        } else if (us === BLACK && sq === 4) {
            if (this.castle & 4 && b[7] === -ROOK && !b[5] && !b[6] && !this.attacked(4, them) && !this.attacked(5, them) && !this.attacked(6, them)) out.push(mk(4, 6, 0, 3));
            if (this.castle & 8 && b[0] === -ROOK && !b[3] && !b[2] && !b[1] && !this.attacked(4, them) && !this.attacked(3, them) && !this.attacked(2, them)) out.push(mk(4, 2, 0, 3));
        }
    }

    /** every legal move of the side to move */
    legal(capturesOnly = false) {
        const out = [], us = this.side;
        for (const m of this.pseudo([], capturesOnly)) {
            this.make(m);
            if (!this.attacked(this.kings[us], -us)) out.push(m);
            this.unmake(m);
        }
        return out;
    }

    xor(piece, sq) { const z = ZP[piece + 6][sq]; this.lo ^= z[0]; this.hi ^= z[1]; }

    make(m) {
        const b = this.b, from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7, kind = (m >> 15) & 3, us = this.side;
        const pc = b[from];
        let cap = b[to];
        this.stack.push(cap, this.castle, this.ep, this.half, this.lo, this.hi);
        this.xor(pc, from);
        if (kind === 2) {   // en passant: the pawn taken is beside, not on the square landed on
            const cs = to + (us === WHITE ? 8 : -8);
            cap = b[cs]; b[cs] = 0; this.xor(cap, cs);
        } else if (cap) this.xor(cap, to);
        const put = promo ? promo * us : pc;
        b[to] = put; b[from] = 0; this.xor(put, to);
        if (kind === 3) {   // castling: the rook jumps over
            const [rf, rt] = to === 62 ? [63, 61] : to === 58 ? [56, 59] : to === 6 ? [7, 5] : [0, 3];
            b[rt] = b[rf]; b[rf] = 0; this.xor(b[rt], rf); this.xor(b[rt], rt);
        }
        if (pc * us === KING) this.kings[us] = to;
        const nc = this.castle & CASTLE_KEEP[from] & CASTLE_KEEP[to];
        if (nc !== this.castle) { this.lo ^= ZCASTLE[this.castle][0] ^ ZCASTLE[nc][0]; this.hi ^= ZCASTLE[this.castle][1] ^ ZCASTLE[nc][1]; this.castle = nc; }
        if (this.ep >= 0) { this.lo ^= ZEP[this.ep & 7][0]; this.hi ^= ZEP[this.ep & 7][1]; }
        this.ep = kind === 1 ? (from + to) >> 1 : -1;
        if (this.ep >= 0) { this.lo ^= ZEP[this.ep & 7][0]; this.hi ^= ZEP[this.ep & 7][1]; }
        this.half = pc * us === PAWN || cap ? 0 : this.half + 1;
        if (us === BLACK) this.full++;
        this.side = -us; this.lo ^= ZSIDE[0]; this.hi ^= ZSIDE[1];
    }

    unmake(m) {
        const b = this.b, from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7, kind = (m >> 15) & 3;
        const st = this.stack, n = st.length;
        const cap = st[n - 6];
        this.castle = st[n - 5]; this.ep = st[n - 4]; this.half = st[n - 3]; this.lo = st[n - 2]; this.hi = st[n - 1];
        st.length = n - 6;
        const us = -this.side;
        this.side = us;
        if (us === BLACK) this.full--;
        const pc = promo ? PAWN * us : b[to];
        b[from] = pc;
        if (kind === 2) { b[to] = 0; b[to + (us === WHITE ? 8 : -8)] = -us * PAWN; }
        else b[to] = cap;
        if (kind === 3) {
            const [rf, rt] = to === 62 ? [63, 61] : to === 58 ? [56, 59] : to === 6 ? [7, 5] : [0, 3];
            b[rf] = b[rt]; b[rt] = 0;
        }
        if (pc * us === KING) this.kings[us] = from;
    }

    /** the piece a move takes (0: none) */
    captured(m) { return mKind(m) === 2 ? -this.side * PAWN : this.b[mTo(m)]; }

    /** the move in the usual short notation (e4, Nxf3+, O-O, e8=Q#); the move must be legal here */
    san(m, legal = this.legal()) {
        const from = mFrom(m), to = mTo(m), pc = Math.abs(this.b[from]), kind = mKind(m);
        let s;
        if (kind === 3) s = (to & 7) === 6 ? 'O-O' : 'O-O-O';
        else {
            const cap = !!this.captured(m);
            if (pc === PAWN) s = (cap ? 'abcdefgh'[from & 7] + 'x' : '') + sqName(to) + (mPromo(m) ? '=' + 'PNBRQK'[mPromo(m) - 1] : '');
            else {
                const rivals = legal.filter((o) => o !== m && mTo(o) === to && Math.abs(this.b[mFrom(o)]) === pc && mFrom(o) !== from);
                let dis = '';
                if (rivals.length) {
                    const sameFile = rivals.some((o) => (mFrom(o) & 7) === (from & 7)), sameRow = rivals.some((o) => (mFrom(o) >> 3) === (from >> 3));
                    dis = !sameFile ? 'abcdefgh'[from & 7] : !sameRow ? String(8 - (from >> 3)) : sqName(from);
                }
                s = 'PNBRQK'[pc - 1] + dis + (cap ? 'x' : '') + sqName(to);
            }
        }
        this.make(m);
        if (this.inCheck()) s += this.legal().length ? '+' : '#';
        this.unmake(m);
        return s;
    }

    /** the key for "the same position" (threefold repetition): en passant counts only when it can really be played */
    repKey() {
        if (this.ep < 0) return this.key();
        const epOk = this.legal().some((m) => mKind(m) === 2);
        if (epOk) return this.key();
        return ((this.hi ^ ZEP[this.ep & 7][1]) & 0x1fffff) * 4294967296 + ((this.lo ^ ZEP[this.ep & 7][0]) >>> 0);
    }

    /** neither side can ever mate: kings alone, a king and one knight or bishop against a king, or only bishops all on
     * squares of one colour */
    insufficient() {
        let minors = 0, knights = 0, bishopColours = 0;
        for (let sq = 0; sq < 64; sq++) {
            const t = Math.abs(this.b[sq]);
            if (!t || t === KING) continue;
            if (t === PAWN || t === ROOK || t === QUEEN) return false;
            minors++;
            if (t === KNIGHT) knights++;
            else bishopColours |= ((sq >> 3) + (sq & 7)) & 1 ? 2 : 1;
        }
        if (minors <= 1) return true;
        return knights === 0 && bishopColours !== 3;
    }

    /** can this side mate at all, with any help (for running out of time: losing on time to a lone king is a draw) */
    canMate(side) {
        let n = 0;
        for (let sq = 0; sq < 64; sq++) { const v = this.b[sq] * side; if (v > 0 && v !== KING) n++; }
        return n > 0;
    }
}

/** the number of positions after `depth` moves (to test the move maker against known counts) */
export function perft(pos, depth) {
    if (depth === 0) return 1;
    const moves = pos.legal();
    if (depth === 1) return moves.length;
    let n = 0;
    for (const m of moves) { pos.make(m); n += perft(pos, depth - 1); pos.unmake(m); }
    return n;
}

// ---- how good a position is, for the side to move (centipawns): material, where the pieces stand, a bishop pair,
// and in a won ending the losing king pushed to the edge
export const VALUE = [0, 100, 320, 330, 500, 900, 0];
const PST = [...Array(7)].map(() => new Int16Array(64));       // for white; black reads square ^ 56
const KING_END = new Int16Array(64);
for (let sq = 0; sq < 64; sq++) {
    const r = 7 - (sq >> 3), c = sq & 7, dc = Math.abs(c - 3.5), dr = Math.abs(r - 3.5);   // r: 0 own back row
    PST[PAWN][sq] = [0, 0, 4, 10, 22, 38, 64, 0][r] + ((c === 3 || c === 4) ? (r === 3 || r === 4 ? 16 : r === 1 ? -12 : 0) : 0) + ((c === 2 || c === 5) && r === 2 ? 4 : 0);
    PST[KNIGHT][sq] = Math.round(16 - 2.6 * (dc * dc + dr * dr));
    PST[BISHOP][sq] = Math.round(10 - 4 * (dc + dr)) + (r === 0 ? -6 : 0);
    PST[ROOK][sq] = (r === 6 ? 16 : 0) + (r === 0 && (c === 3 || c === 4) ? 6 : 0) + (c === 0 || c === 7 ? -3 : 0);
    PST[QUEEN][sq] = Math.round(5 - 2 * (dc + dr));
    PST[KING][sq] = r === 0 ? [18, 28, 8, -4, -4, 8, 28, 18][c] : r === 1 ? -6 : -24 - 6 * r;
    KING_END[sq] = Math.round(24 - 8 * (dc + dr));
}
const center = (sq) => Math.abs((sq & 7) - 3.5) + Math.abs((sq >> 3) - 3.5);

export function evaluate(pos) {
    const b = pos.b;
    let mg = 0, phase = 0, matW = 0, matB = 0, bw = 0, bb = 0, pawnsW = 0, pawnsB = 0;
    for (let sq = 0; sq < 64; sq++) {
        const v = b[sq];
        if (!v) continue;
        const t = v > 0 ? v : -v;
        if (t === KING) continue;
        const ps = v > 0 ? PST[t][sq] : PST[t][sq ^ 56];
        if (v > 0) { mg += VALUE[t] + ps; matW += VALUE[t]; if (t === BISHOP) bw++; if (t === PAWN) pawnsW++; }
        else { mg -= VALUE[t] + ps; matB += VALUE[t]; if (t === BISHOP) bb++; if (t === PAWN) pawnsB++; }
        phase += t === KNIGHT || t === BISHOP ? 1 : t === ROOK ? 2 : t === QUEEN ? 4 : 0;
    }
    if (bw >= 2) mg += 30;
    if (bb >= 2) mg -= 30;
    phase = Math.min(24, phase);
    const kw = pos.kings[1], kb = pos.kings[-1];
    const kingW = (PST[KING][kw] * phase + KING_END[kw] * (24 - phase)) / 24, kingB = (PST[KING][kb ^ 56] * phase + KING_END[kb ^ 56] * (24 - phase)) / 24;
    let s = mg + kingW - kingB;
    // a won ending: the stronger side drives the lone king to the edge and brings its own king close
    const nonPawnW = matW - pawnsW * 100, nonPawnB = matB - pawnsB * 100;
    if (matW - matB >= 400 && pawnsB === 0 && nonPawnB <= 330) s += center(kb) * 12 + (14 - dist(kw, kb)) * 4;
    if (matB - matW >= 400 && pawnsW === 0 && nonPawnW <= 330) s -= center(kw) * 12 + (14 - dist(kw, kb)) * 4;
    return Math.round(s) * pos.side;
}
const dist = (a, b) => Math.abs((a & 7) - (b & 7)) + Math.abs((a >> 3) - (b >> 3));

// ---- the search: negamax with alpha-beta, iterative deepening, a quiet search of captures at the end, and the
// moves tried best-first (the best move found before, captures of big pieces by small ones, promotions, killers).
// think() is a generator: it yields every few hundred positions so the game can spread it over frames.
export const MATE = 100000;
const INF = 1000000;

function orderMoves(pos, moves, best, killers) {
    const b = pos.b, sc = new Map();
    for (const m of moves) {
        let s = 0;
        if (m === best) s = 1e7;
        else {
            const cap = mKind(m) === 2 ? PAWN : Math.abs(b[mTo(m)]);
            if (cap) s = 1e6 + VALUE[cap] * 10 - VALUE[Math.abs(b[mFrom(m)])] / 10;
            if (mPromo(m)) s += mPromo(m) === QUEEN ? 9e5 : 1000;
            if (!s && killers && (m === killers[0] || m === killers[1])) s = 5e5;
        }
        sc.set(m, s);
    }
    return moves.sort((a, c) => sc.get(c) - sc.get(a));
}

/** the quiet search: only captures (and promotions), so the computer does not stop looking in the middle of an exchange */
export function quiesce(pos, alpha, beta, ctx, qply = 0) {
    ctx.nodes++;
    const stand = evaluate(pos);
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    if (qply >= 8) return stand;
    const us = pos.side;
    const moves = orderMoves(pos, pos.pseudo([], true), 0, null);
    for (const m of moves) {
        pos.make(m);
        if (pos.attacked(pos.kings[us], -us)) { pos.unmake(m); continue; }
        const v = -quiesce(pos, -beta, -alpha, ctx, qply + 1);
        pos.unmake(m);
        if (v >= beta) return v;
        if (v > alpha) alpha = v;
    }
    return alpha;
}

function repeated(pos, ctx) {
    const h = ctx.path, k = h[h.length - 1];
    for (let i = h.length - 3, stop = Math.max(0, h.length - 1 - pos.half); i >= stop; i -= 2) if (h[i] === k) return true;
    return false;
}

function* negamax(pos, depth, alpha, beta, ply, ctx) {
    if ((++ctx.nodes & 255) === 0) yield;
    if (pos.half >= 100 || repeated(pos, ctx)) return 0;
    const check = pos.inCheck();
    if (check && ply < 30) depth++;   // a check is looked at one move further
    if (depth <= 0) return quiesce(pos, alpha, beta, ctx);
    const moves = pos.legal();
    if (!moves.length) return check ? -(MATE - ply) : 0;
    const key = pos.key();
    const killers = ctx.killers[ply] ?? (ctx.killers[ply] = [0, 0]);
    orderMoves(pos, moves, ctx.tt.get(key) ?? 0, killers);
    let best = -INF, bestMove = moves[0];
    for (const m of moves) {
        pos.make(m); ctx.path.push(pos.key());
        const v = -(yield* negamax(pos, depth - 1, -beta, -alpha, ply + 1, ctx));
        ctx.path.pop(); pos.unmake(m);
        if (v > best) { best = v; bestMove = m; }
        if (v > alpha) alpha = v;
        if (alpha >= beta) {
            if (!pos.captured(m) && m !== killers[0]) { killers[1] = killers[0]; killers[0] = m; }
            break;
        }
    }
    if (ctx.tt.size > 300000) ctx.tt.clear();
    ctx.tt.set(key, bestMove);
    return best;
}

/**
 * Thinks about the position (a copy is used; `history`: the keys of the game's positions so far, for repetitions).
 * ctx gets best (the best move so far), score, depth, nodes. With `slack` > 0 the root scores are exact and a move is
 * picked at random among those within slack of the best (a softer player).
 */
export function* think(position, { maxDepth = 4, slack = 0, history = [] } = {}, ctx = {}) {
    const pos = position.clone();
    Object.assign(ctx, { nodes: 0, best: 0, score: 0, depth: 0, tt: new Map(), killers: [], path: [...history.slice(-120), pos.key()] });
    const moves = pos.legal();
    ctx.best = moves[0] ?? 0;
    if (moves.length <= 1) return ctx.best;
    orderMoves(pos, moves, 0, null);
    for (let d = 1; d <= maxDepth; d++) {
        let alpha = -INF, top = -INF;
        const scores = new Map();
        for (const m of moves) {
            pos.make(m); ctx.path.push(pos.key());
            const v = -(yield* negamax(pos, d - 1, -INF, slack ? INF : -alpha, 1, ctx));
            ctx.path.pop(); pos.unmake(m);
            scores.set(m, v);
            if (v > top) { top = v; ctx.best = m; }   // the first is the best of the depth before; a later one that beats it is sure
            if (v > alpha) alpha = v;
        }
        // the moves best-first for the next depth; ties keep their order (the queen first among promotions)
        moves.sort((a, c) => scores.get(c) - scores.get(a));
        ctx.best = moves[0]; ctx.score = top; ctx.depth = d;
        if (slack) {
            const near = moves.filter((m) => scores.get(m) >= top - slack && Math.abs(scores.get(m)) < MATE / 2);
            if (near.length > 1) ctx.best = near[Math.floor(Math.random() * near.length)];
        }
        if (Math.abs(top) > MATE / 2) break;   // a mate found: no need to look deeper
    }
    return ctx.best;
}

/** a random legal move, captures (the bigger the better), checks and promotions more likely: the easy computer */
export function easyMove(pos, rand = Math.random) {
    const moves = pos.legal();
    if (!moves.length) return 0;
    const w = moves.map((m) => {
        const cap = pos.captured(m);
        let x = 1 + (cap ? 2 + VALUE[Math.abs(cap)] / 100 : 0) + (mPromo(m) === QUEEN ? 4 : 0);
        pos.make(m);
        if (!pos.legal().length && pos.inCheck()) x += 50;   // a mate in one is seen even by the easy computer
        pos.unmake(m);
        return x;
    });
    let r = rand() * w.reduce((a, x) => a + x, 0);
    for (let i = 0; i < moves.length; i++) { r -= w[i]; if (r <= 0) return moves[i]; }
    return moves[moves.length - 1];
}
