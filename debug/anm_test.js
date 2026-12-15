// Temporary test: plays etama2.png scripts 20 and 21 to check the "hitbox" theory.
import { Application, Assets, Container, Rectangle, Sprite, Text, Texture } from 'https://cdn.jsdelivr.net/npm/pixi.js@8.6.6/dist/pixi.min.mjs';
import { parseEntries, FxState, SUPPORTED_OPS } from '../fx.js';

// ---- adjust these paths to where the files are in your project ----
const SHEET = '../etama/etama2.png';
const SPEC = '../etama/etama_spec.txt';
const ENTRY = 1;          // entry 1 = etama2.png (0 = etama.png)
const VIEW_SCALE = 3;     // zoom so the effects are easy to see
const RING_EVERY = 40;    // panel 3: how often a shrinking ring (script 21) is spawned, in ticks
// --------------------------------------------------------------------

const statusEl = document.querySelector('#status');
const say = m => { statusEl.textContent = m; };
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
const bad = [];
for (const [id, r] of entry.sprites) {
    if (r.x + r.w > sheet.width || r.y + r.h > sheet.height) { bad.push(id); continue; }
    textures.set(id, new Texture({ source: sheet.source, frame: new Rectangle(r.x, r.y, r.w, r.h) }));
}
say(`${entry.name}: sheet ${sheet.width}x${sheet.height}, ${textures.size} sprites, ${entry.scripts.size} scripts`
    + (bad.length ? `\nsprites outside the sheet (skipped): ${bad.join(', ')}` : ''));

const PANEL_W = 200, PANEL_H = 250;
const app = new Application();
await app.init({ width: PANEL_W * 4, height: PANEL_H, background: 0x0b0b12, antialias: false });
document.querySelector('#stage').appendChild(app.canvas);

/* one running copy of a script */
class Instance {
    constructor(parent, id) {
        this.id = id;
        this.state = new FxState(entry.scripts.get(id));
        this.sprite = new Sprite();
        this.sprite.anchor.set(0.5);
        parent.addChild(this.sprite);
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
}

function makePanel(i, title, rules) {
    const container = new Container();
    container.position.set(i * PANEL_W + PANEL_W / 2, 105);
    container.scale.set(VIEW_SCALE);
    const label = new Text({ text: title, style: { fill: 0xcccccc, fontSize: 12, align: 'center' } });
    label.anchor.set(0.5, 0);
    label.position.set(i * PANEL_W + PANEL_W / 2, 215);
    app.stage.addChild(container, label);
    return {
        container, label, rules, items: [], n: 0,
        spawn(id) { this.items.push(new Instance(container, id)); },
        reset() { for (const it of this.items) it.sprite.destroy(); this.items = []; this.n = 0; },
        step() {
            this.rules(this);
            for (const it of this.items) it.tick();
            this.items = this.items.filter(it => {
                if (!it.state.done) return true;
                it.sprite.destroy();
                return false;
            });
            this.n++;
        },
    };
}

const customSel = document.querySelector('#custom');
for (const id of [...entry.scripts.keys()].sort((a, b) => a - b)) {
    customSel.add(new Option(`script ${id}`, id));
}
customSel.value = '22';

const panels = [
    makePanel(0, 'script 20\n(spin + pulse)', p => { if (!p.items.length) p.spawn(20); }),
    makePanel(1, 'script 21\n(shrinking ring)', p => { if (!p.items.length) p.spawn(21); }),
    makePanel(2, `20 + a 21 ring every ${RING_EVERY} ticks`, p => {
        if (!p.items.some(i => i.id === 20)) p.spawn(20);
        if (p.n % RING_EVERY === 0) p.spawn(21);
    }),
    makePanel(3, '', p => { if (!p.items.length) p.spawn(Number(customSel.value)); }),
];

function onCustomChange() {
    const id = Number(customSel.value);
    panels[3].label.text = `script ${id} (your pick)`;
    panels[3].reset();
    const ignored = new Set(entry.scripts.get(id).map(i => i.op).filter(op => !SUPPORTED_OPS.has(op)));
    say(`script ${id}: ${ignored.size ? 'ignores unsupported opcodes ' + [...ignored].join(', ') : 'all opcodes supported'}`);
}
customSel.addEventListener('change', onCustomChange);
onCustomChange();

let speed = 1;
document.querySelector('#speed').addEventListener('change', e => { speed = Number(e.target.value); });
document.querySelector('#restart').addEventListener('click', () => panels.forEach(p => p.reset()));

// scripts are timed in 60fps ticks; run them on a fixed step
let acc = 0;
app.ticker.add(t => {
    acc += Math.min(t.deltaTime, 4) * speed;
    while (acc >= 1) { acc -= 1; panels.forEach(p => p.step()); }
});
