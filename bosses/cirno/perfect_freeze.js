import { pick } from '../helpers.js';

const SHOOT_OFFSET_Y = -12;
const BURST_COLORS = [6, 2, 10, 13, 14];

export default {
    id: 'perfect_freeze',
    label: 'Perfect Freeze',
    spell: 'Freeze Sign "Perfect Freeze"',
    hp: [14000, 18000, 18000, 18000], // E: 1400 * 15, N/H/L: (3200 - 1400) * 15
    timer: 2400, // 40s
    startPos: { x: 192, y: 96 },

    init({ state }) {
        state.wave = 0;
    },

    step({ boss, bullets, player, rank, state, sub, switchSub, restartLoop }, t) {
        if (sub === 'intro') {
            if (t === 0) {
                boss.playAnim(131);
                boss.moveTo(120, 192, 96);
            }
            if (t === 120) switchSub('loop');
            return;
        }

        const ox = boss.x;
        const oy = boss.y + SHOOT_OFFSET_Y;

        if (t === 0) {
            boss.moveRandom(2.0, 120);
        }

        if (t >= 5 && t <= 150 && t % 5 === 0) {
            const color = BURST_COLORS[((t / 5) - 1) % BURST_COLORS.length];
            const count = pick([4, 7, 10, 16], rank) + state.wave;
            bullets.fireRandom(1, color, ox, oy, count, 4.0, 1.0, Math.PI, -Math.PI);
        }

        if (t === 210) {
            bullets.freeze();
        }

        if (t === 270) {
            boss.moveRandom(2.0, 120);
        }

        if (t >= 280 && t <= 330 && t % 10 === 0 && player) {
            if (state.wave < 3) {
                bullets.fireFan(3, 6, ox, oy, 3, 3, 4.0, 2.0, 0, 0.3926991, player);
            } else if (state.wave < 6) {
                bullets.fireFan(3, 6, ox, oy, 5, 3, 4.0, 2.0, 0, 0.3926991, player);
            } else {
                bullets.fireFan(3, 6, ox, oy, 5, 3, 5.0, 2.0, 0, 0.19634955, player);
            }
        }

        if (t === 450) {
            bullets.unfreeze(0.5, 2.0);
            state.wave++;
        }

        if (t === 629) {
            restartLoop();
        }
    },
};