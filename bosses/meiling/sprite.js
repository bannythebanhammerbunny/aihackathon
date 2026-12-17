export default {
    sprites: {
        41: { x: 0,   y: 208, w: 48, h: 48 },
        42: { x: 48,  y: 208, w: 48, h: 48 },
        43: { x: 96,  y: 208, w: 48, h: 48 },
        44: { x: 144, y: 208, w: 48, h: 48 }, // Script 66 expand/fade effect
    },
    anims: {
        64: [{ t: 0, sprite: 41 }],
        65: [
            { t: 0, sprite: 42 },
            { t: 2, sprite: 43 },
            { t: 4, loop: true },
        ],
    },
    moveAnims: {
        idle: 64,
        moveLeft: 65,
        moveRight: 65,
        stopLeft: 64,
        stopRight: 64,
    },
};