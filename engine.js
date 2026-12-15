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

    apply({ state: s, sprite }) {
        const tex = this.fx.textures.get(s.spriteId);
        if (tex) sprite.texture = tex;
        sprite.scale.set(s.sx, s.sy);
        sprite.rotation = s.rot;
        sprite.alpha = s.alpha / 255;
        sprite.blendMode = s.additive ? 'add' : 'normal';
    }
}

/* ---------- Player ---------- */
// ANM scripts for the player
const SCRIPT_IDLE = 0;          // sprites 0-3 loop
const SCRIPT_TURN_LEFT = 1;     // 4,5,6 then loop 7-10
const SCRIPT_BACK_LEFT = 2;     // 7,6,5,4 then idle loop
const SCRIPT_TURN_RIGHT = 3;    // same as 1, flipped
const SCRIPT_BACK_RIGHT = 4;    // same as 2, flipped

export class Player {
    /** @param anm result of loadAnm();  @param fx result of loadEntry() for etama2.png */
    constructor(anm, fx) {
        this.speed = 4.0;        // px per frame (at 60fps)
        this.focusSpeed = 1.8;   // slow movement while holding Shift
        this.hitRadius = 3;      // collision radius (not used yet)
        this.margin = 12;        // keep inside field edges

        this.view = new Container();
        this.sprite = new Sprite();
        this.sprite.anchor.set(0.5);
        this.hitbox = new Hitbox(fx);
        this.focusing = false;
        this.view.addChild(this.sprite, this.hitbox.view);   // hitbox drawn over the character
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
