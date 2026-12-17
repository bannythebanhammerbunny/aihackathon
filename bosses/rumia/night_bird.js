import { pick } from '../helpers.js';

export default {
    id: 'night_bird',
    label: 'Night Bird',
    spell: '夜符「ナイトバード」',
    timer: 1500,
    hp: [13500, 13500, 13500, 13500],
    startPos: { x: 192, y: 96 },

    step({ boss, bullets, player, rank, sub, switchSub, restartLoop }, t) {
        if (sub === 'intro') {
            if (t === 60) switchSub('loop');
            return;
        }

        if (t < 256 && t % 2 === 0) {
            const wave = Math.floor(t / 32) % 4;
            const i = Math.floor((t % 32) / 2);
            const defs = [
                { color: 5, start: -0.57119864, d: rank === 0 ? 0.19634955 : 0.14279966 },
                { color: 7, start:  0.57119864, d: rank === 0 ? -0.19634955 : -0.14279966 },
                { color: 6, start: -0.7853982,  d: pick([0.2617994, 0.19634955, 0.19634955, 0.15707964], rank) },
                { color: 8, start:  0.7853982,  d: pick([-0.2617994, -0.19634955, -0.19634955, -0.15707964], rank) },
            ];
            const w = defs[wave];
            bullets.fireFan(1, w.color, boss.x, boss.y, 1, pick([1, 1, 2, 3], rank), 1.0 + i * 0.2, pick([0, 0, 0.8, 0.8], rank), w.start + i * w.d, 0.06544985, player);
        }

        if (t === 356) boss.moveRandom(2.0, 120);
        if (t === 476) restartLoop();
    },
};