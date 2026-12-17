export default {
    id: 'moonlight_ray',
    label: 'Moonlight Ray (H/L in EoSD)',
    spell: '月符「ムーンライトレイ」',
    timer: 1320,
    hp: [7500, 7500, 7500, 7500], // i just multiplied by 5 cause touhou 7 has hp standards multiplied by 5
    startPos: { x: 192, y: 96 },

    step({ boss, bullets, player, rank, state, sub, switchSub, restartLoop }, t) {
        if (sub === 'intro') {
            if (t === 60) {
                state.autoT = 0;
                switchSub('loop');
            }
            return;
        }

        if (rank >= 2) {
            const interval = rank === 2 ? 40 : 25;
            if (state.autoT % interval === 0) {
                bullets.fireRing(0, 6, boss.x, boss.y, rank === 2 ? 42 : 48, 1, rank === 2 ? 2.5 : 2.8, 0, 0, 0, true, player);
            }
            state.autoT++;
        }

        if (t === 0) {
            state.lasers = [
                bullets.spawnLaser({ x: boss.x, y: boss.y, angle: 0.3926991, color: 6, width: 32, startTime: 30, duration: 120, stopTime: 16, maxLen: 500 }),
                bullets.spawnLaser({ x: boss.x, y: boss.y, angle: 2.7488935, color: 6, width: 32, startTime: 30, duration: 120, stopTime: 16, maxLen: 500 }),
            ];
        }
        if (t >= 30 && t < 150 && state.lasers?.length === 2) {
            state.lasers[0].angle += 0.008267349;
            state.lasers[1].angle -= 0.008267349;
        }
        if (t === 210) boss.moveRandom(2.0, 120);
        if (t === 330) restartLoop();
    },
};