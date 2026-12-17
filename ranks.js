// ranks.js — shared end-screen & share-text rank calculator

export const RANKS = {
    G:  { code: 'G',  name: 'God',      slug: 'g' },
    P:  { code: 'P',  name: 'Pacifist', slug: 'p' },
    L:  { code: 'L',  name: 'Lunarian', slug: 'l' },
    O:  { code: 'O',  name: 'Oni',      slug: 'o' },
    Y:  { code: 'Y',  name: 'Youkai',   slug: 'y' },
    H:  { code: 'H',  name: 'Human',    slug: 'h' },
    F:  { code: 'F',  name: 'Fairy',    slug: 'f' },
    Fm: { code: 'F-', name: 'Forfeit',  slug: 'f-minus' },
};

// Max deaths allowed per difficulty for capture tiers (evaluated top-down)
const THRESHOLDS = [
    { rank: RANKS.L, max: { normal: 0, hard: 0, lunatic: 1 } },
    { rank: RANKS.O, max: { normal: 1, hard: 1, lunatic: 2 } },
    { rank: RANKS.Y, max: { easy: 0, normal: 1, hard: 2, lunatic: 5 } }, // swap normal to 2 if intended
    { rank: RANKS.H, max: { easy: 1, normal: 2, hard: 3, lunatic: 10 } },
];

export function getRank(diff, record) {
    if (!record) return RANKS.F;

    const result = String(record.result ?? '').toUpperCase();
    if (result === 'ABANDONED') return RANKS.Fm;

    const d = String(diff ?? '').toLowerCase();
    const deaths = Math.max(0, Number(record.deaths) || 0);

    // If game.js saves countdown timeouts as 'CAPTURED' with timer === 0, also check timer <= 0:
    // const isTimeout = result === 'TIMEOUT' || (Number.isFinite(Number(record.timer)) && Number(record.timer) <= 0);
    const isTimeout = result === 'TIMEOUT';

    if (isTimeout) {
        if (deaths === 0) {
            return d === 'lunatic' ? RANKS.G : RANKS.P;
        }
        return RANKS.F; // timeout with hits
    }

    if (!record.captured) return RANKS.F;

    for (const tier of THRESHOLDS) {
        const limit = tier.max[d];
        if (limit !== undefined && deaths <= limit) {
            return tier.rank;
        }
    }
    return RANKS.F;
}

export function formatRankText(rank) {
    return `${rank.code} (${rank.name})`;
}