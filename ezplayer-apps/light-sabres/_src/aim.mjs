// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Adds the aim tool (aim.js) to Light sabres' built settings page: the build runs it after the pages are made (afterBuild
 * in config.json), with the app folder.
 */
import fs from 'node:fs';
import path from 'node:path';

const app = process.argv[2], src = path.join(app, '_src'), file = path.join(app, 'config', 'index.html');
const read = (p) => fs.readFileSync(p, 'utf8');
const once = (s, a, b) => { if (s.split(a).length !== 2) throw new Error(`not once: ${a.slice(0, 60)}`); return s.replace(a, () => b); };
let c = read(file);
c = once(c, '</style>', `  #aimPad { width: 100%; max-width: 420px; aspect-ratio: 1; display: block; margin: 8px auto; border-radius: 12px; border: 1px solid var(--line); touch-action: none; }
  .aimBtns { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .aimBtns button { margin: 0; padding: 8px 12px; }
  .aimBtns button.ghost, .aimBtns select, .aimBtns input { color: var(--text); background: #2a2140; border: 1px solid var(--line); width: auto; }
  #aimWith label { display: inline-flex; align-items: center; gap: 4px; margin: 0 12px 0 0; font-weight: normal; }
  #aimWith input { width: auto; margin: 0; }
  #aimRead { white-space: pre-wrap; font: 13px/1.4 ui-monospace, Consolas, monospace; color: var(--dim); }
</style>`);
c = once(c, '<div id="fields"></div>', `<div id="aimBlock" class="off">
<h2>🎯 Aim and limits</h2>
<p class="hint">Steer a real head, then set the edges of the box its beam may sweep: visitors move inside it, nowhere else (keep it clear of the neighbours' windows). Pick a head, press Start aiming (it lights white, or in the colour picked; a visitor holding it loses it), drag on the square or use the arrows, and set each edge where the beam should stop. Trace the box goes round it once to check.</p>
<div class="aimBtns"><select id="aimHead"></select><button id="aimGo" type="button">🎯 Start aiming</button></div>
<div id="aimWithRow"><label>Aim together with (they move as one, and every edge set goes to them all), or copy this head's box to them</label><div class="aimBtns" id="aimWith"></div></div>
<canvas id="aimPad" width="400" height="400"></canvas>
<div id="aimRead"></div>\n<p class="hint" id="aimLive"></p>
<div class="aimBtns" style="margin-top:8px"><button class="ghost" id="aimL" type="button">◀</button><button class="ghost" id="aimR" type="button">▶</button><button class="ghost" id="aimU" type="button">▲</button><button class="ghost" id="aimD" type="button">▼</button>
<select id="aimStep"><option value="32">tiny steps</option><option value="256" selected>small steps</option><option value="2048">big steps</option></select></div>
<div class="aimBtns" style="margin-top:8px"><button id="aimSet_left" type="button">Left edge here</button><button id="aimSet_right" type="button">Right edge here</button><button id="aimSet_top" type="button">Top edge here</button><button id="aimSet_bottom" type="button">Bottom edge here</button></div>
<div class="aimBtns" style="margin-top:8px"><button class="ghost" id="aimTrace" type="button">🔁 Trace the box</button><button class="ghost" id="aimCopy" type="button">📋 Copy this box to the ticked heads</button><button class="ghost" id="aimClear" type="button">Clear the box</button></div>
<label for="aimColour">Colour while aiming</label><div class="aimBtns"><select id="aimColour"></select></div>
<label>Try a channel while aiming (to find the gobo, prism or flash values)</label>
<div class="aimBtns"><input id="aimCh" type="number" min="1" max="512" placeholder="channel" style="width:110px"><input id="aimVal" type="number" min="0" max="255" placeholder="value" style="width:110px"><button class="ghost" id="aimTry" type="button">Try</button><button class="ghost" id="aimUntry" type="button">Stop trying</button></div>
</div>
<p class="hint" id="aimNote"></p>
<div id="fields"></div>`);
c = once(c, '  async function init() {', read(path.join(src, 'aim.js')).replace(/\s*$/, '\n') + '  async function init() {');
c = once(c, '    fillPickers();\n', '    fillPickers();\n    aimInit();\n');
c = c.replaceAll('➕ New prop', '➕ New light').replace('a whole prop line is made, with an icon and a name you can change. Tap more to add them to that prop.', 'a whole line is made, with an icon and a name you can change.');
fs.writeFileSync(file, c);
