import rumia from './rumia/index.js';
import cirno from './cirno/index.js';
import meiling from './meiling/index.js';

export const BOSSES = [
    rumia,
    cirno,
    meiling,
];

export const getBoss = id => BOSSES.find(b => b.id === id) ?? BOSSES[0];