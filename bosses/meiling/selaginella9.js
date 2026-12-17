import { pick } from '../helpers.js';

export default {
    id: 'selaginella9',
    label: 'Selaginella 9 [H/L]',
    spell: '華符「セラギネラ９」',
    hp: [13000, 13000, 13000, 13000], // 1300 * 5
    timer: 1200, // 20s
    startPos: { x: 192, y: 144 },

    init({ state }) {
        state.angle1 = 0;
        state.angle2 = 0;
    },

    step({ boss, bullets, player, rank, state, sub, switchSub }, t) {
        if (sub === 'intro') {
            if (t === 0) boss.moveTo(120, 192, 144);
            if (t === 120) switchSub('loop');
            return;
        }

        if (t % 6 === 0) {
            const count = pick([5, 5, 5, 6], rank);
            bullets.fireRing(
                5, 13, boss.x, boss.y, count, 1, 4.0, 0.6, state.angle1, 0, false, player,
                { mode: 'decelTurn', delay: 60, turns: 2, aim: false, angle: -2.6179938, speed: 1.6 },
            );
            bullets.fireRing(
                5, 13, boss.x, boss.y, count, 1, 4.0, 0.6, state.angle2, 0, false, player,
                { mode: 'decelTurn', delay: 60, turns: 2, aim: false, angle: -3.6651914, speed: 1.6 },
            );
            state.angle1 += 0.14835298;
            state.angle2 -= 0.16580628;
        }

        if (t % 120 === 0 && player) {
            const ringCount = rank >= 3 ? 52 : 48;
            const ringSpeed = rank >= 3 ? 1.6 : 1.3;
            bullets.fireRing(5, 2, boss.x, boss.y, ringCount, 1, ringSpeed, 0.6, 0, 0, true, player);
        }
    },
};