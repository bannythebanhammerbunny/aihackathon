export const DIFFICULTIES = ['easy', 'normal', 'hard', 'lunatic'];
export const BOUNDS = { xMin: 32, yMin: 48, xMax: 352, yMax: 144 };

export const pick = (arr, r) => arr[r];
export const rand = (min, max) => min + Math.random() * (max - min);
export const pickOther = options => options[Math.floor(Math.random() * options.length)];