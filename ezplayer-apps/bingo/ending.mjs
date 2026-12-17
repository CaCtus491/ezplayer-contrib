// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * When someone wins or loses a game: a sound (built in, or the show's own WAV files), the words said out loud by the
 * computer's own voice and the words written across the lights. Every part is switched on in the game's settings (all
 * off by default), and each one for a win, a loss or both.
 * Whatever those say, the game also posts the show inputs win, lose, record and end (inputs.mjs) with who won, their
 * colour and the score: machines (bubbles, fog, snow…) are the Show effects app's, which takes these inputs when the
 * owner maps them to it on the Apps card.
 *
 * The game says what happened through outcome(): { kind: 'win' | 'lose' | 'record', vars: { winner, colour, score } }.
 * The words can use {winner} (a name, "Player 1", or the colour), {colour} (the winner's colour, as a word) and {score}.
 * Shared by all the ShowPlay game apps; needs inputs.mjs, audio.mjs and lights.mjs next to it.
 */

import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { postInput } from './inputs.mjs';
import { playSound, readWav, tempWav, busFor } from './audio.mjs';
import { Text, plain } from './lights.mjs';

export const END_DEFAULTS = {
    endWin: true, endLose: true,
    endSound: 'off', endWinWav: '', endLoseWav: '', endVolume: 80, endBus: 'immediate',
    endVoice: false, endVoiceLang: 'en', endBanner: false,
    endWinText: '{winner} wins!', endLoseText: 'Game over!', endRecordText: 'New record: {score}!',
};

/** the ending settings, checked, added to a game's settings (texts: the game's own default words) */
export function cleanEnd(raw, s, texts = {}) {
    Object.assign(s, END_DEFAULTS, texts);
    if (!raw || typeof raw !== 'object') return s;
    for (const k of ['endWin', 'endLose', 'endVoice', 'endBanner']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    if (['off', 'built', 'files'].includes(raw.endSound)) s.endSound = raw.endSound;
    if (['immediate', 'main', 'local'].includes(raw.endBus)) s.endBus = raw.endBus;
    const num = (k, lo, hi) => { const v = raw[k]; const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? +v : NaN; if (Number.isFinite(n)) s[k] = Math.max(lo, Math.min(hi, Math.round(n))); };
    num('endVolume', 5, 100);
    for (const k of ['endWinWav', 'endLoseWav']) if (typeof raw[k] === 'string') s[k] = raw[k].trim().slice(0, 300);
    for (const k of ['endWinText', 'endLoseText', 'endRecordText']) if (typeof raw[k] === 'string') s[k] = raw[k].trim().slice(0, 60);
    if (typeof raw.endVoiceLang === 'string' && /^[a-zA-Z-]{0,10}$/.test(raw.endVoiceLang.trim())) s.endVoiceLang = raw.endVoiceLang.trim();
    return s;
}

const NAMED = [['Red', 255, 40, 40], ['Orange', 255, 130, 20], ['Yellow', 255, 220, 50], ['Green', 50, 210, 80], ['Cyan', 40, 200, 230],
    ['Blue', 40, 110, 255], ['Purple', 150, 80, 255], ['Pink', 255, 80, 200], ['White', 255, 255, 255]];
/** a colour (rrggbb) as a word: Red, Blue… */
export function colourName(hex) {
    const n = parseInt(String(hex || '').replace('#', ''), 16);
    if (!Number.isFinite(n)) return '';
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    let best = '', d = Infinity;
    for (const [name, R, G, B] of NAMED) { const e = (r - R) ** 2 + (g - G) ** 2 + (b - B) ** 2; if (e < d) { d = e; best = name; } }
    return best;
}

export function endWords(s, kind, vars = {}) {
    const t = kind === 'record' ? s.endRecordText : kind === 'win' ? s.endWinText : s.endLoseText;
    return String(t || '').replace(/\{(winner|colour|color|score)\}/g, (_, k) => String(vars[k === 'color' ? 'colour' : k] ?? '')).replace(/\s+/g, ' ').trim();
}

// ---- the built-in sounds: a short fanfare and a sad "wah wah wah waaah" ----
const RATE = 22050;
function tone(out, at, f0, f1, secs, vol, vib = 0) {
    const n = Math.floor(secs * RATE), s0 = Math.floor(at * RATE);
    let ph = 0;
    for (let i = 0; i < n && s0 + i < out.length; i++) {
        const t = i / RATE, f = f0 + (f1 - f0) * (i / n) + (vib ? Math.sin(t * 2 * Math.PI * 6) * vib : 0);
        ph += 2 * Math.PI * f / RATE;
        const env = Math.min(1, t / 0.01) * Math.min(1, (secs - t) / 0.06);
        const v = (Math.sin(ph) * 0.6 + Math.sin(2 * ph) * 0.25 + Math.sin(3 * ph) * 0.15) * env * vol;   // brassy
        out[s0 + i] = Math.max(-32767, Math.min(32767, out[s0 + i] + v * 26000));
    }
}
export function builtInSound(kind) {
    if (kind === 'lose') {
        const out = new Int16Array(Math.floor(2.4 * RATE));
        tone(out, 0.0, 392, 392, 0.42, 0.8); tone(out, 0.48, 370, 370, 0.42, 0.8); tone(out, 0.96, 349, 349, 0.42, 0.8);
        tone(out, 1.44, 330, 318, 0.95, 0.85, 7);
        return out;
    }
    const out = new Int16Array(Math.floor(1.7 * RATE));
    tone(out, 0.0, 523, 523, 0.14, 0.7); tone(out, 0.16, 659, 659, 0.14, 0.7); tone(out, 0.32, 784, 784, 0.14, 0.7);
    tone(out, 0.5, 1047, 1047, 0.55, 0.8); tone(out, 0.5, 784, 784, 0.55, 0.4); tone(out, 1.1, 1047, 1047, 0.55, 0.6, 4);
    return out;
}

// ---- the computer's own voice: Windows (System.Speech), macOS (say), Linux (espeak-ng, espeak or pico2wave) ----
function run(cmd, args) {
    return new Promise((ok) => {
        let p; try { p = spawn(cmd, args, { stdio: 'ignore', windowsHide: true }); } catch (e) { ok(false); return; }
        const t = setTimeout(() => p.kill(), 20000);
        p.on('error', () => { clearTimeout(t); ok(false); });
        p.on('exit', (c) => { clearTimeout(t); ok(c === 0); });
    });
}
const voiceCache = new Map();
/** the words said by the computer, as { rate, samples }, or null when this computer has no voice */
export async function speak(words, lang = 'en', voiceName = '') {
    const key = lang + '|' + voiceName + '|' + words;
    if (voiceCache.has(key)) return voiceCache.get(key);
    const file = tempWav('voice'), say = plain(words).replace(/["'`$\\]/g, ' ').slice(0, 120);
    let ok = false;
    if (process.platform === 'win32') {
        // Windows has two kinds of voices: the newer ones (Settings, Time & language, Speech: "Microsoft Helia" for
        // Portuguese, any language added there) and the older desktop ones ("Microsoft Zira"). A newer voice in the
        // language asked for is used first; otherwise an older one in that language; otherwise the default voice.
        const f = file.replace(/'/g, "''"), L = (lang || 'en').replace(/[^A-Za-z-]/g, ''), N = String(voiceName || '').replace(/['`$\\]/g, '').slice(0, 80);
        const ps = `$ErrorActionPreference = 'Stop'; $done = $false; try { ` +
            `Add-Type -AssemblyName System.Runtime.WindowsRuntime; ` +
            `$at = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]; ` +
            `[Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime] | Out-Null; ` +
            `[Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime] | Out-Null; ` +
            `$all = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices; $v = $null; ` +
            `if ('${N}') { $v = $all | Where-Object { $_.DisplayName -eq '${N}' } | Select-Object -First 1 } elseif ('${L}') { $v = $all | Where-Object { $_.Language -like '${L}*' } | Select-Object -First 1 }; ` +
            `if ($v) { $s = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer; $s.Voice = $v; ` +
            `$t = $at.MakeGenericMethod([Windows.Media.SpeechSynthesis.SpeechSynthesisStream]).Invoke($null, @($s.SynthesizeTextToStreamAsync('${say}'))); $t.Wait(); $st = $t.Result; ` +
            `$r = New-Object Windows.Storage.Streams.DataReader($st.GetInputStreamAt(0)); $l = $at.MakeGenericMethod([UInt32]).Invoke($null, @($r.LoadAsync([UInt32]$st.Size))); $l.Wait(); ` +
            `$b = New-Object byte[] $st.Size; $r.ReadBytes($b); [IO.File]::WriteAllBytes('${f}', $b); $done = $true } } catch { } ` +
            `if (-not $done) { Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; ` +
            `$v = $null; if ('${N}') { $v = $s.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Name -like '${N}*' } | Select-Object -First 1 }; ` +
            `if (-not $v) { $v = $s.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -like '${L}*' } | Select-Object -First 1 }; ` +
            `if ($v) { $s.SelectVoice($v.VoiceInfo.Name) }; $s.Rate = 0; $s.SetOutputToWaveFile('${f}'); $s.Speak('${say}'); $s.Dispose() }`;
        ok = await run('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps]);
    } else if (process.platform === 'darwin') ok = await run('say', ['--data-format=LEI16@22050', '-o', file, say]);
    else {
        ok = await run('espeak-ng', ['-v', lang || 'en', '-w', file, say]) || await run('espeak', ['-v', lang || 'en', '-w', file, say])
            || await run('pico2wave', ['-l', lang === 'en' ? 'en-US' : lang, '-w', file, say]);
    }
    let out = null;
    try { if (ok) { const w = readWav(file); out = { rate: w.rate, samples: w.mono(0, w.seconds) }; } } catch (e) { out = null; }
    fs.rm(file, () => undefined);
    if (voiceCache.size > 120) voiceCache.clear();   // bingo: every number said once, then from the cache
    voiceCache.set(key, out);
    return out;
}

/** the voices this computer has, for the settings page: [{ name, lang }] (Windows: the newer and the older ones;
 * Linux: espeak-ng's languages; macOS: say's voices) */
export function listVoices() {
    return new Promise((ok) => {
        const done = (txt) => ok(txt);
        let cmd, args, parse;
        if (process.platform === 'win32') {
            const ps = `$o = @(); try { Add-Type -AssemblyName System.Runtime.WindowsRuntime; ` +
                `[Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime] | Out-Null; ` +
                `foreach ($v in [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices) { $o += ($v.DisplayName + '|' + $v.Language) } } catch { }; ` +
                `try { Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; ` +
                `foreach ($v in $s.GetInstalledVoices()) { if ($v.Enabled) { $o += ($v.VoiceInfo.Name + '|' + $v.VoiceInfo.Culture.Name) } }; $s.Dispose() } catch { }; $o -join [char]10`;
            cmd = 'powershell'; args = ['-NoProfile', '-NonInteractive', '-Command', ps];
            parse = (t) => t.split(/\r?\n/).map((l) => l.split('|')).filter((x) => x.length === 2 && x[0].trim()).map(([n, l]) => ({ name: n.trim(), lang: l.trim() }));
        } else if (process.platform === 'darwin') {
            cmd = 'say'; args = ['-v', '?'];
            parse = (t) => t.split('\n').map((l) => l.match(/^(.+?)\s{2,}([a-z]{2}_[A-Z]{2})/)).filter(Boolean).map((m) => ({ name: m[1].trim(), lang: m[2].replace('_', '-') }));
        } else {
            cmd = 'espeak-ng'; args = ['--voices'];
            parse = (t) => t.split('\n').slice(1).map((l) => l.trim().split(/\s+/)).filter((x) => x.length > 3).map((x) => ({ name: 'espeak ' + x[1], lang: x[1] }));
        }
        let out = '';
        let p; try { p = spawn(cmd, args, { windowsHide: true }); } catch (e) { done([]); return; }
        const t = setTimeout(() => p.kill(), 20000);
        p.stdout.on('data', (d) => { out += d; });
        p.on('error', () => { clearTimeout(t); done([]); });
        p.on('exit', () => { clearTimeout(t); try { const seen = new Set(); done(parse(out).filter((v) => !seen.has(v.name) && seen.add(v.name)).slice(0, 60)); } catch { done([]); } });
    });
}

/** one per app: plays the ending of each game, draws its words across the lights and posts the show inputs */
export class Ending {
    constructor(log = (...a) => console.log('ending:', ...a)) {
        this.log = log; this.soundBusy = false;
        this.banner = null; this.warnedVoice = false;
    }
    /** what happened: kind 'win', 'lose' or 'record' (a win alone: a new best score) */
    fire(s, kind, vars = {}) {
        if (!s || !['win', 'lose', 'record'].includes(kind)) return;
        // the show inputs go out whatever the settings below say: the owner maps them on the Apps card (Show effects)
        const value = { kind, winner: String(vars.winner ?? ''), colour: String(vars.colour ?? ''), score: vars.score ?? '' };
        void postInput(kind, value);
        if (kind !== 'record') void postInput('end', value);   // a record is a best score so far: the game goes on
        const lose = kind === 'lose';
        if (lose ? !s.endLose : !s.endWin) return;
        const words = endWords(s, kind, vars);
        this.log(`${kind}: ${words || '(no words)'}`);
        if (s.endBanner && words) this.banner = { words, col: lose ? [255, 60, 60] : [255, 200, 40], t0: Date.now(), anim: null };
        void this.sound(s, kind, words);
    }
    /** a game that ended with nobody winning or losing (the time ran out): only the show input end */
    over(vars = {}) {
        void postInput('end', { kind: 'none', winner: '', colour: '', score: vars.score ?? '' });
    }
    async sound(s, kind, words) {
        if (this.soundBusy) return;
        this.soundBusy = true;
        try {
            const vol = s.endVolume / 100, lose = kind === 'lose', bus = busFor(s.endBus);
            if (s.endSound === 'built') await playSound(builtInSound(lose ? 'lose' : 'win'), RATE, vol, bus);
            else if (s.endSound === 'files') {
                const f = lose ? s.endLoseWav : s.endWinWav;
                if (f) { try { const w = readWav(f); await playSound(w.mono(0, Math.min(15, w.seconds)), w.rate, vol, bus); } catch (e) { this.log(`the sound ${f} could not be played: ${e.message}`); } }
            }
            if (s.endVoice && words) {
                const v = await speak(words, s.endVoiceLang);
                if (v) await playSound(v.samples, v.rate, vol, bus);
                else if (!this.warnedVoice) { this.warnedVoice = true; this.log('this computer has no voice to say the words (on Linux install espeak-ng)'); }
            }
        } catch (e) { this.log('sound:', e.message); }
        finally { this.soundBusy = false; }
    }
    /** writes the words across the lights (over what the game draws), once, with a dark band behind them */
    draw(out, w, h, now) {
        const b = this.banner;
        if (!b) return;
        if (!b.anim || b.anim.w !== w || b.anim.h !== h) { b.anim = new Text(w, h, b.words.toUpperCase(), b.col); b.top = 0; }
        const t = (now - b.t0) / 1000;
        if (t > b.anim.seconds()) { this.banner = null; return; }
        const f = b.anim.frame(t), bw = b.anim.w, bh = b.anim.h;
        for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
            const i = (y * bw + x) * 3, o = ((y + b.top) * w + x) * 3;
            if (f[i] || f[i + 1] || f[i + 2]) { out[o] = f[i]; out[o + 1] = f[i + 1]; out[o + 2] = f[i + 2]; }
            else { out[o] >>= 2; out[o + 1] >>= 2; out[o + 2] >>= 2; }
        }
    }
    busy() { return !!this.banner; }
}

/** where the machines went, for the settings page */
export const HINT = "Machines (bubbles, fog, snow…) are in the Show effects app: map this game's inputs (win, lose, end) to it on the Apps card. To hear the sound on another computer, play an EZPlayer audio bus there.";

/** the settings fields for the game's settings page, with the game's own words and what it can tell */
export function endFields(texts = {}, record = false) {
    const d = { ...END_DEFAULTS, ...texts };
    return [
        { section: '🎉 When someone wins or loses' },
        { id: 'endWin', type: 'check', text: '🏆 When someone wins', default: true },
        { id: 'endLose', type: 'check', text: '😢 When someone loses (or the computer wins)', default: true },
        { id: 'endSound', type: 'select', label: '🔊 Sound', options: [['off', 'Off'], ['built', 'Built in: a fanfare for a win, a "wah wah" for a loss'], ['files', 'My own WAV files']], default: 'off' },
        { id: 'endVolume', type: 'number', label: 'Volume (5 to 100)', min: 5, max: 100, default: 80 },
        { id: 'endBus', type: 'select', label: 'Where it plays', options: [['immediate', "The show's speakers (EZPlayer)"], ['main', "Mixed with the show's music (EZPlayer)"], ['local', "This computer's speaker"]], default: 'immediate', end: true },
        { id: 'endWinWav', type: 'text', label: 'My own sound for a win (a WAV file on this computer)', default: '', placeholder: 'C:\\Sounds\\win.wav' },
        { id: 'endLoseWav', type: 'text', label: 'My own sound for a loss', default: '', placeholder: 'C:\\Sounds\\lose.wav', end: true },
        { id: 'endVoice', type: 'check', text: "🗣️ Say the words out loud (the computer's own voice, after the sound)", default: false },
        { id: 'endVoiceLang', type: 'text', label: 'Voice language (en, pt, es…; the computer must have that voice)', default: 'en', placeholder: 'en' },
        { id: 'endBanner', type: 'check', text: '🔤 Write the words across the lights', default: false },
        { id: 'endWinText', type: 'text', label: 'Words for a win: {winner}, {colour}, {score}', default: d.endWinText },
        ...(record ? [{ id: 'endRecordText', type: 'text', label: 'Words for a new best score of the day', default: d.endRecordText }] : []),
        { id: 'endLoseText', type: 'text', label: 'Words for a loss', default: d.endLoseText, end: true, hint: HINT },
    ];
}
