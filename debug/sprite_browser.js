// Temporary tool: shows a sprite sheet with every sprite outlined. Click one to see its
// size/position, which scripts use it, and to play those scripts in a preview.
import { Application, Assets, Container, Rectangle, Sprite, Texture } from 'https://cdn.jsdelivr.net/npm/pixi.js@8.6.6/dist/pixi.min.mjs';
import { parseEntries, FxState, SUPPORTED_OPS } from '../fx.js';

// ---- adjust these paths to where the files are in your project ----
const SHEET = '../etama/etama2.png';
const SPEC = '../etama/etama_spec.txt';
const ENTRY = 1;            // 0 = etama.png, 1 = etama2.png, 2 = etama3.png, 3 = etama4.png
const SHEET_ZOOM = 3;       // zoom of the sheet view
const PREVIEW_ZOOM = 3;     // zoom of the preview
// --------------------------------------------------------------------

const $ = s => document.querySelector(s);
const say = m => { $('#status').textContent = m; };
window.addEventListener('error', e => say('Error: ' + e.message));
window.addEventListener('unhandledrejection', e => say('Error: ' + (e.reason?.message ?? e.reason)));

const [sheet, specText] = await Promise.all([
    Assets.load(SHEET),
    fetch(SPEC).then(r => {
        if (!r.ok) throw new Error(`Could not load ${SPEC} (${r.status})`);
        return r.text();
    }),
]);
sheet.source.scaleMode = 'nearest';
const entry = parseEntries(specText)[ENTRY];
if (!entry) throw new Error(`No ENTRY #${ENTRY} in ${SPEC}`);

const textures = new Map();
for (const [id, r] of entry.sprites) {
    if (r.x + r.w > sheet.width || r.y + r.h > sheet.height) continue;
    textures.set(id, new Texture({ source: sheet.source, frame: new Rectangle(r.x, r.y, r.w, r.h) }));
}

// which scripts show which sprite
const users = new Map();
for (const [sid, instrs] of entry.scripts) {
    for (const ins of instrs) {
        if (ins.op !== 3) continue;
        const s = ins.args[0];
        if (!users.has(s)) users.set(s, new Set());
        users.get(s).add(sid);
    }
}

/* ---------- sheet view ---------- */
const sheetEl = $('#sheet');
sheetEl.style.width = sheet.width * SHEET_ZOOM + 'px';
sheetEl.style.height = sheet.height * SHEET_ZOOM + 'px';
sheetEl.style.backgroundImage = `url("${SHEET}")`;
sheetEl.style.backgroundSize = `${sheet.width * SHEET_ZOOM}px ${sheet.height * SHEET_ZOOM}px`;

const boxes = new Map();
// big sprites first so small ones end up on top and stay clickable
const byArea = [...entry.sprites].sort((a, b) => b[1].w * b[1].h - a[1].w * a[1].h);
for (const [id, r] of byArea) {
    const d = document.createElement('div');
    d.className = 'box';
    d.style.left = r.x * SHEET_ZOOM + 'px';
    d.style.top = r.y * SHEET_ZOOM + 'px';
    d.style.width = r.w * SHEET_ZOOM + 'px';
    d.style.height = r.h * SHEET_ZOOM + 'px';
    d.title = `sprite ${id}`;
    d.addEventListener('click', () => select(id));
    sheetEl.appendChild(d);
    boxes.set(id, d);
}

/* ---------- preview ---------- */
const PREVIEW = 340;
const app = new Application();
await app.init({ width: PREVIEW, height: PREVIEW, background: 0x0b0b12 });
$('#preview').appendChild(app.canvas);
const stage = new Container();
stage.position.set(PREVIEW / 2, PREVIEW / 2);
stage.scale.set(PREVIEW_ZOOM);
app.stage.addChild(stage);

class Instance {
    constructor(id) {
        this.state = new FxState(entry.scripts.get(id));
        this.sprite = new Sprite();
        this.sprite.anchor.set(0.5);
        stage.addChild(this.sprite);
        this.tick();
    }
    tick() {
        const s = this.state;
        s.tick();
        const tex = textures.get(s.spriteId);
        if (tex) this.sprite.texture = tex;
        this.sprite.scale.set(s.sx, s.sy);
        this.sprite.rotation = s.rot;
        this.sprite.alpha = s.alpha / 255;
        this.sprite.blendMode = s.additive ? 'add' : 'normal';
    }
    destroy() { this.sprite.destroy(); }
}

let current = null;   // { kind: 'script', id } | null
let inst = null;
function clearPreview() {
    inst?.destroy();
    inst = null;
    for (const c of [...stage.children]) c.destroy();
}
function showStatic(spriteId) {
    clearPreview();
    current = null;
    const s = new Sprite(textures.get(spriteId));
    s.anchor.set(0.5);
    stage.addChild(s);
}
function playScript(id) {
    clearPreview();
    current = { kind: 'script', id };
    const ignored = new Set(entry.scripts.get(id).map(i => i.op).filter(op => !SUPPORTED_OPS.has(op)));
    say(`script ${id}: ` + (ignored.size ? `ignores unsupported opcodes ${[...ignored].join(', ')} (may look wrong)` : 'all opcodes supported'));
}

$('#interrupt').addEventListener('click', () => {
    if (inst && !inst.state.done) say(inst.state.interrupt(1) ? 'interrupt 1 sent' : 'this script has no interrupt label 1');
});

let acc = 0;
app.ticker.add(t => {
    acc += Math.min(t.deltaTime, 4);
    while (acc >= 1) {
        acc -= 1;
        if (current?.kind !== 'script') continue;
        if (!inst || inst.state.done) { inst?.destroy(); inst = new Instance(current.id); }
        else inst.tick();
    }
});

/* ---------- selection ---------- */
let selected = null;
function select(id) {
    boxes.get(selected)?.classList.remove('sel');
    selected = id;
    boxes.get(id).classList.add('sel');
    const r = entry.sprites.get(id);
    const same = [...entry.sprites].filter(([i, o]) => i !== id && o.x === r.x && o.y === r.y && o.w === r.w && o.h === r.h).map(([i]) => i);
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
    if (textures.has(id)) showStatic(id);
}

say(`${entry.name}: sheet ${sheet.width}x${sheet.height}, ${entry.sprites.size} sprites, ${entry.scripts.size} scripts`);
