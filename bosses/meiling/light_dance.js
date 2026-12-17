import { rand } from '../helpers.js';

const TAU = Math.PI * 2;
const wrapAngle = a => {
    while (a > Math.PI) a -= TAU;
    while (a < -Math.PI) a += TAU;
    return a;
};

const vecAccel = (accel, angle) => ({
    mode: 'vecAccel',
    ax: Math.cos(angle) * accel,
    ay: Math.sin(angle) * accel,
});

const ACCEL_DOWN = vecAccel(0.025, Math.PI / 2);
const ACCEL_LEFT = vecAccel(0.024, Math.PI);
const ACCEL_RIGHT = vecAccel(0.024, 0);
const ACCEL_DL = vecAccel(0.024, 2.3561945);
const ACCEL_DR = vecAccel(0.024, 0.7853982);

export default {
    id: 'light_dance',
    label: 'Colorful Light Chaotic Dance [H/L]',
    spell: '彩符「彩光乱舞」',
    hp: [14000, 14000, 14000, 14000], // 1400 * 5
    timer: 2160, // 36s
    startPos: { x: 192, y: 64 },

    init({ state }) {
        state.angle = 0;
    },

    step({ boss, bullets, player, rank, state, sub, switchSub, restartLoop }, t) {
        if (sub === 'intro') {
            if (t === 0) boss.moveTo(120, 192, 64);
            if (t === 120) switchSub('loop');
            return;
        }

        if (t === 0) {
            state.angle = rand(-Math.PI, Math.PI);
        }

        if (t < 40) {
            let a = state.angle;
            for (const color of [6, 10, 11, 8]) {
                bullets.fireFan(5, color, boss.x, boss.y, 1, 1, 1.5, 0.3, a, 0.5235988, player, ACCEL_DOWN, false);
                a += Math.PI / 2;
            }
            state.angle = wrapAngle(state.angle + 0.17453292);
        }

        if (t === 40) {
            boss.moveRandom(3.0, 80);
        }

        const p2Iters = rank >= 3 ? 30 : 20;
        const p2End = 60 + p2Iters * 2;
        if (t >= 60 && t < p2End && (t - 60) % 2 === 0) {
            let a = state.angle;
            const spread = 0.09817477;
            const redExtra = rank >= 3 ? 2 : 1;

            bullets.fireRandom(5, 2, boss.x, boss.y, 1, 1.2, 0.3, a, spread, ACCEL_LEFT);
            a += Math.PI / 2;
            bullets.fireRandom(5, 4, boss.x, boss.y, 1, 1.2, 0.3, a, spread, ACCEL_RIGHT);
            a += Math.PI / 2;
            bullets.fireRandom(5, 13, boss.x, boss.y, redExtra, 1.2, 0.3, a, spread, ACCEL_DL);
            a += Math.PI / 2;
            bullets.fireRandom(5, 14, boss.x, boss.y, redExtra, 1.2, 0.3, a, spread, ACCEL_DR);

            state.angle = wrapAngle(state.angle - 0.5235988);
        }

        if (t === p2End - 1) {
            restartLoop();
        }
    },
};