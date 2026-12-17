import sprite from './sprite.js';
import icicleFall from './icicle_fall.js';
import hailstorm from './hailstorm.js';
import perfectFreeze from './perfect_freeze.js';
import diamondBlizzard from './diamond_blizzard.js';

const icicleOrHail = {
    id: 'icicle_hail',
    label: 'Icicle Fall / Hailstorm',
    variants: [icicleFall, icicleFall, hailstorm, hailstorm],
};

export default {
    id: 'cirno',
    name: 'Cirno',
    hitHalfW: 24,
    hitHalfH: 28,
    sprite,
    patterns: [
        icicleOrHail,
        perfectFreeze,
        diamondBlizzard,
    ],
};