const TAU = Math.PI * 2;

const vecAccel = (accel, angle) => ({
    mode: 'vecAccel',
    ax: Math.cos(angle) * accel,
    ay: Math.sin(angle) * accel,
});

export default {
    id: 'colorful_typhoon',
    label: 'Extreme Colorful Typhoon [N/H/L]',
    spell: '彩符「極彩颱風」',
    hp: [20000, 20000, 20000, 20000], // 2000 * 5
    timer: 2160, // 36s
    startPos: { x: 192, y: 128 },

    init({ state }) {
        state.ang1 = Math.PI / 2;
        state.ang2 = -Math.PI / 2;
        state.count = 2;
        state.spellT = 0;
    },

    step({ boss, bullets, rank, state, sub, switchSub, restartLoop }, t) {
        if (sub === 'intro') {
            if (t === 0) boss.moveTo(120, 192, 128);
            if (t === 120) switchSub('loop');
            return;
        }

        state.spellT++;
        const ox = boss.x;
        const oy = boss.y;

        if (t === 0) {
            bullets.fireRandom(5, 6, ox, oy, state.count, 1.0, 0.3, Math.PI, -Math.PI, vecAccel(0.016, state.ang1));
        } else if (t === 1) {
            bullets.fireRandom(5, 10, ox, oy, 1, 1.0, 0.3, Math.PI, -Math.PI, vecAccel(0.018, state.ang1 + Math.PI / 2));
            if (rank >= 2) {
                bullets.fireRandom(5, 11, ox, oy, 1, 1.0, 0.3, Math.PI, -Math.PI, vecAccel(0.016, state.ang1 + Math.PI));
            }
        } else if (t === 2) {
            bullets.fireRandom(5, 8, ox, oy, 1, 1.0, 0.3, Math.PI, -Math.PI, vecAccel(0.018, state.ang1 - Math.PI / 2));
        } else if (t === 3) {
            bullets.fireRandom(5, 2, ox, oy, state.count, 1.0, 0.3, Math.PI, -Math.PI, vecAccel(0.016, state.ang2));
            const secondAng = rank >= 3 ? state.ang2 : state.ang2 + Math.PI / 2;
            bullets.fireRandom(5, 2, ox, oy, 1, 1.0, 0.3, Math.PI, -Math.PI, vecAccel(0.018, secondAng));
        } else if (t === 4) {
            bullets.fireRandom(5, 2, ox, oy, 1, 1.0, 0.3, Math.PI, -Math.PI, vecAccel(0.018, state.ang2 + Math.PI));
        } else if (t === 5) {
            if (rank >= 3) {
                bullets.fireRandom(5, 2, ox, oy, 3, 1.0, 0.3, Math.PI, -Math.PI, vecAccel(0.016, state.ang2));
            } else {
                bullets.fireRandom(5, 2, ox, oy, 1, 1.0, 0.3, Math.PI, -Math.PI, vecAccel(0.016, state.ang2 - Math.PI / 2));
            }

            state.ang1 += 0.10471976;
            if (state.ang1 >= Math.PI) state.ang1 -= TAU;
            state.ang2 -= 0.10471976;
            if (state.ang2 < -Math.PI) state.ang2 += TAU;

            state.count = state.spellT >= 1200 ? 3 : 2;
            restartLoop();
        }
    },
};