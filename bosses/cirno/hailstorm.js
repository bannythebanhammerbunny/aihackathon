import { pick, rand } from '../helpers.js';

const SHOOT_OFFSET_Y = -12;
const TAU = Math.PI * 2;

export default {
    id: 'hailstorm',
    label: 'Hailstorm [H/L]',
    spell: 'Hail Sign "Hailstorm"',
    hp: [15000, 15000, 15000, 15000], // 1500 * 15
    timer: 2100, // 35s
    startPos: { x: 192, y: 96 },

    init({ state }) {
        state.wave = 0;
        state.turnAngle = 0;
        state.turnSpeed = 1.4;
    },

    step({ boss, bullets, player, rank, state, sub, switchSub, restartLoop }, t) {
        if (sub === 'intro') {
            if (t === 0) boss.moveTo(120, 192, 96);
            if (t === 120) switchSub('loop');
            return;
        }

        if (t <= 140 && t % 20 === 0) {
            const ox = boss.x;
            const oy = boss.y + SHOOT_OFFSET_Y;

            state.turnAngle += state.wave % 2 === 0 ? -0.3926991 : 0.3926991;
            const ringAngle = rand(0, TAU) - Math.PI;
            const count = state.wave + pick([6, 8, 8, 13], rank);

            bullets.fireRing(
                5, 6, ox, oy, count, 3, 5.0, 1.5, ringAngle, 0, false, player,
                { mode: 'decelTurn', delay: 60, aim: false, angle: state.turnAngle, speed: state.turnSpeed },
            );
        }

        if (t === 160) {
            boss.moveRandom(1.0, 120);
            state.turnSpeed += 0.15;
        }

        if (t === 279) {
            state.wave++;
            restartLoop();
        }
    },
};