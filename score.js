// score.js — browser ES module port of score invalidinput.js
const MAX_SPELL_SECONDS = 145;
const MAX_FRAMES_OR_DEATHS = MAX_SPELL_SECONDS * 60;

const DIFFICULTY_VALUES = {
    easy: 0.5,
    medium: 1,
    normal: 1,
    hard: 2,
    lunatic: 3,
};

const DIFFICULTY_ID_VALUES = {
    1: 0.5,
    2: 1,
    3: 2,
    4: 3,
};

function assertInteger(value, name, minimum, maximum) {
    if (
        !Number.isInteger(value) ||
        value < minimum ||
        (maximum !== undefined && value > maximum)
    ) {
        throw new Error(`Invalid ${name}: ${value}`);
    }
}

function resolveDifficulty(difficulty) {
    if (Object.prototype.hasOwnProperty.call(DIFFICULTY_ID_VALUES, difficulty)) {
        return DIFFICULTY_ID_VALUES[difficulty];
    }

    const key = String(difficulty ?? '').trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(DIFFICULTY_ID_VALUES, key)) {
        return DIFFICULTY_ID_VALUES[key];
    }

    const name = key === 'luantic' ? 'lunatic' : key;
    if (Object.prototype.hasOwnProperty.call(DIFFICULTY_VALUES, name)) {
        return DIFFICULTY_VALUES[name];
    }

    throw new Error(`Invalid difficulty: ${difficulty}`);
}

/**
 * Calculates spell card score using the exact formula and validation rules
 * from score invalidinput.js.
 *
 * @param {object} params
 * @param {boolean} params.timeout - True for timeout/survival spell cards
 * @param {number} params.deaths - Non-negative integer death count
 * @param {number} params.frames - Elapsed frames (1..60*timer)
 * @param {number} params.timer - Spell card timer in whole seconds (1..145)
 * @param {string|number} params.difficulty - easy/normal/medium/hard/lunatic or ID 1..4
 */
export function calculateScore({ timeout, deaths, frames, timer, difficulty }) {
    if (typeof timeout !== 'boolean') {
        throw new Error(`Invalid timeout flag: ${timeout}`);
    }

    assertInteger(deaths, 'deaths', 0, MAX_FRAMES_OR_DEATHS);
    assertInteger(frames, 'frames', 1, MAX_FRAMES_OR_DEATHS);
    assertInteger(timer, 'timer', 1, MAX_SPELL_SECONDS);

    if (frames > 60 * timer || deaths > 60 * timer || deaths > frames) {
        throw new Error(
            `Invalid score input combination (frames=${frames}, deaths=${deaths}, timer=${timer})`,
        );
    }

    const diffMult = resolveDifficulty(difficulty);
    let timeBonus = 0;

    if (!timeout && frames / 60 !== timer) {
        timeBonus = Math.floor(
            -1_000_000 * ((Math.floor(frames) / 60) / Math.floor(timer)) + 1_000_000,
        );
    }

    const baseScore = timeout ? 1_000_000 : 250_000 + timeBonus;
    const deathPenalty = 0.85 ** deaths;
    const score = Math.floor(baseScore * deathPenalty * diffMult);

    return {
        score,
        baseScore,
        timeBonus,
        deathPenalty,
        difficulty: diffMult,
        timeout,
    };
}