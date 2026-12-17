const RAINBOW_COLORS = [2, 14, 13, 11, 8, 6, 4];

export default {
    id: 'dream_vine',
    label: 'Imaginary Flower Vine [H/L]',
    spell: '幻符「華想夢葛」',
    hp: [14000, 14000, 14000, 14000], // 1400 * 5
    timer: 2400, // 40s
    startPos: { x: 192, y: 64 },

    init({ state }) {
        state.angle = 0;
        state.wave = 0;
    },

    step({ boss, bullets, player, rank, state, sub, switchSub, restartLoop }, t) {
        if (sub === 'intro') {
            if (t === 0) boss.moveTo(120, 192, 64);
            if (t === 120) switchSub('loop');
            return;
        }

        if (t === 0 && state.wave === 0) {
            boss.moveTo(2000, 192, 160);
        }

        // Approximate body for TH06 hardcoded ins_122(2) using Sub30's -10004=160 and -10008=112
        if (t < 160 && t % 12 === 0) {
            const count = rank >= 3 ? 6 : 5;
            const color = RAINBOW_COLORS[(t / 12) % RAINBOW_COLORS.length];
            const radius = 112 * (0.35 + 0.65 * (t / 160));
            for (let i = 0; i < count; i++) {
                const a = state.angle + (i * Math.PI * 2) / count;
                const sx = boss.x + Math.cos(a) * radius;
                const sy = boss.y + Math.sin(a) * radius;
                bullets.spawn(5, color, sx, sy, a + 0.9, rank >= 3 ? 1.5 : 1.3, { spawnGrace: 8 });
            }
            state.angle += 0.35;
        }

        if (t === 0 && player) {
            const fanCount = rank >= 3 ? 4 : 2;
            const fanSpeed = rank >= 3 ? 1.2 : 1.0;
            bullets.fireFan(3, 6, boss.x, boss.y, fanCount, 1, fanSpeed, 1.0, 0, 2.2439947, player);
        }

        if (t === 80) {
            boss.moveRandom(3.0, 80);
        }

        if (t === 179) {
            state.wave++;
            restartLoop();
        }
    },
};