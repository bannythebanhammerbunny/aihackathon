import { pick, rand } from '../helpers.js';

const FIELD_W = 384;
const FIELD_H = 448;

export default {
    id: 'diamond_blizzard',
    label: 'Diamond Blizzard [N/H/L]',
    spell: 'Snow Sign "Diamond Blizzard"',
    hp: [14000, 14000, 14000, 14000], // 1400 * 15
    timer: 1980, // 33s
    startPos: { x: 192, y: 96 },

    step({ boss, bullets, rank, sub, switchSub, restartLoop }, t) {
        if (sub === 'intro') {
            if (t === 0) {
                boss.playAnim(131);
                boss.moveTo(120, 192, 96);
            }
            if (t === 120) switchSub('loop');
            return;
        }

        if (t === 0) {
            boss.moveRandom(1.2, 120);
        }

        if (t % 10 === 0) {
            const count = pick([6, 10, 14, 24], rank);
            const ox = Math.max(16, Math.min(FIELD_W - 16, boss.x + rand(-128, 128)));
            const oy = Math.max(16, Math.min(FIELD_H - 16, boss.y + rand(-128, 128)));
            bullets.fireRandom(5, 6, ox, oy, count, 2.0, 0.4, Math.PI, -Math.PI, { spawnGrace: 10 });
        }

        if (t === 119) {
            restartLoop();
        }
    },
};