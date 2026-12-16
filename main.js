import { Application } from 'https://cdn.jsdelivr.net/npm/pixi.js@8.6.6/dist/pixi.min.mjs';
import { Input, Player, FIELD_W, FIELD_H } from './engine.js';
import { loadAnm, loadEntry, loadShotSets } from './anm.js';

const DEBUG = true;   // shows sheet size / current sprite in the right-hand panel
const panel = document.querySelector('#panel');
const show = msg => { panel.textContent = msg; };

// Any error, anywhere, ends up in the panel (not just in the console)
window.addEventListener('error', e => show('Error: ' + e.message));
window.addEventListener('unhandledrejection', e => show('Error: ' + (e.reason?.message ?? e.reason)));
show('main.js started...');

const app = new Application();
await app.init({
    canvas: document.querySelector('#field canvas'),
    width: FIELD_W,
    height: FIELD_H,
    background: 0x14284a,
    antialias: true,
});

const anm = await loadAnm('player00/spritesheet.png', 'player00/player00_spec.txt', {
    dh: -2,                 // trim 2px off the bottom of the character frames...
    only: id => id <= 17,   // ...but not of the shots, drones and effects
});

// enemy-bullet/effects sheet: entry 1 of the etama spec is etama2.png (holds the hitbox sprite)
const fx = await loadEntry('etama/etama2.png', 'etama/etama_spec.txt', 1);

// datamined shot tables: ply00a = unfocused, ply00as = focused (see engine.js)
const shotSets = await loadShotSets({ unfocused: 'player00/ply00a.json', focused: 'player00/ply00as.json' });

const input = new Input();
const player = new Player(anm, fx, shotSets);
app.stage.addChild(player.shots.view, player.view);   // shots under the player

app.ticker.add(ticker => {
    // deltaTime is 1.0 at 60fps; clamp so a background tab doesn't cause a huge jump
    player.update(input, Math.min(ticker.deltaTime, 4));
    if (DEBUG) {
        const t = player.sprite.texture;
        show(`sheet ${anm.sheetSize.join('x')}\nsprite ${player.anim.spriteId} (${t.width}x${t.height})\npos ${player.view.x.toFixed(0)}, ${player.view.y.toFixed(0)}`
            + `\nhitbox effects: ${player.hitbox.items.length}  shots: ${player.shots.items.length}`
            + (anm.warnings.length ? `\n${anm.warnings.length} sprite rect(s) outside sheet:\n${anm.warnings[0]}` : ''));
    }
});
