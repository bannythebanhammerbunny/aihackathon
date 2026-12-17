import moonlightRay from './moonlight_ray.js';
import nightBird from './night_bird.js';
import demarcation from './demarcation.js';

export default {
    id: 'rumia',
    name: 'Rumia',
    hitHalfW: 24,  // shot hurtbox (48x56 from ECL ins_103)
    hitHalfH: 28,
    bodyHalfW: 16, // player-collision box (matches 32x48 sprite; set to 24/28 for full ins_103 box)
    bodyHalfH: 24,
    sprite: {
        // Exact rects from stg1enm2.txt (all 32x48).
        // 136-138 wrap to x=0/32/64 automatically in boss.js on a 256x256 sheet.
        sprites: {
            128: { x: 0,   y: 0,  w: 32, h: 48 },
            129: { x: 32,  y: 0,  w: 32, h: 48 },
            130: { x: 64,  y: 0,  w: 32, h: 48 },
            131: { x: 96,  y: 0,  w: 32, h: 48 },
            132: { x: 128, y: 0,  w: 32, h: 48 },
            133: { x: 160, y: 0,  w: 32, h: 48 },
            134: { x: 192, y: 0,  w: 32, h: 48 },
            135: { x: 224, y: 0,  w: 32, h: 48 },
            136: { x: 256, y: 48, w: 32, h: 48 },
            137: { x: 288, y: 48, w: 32, h: 48 },
            138: { x: 320, y: 48, w: 32, h: 48 },
        },
        // Scripts 128-136 from stg1enm2.txt (opcode 7 = flipX toggle, opcode 15 = hold last frame)
        anims: {
            128: [{ t: 0, sprite: 132 }],
            129: [
                { t: 0, flip: true },
                { t: 0, sprite: 138 },
                { t: 2, sprite: 137 },
                { t: 4, sprite: 136 },
                { t: 6, sprite: 134 },
                { t: 6, flip: true },
            ],
            130: [
                { t: 0, sprite: 138 },
                { t: 2, sprite: 137 },
                { t: 4, sprite: 136 },
                { t: 6, sprite: 133 },
            ],
            131: [
                { t: 0, flip: true },
                { t: 0, sprite: 136 },
                { t: 2, sprite: 137 },
                { t: 4, sprite: 138 },
                { t: 6, sprite: 132 },
                { t: 6, flip: true },
            ],
            132: [
                { t: 0, sprite: 136 },
                { t: 2, sprite: 137 },
                { t: 4, sprite: 138 },
                { t: 6, sprite: 132 },
            ],
            133: [
                { t: 0, sprite: 132 },
                { t: 4, sprite: 131 },
                { t: 8, sprite: 130 },
                { t: 12, sprite: 129 },
                { t: 16, sprite: 128 },
            ],
            134: [
                { t: 0, sprite: 128 },
                { t: 4, sprite: 129 },
                { t: 8, sprite: 130 },
                { t: 12, sprite: 131 },
                { t: 16, sprite: 132 },
            ],
            135: [{ t: 0, sprite: 128 }],
            136: [{ t: 0, sprite: 135 }],
        },
        // Swap moveLeft/moveRight (and stopLeft/stopRight) if she leans the opposite way.
        moveAnims: {
            idle: 128,
            moveLeft: 129,
            moveRight: 130,
            stopLeft: 131,
            stopRight: 132,
        },
    },
    patterns: [
        moonlightRay,
        nightBird,
        demarcation,
    ],
};