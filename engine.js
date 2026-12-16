// engine.js — core pieces of the engine (input + player)
import { Container, Sprite } from 'https://cdn.jsdelivr.net/npm/pixi.js@8.6.6/dist/pixi.min.mjs';
import { ScriptRunner } from './anm.js';
import { FxState } from './fx.js';

export const FIELD_W = 24 * 16;  // 384
export const FIELD_H = 28 * 16;  // 448

/* ---------- Input ---------- */
export class Input {
    constructor() {
        this.down = new Set();
        const track = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'KeyZ', 'KeyX'];
        window.addEventListener('keydown', e => {
            if (track.includes(e.code)) e.preventDefault();   // stop page scrolling
            this.down.add(e.code);
        });
        window.addEventListener('keyup', e => this.down.delete(e.code));
        window.addEventListener('blur', () => this.down.clear()); // no stuck keys
    }
    has(...codes) { return codes.some(c => this.down.has(c)); }
    get left()  { return this.has('ArrowLeft'); }
    get right() { return this.has('ArrowRight'); }
    get up()    { return this.has('ArrowUp'); }
    get downKey() { return this.has('ArrowDown'); }
    get focus() { return this.has('ShiftLeft', 'ShiftRight'); }
    get shoot() { return this.has('KeyZ'); }
}

// Draws an FxState (script playback) onto a sprite.
function applyState(sprite, s, textures) {
    const tex = textures.get(s.spriteId);
    if (tex) sprite.texture = tex;
    sprite.scale.set(s.flipX ? -s.sx : s.sx, s.sy);
    sprite.rotation = s.rot;
    sprite.alpha = s.alpha / 255;
    sprite.tint = s.color ?? 0xffffff;
    sprite.blendMode = s.additive ? 'add' : 'normal';
}

/* ---------- Shooting settings ---------- */
// The shots themselves come from the datamined shot tables (ply00a.json / ply00as.json):
// what fires, from where, at what angle, speed and rate. The shot's sprite is the table's
// "anm" number minus the 0x400 flag (1088 -> script 64, 1089 -> 65, 1094 -> 70).
// Not used yet: scripts 96 (enhanced shot) and 97 (unfocused shot) are impact effects.
const POWER = 128;                             // always maxed in this game
const DRONE_SCRIPTS = [128, 129];              // sprite 128, spinning one way / the other
// Where the drones sit is NOT in the shot tables, so these two are still guesses:
const DRONE_POS = {                            // drone offsets from the player
    unfocused: [{ x: -30, y: 0 }, { x: 30, y: 0 }],     // out to the sides (guess)
    // Focused: the big cards (script 70, sprite 66) fire from the drones, and the shot table
    // spawns them at x 0, y -24 with mirrored angles, so both drones meet there.
    focused:   [{ x: 0, y: -24 }, { x: 0, y: -24 }],
};
const DRONE_GLIDE = 0.2;                       // fraction of the gap closed per tick (guess)

// The entries of a shot table that apply at a given power (e.g. 128 -> the last level).
function shotLevel(table, power) {
    const i = table.powers.findIndex(p => power < p);
    return table.sht_arr.main[i < 0 ? table.powers.length - 1 : i];
}

/* ---------- Shots ---------- */
export class Shots {
    /** @param anm result of loadAnm() (player00 sheet) */
    constructor(anm) {
        this.anm = anm;
        this.view = new Container();   // add this to the stage BELOW the player
        this.items = [];
    }

    spawn(scriptId, x, y, vx, vy, extra = {}) {
        const instrs = this.anm.scripts.get(scriptId);
        if (!instrs) throw new Error(`player00 spec has no script ${scriptId}`);
        const sprite = new Sprite();
        sprite.anchor.set(0.5);
        this.view.addChild(sprite);
        const b = { scriptId, state: new FxState(instrs), sprite, x, y, vx, vy, ...extra };
        this.items.push(b);
        this.draw(b);
    }

    tick() {
        for (const b of this.items) {
            b.state.tick();
            b.x += b.vx;
            b.y += b.vy;
            this.draw(b);
        }
        this.items = this.items.filter(b => {
            const alive = !b.state.done && b.y > -40 && b.y < FIELD_H + 40 && b.x > -40 && b.x < FIELD_W + 40;
            if (!alive) b.sprite.destroy();
            return alive;
        });
    }

    draw(b) {
        applyState(b.sprite, b.state, this.anm.textures);
        b.sprite.position.set(b.x + b.state.x, b.y + b.state.y);
    }
}

/* ---------- Drone ---------- */
class Drone {
    constructor(anm, scriptId, index) {
        this.anm = anm;
        this.index = index;                       // 0 = left, 1 = right
        this.state = new FxState(anm.scripts.get(scriptId));
        this.sprite = new Sprite();
        this.sprite.anchor.set(0.5);
        this.x = DRONE_POS.unfocused[index].x;    // position relative to the player
        this.y = DRONE_POS.unfocused[index].y;
        this.tick(false);
    }
    tick(focus) {
        const t = (focus ? DRONE_POS.focused : DRONE_POS.unfocused)[this.index];
        this.x += (t.x - this.x) * DRONE_GLIDE;
        this.y += (t.y - this.y) * DRONE_GLIDE;
        this.state.tick();
        applyState(this.sprite, this.state, this.anm.textures);
        this.sprite.position.set(this.x, this.y);
    }
}

/* ---------- Hitbox ---------- */
// etama2.png script 26: sprite 49 materializes (fade in, slow constant spin), waits,
// and dematerializes when it gets interrupt 1 (focus released).
const HITBOX_SCRIPT = 26;
const HITBOX_RELEASE = 1;

export class Hitbox {
    /** @param fx result of loadEntry() for etama2.png */
    constructor(fx) {
        this.fx = fx;
        this.view = new Container();
        this.items = [];      // several can overlap if you tap Shift quickly
        this.acc = 0;
    }

    show() {
        const state = new FxState(this.fx.scripts.get(HITBOX_SCRIPT));
        const sprite = new Sprite();
        sprite.anchor.set(0.5);
        this.view.addChild(sprite);
        const item = { state, sprite, released: false };
        this.items.push(item);
        this.apply(item);
    }

    release() {
        for (const it of this.items) {
            if (it.released) continue;
            it.released = true;
            it.state.interrupt(HITBOX_RELEASE);
        }
    }

    update(dt) {
        this.acc += dt;
        while (this.acc >= 1) {      // scripts run in 60fps ticks
            this.acc -= 1;
            for (const it of this.items) { it.state.tick(); this.apply(it); }
            this.items = this.items.filter(it => {
                if (!it.state.done) return true;
                it.sprite.destroy();
                return false;
            });
        }
    }

    apply({ state, sprite }) { applyState(sprite, state, this.fx.textures); }
}

/* ---------- Player ---------- */
// ANM scripts for the player
const SCRIPT_IDLE = 0;          // sprites 0-3 loop
const SCRIPT_TURN_LEFT = 1;     // 4,5,6 then loop 7-10
const SCRIPT_BACK_LEFT = 2;     // 7,6,5,4 then idle loop
const SCRIPT_TURN_RIGHT = 3;    // same as 1, flipped
const SCRIPT_BACK_RIGHT = 4;    // same as 2, flipped

export class Player {
    /** @param anm result of loadAnm();  @param fx result of loadEntry() for etama2.png
     *  @param shotSets result of loadShotSets(): { unfocused, focused } shot tables */
    constructor(anm, fx, shotSets) {
        const stats = shotSets.unfocused;
        this.speed = stats.move_nf_str;        // 4 px per tick
        this.focusSpeed = stats.move_f_str;    // 1.6 px per tick while holding Shift
        this.hitRadius = stats.hitbox;         // 1.65, collision radius (not used yet)
        this.margin = 12;        // keep inside field edges

        this.view = new Container();
        this.sprite = new Sprite();
        this.sprite.anchor.set(0.5);
        this.hitbox = new Hitbox(fx);
        this.focusing = false;

        this.drones = DRONE_SCRIPTS.map((id, i) => new Drone(anm, id, i));
        this.shots = new Shots(anm);       // main.js adds shots.view to the stage under the player
        this.shotLevels = {                // the entries for POWER, picked once
            unfocused: shotLevel(shotSets.unfocused, POWER),
            focused: shotLevel(shotSets.focused, POWER),
        };
        this.fireTimer = 0;                // ticks since Z was pressed
        this.tickAcc = 0;

        // draw order: drones, character, hitbox on top
        this.view.addChild(this.drones[0].sprite, this.drones[1].sprite, this.sprite, this.hitbox.view);
        this.view.position.set(FIELD_W / 2, FIELD_H - 48);

        this.anim = new ScriptRunner(this.sprite, anm);
        this.anim.play(SCRIPT_IDLE);
        this.dir = 0;            // -1 left, 0 none, 1 right (sideways input)
    }

    update(input, dt) {
        let dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        let dy = (input.downKey ? 1 : 0) - (input.up ? 1 : 0);
        const dir = dx;                 // diagonals count as sideways

        if (dx && dy) { dx *= Math.SQRT1_2; dy *= Math.SQRT1_2; } // no faster diagonals

        const s = input.focus ? this.focusSpeed : this.speed;
        const m = this.margin;
        this.view.x = Math.min(FIELD_W - m, Math.max(m, this.view.x + dx * s * dt));
        this.view.y = Math.min(FIELD_H - m, Math.max(m, this.view.y + dy * s * dt));

        if (input.focus !== this.focusing) {
            this.focusing = input.focus;
            if (input.focus) this.hitbox.show(); else this.hitbox.release();
        }
        this.hitbox.update(dt);

        if (dir !== this.dir) this.changeDir(dir);
        this.anim.update(dt);

        this.tickAcc += dt;              // drones, firing and shots run in 60fps ticks
        while (this.tickAcc >= 1) { this.tickAcc -= 1; this.tick(input); }
    }

    tick(input) {
        for (const d of this.drones) d.tick(input.focus);
        if (input.shoot) {
            this.fire(input.focus ? this.shotLevels.focused : this.shotLevels.unfocused);
            this.fireTimer++;
        } else {
            this.fireTimer = 0;            // the next press fires straight away
        }
        this.shots.tick();
    }

    // Each table entry fires when the timer hits its own phase: timer % fire_rate == start_delay.
    fire(entries) {
        for (const s of entries) {
            if (this.fireTimer % s.fire_rate !== s.start_delay) continue;
            let sx = this.view.x, sy = this.view.y;
            if (s.option > 0) {            // 1 = left drone, 2 = right drone
                const d = this.drones[s.option - 1];
                sx += d.x;
                sy += d.y;
            }
            this.shots.spawn(s.anm & 0x3ff, sx + s.off_x, sy + s.off_y,
                Math.cos(s.angle) * s.speed, Math.sin(s.angle) * s.speed,
                { dmg: s.dmg, hitX: s.hitbox_x, hitY: s.hitbox_y, onTick: s.func_on_tick });
        }
    }

    // Switch scripts, resuming at the sprite currently on screen so a
    // cancelled turn plays back from where it got to.
    changeDir(dir) {
        const cur = this.anim.spriteId;
        if (dir === -1)      this.anim.play(SCRIPT_TURN_LEFT, cur);
        else if (dir === 1)  this.anim.play(SCRIPT_TURN_RIGHT, cur);
        else                 this.anim.play(this.dir === -1 ? SCRIPT_BACK_LEFT : SCRIPT_BACK_RIGHT, cur);
        this.dir = dir;
    }
}
