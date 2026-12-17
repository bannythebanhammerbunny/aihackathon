import sprite from './sprite.js';
import sweetflower from './sweetflower.js';
import selaginella9 from './selaginella9.js';
import rainbowWindChime from './rainbow_wind_chime.js';
import dreamVine from './dream_vine.js';
import colorfulRain from './colorful_rain.js';
import lightDance from './light_dance.js';
import colorfulTyphoon from './colorful_typhoon.js';

const sweetOrSelaginella = {
    id: 'sweetflower_selaginella',
    label: 'Sweetflower / Selaginella 9',
    variants: [sweetflower, sweetflower, selaginella9, selaginella9],
};

const rainOrDance = {
    id: 'rain_dance',
    label: 'Colorful Rain / Light Dance',
    variants: [colorfulRain, colorfulRain, lightDance, lightDance],
};

export default {
    id: 'meiling',
    name: 'Meiling',
    hitHalfW: 28,
    hitHalfH: 28,
    sprite,
    patterns: [
        sweetOrSelaginella,
        rainbowWindChime,
        dreamVine,
        rainOrDance,
        colorfulTyphoon,
    ],
};