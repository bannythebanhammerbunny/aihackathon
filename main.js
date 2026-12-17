const resolveAsset = p => (typeof p === 'string' ? new URL(p, import.meta.url).href : p);
import { Application, Texture } from 'https://cdn.jsdelivr.net/npm/pixi.js@8.6.6/dist/pixi.min.mjs';
import { Input, Player, FIELD_W, FIELD_H } from './engine.js';
import { loadAnm, loadEntry, loadShotSets } from './anm.js';
import { Boss, mountBossControls } from './boss.js';
import { calculateScore } from './score.js';
import './header.js';

const DEBUG = true;
const SHOW_HITBOX = false; // flip to true to draw cyan (shot hurtbox) and red (body hitbox)
const panel = document.querySelector('#panel');

function loadImage(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`Failed to load ${src}`));
        img.src = resolveAsset(src); 
    });
}

async function loadMaskedTexture(colorSrc, alphaSrc) {
    const [rgbImg, aImg] = await Promise.all([loadImage(colorSrc), loadImage(alphaSrc)]);
    const { width: w, height: h } = rgbImg;

    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(rgbImg, 0, 0);
    const rgb = ctx.getImageData(0, 0, w, h);

    const ac = document.createElement('canvas');
    ac.width = w;
    ac.height = h;
    const actx = ac.getContext('2d', { willReadFrequently: true });
    actx.drawImage(aImg, 0, 0, w, h);
    const alpha = actx.getImageData(0, 0, w, h);

    for (let i = 0; i < rgb.data.length; i += 4) {
        rgb.data[i + 3] = alpha.data[i]; // white = opaque, black = transparent
    }
    ctx.putImageData(rgb, 0, 0);

    const tex = Texture.from(c);
    tex.source.scaleMode = 'nearest';
    return tex;
}

const app = new Application();
await app.init({
    canvas: document.querySelector('#field canvas'),
    width: FIELD_W,
    height: FIELD_H,
    background: 0x14284a,
    antialias: true,
});

const anm = await loadAnm('player00/spritesheet.png', 'player00/player00_spec.txt', {
    dh: -2,
    only: id => id <= 17,
});
const fx = await loadEntry('etama/etama2.png', 'etama/etama_spec.txt', 1);
const etamaFx = await loadEntry('etama/etama.png', 'etama/etama_spec.txt', 0);
const bossSheets = {
    rumia: await loadMaskedTexture('Stages/th06/stg1enm2.png', 'Stages/th06/stg1enm2_a.png'),
    cirno: await loadMaskedTexture('Stages/th06/stg2enm2.png', 'Stages/th06/stg2enm2_a.png'),
    meiling: await loadMaskedTexture('Stages/th06/stg3enm.png', 'Stages/th06/stg3enm_a.png'),
};
const shotSets = await loadShotSets({ unfocused: 'player00/ply00a.json', focused: 'player00/ply00as.json' });

const input = new Input();
const player = new Player(anm, fx, shotSets);
const boss = new Boss(bossSheets, etamaFx);
boss.setShowHitbox(SHOW_HITBOX);

const DEFAULT_PLAYER_POS = {
    x: player.view.x,
    y: player.view.y,
};

function clearPlayerShots() {
    if (!player.shots) return;
    if (typeof player.shots.clear === 'function') {
        player.shots.clear();
        return;
    }
    if (!player.shots.items) return;
    for (const s of player.shots.items) {
        s.sprite?.destroy?.();
    }
    player.shots.items.length = 0;
}

function resetPlayerPos() {
    if (typeof player.reset === 'function') {
        player.reset();
        return;
    }
    if ('x' in player && 'y' in player) {
        player.x = DEFAULT_PLAYER_POS.x;
        player.y = DEFAULT_PLAYER_POS.y;
    }
    player.view.position.set(DEFAULT_PLAYER_POS.x, DEFAULT_PLAYER_POS.y);
}

// Draw order: live player shots -> boss -> hit flashes -> enemy bullets/lasers -> player
app.stage.addChild(player.shots.view, boss.view, player.shots.fxView, boss.bullets.view, player.view);

let running = false;
let score = 0;
let graze = 0;
let deaths = 0;
let endMessage = '';

// Right-panel HUD: SCORE above everything else, GRAZE directly below
const hudEl = document.createElement('div');
hudEl.style.cssText = 'display:flex;flex-direction:column;gap:6px;margin:10px;font-family:monospace;color:#fff;';

const scoreRow = document.createElement('div');
const scoreLabel = document.createElement('div');
scoreLabel.textContent = 'SCORE';
scoreLabel.style.cssText = 'font-size:12px;letter-spacing:0.12em;opacity:0.75;';
const scoreValueEl = document.createElement('div');
scoreValueEl.style.cssText = 'font-size:28px;font-weight:bold;font-variant-numeric:tabular-nums;line-height:1.1;';
scoreRow.append(scoreLabel, scoreValueEl);

const grazeRow = document.createElement('div');
const grazeLabel = document.createElement('div');
grazeLabel.textContent = 'GRAZE';
grazeLabel.style.cssText = 'font-size:12px;letter-spacing:0.12em;opacity:0.75;';
const grazeValueEl = document.createElement('div');
grazeValueEl.style.cssText = 'font-size:20px;font-weight:bold;font-variant-numeric:tabular-nums;line-height:1.1;';
grazeRow.append(grazeLabel, grazeValueEl);

hudEl.append(scoreRow, grazeRow);
panel.prepend(hudEl);

const timerRow = document.createElement('div'); // is the ai like allergic to editing the html or is this common practice
const timerLabel = document.createElement('div');
timerLabel.textContent = 'TIME';
timerLabel.style.cssText = 'font-size:12px;letter-spacing:0.12em;opacity:0.75;';
const timerValueEl = document.createElement('div');
timerValueEl.style.cssText = 'font-size:20px;font-weight:bold;font-variant-numeric:tabular-nums;line-height:1.1;';
timerRow.append(timerLabel, timerValueEl);

hudEl.append(scoreRow, grazeRow, timerRow);
panel.prepend(hudEl);

function updateHud() {
    scoreValueEl.textContent = score.toLocaleString('en-US');
    grazeValueEl.textContent = graze.toLocaleString('en-US');
    const secs = Math.max(0, boss.framesLeft) / 60;
    timerValueEl.textContent = `${secs.toFixed(2)}s`;
}

function getScoreInputs() {
    const timer = Math.max(1, Math.ceil(boss.pattern.timer / 60));
    const maxFrames = timer * 60;
    const elapsed = Math.floor(boss.pattern.timer - boss.framesLeft);
    const frames = Math.max(1, Math.min(maxFrames, elapsed));
    return {
        timeout: Boolean(boss.pattern.timeout),
        deaths,
        frames,
        timer,
        difficulty: boss.difficulty,
    };
}

updateHud();

const controls = mountBossControls({
    onSelect: (id, diff, bossId) => {
        score = 0;
        graze = 0;
        deaths = 0;
        endMessage = '';
        clearPlayerShots();
        resetPlayerPos();
        boss.selectPattern(id, diff, bossId);
        updateHud();
    },
    onPlay: (id, diff, bossId) => {
        score = 0;
        graze = 0;
        deaths = 0;
        endMessage = '';
        clearPlayerShots();
        resetPlayerPos();
        boss.selectPattern(id, diff, bossId);
        updateHud();
        running = true;
        controls.setRunning(true);
    },
});

const debugEl = document.createElement('pre');
debugEl.style.margin = '10px';
debugEl.style.color = '#fff';
panel.appendChild(debugEl);

boss.onFinish = result => {
    running = false;
    controls.setRunning(false);
    clearPlayerShots();

    const inputs = getScoreInputs();
    const timeStr = (inputs.frames / 60).toFixed(2);
    const cleared = result === 'CAPTURE' || (result === 'TIMEOUT' && inputs.timeout);

    if (cleared) {
        const res = calculateScore(inputs);
        score = res.score;
        updateHud();

        const bonusLine = res.timeout
            ? 'timeout value: 1,000,000'
            : `base: 250,000  time bonus: ${res.timeBonus.toLocaleString('en-US')}`;

        endMessage =
            `${result}! ${boss.pattern.spell}\n` +
            `time: ${timeStr}s  graze: ${graze}\n` +
            `${bonusLine}\n` +
            `death penalty: ${res.deathPenalty.toFixed(2)}  diff: x${res.difficulty}\n` +
            `score: ${res.score.toLocaleString('en-US')}`;
    } else {
        score = 0;
        updateHud();
        endMessage =
            `${result}! ${boss.pattern.spell}\n` +
            `time: ${timeStr}s  graze: ${graze}\n` +
            `score: 0 (spell not captured)`;
    }
};

app.ticker.add(ticker => {
    const dt = Math.min(ticker.deltaTime, 4);
    if (running) {
        player.update(input, dt, boss);
        boss.update(dt, player.shots, player.view);
        updateHud();
        if (running) {
            const res = boss.bullets.checkPlayer(player.view.x, player.view.y, player.hitRadius, player.grazeRadius);
            if (res.grazed > 0) {
                graze += res.grazed;
                updateHud();
            }
            const bodyHit = boss.checkPlayerBody(player.view.x, player.view.y, player.hitRadius);
            if (res.hit || bodyHit) {
                running = false;
                controls.setRunning(false);
                deaths++;
                score = 0;
                updateHud();
                const elapsed = ((boss.pattern.timer - boss.framesLeft) / 60).toFixed(2);
                endMessage =
                    `MISS! ${boss.pattern.spell}\n` +
                    `survived: ${elapsed}s  graze: ${graze}\n` +
                    `score: 0`;
            }
        }
    }

    if (endMessage) {
        debugEl.textContent = endMessage;
    } else if (DEBUG) {
        const preview = calculateScore(getScoreInputs());
        debugEl.textContent =
            `state: ${running ? 'PLAYING' : 'PAUSED'}  diff: ${boss.difficulty.toUpperCase()}\n` +
            `boss: ${boss.bossDef.name}  pattern: ${boss.pattern.id}\n` +
            `boss hp: ${boss.hp}/${boss.maxHp}  timer: ${boss.framesLeft}\n` +
            `spell bonus: ${preview.score.toLocaleString('en-US')}\n` +
            `e-bullets: ${boss.bullets.items.length}  lasers: ${boss.bullets.lasers.length}  p-shots: ${player.shots.items.length}  p-fx: ${player.shots.effects.length}`;
    }
});