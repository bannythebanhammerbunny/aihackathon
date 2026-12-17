// sources.js — shared by the debug pages: which sheets/specs exist and how to load them.
// Paths are relative to the debug pages (they sit one folder below the project root).
import { Assets, Sprite, Texture, Rectangle } from 'https://cdn.jsdelivr.net/npm/pixi.js@8.6.6/dist/pixi.min.mjs';
import { parseEntries, FxState } from '../fx.js';
 
export const SOURCES = [
    { label: 'player00 (spritesheet.png)', sheet: '../player00/spritesheet.png', spec: '../player00/player00_spec.txt',
      entry: 0, adjust: { dh: -2 }, defaults: [64, 65, 70, 102] },
    { label: 'etama2.png (hitbox + effects)', sheet: '../etama/etama2.png', spec: '../etama/etama_spec.txt',
      entry: 1, defaults: [26, 20, 21, 22] },
    { label: 'etama.png (bullets)', sheet: '../etama/etama.png', spec: '../etama/etama_spec.txt',
      entry: 0, defaults: [0, 1, 2, 3] },
    { label: 'etama3.png', sheet: '../etama/etama3.png', spec: '../etama/etama_spec.txt', entry: 2, defaults: [0] },
    { label: 'etama4.png', sheet: '../etama/etama4.png', spec: '../etama/etama_spec.txt', entry: 3, defaults: [0] },
    { label: 'stg1enm.png (Stage 1 enemies)', sheet: '../Stages/th06/stg1enm.png', spec: '../Stages/th06/stg1enm.txt',
      entry: 0, defaults: [0, 1, 4, 5] },
];
 
const specCache = new Map();
function getEntries(url) {
    if (!specCache.has(url)) {
        specCache.set(url, fetch(url).then(r => {
            if (!r.ok) throw new Error(`Could not load ${url} (${r.status})`);
            return r.text();
        }).then(parseEntries));
    }
    return specCache.get(url);
}
 
// adjust: { dx, dy, dw, dh } applied to every sprite rect (shift / resize), in pixels
export async function loadSource(src, adjust = {}) {
    const { dx = 0, dy = 0, dw = 0, dh = 0 } = adjust;
    const [sheet, entries] = await Promise.all([Assets.load(src.sheet), getEntries(src.spec)]);
    const entry = entries[src.entry];
    if (!entry) throw new Error(`No ENTRY #${src.entry} in ${src.spec}`);
    sheet.source.scaleMode = 'nearest';
 
    const rects = new Map(), textures = new Map(), warnings = [];
    for (const [id, r] of entry.sprites) {
        const x = r.x + dx, y = r.y + dy, w = r.w + dw, h = r.h + dh;
        rects.set(id, { x, y, w, h });
        if (x < 0 || y < 0 || w <= 0 || h <= 0 || x + w > sheet.width || y + h > sheet.height) {
            warnings.push(`sprite ${id} (${x},${y} ${w}x${h}) is outside the ${sheet.width}x${sheet.height} sheet`);
            continue;
        }
        textures.set(id, new Texture({ source: sheet.source, frame: new Rectangle(x, y, w, h) }));
    }
    return { src, sheet, entry, rects, textures, warnings };
}
 
// one running copy of a script, drawn into `parent`
export class PreviewFx {
    constructor(parent, view, id) {
        this.id = id;
        this.view = view;
        this.state = new FxState(view.entry.scripts.get(id));
        this.sprite = new Sprite();
        this.sprite.anchor.set(0.5);
        parent.addChild(this.sprite);
        this.tick();
    }
    tick() {
        const s = this.state;
        s.tick();
        const tex = this.view.textures.get(s.spriteId);
        if (tex) this.sprite.texture = tex;
        this.sprite.scale.set(s.flipX ? -s.sx : s.sx, s.sy);
        this.sprite.position.set(s.x, s.y);
        this.sprite.rotation = s.rot;
        this.sprite.alpha = s.alpha / 255;
        this.sprite.tint = s.color;
        this.sprite.blendMode = s.additive ? 'add' : 'normal';
    }
    destroy() { this.sprite.destroy(); }
}
 
export function ignoredOps(entry, scriptId, supported) {
    return [...new Set(entry.scripts.get(scriptId).map(i => i.op).filter(op => !supported.has(op)))];
}
 