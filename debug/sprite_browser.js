// Temporary tool: shows a sprite sheet with every sprite outlined. Click one to see its
// size/position, which scripts use it, and to play those scripts in a preview.
import { Application, Container, Sprite } from 'https://cdn.jsdelivr.net/npm/pixi.js@8.6.6/dist/pixi.min.mjs';
import { SUPPORTED_OPS } from '../fx.js';
import { SOURCES, loadSource, PreviewFx, ignoredOps } from './sources.js';

const SHEET_ZOOM = 3;     // zoom of the sheet view
const PREVIEW_ZOOM = 3;   // zoom of the preview
const PREVIEW = 340;

const $ = s => document.querySelector(s);
const say = m => { $('#status').textContent = m; };
window.addEventListener('error', e => say('Error: ' + e.message));
window.addEventListener('unhandledrejection', e => say('Error: ' + (e.reason?.message ?? e.reason)));

const srcSel = $('#source');
SOURCES.forEach((s, i) => srcSel.add(new Option(s.label, i)));
const adjEls = { dx: $('#dx'), dy: $('#dy'), dw: $('#dw'), dh: $('#dh') };

/* ---------- preview ---------- */
const app = new Application();
await app.init({ width: PREVIEW, height: PREVIEW, background: 0x0b0b12 });
$('#preview').appendChild(app.canvas);
const stage = new Container();
stage.position.set(PREVIEW / 2, PREVIEW / 2);
stage.scale.set(PREVIEW_ZOOM);
app.stage.addChild(stage);

let view = null;      // the loaded source
let current = null;   // id of the script being looped, or null
let inst = null;

function clearPreview() {
    inst = null;
    for (const c of [...stage.children]) c.destroy();
}
function showStatic(spriteId) {
    clearPreview();
    current = null;
    const tex = view.textures.get(spriteId);
    if (!tex) return;
    const s = new Sprite(tex);
    s.anchor.set(0.5);
    stage.addChild(s);
}
function playScript(id) {
    clearPreview();
    current = id;
    const ign = ignoredOps(view.entry, id, SUPPORTED_OPS);
    say(`script ${id}: ` + (ign.length ? `ignores unsupported opcodes ${ign.join(', ')} (may look wrong)` : 'all opcodes supported'));
}

let acc = 0;
app.ticker.add(t => {
    acc += Math.min(t.deltaTime, 4);
    while (acc >= 1) {
        acc -= 1;
        if (current === null || !view) continue;
        if (!inst || inst.state.done) {
            inst?.destroy();
            inst = new PreviewFx(stage, view, current);
        } else inst.tick();
    }
});

$('#interrupt').addEventListener('click', () => {
    if (inst && !inst.state.done) say(inst.state.interrupt(1) ? 'interrupt 1 sent' : 'this script has no interrupt label 1');
});

/* ---------- sheet view ---------- */
const sheetEl = $('#sheet');
let boxes = new Map(), users = new Map(), selected = null;

function buildSheet() {
    const { sheet, entry, rects, src } = view;
    sheetEl.textContent = '';
    boxes = new Map();
    selected = null;
    sheetEl.style.width = sheet.width * SHEET_ZOOM + 'px';
    sheetEl.style.height = sheet.height * SHEET_ZOOM + 'px';
    sheetEl.style.backgroundImage = `url("${src.sheet}")`;
    sheetEl.style.backgroundSize = `${sheet.width * SHEET_ZOOM}px ${sheet.height * SHEET_ZOOM}px`;

    // big sprites first so small ones end up on top and stay clickable
    const byArea = [...rects].sort((a, b) => b[1].w * b[1].h - a[1].w * a[1].h);
    for (const [id, r] of byArea) {
        const d = document.createElement('div');
        d.className = 'box';
        d.style.left = r.x * SHEET_ZOOM + 'px';
        d.style.top = r.y * SHEET_ZOOM + 'px';
        d.style.width = Math.max(r.w, 1) * SHEET_ZOOM + 'px';
        d.style.height = Math.max(r.h, 1) * SHEET_ZOOM + 'px';
        d.title = `sprite ${id}`;
        d.addEventListener('click', () => select(id));
        sheetEl.appendChild(d);
        boxes.set(id, d);
    }

    // which scripts show which sprite
    users = new Map();
    for (const [sid, instrs] of entry.scripts) {
        for (const ins of instrs) {
            if (ins.op !== 3) continue;
            if (!users.has(ins.args[0])) users.set(ins.args[0], new Set());
            users.get(ins.args[0]).add(sid);
        }
    }
}

function select(id) {
    boxes.get(selected)?.classList.remove('sel');
    selected = id;
    boxes.get(id).classList.add('sel');
    const r = view.rects.get(id);
    const same = [...view.rects].filter(([i, o]) => i !== id && o.x === r.x && o.y === r.y && o.w === r.w && o.h === r.h).map(([i]) => i);
    const scripts = [...(users.get(id) ?? [])].sort((a, b) => a - b);
    $('#info').textContent =
        `sprite ${id}: ${r.w}x${r.h} at (${r.x},${r.y})` +
        (same.length ? `\nsame rectangle as sprite ${same.join(', ')}` : '') +
        `\nused by script${scripts.length === 1 ? '' : 's'}: ${scripts.length ? scripts.join(', ') : 'none'}`;
    const b = $('#buttons');
    b.textContent = '';
    const add = (label, fn) => { const x = document.createElement('button'); x.textContent = label; x.addEventListener('click', fn); b.appendChild(x); };
    add('show sprite', () => showStatic(id));
    for (const s of scripts) add(`play script ${s}`, () => playScript(s));
    showStatic(id);
}

/* ---------- loading ---------- */
async function load() {
    const src = SOURCES[Number(srcSel.value)];
    const adjust = Object.fromEntries(Object.entries(adjEls).map(([k, el]) => [k, Number(el.value) || 0]));
    say('loading...');
    try {
        view = await loadSource(src, adjust);
    } catch (err) {
        say('Error: ' + err.message);
        return;
    }
    clearPreview();
    current = null;
    $('#info').textContent = 'Click a sprite.';
    $('#buttons').textContent = '';
    buildSheet();
    say(`${view.entry.name}: sheet ${view.sheet.width}x${view.sheet.height}, ${view.entry.sprites.size} sprites, ${view.entry.scripts.size} scripts`
        + (view.warnings.length ? `\n${view.warnings.length} rect(s) outside the sheet, e.g. ${view.warnings[0]}` : ''));
}

function setAdjust(a = {}) { for (const k of Object.keys(adjEls)) adjEls[k].value = a[k] ?? 0; }
srcSel.addEventListener('change', () => { setAdjust(SOURCES[Number(srcSel.value)].adjust); load(); });
for (const el of Object.values(adjEls)) el.addEventListener('change', load);

setAdjust(SOURCES[0].adjust);
await load();