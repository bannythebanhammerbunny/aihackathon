import { pick, rand } from '../helpers.js';

const TAU = Math.PI * 2;
const wrapAngle = a => {
    while (a > Math.PI) a -= TAU;
    while (a < -Math.PI) a += TAU;
    return a;
};

export default {
    id: 'sweetflower',
    label: 'Gorgeous Sweetflower [E/N]',
    spell: '華符「芳華絢爛」',
    hp: [13000, 13000, 13000, 13000], // 1300 * 5
    timer: 1200, // 20s
    startPos: { x: 192, y: 144 },

    init({ state }) {
        state.angle1 = rand(-Math.PI, Math.PI);
        state.angle2 = rand(-Math.PI, Math.PI);
    },

    step({ boss, bullets, player, rank, state, sub, switchSub }, t) {
        if (sub === 'intro') {
            if (t === 0) boss.moveTo(120, 192, 144);
            if (t === 120) switchSub('loop');
            return;
        }

        if (t % 6 === 0) {
            const count = pick([3, 4, 4, 4], rank);
            bullets.fireRing(5, 13, boss.x, boss.y, count, 1, 2.0, 0.6, state.angle1, 0, false, player);
            bullets.fireRing(5, 13, boss.x, boss.y, count, 1, 2.0, 0.6, state.angle2, 0, false, player);
            state.angle1 = wrapAngle(state.angle1 + 0.1134464);
            state.angle2 = wrapAngle(state.angle2 - 0.1308997);
        }

        const ringPeriod = rank === 0 ? 160 : 80;
        if (t % ringPeriod === 0 && player) {
            const ringCount = rank === 0 ? 32 : 42;
            bullets.fireRing(5, 2, boss.x, boss.y, ringCount, 1, 1.2, 0.6, 0, 0, true, player);
        }
    },
};