// Temporary test: plays four scripts side by side so effects can be compared.
import { Application, Container, Text } from 'https://cdn.jsdelivr.net/npm/pixi.js@8.6.6/dist/pixi.min.mjs';
import { SUPPORTED_OPS } from '../fx.js';
import { SOURCES, loadSource, PreviewFx, ignoredOps } from './sources.js';

const PANELS = 4, PANEL_W = 200, PANEL_H = 250, VIEW_SCALE = 3;

const $ = s => document.querySelector(s);
const say = m => { $('#status').textContent = m; };
window.addEventListener('error', e => say('Error: ' + e.message));
window.addEventListener('unhandledrejection', e => say('Error: ' + (e.reason?.message ?? e.reason)));

function ensureControl(id, tag, attributes = {}) {
    const existing = $('#' + id);
    if (existing) return existing;
    const el = document.createElement(tag);
    el.id = id;
    Object.assign(el, attributes);
    document.querySelector('.controls').appendChild(el);
    return el;
}

const srcSel = ensureControl('source', 'select');
SOURCES.forEach((s, i) => srcSel.add(new Option(s.label, i)));
const adjEls = {
    dx: ensureControl('dx', 'input', { type: 'number', value: '0' }),
    dy: ensureControl('dy', 'input', { type: 'number', value: '0' }),
    dw: ensureControl('dw', 'input', { type: 'number', value: '0' }),
    dh: ensureControl('dh', 'input', { type: 'number', value: '0' }),
};
const pickers = ensureControl('pickers', 'div');
pickers.classList.add('controls');

const app = new Application();
await app.init({ width: PANEL_W * PANELS, height: PANEL_H, background: 0x0b0b12 });
$('#stage').appendChild(app.canvas);

let view = null;
const panels = [];
for (let i = 0; i < PANELS; i++) {
    const container = new Container();
    container.position.set(i * PANEL_W + PANEL_W / 2, 125);
    container.scale.set(VIEW_SCALE);
    app.stage.addChild(container);

    const holder = document.createElement('div');
    const select = document.createElement('select');
    holder.appendChild(select);
    pickers.appendChild(holder);

    const panel = {
        container, select, items: [],
        reset() { for (const it of this.items) it.destroy(); this.items = []; },
        step() {
            if (!view || !select.value) return;
            if (!this.items.length) this.items.push(new PreviewFx(container, view, Number(select.value)));
            for (const it of this.items) it.tick();
            this.items = this.items.filter(it => {
                if (!it.state.done) return true;
                it.destroy();
                return false;
            });
        },
    };
    select.addEventListener('change', () => {
        panel.reset();
        const ign = ignoredOps(view.entry, Number(select.value), SUPPORTED_OPS);
        say(`script ${select.value}: ` + (ign.length ? `ignores unsupported opcodes ${ign.join(', ')} (may look wrong)` : 'all opcodes supported'));
    });
    panels.push(panel);
}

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
    const ids = [...view.entry.scripts.keys()].sort((a, b) => a - b);
    const wanted = (src.defaults ?? []).filter(id => view.entry.scripts.has(id));
    panels.forEach((p, i) => {
        p.reset();
        p.select.textContent = '';
        for (const id of ids) p.select.add(new Option(`script ${id}`, id));
        p.select.value = String(wanted[i] ?? ids[i] ?? ids[0]);
    });
    say(`${view.entry.name}: sheet ${view.sheet.width}x${view.sheet.height}, ${view.entry.sprites.size} sprites, ${view.entry.scripts.size} scripts`
        + (view.warnings.length ? `\n${view.warnings.length} rect(s) outside the sheet, e.g. ${view.warnings[0]}` : ''));
}

function setAdjust(a = {}) { for (const k of Object.keys(adjEls)) adjEls[k].value = a[k] ?? 0; }
srcSel.addEventListener('change', () => { setAdjust(SOURCES[Number(srcSel.value)].adjust); load(); });
for (const el of Object.values(adjEls)) el.addEventListener('change', load);

let speed = 1;
$('#speed').addEventListener('change', e => { speed = Number(e.target.value); });
$('#restart').addEventListener('click', () => panels.forEach(p => p.reset()));
ensureControl('interrupt', 'button').addEventListener('click', () => {
    let sent = 0;
    for (const p of panels) for (const it of p.items) if (it.state.interrupt(1)) sent++;
    say(sent ? `interrupt 1 sent to ${sent} script(s)` : 'none of the running scripts has an interrupt label 1');
});

let acc = 0;
app.ticker.add(t => {
    acc += Math.min(t.deltaTime, 4) * speed;
    while (acc >= 1) { acc -= 1; panels.forEach(p => p.step()); }
});

setAdjust(SOURCES[0].adjust);
await load();