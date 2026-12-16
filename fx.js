// fx.js — minimal ANM effect interpreter (no Pixi dependency, so it's testable).
// Handles multi-entry spec files (sprite/script ids restart in every ENTRY).
//
// Opcode meanings are inferred from the data and from memory of the ANM format —
// NOT confirmed against documentation. Items marked (guess) are the shakiest.
//   0 nop | 1 delete | 2 freeze script | 3 set sprite | 4 jump(offset, time)
//   7 set scale | 8 set alpha | 12 set rotation | 13 rotation speed | 14 scale speed
//   15 fade(alpha, ticks) | 16 blend mode (1 = additive)
//   34 alphaTime(ticks, mode, alpha) | 36 scaleTime(ticks, mode, sx, sy)
//   37 var = a (int set) | 38 var = a (float set) | 60 var = random [0, a)
//   50 var = a + b | 52 var = a - b | 30 ignored (meaning unknown)
//   29 scaleTime(sx, sy, ticks) linear | 6 set position | 19 move(x, y, z, ticks) linear | 29 scale to (sx, sy) over ticks, linear (inferred) | 9 set color (0xRRGGBB) | 10 flip X
//   20 stop: wait here until interrupt() | 21 n = interrupt label n (inferred from script 26:
//   "materialize, wait, dematerialize" — the game resumes the script at label n)
// Not handled: 59, 69, 79 ...
// The 2nd number of each instruction is a bitmask: bit i set = argument i is a variable.

export const SUPPORTED_OPS = new Set([0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 12, 13, 14, 15, 16, 19, 29, 20, 21, 29, 30, 34, 36, 37, 38, 50, 52, 60]);

export function parseEntries(text) {
    const entries = [];
    let entry = null, script = null;
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        let m;
        if (/^ENTRY #/.test(line)) {
            entry = { name: '', sprites: new Map(), scripts: new Map() };
            entries.push(entry);
            script = null;
        } else if (!entry) {
            continue;
        } else if ((m = line.match(/^Name:\s*(.+)$/))) {
            entry.name = m[1];
        } else if ((m = line.match(/^Sprite:\s*(\d+)\s+(\d+)\*(\d+)\+(\d+)\+(\d+)$/))) {
            const [id, w, h, x, y] = m.slice(1).map(Number);
            entry.sprites.set(id, { x, y, w, h });
        } else if ((m = line.match(/^Script:\s*(\d+)/))) {
            script = [];
            entry.scripts.set(Number(m[1]), script);
        } else if (script && (m = line.match(/^Instruction #\d+:\s*(.+)$/))) {
            const t = m[1].trim().split(/\s+/);   // time, varMask, opcode, args...
            script.push({ time: Number(t[0]), mask: Number(t[1]), op: Number(t[2]), args: t.slice(3).map(parseFloat) });
        }
    }
    for (const e of entries) {
        for (const instrs of e.scripts.values()) {
            let off = 0;   // jump targets are byte offsets: 8-byte header + 4 bytes per arg
            for (const ins of instrs) { ins.offset = off; off += 8 + 4 * ins.args.length; }
        }
    }
    return entries;
}

// interpolation curves for the timed ops (mode numbers from memory, unconfirmed)
function ease(mode, u) {
    switch (mode) {
        case 1: return u * u;                 // accelerate
        case 2: return u * u * u;
        case 3: return u * u * u * u;
        case 4: return 1 - (1 - u) * (1 - u); // decelerate
        default: return u;                    // 0 = linear
    }
}

export class FxState {
    constructor(instrs) {
        this.instrs = instrs;
        this.pc = 0;
        this.t = 0;
        this.frozen = false;
        this.stopped = false;   // waiting for an interrupt (op 20)
        this.done = false;
        this.vars = new Map();
        this.spriteId = null;
        this.sx = 1; this.sy = 1;
        this.vsx = 0; this.vsy = 0;
        this.alpha = 255;
        this.fadeTo = 0; this.fadeLeft = 0;
        this.alphaT = null;   // timed alpha change {from, to, n, total, mode}
        this.scaleT = null;   // timed scale change
        this.rot = 0; this.vrot = 0;
        this.additive = false;
        this.x = 0; this.y = 0;
        this.moveT = null;    // timed move {fx, fy, tx, ty, n, total}
        this.color = 0xffffff;
        this.flipX = false;
    }

    tick() {
        if (this.done) return;
        if (!this.stopped) this.run();
        if (this.done) return;
        this.rot += this.vrot;
        this.sx += this.vsx;
        this.sy += this.vsy;
        if (this.fadeLeft > 0) {
            this.alpha += (this.fadeTo - this.alpha) / this.fadeLeft;
            this.fadeLeft--;
        }
        if (this.alphaT) {
            const a = this.alphaT;
            a.n++;
            this.alpha = a.from + (a.to - a.from) * ease(a.mode, Math.min(1, a.n / a.total));
            if (a.n >= a.total) this.alphaT = null;
        }
        if (this.scaleT) {
            const s = this.scaleT;
            s.n++;
            const k = ease(s.mode, Math.min(1, s.n / s.total));
            this.sx = s.fx + (s.tx - s.fx) * k;
            this.sy = s.fy + (s.ty - s.fy) * k;
            if (s.n >= s.total) this.scaleT = null;
        }
        if (this.moveT) {
            const m = this.moveT;
            m.n++;
            const k = Math.min(1, m.n / m.total);
            this.x = m.fx + (m.tx - m.fx) * k;
            this.y = m.fy + (m.ty - m.fy) * k;
            if (m.n >= m.total) this.moveT = null;
        }
        if (!this.stopped) this.t++;
    }

    // The game signals the script (e.g. "focus released" = 1). If the script has a
    // matching label (op 21), resume right after it.
    interrupt(n) {
        const idx = this.instrs.findIndex(i => i.op === 21 && i.args[0] === n);
        if (idx < 0) return false;
        this.pc = idx + 1;
        this.t = this.instrs[idx].time;
        this.stopped = false;
        return true;
    }

    // value of argument i: a variable if its bit is set in the instruction's mask
    arg(ins, i) {
        return (ins.mask >> i) & 1 ? (this.vars.get(ins.args[i]) ?? 0) : ins.args[i];
    }

    run() {
        for (let guard = 0; guard < 64 && !this.frozen && !this.stopped && this.pc < this.instrs.length; guard++) {
            const ins = this.instrs[this.pc];
            if (ins.time > this.t) break;
            this.pc++;
            const a = ins.args;
            const v = i => this.arg(ins, i);
            switch (ins.op) {
                case 1: this.done = true; return;
                case 2: this.frozen = true; break;
                case 20: this.stopped = true; break;
                case 3: this.spriteId = a[0]; break;
                case 4: {
                    const idx = this.instrs.findIndex(i => i.offset === a[0]);
                    if (idx >= 0) this.pc = idx;
                    this.t = a[1];
                    break;
                }
                case 6:  this.x = v(0); this.y = v(1); this.moveT = null; break;
                case 9:  this.color = a[0] & 0xffffff; break;
                case 10: this.flipX = true; break;
                case 19:
                    if (a[3] > 0) this.moveT = { fx: this.x, fy: this.y, tx: v(0), ty: v(1), n: 0, total: a[3] };
                    else { this.x = v(0); this.y = v(1); }
                    break;
                case 29: this.scaleT = { fx: this.sx, fy: this.sy, tx: v(0), ty: v(1), n: 0, total: Math.max(1, a[2]), mode: 0 }; break;
                case 7:  this.sx = v(0); this.sy = v(1); this.scaleT = null; break;
                case 8:  this.alpha = v(0); this.fadeLeft = 0; this.alphaT = null; break;
                case 12: this.rot = v(2); break;
                case 13: this.vrot = v(2); break;
                case 14: this.vsx = a[0]; this.vsy = a[1]; break;
                case 15: this.fadeTo = a[0]; this.fadeLeft = a[1]; break;
                case 16: this.additive = a[0] === 1; break;
                case 29: this.scaleT = { fx: this.sx, fy: this.sy, tx: v(0), ty: v(1), n: 0, total: Math.max(1, a[2]), mode: 0 }; break;
                case 34: this.alphaT = { from: this.alpha, to: v(2), n: 0, total: Math.max(1, a[0]), mode: a[1] }; break;
                case 36: this.scaleT = { fx: this.sx, fy: this.sy, tx: v(2), ty: v(3), n: 0, total: Math.max(1, a[0]), mode: a[1] }; break;
                case 60: this.vars.set(a[0], Math.random() * v(1)); break;
                case 50: this.vars.set(a[0], v(1) + v(2)); break;
                case 52: this.vars.set(a[0], v(1) - v(2)); break;
                case 37: case 38: this.vars.set(a[0], v(1)); break;
                default: break;   // 0, 30 and anything unsupported: ignored
            }
        }
    }
}
