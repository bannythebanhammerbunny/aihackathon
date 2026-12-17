const vecAccel = (accel, angle) => ({
    mode: 'vecAccel',
    ax: Math.cos(angle) * accel,
    ay: Math.sin(angle) * accel,
});

const ACCEL_DOWN = vecAccel(0.027, Math.PI / 2);
const ACCEL_LEFT = vecAccel(0.024, Math.PI);
const ACCEL_RIGHT = vecAccel(0.024, 0);
const ACCEL_DL = vecAccel(0.024, 2.3561945);
const ACCEL_DR = vecAccel(0.024, 0.7853982);

export default {
    id: 'colorful_rain',
    label: 'Colorful Rain [E/N]',
    spell: '彩符「彩雨」',
    hp: [14000, 14000, 14000, 14000], // 1400 * 5
    timer: 2160, // 36s
    startPos: { x: 192, y: 64 },

    step({ boss, bullets, rank, sub, switchSub, restartLoop }, t) {
        if (sub === 'intro') {
            if (t === 0) boss.moveTo(120, 192, 64);
            if (t === 120) switchSub('loop');
            return;
        }

        if (t < 80 && t % 4 === 0) {
            for (const color of [6, 10, 11, 8]) {
                bullets.fireRandom(5, color, boss.x, boss.y, 1, 1.0, 0.3, Math.PI, -Math.PI, ACCEL_DOWN);
            }
        }

        if (t === 80) {
            boss.moveRandom(3.0, 80);
        }

        const p2Iters = rank >= 2 ? 40 : 20;
        const p2End = 100 + p2Iters * 3;
        if (t >= 100 && t < p2End && (t - 100) % 3 === 0) {
            bullets.fireRandom(5, 2, boss.x, boss.y, 1, 1.0, 0.3, Math.PI, -Math.PI, ACCEL_LEFT);
            bullets.fireRandom(5, 4, boss.x, boss.y, 1, 1.0, 0.3, Math.PI, -Math.PI, ACCEL_RIGHT);
            if (rank >= 1) {
                bullets.fireRandom(5, 13, boss.x, boss.y, 1, 1.0, 0.3, Math.PI, -Math.PI, ACCEL_DL);
                bullets.fireRandom(5, 14, boss.x, boss.y, 1, 1.0, 0.3, Math.PI, -Math.PI, ACCEL_DR);
            }
        }

        if (t === p2End - 1) {
            restartLoop();
        }
    },
};