import rumia from './rumia/index.js';
// import cirno from './cirno/index.js';

export const BOSSES = [
    rumia,
];

export const getBoss = id => BOSSES.find(b => b.id === id) ?? BOSSES[0];