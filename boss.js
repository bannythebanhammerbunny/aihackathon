import { Container, Sprite, Graphics, Texture, Rectangle } from 'https://cdn.jsdelivr.net/npm/pixi.js@8.6.6/dist/pixi.min.mjs';
import { BOSSES, getBoss } from './bosses/index.js';
import { BOUNDS, DIFFICULTIES, pick, rand } from './bosses/helpers.js';

export { BOSSES, DIFFICULTIES };

const FIELD_W = 384;
const FIELD_H = 448;
const TAU = Math.PI * 2;
const DIFF_LABELS = { easy: 'Easy', normal: 'Normal', hard: 'Hard', lunatic: 'Lunatic' };

// Bullet types from etama_spec.txt (ENTRY #0). Rotate directional bullets so UP = 0 rad.
const BULLET_TYPES = {
    0: { base: 0,  rot: false, hitR: 2.4 }, // 8x8 pellet
    1: { base: 16, rot: false, hitR: 3.5 }, // 16x16 round ball
    2: { base: 32, rot: true,  hitR: 2.4 }, // 14x16 rice
    3: { base: 48, rot: false, hitR: 4.0 }, // 16x16 ringed ball
};
const BULLET_ROT_OFFSET = Math.PI / 2; // flip to 0 or -Math.PI/2 if rice faces sideways

const LASER_COLORS = {
    6: 0x55aaff,
};

const diffIndex = diff => {
    const i = DIFFICULTIES.indexOf(String(diff).toLowerCase());
    return i >= 0 ? i : 1;
};

function getTex(anm, id) {
    if (!anm?.textures) return null;
    return anm.textures instanceof Map ? anm.textures.get(id) : anm.textures[id];
}

function getBaseSource(input) {
    if (!input) return null;
    if (input.source) return input.source;              // Pixi v8 Texture
    if (input.sheet?.source) return input.sheet.source; // loadEntry result
    const vals = input.textures instanceof Map ? input.textures.values() : Object.values(input.textures ?? {});
    const first = vals.next ? vals.next().value : vals[0];
    return first?.source ?? null;
}

function buildBossSprites(sheetInput, spriteCfg = {}) {
    const base = getBaseSource(sheetInput);
    const map = {};
    if (!base) return map;
    base.scaleMode = 'nearest';

    for (const [id, r] of Object.entries(spriteCfg.sprites ?? {})) {
        const x = r.x >= base.width ? r.x % base.width : r.x;
        const y = r.y >= base.height ? r.y % base.height : r.y;
        if (x < 0 || y < 0 || r.w <= 0 || r.h <= 0 || x + r.w > base.width || y + r.h > base.height) {
            continue;
        }
        map[id] = new Texture({ source: base, frame: new Rectangle(x, y, r.w, r.h) });
    }
    return map;
}

function pointToSegmentDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    const t = lenSq > 0 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq)) : 0;
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function circleIntersectsBox(cx, cy, r, bx, by, halfW, halfH) {
    const closestX = Math.max(bx - halfW, Math.min(cx, bx + halfW));
    const closestY = Math.max(by - halfH, Math.min(cy, by + halfH));
    return Math.hypot(cx - closestX, cy - closestY) <= r;
}

class BulletPool {
    constructor(etamaFx) {
        this.etamaFx = etamaFx;
        this.view = new Container();
        this.laserGfx = new Graphics();
        this.view.addChild(this.laserGfx);
        this.items = [];
        this.lasers = [];
    }

    spawn(type, color, x, y, angle, speed, ex = null) {
        const info = BULLET_TYPES[type] ?? BULLET_TYPES[1];
        const tex = getTex(this.etamaFx, info.base + color) ?? getTex(this.etamaFx, info.base);
        const sprite = new Sprite(tex ?? Texture.EMPTY);
        sprite.anchor.set(0.5);
        sprite.position.set(x, y);
        if (info.rot) sprite.rotation = angle + BULLET_ROT_OFFSET;
        this.view.addChild(sprite);

        this.items.push({
            sprite,
            x,
            y,
            angle,
            speed,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            hitR: info.hitR,
            rot: info.rot,
            age: 0,
            grazed: false,
            ex,
            exDone: false,
        });
    }

    spawnLaser({ x, y, angle, color = 6, width = 16, startTime = 30, duration = 60, stopTime = 16, maxLen = 500 }) {
        const laser = {
            x,
            y,
            angle,
            color: LASER_COLORS[color] ?? 0x55aaff,
            width,
            startTime,
            duration,
            stopTime,
            maxLen,
            age: 0,
            lastGrazeAge: -999,
        };
        this.lasers.push(laser);
        return laser;
    }

    // TH06 ins_67 (aimed fan)
    fireFan(type, color, x, y, count1, count2, speed1, speed2, angle1, angle2, playerPos, ex = null) {
        const base = Math.atan2(playerPos.y - y, playerPos.x - x) + angle1;
        for (let j = 0; j < count2; j++) {
            const spd = count2 > 1 ? speed1 - ((speed1 - speed2) * j) / count2 : speed1;
            for (let i = 0; i < count1; i++) {
                const ang = base + (i - (count1 - 1) / 2) * angle2;
                this.spawn(type, color, x, y, ang, spd, ex);
            }
        }
    }

    // TH06 ins_69 (aimed ring) and ins_70 (static ring)
    fireRing(type, color, x, y, count1, count2, speed1, speed2, angle1, angle2, aimed, playerPos, ex = null) {
        const base = aimed ? Math.atan2(playerPos.y - y, playerPos.x - x) + angle1 : angle1;
        const step = TAU / count1;
        for (let j = 0; j < count2; j++) {
            const spd = count2 > 1 ? speed1 - ((speed1 - speed2) * j) / count2 : speed1;
            const layerOff = j * angle2;
            for (let i = 0; i < count1; i++) {
                this.spawn(type, color, x, y, base + layerOff + i * step, spd, ex);
            }
        }
    }

    step(playerPos) {
        for (let i = this.items.length - 1; i >= 0; i--) {
            const b = this.items[i];
            b.age++;

            if (b.ex) {
                if (b.ex.mode === 'accel') {
                    b.speed += b.ex.accel;
                    b.vx = Math.cos(b.angle) * b.speed;
                    b.vy = Math.sin(b.angle) * b.speed;
                } else if (!b.exDone && b.age === b.ex.delay) {
                    b.exDone = true;
                    if (b.ex.mode === 'addAngle') {
                        b.angle += b.ex.angle;
                    } else if (b.ex.mode === 'aimPlayer') {
                        b.angle = Math.atan2(playerPos.y - b.y, playerPos.x - b.x) + b.ex.angle;
                    }
                    b.speed = b.ex.speed;
                    b.vx = Math.cos(b.angle) * b.speed;
                    b.vy = Math.sin(b.angle) * b.speed;
                }
            }

            b.x += b.vx;
            b.y += b.vy;

            if (b.x < -48 || b.x > FIELD_W + 48 || b.y < -48 || b.y > FIELD_H + 48) {
                b.sprite.destroy();
                this.items.splice(i, 1);
                continue;
            }

            b.sprite.position.set(b.x, b.y);
            if (b.rot) b.sprite.rotation = b.angle + BULLET_ROT_OFFSET;
        }

        for (let i = this.lasers.length - 1; i >= 0; i--) {
            const l = this.lasers[i];
            l.age++;
            if (l.age >= l.startTime + l.duration + l.stopTime) {
                this.lasers.splice(i, 1);
            }
        }

        this.drawLasers();
    }

    drawLasers() {
        const g = this.laserGfx;
        g.clear();
        for (const l of this.lasers) {
            const x2 = l.x + Math.cos(l.angle) * l.maxLen;
            const y2 = l.y + Math.sin(l.angle) * l.maxLen;

            if (l.age < l.startTime) {
                g.moveTo(l.x, l.y).lineTo(x2, y2).stroke({ width: 2, color: l.color, alpha: 0.75 });
            } else if (l.age < l.startTime + l.duration) {
                const ramp = Math.min(1, (l.age - l.startTime + 1) / 8);
                const w = l.width * ramp;
                g.moveTo(l.x, l.y).lineTo(x2, y2).stroke({ width: w, color: l.color, alpha: 0.65 });
                g.moveTo(l.x, l.y).lineTo(x2, y2).stroke({ width: Math.max(2, w * 0.45), color: 0xffffff, alpha: 0.95 });
            } else {
                const k = Math.max(0, 1 - (l.age - l.startTime - l.duration) / Math.max(1, l.stopTime));
                const w = Math.max(0.5, l.width * k);
                g.moveTo(l.x, l.y).lineTo(x2, y2).stroke({ width: w, color: l.color, alpha: 0.65 * k });
                g.moveTo(l.x, l.y).lineTo(x2, y2).stroke({ width: Math.max(1, w * 0.45), color: 0xffffff, alpha: 0.9 * k });
            }
        }
    }

    checkPlayer(px, py, hitRadius, grazeRadius) {
        let hit = false;
        let grazed = 0;

        for (const b of this.items) {
            const d = Math.hypot(px - b.x, py - b.y);
            if (d <= hitRadius + b.hitR) {
                hit = true;
            } else if (!b.grazed && d <= grazeRadius + b.hitR) {
                b.grazed = true;
                grazed++;
            }
        }

        for (const l of this.lasers) {
            if (l.age < l.startTime || l.age >= l.startTime + l.duration) continue;
            const ramp = Math.min(1, (l.age - l.startTime + 1) / 8);
            if (ramp < 0.5) continue;
            const curW = l.width * ramp;
            const x2 = l.x + Math.cos(l.angle) * l.maxLen;
            const y2 = l.y + Math.sin(l.angle) * l.maxLen;
            const d = pointToSegmentDist(px, py, l.x, l.y, x2, y2);

            if (d <= hitRadius + curW * 0.28) {
                hit = true;
            } else if (d <= grazeRadius + curW * 0.45 && l.age - l.lastGrazeAge >= 14) {
                l.lastGrazeAge = l.age;
                grazed++;
            }
        }

        return { hit, grazed };
    }

    clear() {
        for (const b of this.items) b.sprite.destroy();
        this.items.length = 0;
        this.lasers.length = 0;
        this.laserGfx.clear();
    }
}

export class Boss {
    constructor(bossSheets, etamaFx, bossId = BOSSES[0].id) {
        this.sheets = bossSheets;
        this.bullets = new BulletPool(etamaFx);
        this.bossDef = getBoss(bossId);
        this.sprites = buildBossSprites(this.getSheet(bossId), this.bossDef.sprite);

        this.view = new Container();
        this.sprite = new Sprite(Texture.EMPTY);
        this.sprite.anchor.set(0.5);
        this.hitboxGfx = new Graphics();
        this.hitboxGfx.visible = false;
        this.view.addChild(this.sprite, this.hitboxGfx);

        this.animId = null;
        this.animTick = 0;
        this.animIdx = 0;
        this.flipX = false;
        this.moveDir = 0;

        this.x = FIELD_W / 2;
        this.y = 96;
        this.hitHalfW = this.bossDef.hitHalfW ?? 24;
        this.hitHalfH = this.bossDef.hitHalfH ?? 28;
        this.bodyHalfW = this.bossDef.bodyHalfW ?? this.hitHalfW;
        this.bodyHalfH = this.bossDef.bodyHalfH ?? this.hitHalfH;

        this.difficulty = 'normal';
        this.rank = 1;
        this.pattern = this.bossDef.patterns[0];
        this.patternState = {};
        this.hp = 1000;
        this.maxHp = 1000;
        this.framesLeft = 0;
        this.onFinish = null;

        this.acc = 0;
        this.sub = 'intro';
        this.subT = 0;
        this.move = null;

        this.selectPattern(this.pattern.id, this.difficulty, this.bossDef.id);
    }

    getSheet(bossId) {
        return this.sheets?.[bossId] ?? this.sheets;
    }

    drawHitbox() {
        const g = this.hitboxGfx;
        g.clear();
        // Cyan: shot hurtbox (hits boss)
        g.rect(-this.hitHalfW, -this.hitHalfH, this.hitHalfW * 2, this.hitHalfH * 2)
            .fill({ color: 0x00ffff, alpha: 0.12 })
            .stroke({ width: 1, color: 0x00ffff, alpha: 0.85 });
        // Red: body collision box (hurts player)
        g.rect(-this.bodyHalfW, -this.bodyHalfH, this.bodyHalfW * 2, this.bodyHalfH * 2)
            .fill({ color: 0xff3355, alpha: 0.18 })
            .stroke({ width: 1, color: 0xff3355, alpha: 0.95 });
    }

    setShowHitbox(show) {
        this.hitboxGfx.visible = Boolean(show);
        if (show) this.drawHitbox();
    }

    checkPlayerBody(px, py, hitRadius) {
        return circleIntersectsBox(px, py, hitRadius, this.x, this.y, this.bodyHalfW, this.bodyHalfH);
    }

    playAnim(id) {
        const script = this.bossDef.sprite?.anims?.[id];
        if (!script?.length) return;
        this.animId = id;
        this.animTick = 0;
        this.animIdx = 0;
        this.flipX = false;
        this.applyAnimEvents();
    }

    applyAnimEvents() {
        const script = this.bossDef.sprite?.anims?.[this.animId];
        if (!script?.length) return;
        while (this.animIdx < script.length && script[this.animIdx].t <= this.animTick) {
            const ev = script[this.animIdx++];
            if (ev.flip) this.flipX = !this.flipX;
            if (ev.sprite !== undefined && this.sprites[ev.sprite]) {
                this.sprite.texture = this.sprites[ev.sprite];
            }
        }
        this.sprite.scale.x = this.flipX ? -1 : 1;
    }

    stepAnim() {
        const script = this.bossDef.sprite?.anims?.[this.animId];
        if (!script?.length || this.animIdx >= script.length) return;
        this.animTick++;
        this.applyAnimEvents();
    }

    setDifficulty(diff) {
        this.rank = diffIndex(diff);
        this.difficulty = DIFFICULTIES[this.rank];
    }

    selectPattern(id, diff = this.difficulty, bossId = this.bossDef.id) {
        const nextBoss = getBoss(bossId);
        if (nextBoss.id !== this.bossDef.id) {
            this.bossDef = nextBoss;
            this.hitHalfW = nextBoss.hitHalfW ?? 24;
            this.hitHalfH = nextBoss.hitHalfH ?? 28;
            this.bodyHalfW = nextBoss.bodyHalfW ?? this.hitHalfW;
            this.bodyHalfH = nextBoss.bodyHalfH ?? this.hitHalfH;
            this.sprites = buildBossSprites(this.getSheet(nextBoss.id), nextBoss.sprite);
        }
        this.drawHitbox();

        this.setDifficulty(diff);
        this.pattern = this.bossDef.patterns.find(p => p.id === id) ?? this.bossDef.patterns[0];
        this.maxHp = pick(this.pattern.hp, this.rank);
        this.hp = this.maxHp;
        this.framesLeft = this.pattern.timer;
        this.bullets.clear();

        this.acc = 0;
        this.sub = 'intro';
        this.subT = 0;
        this.move = null;
        this.moveDir = 0;
        this.patternState = {};

        const start = this.pattern.startPos ?? { x: FIELD_W / 2, y: 96 };
        this.x = start.x;
        this.y = start.y;
        this.view.position.set(this.x, this.y);

        this.playAnim(this.bossDef.sprite?.moveAnims?.idle ?? 128);

        this.pattern.init?.({
            boss: this,
            bullets: this.bullets,
            player: null,
            rank: this.rank,
            state: this.patternState,
            sub: this.sub,
            switchSub: name => this.switchSub(name),
            restartLoop: () => { this.subT = -1; },
        });
    }

    moveTo(frames, tx, ty) {
        this.move = { kind: 'to', sx: this.x, sy: this.y, tx, ty, t: 0, total: Math.max(1, frames) };
    }

    moveRandom(speed, frames) {
        const ang = rand(-Math.PI, Math.PI);
        this.move = { kind: 'rand', vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, t: 0, total: Math.max(1, frames) };
    }

    stepMove() {
        const m = this.move;
        if (!m) return;
        m.t++;
        if (m.kind === 'to') {
            const u = Math.min(1, m.t / m.total);
            const eased = 1 - (1 - u) * (1 - u);
            this.x = m.sx + (m.tx - m.sx) * eased;
            this.y = m.sy + (m.ty - m.sy) * eased;
        } else {
            const k = Math.max(0, 1 - m.t / m.total);
            this.x = Math.max(BOUNDS.xMin, Math.min(BOUNDS.xMax, this.x + m.vx * k));
            this.y = Math.max(BOUNDS.yMin, Math.min(BOUNDS.yMax, this.y + m.vy * k));
        }
        if (m.t >= m.total) this.move = null;
    }

    switchSub(name) {
        this.sub = name;
        this.subT = -1;
    }

    stepPattern(playerPos) {
        this.pattern.step({
            boss: this,
            bullets: this.bullets,
            player: playerPos,
            rank: this.rank,
            state: this.patternState,
            sub: this.sub,
            switchSub: name => this.switchSub(name),
            restartLoop: () => { this.subT = -1; },
        }, this.subT);
        this.subT++;
    }

    checkPlayerShots(playerShots) {
        const items = playerShots?.items;
        if (!items?.length) return;
        for (let i = items.length - 1; i >= 0; i--) {
            const s = items[i];
            const sx = s.x ?? s.sprite?.x ?? 0;
            const sy = s.y ?? s.sprite?.y ?? 0;
            const hx = s.hitX ?? s.hx ?? 6;
            const hy = s.hitY ?? s.hy ?? 12;
            if (Math.abs(sx - this.x) <= this.hitHalfW + hx && Math.abs(sy - this.y) <= this.hitHalfH + hy) {
                this.hp = Math.max(0, this.hp - (s.dmg ?? 10));
                playerShots.spawnHit?.(s);
                s.sprite?.destroy?.();
                items.splice(i, 1);
            }
        }
    }

    update(dt, playerShots, playerPos) {
        this.acc += dt;
        while (this.acc >= 1) {
            this.acc -= 1;

            const prevX = this.x;
            this.stepMove();
            this.view.position.set(this.x, this.y);

            this.stepAnim();
            this.stepPattern(playerPos);

            const dx = this.x - prevX;
            const moveDir = dx < -0.15 ? -1 : dx > 0.15 ? 1 : 0;
            if (moveDir !== this.moveDir) {
                const ma = this.bossDef.sprite?.moveAnims;
                if (ma) {
                    if (moveDir === -1) this.playAnim(ma.moveLeft);
                    else if (moveDir === 1) this.playAnim(ma.moveRight);
                    else this.playAnim(this.moveDir === -1 ? ma.stopLeft : ma.stopRight);
                }
                this.moveDir = moveDir;
            }

            this.bullets.step(playerPos);
            this.checkPlayerShots(playerShots);

            if (this.hp <= 0) {
                this.onFinish?.('CAPTURE');
                return;
            }
            if (--this.framesLeft <= 0) {
                this.framesLeft = 0;
                this.onFinish?.('TIMEOUT');
                return;
            }
        }
    }
}

export function mountBossControls({ onSelect, onPlay, onDifficulty, mount = document.querySelector('#panel') } = {}) {
    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin:10px;align-items:center;';

    const bossSel = document.createElement('select');
    for (const b of BOSSES) bossSel.add(new Option(b.name, b.id));

    const patSel = document.createElement('select');
    const fillPatterns = bossDef => {
        patSel.textContent = '';
        for (const p of bossDef.patterns) patSel.add(new Option(p.label, p.id));
    };
    fillPatterns(BOSSES[0]);

    const diffSel = document.createElement('select');
    for (const d of DIFFICULTIES) diffSel.add(new Option(DIFF_LABELS[d], d));
    diffSel.value = 'normal';

    const playBtn = document.createElement('button');
    playBtn.textContent = 'Play';

    bar.append(bossSel, patSel, diffSel, playBtn);
    mount?.appendChild(bar);

    bossSel.addEventListener('change', () => {
        fillPatterns(getBoss(bossSel.value));
        onSelect?.(patSel.value, diffSel.value, bossSel.value);
    });
    patSel.addEventListener('change', () => onSelect?.(patSel.value, diffSel.value, bossSel.value));
    diffSel.addEventListener('change', () => {
        onDifficulty?.(diffSel.value, patSel.value, bossSel.value);
        onSelect?.(patSel.value, diffSel.value, bossSel.value);
    });
    playBtn.addEventListener('click', () => onPlay?.(patSel.value, diffSel.value, bossSel.value));

    return {
        get bossId() { return bossSel.value; },
        get patternId() { return patSel.value; },
        get difficulty() { return diffSel.value; },
        setDifficulty(d) { diffSel.value = d; },
        setRunning(running) {
            playBtn.textContent = running ? 'Restart' : 'Play';
        },
    };
}