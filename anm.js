// anm.js — loads a Touhou-style ANM spec (sprite rects + animation scripts)
// and plays the scripts. Only the opcodes the player needs are implemented:
//   1/2 = end/freeze, 3 = set sprite, 4 = jump (byte offset, time), 10 = flip X
import { Assets, Texture, Rectangle } from 'https://cdn.jsdelivr.net/npm/pixi.js@8.6.6/dist/pixi.min.mjs';
import { parseEntries } from './fx.js';

const resolveAsset = p => (typeof p === 'string' ? new URL(p, import.meta.url).href : p);

/* ---------- spec parsing ---------- */
export function parseSpec(text) {
    const sprites = new Map();   // id -> {x, y, w, h}
    const scripts = new Map();   // id -> [{time, op, args, offset}]
    let cur = null;

    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        let m;
        if ((m = line.match(/^Sprite:\s*(\d+)\s+(\d+)\*(\d+)\+(\d+)\+(\d+)$/))) {
            const [id, w, h, x, y] = m.slice(1).map(Number);
            sprites.set(id, { x, y, w, h });
        } else if ((m = line.match(/^Script:\s*(\d+)/))) {
            cur = [];
            scripts.set(Number(m[1]), cur);
        } else if (cur && (m = line.match(/^Instruction #\d+:\s*(.+)$/))) {
            const t = m[1].trim().split(/\s+/);          // time, (unused), opcode, args...
            cur.push({ time: Number(t[0]), op: Number(t[2]), args: t.slice(3).map(parseFloat) });
        }
    }

    // Jumps use byte offsets: 8-byte header + 4 bytes per argument.
    for (const instrs of scripts.values()) {
        let off = 0;
        for (const ins of instrs) { ins.offset = off; off += 8 + 4 * ins.args.length; }
    }
    return { sprites, scripts };
}

// Loads the sheet and cuts every sprite out as a texture (no manual cropping).
// adjust: optional tweak applied to every sprite rect, in pixels, e.g. { dh: -2 }
// trims 2px off the bottom. dx/dy shift the rect, dw/dh grow (+) or shrink (-) it.
// only: optional (id) => boolean, to apply the tweak to some sprites and not others.
export async function loadAnm(sheetUrl, specUrl, adjust = {}) {
    const { dx = 0, dy = 0, dw = 0, dh = 0, only = () => true } = adjust;
    const [sheet, specText] = await Promise.all([
        Assets.load(resolveAsset(sheetUrl)),
        fetch(resolveAsset(specUrl)).then(r => {
            if (!r.ok) throw new Error(`Could not load ${specUrl} (${r.status})`);
            return r.text();
        }),
    ]);
    const { sprites, scripts } = parseSpec(specText);
    const textures = new Map();
    const warnings = [];
    for (const [id, r] of sprites) {
        const t = only(id);
        const x = r.x + (t ? dx : 0), y = r.y + (t ? dy : 0), w = r.w + (t ? dw : 0), h = r.h + (t ? dh : 0);
        if (x < 0 || y < 0 || x + w > sheet.width || y + h > sheet.height) {
            warnings.push(`sprite ${id} (${x},${y} ${w}x${h}) is outside the ${sheet.width}x${sheet.height} sheet`);
            continue;   // skip it instead of making a broken texture
        }
        textures.set(id, new Texture({ source: sheet.source, frame: new Rectangle(x, y, w, h) }));
    }
    return { textures, scripts, sheetSize: [sheet.width, sheet.height], warnings };
}

// Loads one entry (one texture) of a multi-entry spec such as etama_spec.txt.
// Returns { textures, scripts, warnings } for use with FxState.
export async function loadEntry(sheetUrl, specUrl, index) {
    const [sheet, specText] = await Promise.all([
        Assets.load(resolveAsset(sheetUrl)),
        fetch(resolveAsset(specUrl)).then(r => {
            if (!r.ok) throw new Error(`Could not load ${specUrl} (${r.status})`);
            return r.text();
        }),
    ]);
    const entry = parseEntries(specText)[index];
    if (!entry) throw new Error(`No ENTRY #${index} in ${specUrl}`);
    const textures = new Map();
    const warnings = [];
    for (const [id, r] of entry.sprites) {
        if (r.x + r.w > sheet.width || r.y + r.h > sheet.height) {
            warnings.push(`sprite ${id} is outside the ${sheet.width}x${sheet.height} sheet`);
            continue;
        }
        textures.set(id, new Texture({ source: sheet.source, frame: new Rectangle(r.x, r.y, r.w, r.h) }));
    }
    return { textures, scripts: entry.scripts, warnings };
}

/* ---------- script playback ---------- */
export class ScriptRunner {
    constructor(sprite, anm) {
        this.sprite = sprite;
        this.anm = anm;
        this.instrs = [];
        this.pc = 0;
        this.time = 0;
        this.spriteId = 0;
        this.flipX = false;
    }

    // Start a script. If fromSprite is given and the script shows that sprite,
    // start at that point (used to reverse a turn midway without a visual pop).
    play(id, fromSprite = null) {
        this.instrs = this.anm.scripts.get(id);
        this.pc = 0;
        this.time = 0;
        this.flipX = false;

        if (fromSprite !== null) {
            const idx = this.instrs.findIndex(i => i.op === 3 && i.args[0] === fromSprite);
            if (idx >= 0) {
                for (let i = 0; i < idx; i++) if (this.instrs[i].op === 10) this.flipX = true;
                this.pc = idx;
                this.time = this.instrs[idx].time;
            }
        }
        this.run();
        this.apply();
    }

    update(dt) {
        this.time += dt;
        this.run();
        this.apply();
    }

    run() {
        for (let guard = 0; guard < 64 && this.pc < this.instrs.length; guard++) {
            const ins = this.instrs[this.pc];
            if (ins.time > this.time) break;
            this.pc++;
            switch (ins.op) {
                case 3: this.spriteId = ins.args[0]; break;
                case 10: this.flipX = true; break;
                case 4: {
                    const idx = this.instrs.findIndex(i => i.offset === ins.args[0]);
                    if (idx >= 0) this.pc = idx;
                    this.time = ins.args[1] + (this.time - ins.time);  // keep leftover ticks
                    break;
                }
                case 1: case 2: this.pc = this.instrs.length; break;   // end / freeze
            }
        }
    }

    apply() {
        const tex = this.anm.textures.get(this.spriteId);
        if (!tex) throw new Error(`No texture for sprite ${this.spriteId} (rect outside the sheet?)`);
        this.sprite.texture = tex;
        this.sprite.scale.x = this.flipX ? -1 : 1;
    }
}

// Loads the datamined shot tables, e.g. { unfocused: 'player00/ply00a.json', focused: 'player00/ply00as.json' }
export async function loadShotSets(urls) {
    const out = {};
    await Promise.all(Object.entries(urls).map(async ([name, url]) => {
        const r = await fetch(resolveAsset(url));
        if (!r.ok) throw new Error(`Could not load ${url} (${r.status})`);
        out[name] = await r.json();
    }));
    return out;
}