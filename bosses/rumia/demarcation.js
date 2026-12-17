import { pick } from '../helpers.js';

export default {
    id: 'demarcation',
    label: 'Demarcation',
    spell: '闇符「ディマーケイション」',
    timer: 1500,
    hp: [12000, 12000, 12000, 12000],
    startPos: { x: 192, y: 96 },

    step({ boss, bullets, player, rank, sub, switchSub, restartLoop }, t) {
        if (sub === 'intro') {
            if (t === 60) switchSub('loop');
            return;
        }

        if (t === 0) boss.playAnim(136);

        const offset = pick([0.2617994, 0.19634955, 0.15707964, 0.11219974], rank);
        const layers = pick([1, 1, 1, 2], rank);

        const firePair = (color, cnt, turn1, turn2) => {
            bullets.fireRing(2, color, boss.x, boss.y, cnt, layers, 3.0, 1.0, 0, 0, true, player, {
                mode: 'addAngle',
                delay: 40,
                angle: turn1,
                speed: 1.5,
            });
            bullets.fireRing(2, color, boss.x, boss.y, cnt, layers, 3.0, 1.0, offset, 0, true, player, {
                mode: 'addAngle',
                delay: 40,
                angle: turn2,
                speed: 1.5,
            });
        };

        if (t === 0)   firePair(6,  pick([12, 16, 28, 28], rank),  Math.PI / 2, -Math.PI / 2);
        if (t === 60)  firePair(10, pick([12, 16, 20, 28], rank), -Math.PI / 2,  Math.PI / 2);
        if (t === 120) firePair(2,  pick([12, 16, 28, 28], rank),  Math.PI / 2, -Math.PI / 2);

        if (t >= 180 && t < 276 && (t - 180) % 2 === 0) {
            const local = t - 180;
            const w = Math.floor(local / 24) % 2;
            const i = Math.floor((local % 24) / 2);
            const ang = w === 0 ? -0.57119864 + i * 0.14279966 : 0.57119864 - i * 0.14279966;
            const redirectSpd = rank <= 1 ? 3.0 : 4.0;
            bullets.fireFan(1, 6, boss.x, boss.y, 1, 1, 1.0 + i * 0.2, 0, ang, 0.09817477, player, {
                mode: 'aimPlayer',
                delay: 40,
                angle: 0,
                speed: redirectSpd,
            });
        }

        if (t === 276) boss.moveRandom(2.0, 60);
        if (t === 336) restartLoop();
    },
};