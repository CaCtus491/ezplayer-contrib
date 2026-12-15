// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Bingo for hundreds of guests, in the format the host picks (90 balls, 75 balls, a quick game of 30, or a custom one): the host opens a game, the guests join from their phone with their name and
 * get a card (3 rows, 15 numbers, made on the phone from the game's seed and the phone's id: card.mjs), the numbers are
 * drawn one at a time (every few seconds, or each time the host taps "Draw a number" or presses a show button), said out
 * loud and shown big on the matrix, and marked on every card by itself. First a LINE wins (a whole row), then BINGO (the
 * whole card). The app knows every card, so it finds the winners itself the moment their number comes out (or, when
 * set, the guests press BINGO! and the app checks). The winners' names go on the lights with a party.
 *
 * The phones only send two things: joining (once) and, when set, a claim. Everything else is the status the player
 * sends to every phone, a few hundred bytes, so hundreds of guests can play at once.
 * The draw is fair: each number comes from crypto.randomInt among the ones not drawn yet.
 */

import { randomInt, randomBytes } from 'node:crypto';
import { cleanEnd } from './ending.mjs';
import { speak, listVoices } from './ending.mjs';
import { playSound, busFor } from './audio.mjs';
import { painter, cleanName, num, hex, hexRgb } from './player.mjs';
import { Text, plain, isBad, setBadExtra, bigGlyph } from './lights.mjs';
import { qrCode } from './qr.mjs';
import { bingoCard, cardScore, bingoFormat, columnOf } from './card.mjs';
import { THEME } from './theme.mjs';

export const minSize = { w: 16, h: 8 };
export const LOOK = {
    title: THEME.title ?? 'Christmas bingo',
    cols: THEME.cols ?? ['ff2a2a', '39d353', 'ffc83c', '2bb7ff', 'ff4fd8'],
    win: THEME.win ?? 'ffd23f',
    sparkle: THEME.sparkle ?? ['ffffff', 'ffd23f', 'ff2a2a', '39d353'],
    back: THEME.back ?? '0a1030',
};
const DEFAULTS = { target: '', title: '', format: 'b90', customBalls: 50, customRows: 4, customCols: 4, drawMode: 'auto', drawSecs: 10, prizes: 'both', claim: 'auto', joinUntil: 10,
    maxPlayers: 1000, showSecs: 10, callVoice: true, callVoiceName: '', callLang: 'en', callText: 'Number {n}', callVolume: 90, badWords: '', qr: true, qrUrl: '' };

function cleanGame(raw) {
    const s = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.target === 'string') s.target = raw.target.trim();
    if (typeof raw.title === 'string') s.title = plain(raw.title).trim().slice(0, 30);
    if (['b90', 'b75', 'b30', 'custom'].includes(raw.format)) s.format = raw.format;
    for (const [k, lo, hi] of [['customBalls', 4, 99], ['customRows', 2, 5], ['customCols', 2, 9]]) s[k] = num(raw[k], lo, hi, s[k]);
    if (raw.drawMode === 'auto' || raw.drawMode === 'manual') s.drawMode = raw.drawMode;
    if (raw.prizes === 'both' || raw.prizes === 'full') s.prizes = raw.prizes;
    if (raw.claim === 'auto' || raw.claim === 'press') s.claim = raw.claim;
    for (const [k, lo, hi] of [['drawSecs', 3, 120], ['joinUntil', 0, 90], ['maxPlayers', 2, 3000], ['showSecs', 3, 60], ['callVolume', 5, 100]]) s[k] = num(raw[k], lo, hi, s[k]);
    for (const k of ['callVoice', 'qr']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    if (typeof raw.callLang === 'string' && /^[a-z]{2}(-[A-Za-z]{2})?$/.test(raw.callLang.trim())) s.callLang = raw.callLang.trim();
    if (typeof raw.callVoiceName === 'string') s.callVoiceName = raw.callVoiceName.trim().slice(0, 80);
    if (typeof raw.callText === 'string') s.callText = raw.callText.replace(/\s+/g, ' ').trim().slice(0, 60) || DEFAULTS.callText;
    if (typeof raw.badWords === 'string') s.badWords = raw.badWords.slice(0, 4000);
    if (typeof raw.qrUrl === 'string') s.qrUrl = raw.qrUrl.trim().slice(0, 200);
    setBadExtra(s.badWords);
    return s;
}

export function cleanSettings(raw) {
    // the endings: a fanfare and the words for a LINE (record) and a BINGO (win)
    return cleanEnd(raw, cleanGame(raw), { endWinText: 'BINGO! {winner}', endRecordText: 'LINE! {winner}', endLoseText: '' });
}


export class Game {
    static startTypes = ['join'];

    constructor(s) {
        this.s = s; this.w = 32; this.h = 16; this.id = 0; this.usesBy = {};
        this.live = 'bingo'; this.liveN = null;
        this.voices = [];   // the voices this computer has (for the settings page's list), found once at the start
        listVoices().then((v) => { this.voices = v; console.log('bingo: voices: ' + (v.map((x) => x.name + ' (' + x.lang + ')').join(', ') || 'none')); }).catch(() => undefined);
        this.reset();
        this.phase = 'idle';
    }

    size(w, h) { this.w = w; this.h = h; }

    /** no game (player.mjs calls it after an error, too) */
    reset() {
        this.phase = 'idle'; this.stage = 'line'; this.drawn = []; this.players = new Map(); this.cards = new Map();
        this.fmt = bingoFormat(this.s.format, this.s.customBalls, this.s.customRows, this.s.customCols);   // fixed for the whole game
        this.winners = []; this.nextAt = 0; this.drawnAt = 0; this.wonAt = 0; this.seed = ''; this.result = '';
        this.party = null; this.speaking = Promise.resolve();
    }

    // ---- the host: the settings page's buttons (the live document "bingo": { what, n }) and a show button "draw" ----
    onLive(doc, now) {
        if (!doc || typeof doc !== 'object') { if (this.liveN === null) this.liveN = 0; return; }
        if (this.liveN === null) { this.liveN = doc.n; return; }      // the last press before a restart is not done again
        if (doc.n === this.liveN) return;
        this.liveN = doc.n;
        if (doc.what === 'say') this.sayTest(doc); else this.command(doc.what, now);
    }
    /** the settings page's Listen button: a number said with the voice picked there (not saved yet) */
    sayTest(doc) {
        const s = this.s, voice = typeof doc.voice === 'string' ? doc.voice.slice(0, 80) : s.callVoiceName;
        const lang = typeof doc.lang === 'string' && /^[a-z]{2}(-[A-Za-z]{2})?$/.test(doc.lang) ? doc.lang : s.callLang;
        const text = (typeof doc.text === 'string' && doc.text.trim() ? doc.text.trim().slice(0, 60) : s.callText).replace('{n}', '42');
        const bus = busFor(s.endBus, s.endPi, s.endPiKey);
        this.speaking = this.speaking.then(async () => { try { const v = await speak(text, lang, voice); if (v) await playSound(v.samples, v.rate, s.callVolume / 100, bus); } catch (e) { console.log('bingo: the test voice could not be played:', e.message); } });
    }
    onInput(name, d, now) { if (name === 'draw') this.command(this.phase === 'lobby' ? 'start' : 'draw', now); }
    command(what, now) {
        if (what === 'new') this.newGame(now);
        else if (what === 'start' && this.phase === 'lobby') { this.phase = 'playing'; this.nextAt = now + 2000; }
        else if (what === 'draw' && (this.phase === 'playing' || this.phase === 'paused' || this.phase === 'lobby')) { if (this.phase !== 'playing') this.phase = 'playing'; this.draw(now); }
        else if (what === 'pause' && this.phase === 'playing') this.phase = 'paused';
        else if (what === 'resume' && this.phase === 'paused') { this.phase = 'playing'; this.nextAt = now + 2000; }
        else if (what === 'end' && this.phase !== 'idle') { this.result = this.result || 'The game was ended by the host.'; this.finish(now); }
    }

    newGame(now) {
        this.reset();
        this.id += 1;
        this.seed = randomBytes(6).toString('hex');
        this.phase = 'lobby';
        this.stage = this.s.prizes === 'both' ? 'line' : 'full';
        console.log(`bingo: game ${this.id} open for joining`);
    }

    cardOf(id) {
        let c = this.cards.get(id);
        if (!c) { c = bingoCard(this.seed, id, this.fmt); this.cards.set(id, c); }
        return c;
    }

    canJoin() { return this.phase === 'lobby' || ((this.phase === 'playing' || this.phase === 'paused') && this.drawn.length <= this.s.joinUntil && !this.winners.length); }

    handle(client, d, now) {
        if (d.type === 'join') {
            if (this.players.has(client)) return '🎟️ You are in!';   // (again, for a phone that reloaded)
            if (this.phase === 'idle') return 'No game right now: wait for the host to start one.';
            if (!this.canJoin()) return 'This game has gone too far to join: wait for the next one!';
            if (this.players.size >= this.s.maxPlayers) return 'The game is full: wait for the next one!';
            let name = plain(cleanName(d.name, '')).trim();
            if (!name || isBad(name)) name = 'Player ' + (this.players.size + 1);
            this.players.set(client, name);
            this.usesBy._ = (this.usesBy._ ?? 0) + 1;
            return '🎟️ You are in!';   // short: hundreds of guests join at once, each gets this answer in the status
        }
        if (d.type === 'claim') {
            if (this.s.claim !== 'press') return '';
            if (!this.players.has(client)) return 'You are not in this game.';
            // a claim for the same number as the one being celebrated: a shared prize (they pressed a moment later)
            const late = this.phase === 'won' && this.party && this.party.stage === this.stage && this.party.n === this.drawn.length;
            if (this.phase !== 'playing' && this.phase !== 'paused' && !late) return '';
            if (late && this.party.ids.includes(client)) return '';
            const sc = cardScore(this.cardOf(client), new Set(this.drawn), this.fmt);
            if (late) {
                if (!(this.stage === 'line' ? sc.lines >= 1 : sc.full)) return '';
                const nm = this.players.get(client);
                this.party.ids.push(client); this.party.names.push(nm); this.winners.push({ name: nm, stage: this.stage, id: client });
                console.log(`bingo: ${this.stage === 'line' ? 'LINE' : 'BINGO'} shared with ${nm}`);
                return '';
            }
            if (this.stage === 'line' ? sc.lines >= 1 : sc.full) { this.win([client], now); return ''; }
            return this.stage === 'line' ? (this.fmt.kind === 'b75' ? 'Not yet: a LINE is a whole row, column or diagonal.' : 'Not yet: a LINE is a whole row of your card.') : 'Not yet: BINGO is the whole card.';
        }
        return '';
    }

    /** one more number: fair, among the ones not drawn yet; said out loud; the winners found at once */
    draw(now) {
        const B = this.fmt.balls;
        if (this.drawn.length >= B) { this.result = `All ${B} numbers are out.`; this.finish(now); return; }
        const left = [];
        const out = new Set(this.drawn);
        for (let n = 1; n <= B; n++) if (!out.has(n)) left.push(n);
        const n = left[randomInt(left.length)];
        this.drawn.push(n); this.drawnAt = now; this.nextAt = now + this.s.drawSecs * 1000;
        this.call(n);
        if (this.s.claim === 'auto') {
            const set = new Set(this.drawn), won = [];
            for (const id of this.players.keys()) {
                const sc = cardScore(this.cardOf(id), set, this.fmt);
                if (this.stage === 'line' ? sc.lines >= 1 : sc.full) won.push(id);
            }
            if (won.length) this.win(won, now + 1500);      // after the ball has landed on the lights
        }
    }

    call(n) {
        const s = this.s;
        if (!s.callVoice) return;
        const letter = this.fmt.kind === 'b75' ? 'BINGO'[columnOf(this.fmt, n)] + ' ' : '';
        const words = s.callText.replace('{n}', letter + String(n));
        const bus = busFor(s.endBus, s.endPi, s.endPiKey), vol = s.callVolume / 100;
        this.speaking = this.speaking.then(async () => {
            try { const v = await speak(words, s.callLang, s.callVoiceName); if (v) await playSound(v.samples, v.rate, vol, bus); } catch (e) { console.log('bingo: the number could not be said:', e.message); }
        });
    }

    win(ids, at) {
        const names = ids.map((id) => this.players.get(id) ?? 'Someone');
        ids.forEach((id, k) => this.winners.push({ name: names[k], stage: this.stage, id }));   // the phone finds itself by its id
        const stage = this.stage;
        this.party = { stage, names, at, ids: [...ids], n: this.drawn.length };
        this.phase = 'won'; this.wonAt = at;
        console.log(`bingo: ${stage === 'line' ? 'LINE' : 'BINGO'} for ${names.join(', ')} after ${this.drawn.length} numbers`);
        try { this.ending?.fire(this.s, stage === 'line' ? 'record' : 'win', { winner: names.join(' and '), colour: '', score: this.drawn.length }); } catch (e) { console.log('ending:', e.message); }
    }

    finish(now) {
        this.phase = 'over'; this.wonAt = now; this.nextAt = 0;
        if (!this.result) this.result = 'Thank you for playing!';
    }

    step(now) {
        if (this.phase === 'playing' && this.s.drawMode === 'auto' && now >= this.nextAt && this.nextAt) this.draw(now);
        if (this.phase === 'won' && now >= this.wonAt + this.s.showSecs * 1000) {
            if (this.party.stage === 'line') { this.stage = 'full'; this.phase = 'playing'; this.nextAt = now + 3000; }
            else { this.result = 'BINGO! ' + this.party.names.join(' and '); this.finish(now); }
        }
        if (this.phase === 'over' && now >= this.wonAt + this.s.showSecs * 1000) this.phase = 'idle';   // the lights go back to the show; the phones keep the result
    }

    message() {
        if (this.phase === 'idle') return this.result || 'No game right now: wait for the host to start one.';
        if (this.phase === 'lobby') return `Join now! ${this.players.size} player${this.players.size === 1 ? '' : 's'} in.`;
        if (this.phase === 'won') return `${this.party.stage === 'line' ? 'LINE' : 'BINGO'}! ${this.party.names.join(' and ')}`;
        if (this.phase === 'over') return this.result;
        if (this.phase === 'paused') return 'The game is paused.';
        return this.stage === 'line' ? 'Playing for a LINE!' : 'Playing for BINGO!';
    }

    status() {
        return { game: this.id, seed: this.seed, fmt: this.fmt, stage: this.stage, drawn: this.drawn, last: this.drawn.at(-1) ?? 0, players: this.players.size,
            canJoin: this.canJoin(), claim: this.s.claim, prizes: this.s.prizes, drawMode: this.s.drawMode, nextAt: this.phase === 'playing' && this.s.drawMode === 'auto' ? this.nextAt : 0,
            winners: this.winners, title: this.s.title || LOOK.title, cols: LOOK.cols, result: this.result, voices: this.voices.map((v) => [v.name, v.lang]) };
    }

    statResult() {
        const won = this.winners.filter((w) => w.stage === 'full');
        if (!this.players.size || !this.drawn.length) return null;
        return { players: [...this.players.values()].slice(0, 50).map((name) => ({ name })), winner: won.map((w) => w.name).join(' and '), cpuWon: false, what: 'bingo' };
    }

    // ---- the drawing ----
    render(out, w, h, now) {
        const set = painter(out, w, h), t = now / 1000;
        const back = hexRgb(LOOK.back), cols = LOOK.cols.map(hexRgb);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) set(x, y, back, 0.35 + 0.15 * (y / h));
        const glyph = { px: (x, y, c) => set(x, y, c) };
        const text = (str, cx, cy, sc, colOf) => {            // big letters, centred on (cx, cy)
            const x0 = Math.round(cx - (str.length * 8 * sc) / 2) + 4 * sc;
            [...str].forEach((ch, i) => bigGlyph(glyph, ch, x0 + i * 8 * sc, Math.round(cy), sc, typeof colOf === 'function' ? colOf(i) : colOf));
        };
        const fit = (n, hh = h, ww = w) => Math.max(1, Math.min(Math.floor(hh / 16), Math.floor(ww / (8 * n))));
        const disc = (cx, cy, r, c, k = 1) => {
            for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
                const d = Math.hypot(x - cx, y - cy);
                if (d <= r) set(x, y, d > r - 1.2 ? [255, 255, 255] : c, k * (d > r - 1.2 ? 0.9 : 0.55 + 0.45 * (1 - d / r)));
            }
        };
        // balls bouncing behind (lobby, paused)
        const bounce = (k) => { for (let i = 0; i < 6; i++) { const r = Math.max(2, Math.floor(Math.min(w, h) / 9)); const x = (Math.sin(t * (0.5 + i * 0.13) + i * 2) * 0.5 + 0.5) * (w - 2 * r) + r, y = h - r - 1 - Math.abs(Math.sin(t * 2 + i)) * (h - 2 * r - 2); disc(x, y, r, cols[i % cols.length], k); } };
        if (this.phase === 'lobby') {
            bounce(0.5);
            const q = this.s.qr && this.s.qrUrl ? qrCode(this.s.qrUrl) : null;
            const qs = q ? Math.max(1, Math.floor((h - 2) / (q.size + 4))) : 0, qw = q && (q.size + 4) * qs <= Math.min(w * 0.45, h) ? (q.size + 4) * qs : 0;
            const tw = w - qw;
            const sc = fit(5, Math.floor(h * 0.6), tw);
            text('BINGO', tw / 2, h * 0.32, sc, (i) => cols[i % cols.length]);
            const n = String(this.players.size), sc2 = Math.max(1, Math.min(sc, fit(n.length + 1, Math.floor(h * 0.4), tw)));
            if (h >= 32) text(n + '\x7f'.slice(1), tw / 2, h * 0.78, sc2, [255, 255, 255]);
            if (qw) {
                const x0 = w - qw, y0 = Math.floor((h - qw) / 2);
                for (let y = 0; y < qw; y++) for (let x = 0; x < qw; x++) set(x0 + x, y0 + y, q.dark(Math.floor(x / qs) - 2, Math.floor(y / qs) - 2) ? [0, 0, 0] : [255, 255, 255]);
            }
            return;
        }
        if (this.phase === 'won' || this.phase === 'over') {
            const p = this.party;
            const word = p ? (p.stage === 'line' ? 'LINE!' : 'BINGO!') : 'BINGO';
            const sparkle = LOOK.sparkle.map(hexRgb);
            for (let i = 0; i < w * h / 25; i++) { const x = Math.floor((Math.sin(i * 91.7) * 0.5 + 0.5) * w), y = Math.floor(((Math.sin(i * 37.3) * 0.5 + 0.5) * h + t * (3 + (i % 5))) % h); set(x, y, sparkle[i % sparkle.length], 0.5 + 0.5 * Math.sin(t * 6 + i)); }
            const big = h >= 24 ? Math.floor(h * 0.55) : h;
            text(word, w / 2, big / 2, fit(word.length, big), (i) => (Math.floor(t * 4) + i) % 2 ? hexRgb(LOOK.win) : [255, 255, 255]);
            if (p && h >= 24) {
                const band = h - big;
                if (!this.nameText || this.nameText.key !== p.names.join('|') + w + band) this.nameText = { key: p.names.join('|') + w + band, anim: new Text(w, band, p.names.join(' & '), [255, 255, 255]) };
                const f = this.nameText.anim.frame(t % this.nameText.anim.seconds());
                for (let y = 0; y < band; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 3; if (f[i] || f[i + 1] || f[i + 2]) set(x, big + y, [f[i], f[i + 1], f[i + 2]]); }
            }
            return;
        }
        // playing / paused: the number that came out, big in its ball; the ones before it beside; how many are out
        const n = this.drawn.at(-1);
        const since = now - this.drawnAt, rolling = since < 1200 && n;
        const R = Math.max(4, Math.floor(Math.min(h / 2 - 1, w * 0.3)));
        const side = w > 1.8 * h, cx = side ? R + 2 : w / 2, cy = h / 2;   // wide enough: the ball on the left, the last numbers beside it
        if (this.phase === 'paused') bounce(0.25);
        const shown = rolling ? 1 + ((Math.floor(since / 60) * 37 + n) % this.fmt.balls) : n;
        const colOf = (m) => cols[columnOf(this.fmt, m) % cols.length];
        if (n) {
            const k = rolling ? 0.6 + 0.4 * Math.sin(since / 40) : 1;
            disc(cx + (rolling ? Math.sin(since / 50) * 2 : 0), cy, R, colOf(shown), k);
            const label = String(shown), sc = Math.max(1, Math.min(Math.floor((R * 1.3) / 16), Math.floor((R * 1.5) / (8 * label.length))));
            text(label, cx, cy, sc, [255, 255, 255]);
        } else text('?', cx, cy, Math.max(1, Math.floor(R / 10)), [255, 255, 255]);
        if (side) {
            // the last numbers in small balls, and how many are out
            const prev = this.drawn.slice(-6, rolling ? -1 : undefined).slice(0, -1).reverse().slice(0, 4);
            const r = Math.max(3, Math.floor(R * 0.45)), x0 = cx + R + r + 4;
            prev.forEach((m, i) => {
                const x = x0 + i * (2 * r + 3);
                if (x + r >= w) return;
                disc(x, cy - (h >= 32 ? r * 0.6 : 0), r, colOf(m), 0.8);
                text(String(m), x, cy - (h >= 32 ? r * 0.6 : 0), Math.max(1, Math.floor((r * 1.4) / (8 * String(m).length))), [255, 255, 255]);
            });
            if (h >= 32) {
                const label = this.drawn.length + '/' + this.fmt.balls, sc = Math.max(1, Math.floor(Math.min((h - cy - r) / 16, (w - x0) / (8 * label.length + 8))));
                text(label, x0 + (label.length * 8 * sc) / 2 - r, h - 8 * sc - 1, sc, hexRgb(LOOK.win));
            }
        }
        if (this.phase === 'paused' && Math.floor(t * 2) % 2) for (let y = 2; y < Math.min(h - 2, 2 + Math.max(4, h / 4)); y++) { set(w - 4, y, [255, 255, 255]); set(w - 7, y, [255, 255, 255]); }
    }
}
