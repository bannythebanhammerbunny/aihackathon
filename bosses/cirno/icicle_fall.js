import { rand } from '../helpers.js';

const SHOOT_OFFSET_Y = -12;

export default {
    id: 'icicle_fall',
    label: 'Icicle Fall [E/N]',
    spell: 'Ice Sign "Icicle Fall"',
    hp: [15000, 15000, 15000, 15000], // 1500 * 15
    timer: 1800, // 30s
    startPos: { x: 192, y: 96 },

    init({ state }) {
        state.wave = 0;
        state.iter = 11;
        state.angleR = -0.19634955;
        state.angleL = -2.9452431;
    },

    step({ boss, bullets, player, rank, state, sub, switchSub }, t) {
        if (sub === 'intro') {
            if (t === 0) boss.moveTo(120, 192, 96);
            if (t === 120) switchSub('loop');
            return;
        }

        if (t % 27 !== 0) return;

        const ox = boss.x;
        const oy = boss.y + SHOOT_OFFSET_Y;
        const jitter = rand(0, 0.049087387);

        let layers = state.wave < 3 ? 3 : state.wave < 6 ? 4 : 5;
        if (rank >= 2) layers += 1;

        // Right wing: decelerates over 60f, then turns +90 deg at speed 1.6
        bullets.fireFan(
            5, 6, ox, oy, 1, layers, 6.5, 0.5, state.angleR + jitter, 0, player,
            { mode: 'decelTurn', delay: 60, aim: false, angle: Math.PI / 2, speed: 1.6 },
            false,
        );

        // Left wing: decelerates over 60f, then turns -90 deg at speed 1.4
        bullets.fireFan(
            5, 6, ox, oy, 1, layers, 6.5, 0.5, state.angleL - jitter, 0, player,
            { mode: 'decelTurn', delay: 60, aim: false, angle: -Math.PI / 2, speed: 1.4 },
            false,
        );

        state.angleR += 0.09817477;
        state.angleL -= 0.09817477;

        // Aimed yellow ringed balls (!NHL), gated by player.y (-10019)
        if (rank >= 1 && player) {
            let skip = false;
            if (player.y < 128) skip = true;
            else if (player.y < 192) skip = state.iter % 1 === 0;
            else if (player.y < 256) skip = state.iter % 2 === 0;
            else skip = state.iter % 3 === 0;

            if (!skip) {
                bullets.fireFan(3, 13, ox, oy, 5, 1, 2.0, 0.5, 0, 0.2617994, player);
            }
        }

        state.iter--;
        if (state.iter <= 0) {
            state.wave++;
            state.iter = 11;
            state.angleR = -0.19634955;
            state.angleL = -2.9452431;
        }
    },
};