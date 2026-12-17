export default {
    sprites: {
        128: { x: 0,   y: 0,  w: 32, h: 64 },
        129: { x: 32,  y: 0,  w: 48, h: 64 },
        130: { x: 80,  y: 0,  w: 48, h: 64 },
        131: { x: 128, y: 0,  w: 48, h: 64 },
        132: { x: 176, y: 0,  w: 48, h: 64 },
        133: { x: 0,   y: 64, w: 48, h: 64 },
    },
    anims: {
        128: [{ t: 0, sprite: 128 }],
        129: [{ t: 0, sprite: 129, flip: true }],
        130: [{ t: 0, sprite: 129 }],
        131: [
            { t: 0,  sprite: 130 },
            { t: 3,  sprite: 131 },
            { t: 6,  sprite: 132 },
            { t: 9,  sprite: 133 },
            { t: 12, loop: true },
        ],
    },
    moveAnims: {
        idle: 128,
        moveLeft: 129,
        moveRight: 130,
        stopLeft: 128,
        stopRight: 128,
    },
};