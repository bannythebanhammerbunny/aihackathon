import { pick } from '../helpers.js';

const TAU = Math.PI * 2;

export default {
    id: 'rainbow_wind_chime',
    label: 'Rainbow Wind Chime',
    spell: '虹符「彩虹の風鈴」',
    hp: [19000, 19000, 19000, 19000], // 1900 * 5
    timer: 1800, // 30s
    startPos: { x: 192, y: 64 },

    init({ state }) {
        state.baseAngle = 0.87266463;
        state.iter = 0;
    },

    step({ boss, bullets, player, rank, state, sub, switchSub }, t) {
        if (sub === 'intro') {
            if (t === 0) boss.moveTo(120, 192, 64);
            if (t === 120) switchSub('loop');
            return;
        }

        if (t === 0) {
            boss.moveTo(2000, 192, 160);
        }

        if (t % 7 !== 0) return;

        let a = state.baseAngle;
        const step = 0.1134464;
        const ox = boss.x;
        const oy = boss.y;

        bullets.fireRing(5, 2, ox, oy, 2, 1, 2.6, 0.6, a, 0, false, player);
        a += step;
        bullets.fireRing(5, 14, ox, oy, rank === 0 ? 1 : 3, 1, 2.6, 0.6, a, 0, false, player);
        a += step;
        bullets.fireRing(5, 13, ox, oy, rank === 0 ? 1 : 4, 1, 2.6, 0.6, a, 0, false, player);
        a += step;
        bullets.fireRing(5, 11, ox, oy, 2, 1, 2.6, 0.6, a, 0, false, player);
        a += step;
        bullets.fireRing(
            5, 8, ox, oy,
            pick([1, 4, 6, 8], rank),
            rank >= 2 ? 2 : 1,
            2.6, 0.6, a, 0, false, player,
        );
        a += step;
        bullets.fireRing(5, 6, ox, oy, 3, 1, 2.6, 0.6, a, 0, false, player);
        a += step;
        bullets.fireRing(5, 4, ox, oy, 2, 1, 2.6, 0.6, a, 0, false, player);

        if (rank >= 2) {
            a = Math.PI - a;
            bullets.fireRing(5, 8, ox, oy, 4, 1, 2.6, 0.6, a, 0, false, player);
            a -= step;
            bullets.fireRing(5, 10, ox, oy, 4, 1, 2.6, 0.6, a, 0, false, player);
        }

        if (state.iter % 96 >= 48) {
            state.baseAngle -= 0.1308997;
        } else {
            state.baseAngle += 0.1308997;
        }
        if (state.baseAngle < -Math.PI) state.baseAngle += TAU;
        state.iter++;
    },
};