// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Adds the place editor to the built settings page (config/index.html) of Messages on the lights: a list of up to 8
 * places, each a matrix (one model) or the house (icicle and outline models with how the letters look), with a name and
 * an emoji for visitors and what it takes (messages, pictures, effects, drawings); add, remove, move up and down; and
 * on each house place "🏠 Show a test on the house" and "⏹ Stop". The shared settings page has no field for this, so
 * this runs after the page is built (the build step's "afterBuild", also on each pack's copy).
 *
 * The app's setup.mjs is put in the page as it is, so the page turns old settings (where / target / house) into
 * places exactly as the app does, and refuses to save two places on the same model. The places are saved in the
 * settings as { places: [...], everywhere }. The test writes the private document "houseTest"
 * ({ n, secs, place, settings }: that place's settings on the page, saved or not). Running this twice changes nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MARK = '// the places (messages)';

const CSS = `  .place { border: 1px solid var(--line); border-radius: 12px; padding: 4px 12px 12px; margin: 12px 0; background: #140f20; }
  .plHead { display: grid; grid-template-columns: 64px 1fr; gap: 8px; align-items: end; }
  .plHead input.emoji { text-align: center; font-size: 22px; padding: 6px; }
  .plTools { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 8px; }
  .plTools select { flex: 1 1 160px; width: auto; }
  .plTools button, .plAdd button { margin: 0; padding: 8px 12px; color: var(--text); background: #2a2140; border: 1px solid var(--line); }
  .plAdd { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 8px; }
  .plAdd button { color: #1a1200; background: var(--accent); border: 0; padding: 10px 16px; }
  .plWarn { color: #ff8a7a; font-size: 14px; margin-top: 8px; min-height: 0; }
  .plInfo { margin-top: 8px; font-size: 14px; }
  .plNote { color: var(--accent); min-height: 20px; margin-top: 4px; }
  .hostBtns { display: flex; flex-wrap: wrap; gap: 10px; }
  .hostBtns button { margin-top: 8px; }
  .hostBtns button.ghost { color: var(--text); background: #2a2140; border: 1px solid var(--line); }
</style>`;

// how a house place looks: the fields of version 8's "Along the house"
const HOUSE_FIELDS = [
    { id: 'houseOrder', type: 'select', label: 'Order of the icicle models', options: [['list', 'As listed above'], ['pos', 'By where they are (left to right, seen from the front)']] },
    { id: 'sides', type: 'select', label: 'Parts that go back (a side of the house, the corner of a porch)', options: [['along', 'Every drop a letter column (the letters follow the eaves round the corners)'], ['street', 'Squeezed as seen from straight in front: only as wide as they look']],
      hint: 'Squeezed: a part going back is only as wide as it looks from straight in front and shows the letter passing in front of it (for a long side seen only from the front; a porch corner seen at an angle is better with every drop a column).' },
    { id: 'letterRows', type: 'select', label: 'Letter height on the icicles', options: [['common', 'The most common drop length'], ['shortest', 'The shortest drop (letters always whole)'], ...[3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => [String(n), n + ' rows'])],
      hint: 'With the most common length, shorter drops show only the top rows of the letters. 7 rows or more: the big letters; 5 or 6: small letters; 3 or 4: dots.' },
    { id: 'reverse', type: 'check', text: 'Swap left and right (if the text runs the wrong way along the house)' },
    { id: 'letters', type: 'select', label: 'Letter colours', options: [['alt', 'Two colours, one letter each'], ['one', 'One colour (the one the visitor picked)'], ['rainbow', 'Rainbow']] },
    { id: 'caps', type: 'check', text: 'Capital letters only (easier to read on icicles; visitors seldom think to type them)' },
    { id: 'col1', type: 'color', label: 'First colour' },
    { id: 'col2', type: 'color', label: 'Second colour' },
    { id: 'houseBg', type: 'select', label: 'Background on the icicles', options: [['snow', 'Falling snow'], ['twinkle', 'Twinkle'], ['rainbow', 'Rainbow'], ['steady', 'A steady colour'], ['none', 'None (dark)']] },
    { id: 'span', type: 'select', label: 'While a message goes by', options: [['house', 'The whole house shows the message'], ['text', 'Only the drops near the message; the rest keep the show']],
      hint: 'With only the drops near the message, the rest of the icicles go on with the show and the message fades in and out over a few drops each side; keep Between messages on going back to the show.' },
    { id: 'fadeDrops', type: 'number', label: 'Drops fading in and out each side of the message', min: 1, max: 40 },
    { id: 'bgColor', type: 'color', label: 'Steady colour' },
    { id: 'bgDim', type: 'number', label: 'Background brightness while a message goes by (%)', min: 0, max: 100 },
    { id: 'between', type: 'select', label: 'Between messages (nothing waiting)', options: [['show', "The house's lights go back to the show"], ['bg', 'The background goes on'], ['rainbow', 'The background, with a rainbow sweeping along the house']] },
    { id: 'houseSpeed', type: 'number', label: 'Speed (icicle drops a second)', min: 2, max: 30 },
    { id: 'houseTimes', type: 'number', label: 'Times each message goes along the house', min: 1, max: 5 },
];

const code = (setup) => `  let app;
  ${MARK}: each a matrix or the house, kept in "places" and saved as settings.places
  const SETUP = (() => {
${setup.replace(/^export /gm, '').replace(/^/gm, '    ').replace(/^\s+$/gm, '')}
    return { MAX_PLACES, KINDS, HOUSE_DEFAULTS, namesOf, niceName, cleanHouse, cleanPlace, cleanPlaces, checkPlaces, modelsOf };
  })();
  const PF = FIELDS.find((f) => f.type === 'places') || {};
  const HOUSE_D = { ...SETUP.HOUSE_DEFAULTS, col1: PF.col1 || SETUP.HOUSE_DEFAULTS.col1, col2: PF.col2 || SETUP.HOUSE_DEFAULTS.col2 };
  const HOUSE_FIELDS = ${JSON.stringify(HOUSE_FIELDS)};
  const KIND_TEXT = { text: 'Messages', gif: 'Pictures', fx: 'Effects', draw: 'Drawings' };
  let places = [], shown = null, matrixFits = null, lastStatus = null, testN = Date.now();
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const newId = () => 'p' + Math.random().toString(36).slice(2, 8);
  const autoName = (p, model) => !p.name.trim() || /^Matrix \\d+$/.test(p.name) || p.name === SETUP.niceName(model);
  // the show's models, for the pickers (only on the home network): the house's boxes list them (showModels, as the
  // shared page's boxes of several models); a matrix place uses the player's picker with the shared page's matrix rule
  async function loadModels() {
    const [m, f] = await Promise.all([showModels(), matrixFilter(MIN)]);
    shown = m.models; matrixFits = f;
    drawPlaces();
  }
  function picker(t, label, after) {   // a search box and the models: a tap adds the name to the box t, at the cursor
    const wrap = mk('div'), q = mk('input'), box = mk('div', 'picker');
    q.type = 'text'; q.placeholder = 'Search models…';
    const show = () => {
      const s = q.value.trim().toLowerCase(), items = (shown || []).filter((n) => !s || n.toLowerCase().includes(s)).slice(0, 300);
      box.replaceChildren(...items.map((n) => { const b = mk('button', '', n); b.type = 'button'; b.addEventListener('click', () => {
        const at = t.selectionStart ?? t.value.length, before = t.value.slice(0, at), rest = t.value.slice(at), sep = !before || /[,\\n]\\s*$/.test(before) ? (/,$/.test(before) ? ' ' : '') : ', ';
        t.value = before + sep + n + rest; t.focus(); t.selectionStart = t.selectionEnd = (before + sep + n).length; after();
      }); return b; }));
      if (!items.length) box.textContent = shown === null ? 'Loading…' : app && app.apiBase === null ? 'The models are listed only on the home network.' : 'No model found.';
    };
    q.addEventListener('input', show); show();
    wrap.append(mk('label', '', label), q, box);
    return wrap;
  }
  function field(p, f, after) {   // one of the house's settings, written straight into the place
    const cell = mk('div'), id = 'h_' + p.id + '_' + f.id;
    if (f.type === 'check') {
      const c = mk('div', 'checks'), l = mk('label'), i = mk('input'); i.type = 'checkbox'; i.id = id; i.checked = !!p[f.id];
      i.addEventListener('change', () => { p[f.id] = i.checked; after(); }); l.append(i, ' ' + f.text); c.append(l); cell.append(c); cell.style.gridColumn = '1 / -1'; return cell;
    }
    const l = mk('label', '', f.label); l.htmlFor = id;
    let i;
    if (f.type === 'select') { i = mk('select'); for (const [v, t] of f.options) i.append(new Option(t, v)); i.value = String(p[f.id]); }
    else { i = mk('input'); i.type = f.type; if (f.type === 'number') { i.min = f.min; i.max = f.max; i.step = 1; i.value = p[f.id]; } else i.value = '#' + p[f.id]; }
    i.id = id;
    i.addEventListener(f.type === 'select' ? 'change' : 'input', () => {
      p[f.id] = f.type === 'number' ? Math.min(f.max, Math.max(f.min, Math.round(Number(i.value) || f.min))) : f.type === 'color' ? i.value.slice(1) : i.value; after();
    });
    cell.append(l, i);
    if (f.hint) { cell.append(mk('p', 'hint', f.hint)); cell.style.gridColumn = '1 / -1'; }
    return cell;
  }
  function placeCard(p, i) {
    const card = mk('div', 'place'), redo = () => drawPlaces(), warn = () => placesWarn();
    // emoji and name, as visitors see them; the kind; up, down, remove
    const head = mk('div', 'plHead'), ce = mk('div'), cn = mk('div'), em = mk('input', 'emoji'), nm = mk('input');
    em.type = 'text'; em.maxLength = 8; em.value = p.emoji; em.setAttribute('aria-label', 'Emoji'); em.addEventListener('input', () => { p.emoji = em.value; });
    nm.type = 'text'; nm.maxLength = 24; nm.value = p.name; nm.id = 'pl_name_' + p.id; nm.addEventListener('input', () => { p.name = nm.value; warn(); });
    const ln = mk('label', '', 'Place ' + (i + 1) + ': the name visitors see'); ln.htmlFor = nm.id;
    ce.append(mk('label', '', 'Emoji'), em); cn.append(ln, nm); head.append(ce, cn);
    const tools = mk('div', 'plTools'), kind = mk('select');
    kind.append(new Option('🟦 A matrix (one model)', 'matrix'), new Option('🏠 The house (icicles, messages only)', 'house')); kind.value = p.kind;
    kind.addEventListener('change', () => {
      const fresh = SETUP.cleanPlace({ id: p.id, kind: kind.value, accepts: SETUP.KINDS }, i, HOUSE_D);
      if (!autoName(p, p.model) && p.name !== 'The house') fresh.name = p.name;
      places[i] = fresh; redo();
    });
    const btn = (t, label, fn, off) => { const b = mk('button', '', t); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.disabled = !!off; b.addEventListener('click', fn); return b; };
    tools.append(kind,
      btn('↑', 'Move up', () => { places.splice(i - 1, 0, places.splice(i, 1)[0]); redo(); }, i === 0),
      btn('↓', 'Move down', () => { places.splice(i + 1, 0, places.splice(i, 1)[0]); redo(); }, i === places.length - 1),
      btn('✕', 'Remove this place', () => { if (confirm('Remove "' + p.name + '"?')) { places.splice(i, 1); redo(); } }));
    card.append(head, tools);
    if (p.kind === 'matrix') {
      const l = mk('label', '', 'Matrix (any model at least ' + MIN.w + ' x ' + MIN.h + ' pixels)'), sel = mk('div');
      sel.id = 'pl_model_' + p.id;
      const pickNote = mk('p', 'hint', matrixFits === null ? 'Loading models…' : matrixFits.none ? 'No model of at least ' + MIN.w + ' x ' + MIN.h + ' pixels' : '');
      if (matrixFits !== null) EZApp.modelPicker(sel, { value: p.model, placeholder: 'Search the matrices', filter: matrixFits.fits,
        onChange: (v) => { if (autoName(p, p.model)) { p.name = SETUP.niceName(v) || p.name; nm.value = p.name; } p.model = v; warn(); } });
      const acc = mk('div', 'checks');
      for (const k of SETUP.KINDS) {
        const lb = mk('label'), c = mk('input'); c.type = 'checkbox'; c.checked = p.accepts.includes(k);
        c.addEventListener('change', () => { p.accepts = SETUP.KINDS.filter((x) => x === k ? c.checked : p.accepts.includes(x)); });
        lb.append(c, ' ' + KIND_TEXT[k]); acc.append(lb);
      }
      card.append(l, sel, pickNote, mk('label', '', 'Visitors may send here'), acc);
    } else {
      const ice = mk('textarea'), out = mk('textarea');
      ice.value = p.house; ice.placeholder = 'e.g. Icicles Left, Icicles Gable, Icicles Garage'; ice.id = 'pl_house_' + p.id;
      out.value = p.outlines; out.placeholder = 'e.g. Roof Outline'; out.style.minHeight = '60px'; out.id = 'pl_out_' + p.id;
      const sync = () => { p.house = ice.value; p.outlines = out.value; warn(); };
      ice.addEventListener('input', sync); out.addEventListener('input', sync);
      const li = mk('label', '', 'The house: icicle models (in order, left to right; one a line or separated by commas)'); li.htmlFor = ice.id;
      const lo = mk('label', '', 'Outline models, one pixel high (optional): they light in the colour of each letter passing under them'); lo.htmlFor = out.id;
      card.append(li, ice, mk('p', 'hint', "Everything is found by itself from where the models' pixels are: the drops, their lengths, the gables and the gaps. There is nothing to count or measure."),
        picker(ice, "The show's models (tap the icicle models, left to right)", sync), lo, out, picker(out, "The show's models (tap the outline models)", sync));
      const row = mk('div', 'row');
      for (const f of HOUSE_FIELDS) row.append(field(p, f, () => {}));
      card.append(row);
      const lt = mk('label', '', 'Try it'), line = mk('div', 'hostBtns');
      line.append(btn('🏠 Show a test on the house', 'Show a test on this house place', () => houseTest(p, 60)), btn('⏹ Stop', 'Stop the test', () => houseTest(p, 0)));
      line.lastChild.className = 'ghost';
      const note = mk('div', 'plNote'); note.id = 'pl_note_' + p.id;
      const info = mk('div', 'plInfo hint'); info.id = 'pl_info_' + p.id;
      card.append(lt, line, note, info, mk('p', 'hint', 'For 60 seconds, with the settings of this place on the page (saved or not): first each icicle model lights in its own colour with its number (check the order and that none is missing), then a sample text goes along the house. Along the house only messages are shown. Save keeps the settings.'));
    }
    const w = mk('div', 'plWarn'); w.id = 'pl_warn_' + p.id; card.append(w);
    return card;
  }
  function drawPlaces() {
    const box = el('placesBox');
    if (!box) return;
    box.replaceChildren(...places.map(placeCard));
    if (!places.length) box.append(mk('p', 'hint', 'No place yet: add a matrix or the house.'));
    for (const id of ['pl_addM', 'pl_addH']) el(id).disabled = places.length >= SETUP.MAX_PLACES;
    placesWarn(); placesStatus(lastStatus);
  }
  function addPlace(kind) {
    if (places.length >= SETUP.MAX_PLACES) return;
    places.push(SETUP.cleanPlace({ id: newId(), kind, accepts: SETUP.KINDS }, places.length, HOUSE_D)); drawPlaces();
  }
  /** what cannot be saved: a place with no model, or a model two places share */
  function placesWarn() {
    const bad = new Map(SETUP.checkPlaces(places.map((p) => ({ ...p, name: p.name.trim() || 'another place' }))).map(([p, why]) => [p.id, why]));
    for (const p of places) { const w = el('pl_warn_' + p.id); if (w) w.textContent = bad.has(p.id) ? '⚠️ ' + bad.get(p.id) : ''; }
    return bad;
  }
  function placesFill(raw) {
    const c = SETUP.cleanPlaces(raw, HOUSE_D);   // settings of version 8 and before become places here, as in the app
    places = c.places.map((p) => { const q = { ...p }; delete q.problem; return q; });
    const ev = document.querySelector('[data-f="everywhere"]');
    if (ev) ev.checked = c.everywhere;
    drawPlaces(); loadModels();
  }
  function placesGather(out) {
    out.places = places.map((p, i) => { const q = SETUP.cleanPlace(p, i, HOUSE_D); delete q.problem; return q; });
    for (const k of ['where', 'house', 'outlines', 'text', 'gif', 'fx', 'draw']) delete out[k];
    delete out.target;
  }
  function placesCheck(body) {
    if (!body.places.length) return 'Add a place first (a matrix or the house).';
    const bad = SETUP.checkPlaces(body.places);
    return bad.length ? bad[0][0].name + ': ' + bad[0][1] : '';
  }
  function houseTest(p, secs) {
    const note = el('pl_note_' + p.id);
    if (!app) { note.textContent = 'Not connected to the player yet.'; return; }
    if (secs && !SETUP.namesOf(p.house).length) { note.textContent = 'Pick the icicle models first.'; return; }
    const why = placesWarn().get(p.id);
    if (secs && why) { note.textContent = why; return; }
    note.textContent = secs ? 'Starting the test… (each model lights in its own colour with its number, then a text goes by)' : 'Stopping…';
    app.put('private', 'houseTest', { n: ++testN, secs, place: p.id, settings: SETUP.cleanHouse(p, HOUSE_D) }).catch((e) => { note.textContent = 'Could not reach the app: ' + e.message; });
  }
  /** what the app says about each place: the model missing, a lease refused, what it found on the house, the test */
  function placesStatus(s) {
    lastStatus = s;
    if (!s) return;
    for (const p of places) {
      const st = (s.places || []).find((x) => x.id === p.id), off = (s.off || []).find((x) => x.id === p.id);
      const info = el('pl_info_' + p.id), note = el('pl_note_' + p.id), w = el('pl_warn_' + p.id);
      if (w && !w.textContent && (off || (st && st.problem))) w.textContent = '⚠️ ' + (off ? off.problem : st.problem);
      if (info) info.textContent = s.testPlace === p.id && s.testInfo ? s.testInfo : st ? st.info || 'Reading the house…' : 'Save to start this place.';
      if (!note) continue;
      if (s.houseTest && s.testPlace === p.id) note.textContent = 'Test on the house: ' + s.houseTest + ' s left';
      else if (/^Test on the house/.test(note.textContent)) note.textContent = 'The test is over.';
    }
  }`;

const FIELD = `      if (f.type === 'places') {
        const wrap = document.createElement('div');
        if (f.label) wrap.append(Object.assign(document.createElement('p'), { className: 'hint', textContent: f.label }));
        const list = document.createElement('div'); list.id = 'placesBox';
        const add = document.createElement('div'); add.className = 'plAdd';
        for (const [id, t, k] of [['pl_addM', '➕ Add a matrix', 'matrix'], ['pl_addH', '➕ Add the house', 'house']]) {
          const b = document.createElement('button'); b.type = 'button'; b.id = id; b.textContent = t; b.addEventListener('click', () => addPlace(k)); add.append(b);
        }
        wrap.append(list, add); box.append(wrap); row = null;
        continue;
      }
      if (f.type === 'models') {`;

export function addPlaces(dir) {
    const file = path.join(dir, 'config', 'index.html');
    let s = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
    if (s.includes(MARK)) return false;
    const setup = fs.readFileSync(path.join(dir, 'setup.mjs'), 'utf8').replace(/\r\n/g, '\n').replace(/^\/\/.*\n/gm, '').trim();
    const edits = [
        ['</style>', CSS],
        ['  let app;', code(setup)],
        ["      if (f.type === 'models') {", FIELD],
        ["app.onStatus((s) => { el('status').textContent = JSON.stringify(s, null, 2); });", "app.onStatus((s) => { el('status').textContent = JSON.stringify(s, null, 2); placesStatus(s); });"],
        ['    fill(settings || {});\n', '    fill(settings || {});\n    placesFill(settings || {});\n'],
        ['    return out;\n  }\n  // which models make a matrix', '    placesGather(out);\n    return out;\n  }\n  // which models make a matrix'],
        ["    if (!body.target && TARGET === 'required') { el('note').textContent = 'Pick a matrix first.'; return; }\n",
         "    if (!body.target && TARGET === 'required') { el('note').textContent = 'Pick a matrix first.'; return; }\n    const bad = placesCheck(body);\n    if (bad) { el('note').textContent = bad; return; }\n"],
    ];
    for (const [a, b] of edits) {
        if (s.split(a).length !== 2) throw new Error(`${file}: "${a.slice(0, 50)}" not found once`);
        s = s.replace(a, () => b);
    }
    // the editor has no single value for the shared fill and gather
    const skip = "if (f.section || f.type === 'models') continue;";
    if (s.split(skip).length !== 3) throw new Error(`${file}: fill/gather not as expected`);
    s = s.split(skip).join("if (f.section || f.type === 'models' || f.type === 'places') continue;");
    fs.writeFileSync(file, s);
    return true;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const dirs = process.argv.slice(2);
    if (!dirs.length) { console.log('usage: node _src/places.mjs <messages app folder>...'); process.exit(1); }
    for (const d of dirs) console.log(addPlaces(path.resolve(d)) ? 'places editor added:' : 'already has the places editor:', d);
}
