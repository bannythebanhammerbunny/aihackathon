// game.js — Daily challenge runtime (modeled on main.js, with 1 attempt/diff/day,
// 0.5s i-frame deaths + pichuun SFX + death penalty scoring, music, and stats).

import { Application, Texture } from 'https://cdn.jsdelivr.net/npm/pixi.js@8.6.6/dist/pixi.min.mjs';
import { Input, Player, FIELD_W, FIELD_H } from './engine.js';
import { loadAnm, loadEntry, loadShotSets } from './anm.js';
import { Boss } from './boss.js';
import { calculateScore } from './score.js';
import { getEffectiveVolume, getDailyApiUrl, getDateOverride } from './header.js';
import { preloadMusic, playMusic, stopMusic } from './music.js';
import { getRank, formatRankText } from './ranks.js';
const resolveAsset = p => (typeof p === 'string' ? new URL(p, import.meta.url).href : p);

/* ---------- constants ---------- */
const STATS_KEY = 'tda_stats';
const AUDIO_STORAGE_KEY = 'tda_audio';

const DIFFICULTIES = ['easy', 'normal', 'hard', 'lunatic'];
const DIFF_LABELS = {
    easy: 'Easy',
    normal: 'Normal',
    hard: 'Hard',
    lunatic: 'Lunatic',
};

const BOSS_NAMES = {
    rumia: 'Rumia',
    cirno: 'Cirno',
    meiling: 'Meiling',
};

const SPELL_LABELS = {
    moonlight_ray: 'Moonlight Ray',
    night_bird: 'Night Bird',
    demarcation: 'Demarcation',
    icicle_hail: 'Icicle Fall / Hailstorm',
    sweetflower_selaginella: 'Sweetflower / Selaginella 9',
    rain_dance: 'Colorful Rain / Light Dance',
};

const DEATH_IFRAMES = 30;       // 0.5s at 60fps
const DEATH_FLASH_FRAMES = 14;  // brief red screen flash on hit

// Checks .mp3 -> .wav -> .ogg automatically; trim to the exact file once known to avoid extra 404s.
const PICHUUN_CANDIDATES = [
    'sound/pichuun.mp3',
    'sound/pichuun.wav',
    'sound/pichuun.ogg',
];

/* ---------- DOM refs ---------- */
const els = {
    dayBadge: document.getElementById('tda-day-badge'),
    countdown: document.getElementById('tda-countdown'),
    score: document.getElementById('tda-score'),
    graze: document.getElementById('tda-graze'),
    time: document.getElementById('tda-time'),
    deaths: document.getElementById('tda-deaths'),
    mult: document.getElementById('tda-mult'),
    bonus: document.getElementById('tda-bonus'),
    diffTabs: document.getElementById('tda-diff-tabs'),
    bossName: document.getElementById('tda-boss-name'),
    spellName: document.getElementById('tda-spell-name'),
    fallbackTag: document.getElementById('tda-fallback-tag'),
    playBtn: document.getElementById('tda-play-btn'),
    shareBtn: document.getElementById('tda-share-btn'),
    bottomRow: document.getElementById('tda-bottom-row'),
    panelMsg: document.getElementById('tda-panel-msg'),
    spellHud: document.getElementById('tda-spell-hud'),
    hudSpell: document.getElementById('tda-hud-spell'),
    hpText: document.getElementById('tda-hp-text'),
    hpFill: document.getElementById('tda-hp-fill'),
    flash: document.getElementById('tda-flash'),
    overlay: document.getElementById('tda-overlay'),
    ovBadge: document.getElementById('tda-ov-badge'),
    ovTitle: document.getElementById('tda-ov-title'),
    ovSub: document.getElementById('tda-ov-sub'),
    ovDetails: document.getElementById('tda-ov-details'),
    ovActions: document.getElementById('tda-ov-actions'),
    ovNote: document.getElementById('tda-ov-note'),
};

/* ---------- helpers ---------- */
function normalizeDiff(value) {
    const k = String(value ?? '').trim().toLowerCase();
    if (k === 'medium') return 'normal';
    return DIFFICULTIES.includes(k) ? k : 'normal';
}

function titleCaseId(id) {
    return String(id || '')
        .split('_')
        .filter(Boolean)
        .map(w => w[0].toUpperCase() + w.slice(1))
        .join(' ');
}

function formatBoss(bossId) {
    return BOSS_NAMES[bossId] ?? titleCaseId(bossId);
}

function formatSpell(patternId) {
    return SPELL_LABELS[patternId] ?? titleCaseId(patternId);
}

function yesterdayUTC(dateStr) {
    const d = new Date(`${dateStr}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
}

function resolveSpellForDifficulty(daily, diff) {
    if (daily.primary.difficulties.includes(diff)) {
        return { spell: daily.primary, isFallback: false };
    }
    if (daily.secondary && daily.secondary.difficulties.includes(diff)) {
        return { spell: daily.secondary, isFallback: true };
    }
    return { spell: daily.secondary ?? daily.primary, isFallback: Boolean(daily.secondary) };
}

let msgTimer = null;
function setPanelMsg(text, kind = '') {
    if (msgTimer) {
        clearTimeout(msgTimer);
        msgTimer = null;
    }
    els.panelMsg.textContent = text;
    els.panelMsg.className = 'tda-panel-msg';
    if (kind === 'ok') els.panelMsg.classList.add('tda-panel-msg--ok');
    if (kind === 'err') els.panelMsg.classList.add('tda-panel-msg--err');
    if (text) {
        msgTimer = setTimeout(() => {
            els.panelMsg.textContent = '';
            els.panelMsg.className = 'tda-panel-msg';
        }, 3000);
    }
}

/* ---------- pichuun SFX (synced with header.js volume/mute) ---------- */
function createSfxPlayer(candidates) {
    let masterVol = Math.min(1, Math.max(0, Number(getEffectiveVolume()) || 0));
    let idx = 0;
    let resolvedUrl = null;
    let baseAudio = null;
    let warned = false;

    const syncVolume = () => {
        masterVol = Math.min(1, Math.max(0, Number(getEffectiveVolume()) || 0));
    };
    window.addEventListener('tda:volumechange', e => {
        masterVol = Math.min(1, Math.max(0, Number(e.detail?.effectiveVolume ?? getEffectiveVolume()) || 0));
    });
    window.addEventListener('storage', e => {
        if (e.key === AUDIO_STORAGE_KEY) syncVolume();
    });

    function probeNext() {
        if (idx >= candidates.length) {
            if (!warned) {
                warned = true;
                console.warn(`[sfx] Could not load pichuun SFX (tried: ${candidates.join(', ')})`);
            }
            return;
        }
        const rel = candidates[idx++];
        const url = resolveAsset(rel);
        const audio = new Audio();
        audio.preload = 'auto';

        const onReady = () => {
            audio.removeEventListener('error', onError);
            resolvedUrl = url;
            baseAudio = audio;
        };
        const onError = () => {
            audio.removeEventListener('loadeddata', onReady);
            probeNext();
        };

        audio.addEventListener('loadeddata', onReady, { once: true });
        audio.addEventListener('error', onError, { once: true });
        audio.src = url;
    }

    probeNext();

    return {
        play() {
            if (masterVol <= 0) return;
            const url = resolvedUrl ?? (baseAudio?.src || null);
            if (!url) return;
            const node = baseAudio ? baseAudio.cloneNode() : new Audio(url);
            node.volume = masterVol;
            node.muted = masterVol <= 0;
            node.play().catch(() => {
                // Ignore autoplay/decode errors so gameplay never stalls.
            });
        },
    };
}

const pichuun = createSfxPlayer(PICHUUN_CANDIDATES);

/* ---------- stats & per-difficulty attempt locking ---------- */
function readStats() {
    try {
        const raw = localStorage.getItem(STATS_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            return {
                streak: Number(parsed.streak) || 0,
                bestStreak: Number(parsed.bestStreak) || 0,
                totalCaptures: Number(parsed.totalCaptures) || 0,
                lastCaptureDate: typeof parsed.lastCaptureDate === 'string' ? parsed.lastCaptureDate : null,
                history: parsed.history && typeof parsed.history === 'object' ? parsed.history : {},
            };
        }
    } catch {
        // Ignore storage errors
    }
    return { streak: 0, bestStreak: 0, totalCaptures: 0, lastCaptureDate: null, history: {} };
}

function writeStats(stats) {
    try {
        localStorage.setItem(STATS_KEY, JSON.stringify(stats));
    } catch {
        // Ignore storage errors
    }
}

function getActiveStreak(stats, dateStr) {
    if (stats.lastCaptureDate === dateStr || stats.lastCaptureDate === yesterdayUTC(dateStr)) {
        return stats.streak;
    }
    return 0;
}

function ensureDayEntry(stats, dateStr) {
    const existing = stats.history[dateStr];
    if (!existing || typeof existing !== 'object') {
        stats.history[dateStr] = {
            captured: false,
            difficulty: null,
            attempts: 0,
            bestScore: null,
            usedFallback: false,
            bossId: null,
            patternId: null,
            difficulties: {},
        };
    } else if (!existing.difficulties || typeof existing.difficulties !== 'object') {
        existing.difficulties = {};
    }
    return stats.history[dateStr];
}

// Keeps top-level history[date] fields synced with index.html's expectations.
function syncDayAggregate(entry) {
    const entries = Object.entries(entry.difficulties);
    entry.attempts = entries.length;

    const done = entries.filter(([, rec]) => rec && rec.status === 'done');
    if (done.length === 0) return;

    entry.captured = done.some(([, rec]) => Boolean(rec.captured));

    let bestDiff = null;
    let bestRec = null;
    for (const [diff, rec] of done) {
        const sc = Number.isFinite(rec.score) ? rec.score : 0;
        const bestSc = bestRec && Number.isFinite(bestRec.score) ? bestRec.score : -1;
        if (!bestRec || sc > bestSc || (sc === bestSc && rec.captured && !bestRec.captured)) {
            bestDiff = diff;
            bestRec = rec;
        }
    }

    if (bestRec) {
        entry.bestScore = Number.isFinite(bestRec.score) ? bestRec.score : 0;
        entry.difficulty = bestDiff;
        entry.usedFallback = Boolean(bestRec.usedFallback);
        entry.bossId = bestRec.bossId;
        entry.patternId = bestRec.patternId;
    }
}

function getDiffRecord(dateStr, diff) {
    const stats = readStats();
    const rec = stats.history[dateStr]?.difficulties?.[diff];
    return rec && typeof rec === 'object' ? rec : null;
}

function finalizeAbandonedOnDate(dateStr) {
    const stats = readStats();
    const entry = stats.history[dateStr];
    if (!entry?.difficulties) return false;
    let changed = false;

    for (const [diff, rec] of Object.entries(entry.difficulties)) {
        if (rec && rec.status === 'in_progress') {
            entry.difficulties[diff] = {
                ...rec,
                status: 'done',
                captured: false,
                result: 'ABANDONED',
                score: 0,
                finishedAt: new Date().toISOString(),
            };
            changed = true;
        }
    }

    if (changed) {
        syncDayAggregate(entry);
        writeStats(stats);
    }
    return changed;
}

function beginAttempt(dateStr, diff, spell, isFallback, timerSecs) {
    const stats = readStats();
    const entry = ensureDayEntry(stats, dateStr);
    if (entry.difficulties[diff]) return false;

    entry.difficulties[diff] = {
        status: 'in_progress',
        captured: false,
        result: null,
        score: 0,
        deaths: 0,
        graze: 0,
        frames: 0,
        timer: timerSecs,
        usedFallback: Boolean(isFallback),
        bossId: spell.bossId,
        patternId: spell.patternId,
        startedAt: new Date().toISOString(),
        finishedAt: null,
    };

    syncDayAggregate(entry);
    writeStats(stats);
    return true;
}

function finalizeAttempt(dateStr, diff, outcome) {
    const stats = readStats();
    const entry = ensureDayEntry(stats, dateStr);
    const prev = entry.difficulties[diff] ?? {};
    const alreadyDone = prev.status === 'done';

    entry.difficulties[diff] = {
        ...prev,
        status: 'done',
        captured: Boolean(outcome.captured),
        result: outcome.result,
        score: Number.isFinite(outcome.score) ? outcome.score : 0,
        deaths: outcome.deaths ?? 0,
        graze: outcome.graze ?? 0,
        frames: outcome.frames ?? 0,
        timer: outcome.timer ?? prev.timer ?? 0,
        usedFallback: Boolean(outcome.usedFallback),
        bossId: outcome.bossId ?? prev.bossId,
        patternId: outcome.patternId ?? prev.patternId,
        finishedAt: new Date().toISOString(),
    };

    syncDayAggregate(entry);

    if (!alreadyDone && outcome.captured) {
        stats.totalCaptures += 1;
        if (stats.lastCaptureDate !== dateStr) {
            stats.streak = stats.lastCaptureDate === yesterdayUTC(dateStr) ? stats.streak + 1 : 1;
            stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
            stats.lastCaptureDate = dateStr;
        }
    }

    writeStats(stats);
    return stats;
}

/* ---------- texture loading (from main.js) ---------- */
function loadImage(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`Failed to load ${src}`));
        img.src = resolveAsset(src);
    });
}

async function loadMaskedTexture(colorSrc, alphaSrc) {
    const [rgbImg, aImg] = await Promise.all([loadImage(colorSrc), loadImage(alphaSrc)]);
    const { width: w, height: h } = rgbImg;

    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(rgbImg, 0, 0);
    const rgb = ctx.getImageData(0, 0, w, h);

    const ac = document.createElement('canvas');
    ac.width = w;
    ac.height = h;
    const actx = ac.getContext('2d', { willReadFrequently: true });
    actx.drawImage(aImg, 0, 0, w, h);
    const alpha = actx.getImageData(0, 0, w, h);

    for (let i = 0; i < rgb.data.length; i += 4) {
        rgb.data[i + 3] = alpha.data[i]; // white = opaque, black = transparent
    }
    ctx.putImageData(rgb, 0, 0);

    const tex = Texture.from(c);
    tex.source.scaleMode = 'nearest';
    return tex;
}

/* ---------- game state ---------- */
let daily = null;
let selectedDiff = normalizeDiff(new URLSearchParams(location.search).get('diff'));
let countdownTimer = null;
let pendingRollover = false;

let running = false;
let activeRun = null; // { date, diff, spell, isFallback }
let score = 0;
let graze = 0;
let deaths = 0;
let iframeFrames = 0;
let deathFlashFrames = 0;

/* ---------- bootstrap Pixi & engine ---------- */
const app = new Application();
await app.init({
    canvas: document.querySelector('#field canvas'),
    width: FIELD_W,
    height: FIELD_H,
    background: 0x14284a,
    antialias: true,
});

const anm = await loadAnm('player00/spritesheet.png', 'player00/player00_spec.txt', {
    dh: -2,
    only: id => id <= 17,
});
const fx = await loadEntry('etama/etama2.png', 'etama/etama_spec.txt', 1);
const etamaFx = await loadEntry('etama/etama.png', 'etama/etama_spec.txt', 0);
const bossSheets = {
    rumia: await loadMaskedTexture('Stages/th06/stg1enm2.png', 'Stages/th06/stg1enm2_a.png'),
    cirno: await loadMaskedTexture('Stages/th06/stg2enm2.png', 'Stages/th06/stg2enm2_a.png'),
    meiling: await loadMaskedTexture('Stages/th06/stg3enm.png', 'Stages/th06/stg3enm_a.png'),
};
const shotSets = await loadShotSets({
    unfocused: 'player00/ply00a.json',
    focused: 'player00/ply00as.json',
});

const input = new Input();
const player = new Player(anm, fx, shotSets);
const boss = new Boss(bossSheets, etamaFx);
boss.setShowHitbox(false);

const DEFAULT_PLAYER_POS = { x: player.view.x, y: player.view.y };

// Draw order: live player shots -> boss -> hit flashes -> enemy bullets/lasers -> player
app.stage.addChild(player.shots.view, boss.view, player.shots.fxView, boss.bullets.view, player.view);

preloadMusic();

/* ---------- runtime helpers ---------- */
function resetPlayer() {
    player.shots.clear();
    player.view.position.set(DEFAULT_PLAYER_POS.x, DEFAULT_PLAYER_POS.y);
    player.view.alpha = 1;
    player.fireTimer = 0;
    player.tickAcc = 0;
    player.focusing = false;
    player.hitbox.release();
    player.dir = 0;
    player.anim.play(0);
    iframeFrames = 0;
    deathFlashFrames = 0;
    els.flash.style.opacity = '0';
}

function getScoreInputs() {
    const timer = Math.max(1, Math.min(145, Math.ceil(boss.pattern.timer / 60)));
    const maxFrames = timer * 60;
    const elapsed = Math.floor(boss.pattern.timer - boss.framesLeft);
    // Clamp frames >= deaths so score.js validation never throws on edge-case frames.
    const frames = Math.max(1, deaths, Math.min(maxFrames, elapsed));
    return {
        timeout: Boolean(boss.pattern.timeout),
        deaths,
        frames,
        timer,
        difficulty: boss.difficulty,
    };
}

function buildShareText(diff, rec) {
    const diffLabel = DIFF_LABELS[diff] ?? diff;
    const bossName = formatBoss(rec.bossId);
    const spellName = formatSpell(rec.patternId);
    const stats = readStats();
    const streak = daily ? getActiveStreak(stats, daily.date) : stats.streak;

    let statusLine;
    if (rec.captured) statusLine = '🟢 CAPTURED';
    else if (rec.result === 'ABANDONED') statusLine = '⚪ ABANDONED';
    else statusLine = '🔴 TIMEOUT';

    const rank = getRank(diff, rec);
    const scoreStr = (Number.isFinite(rec.score) ? rec.score : 0).toLocaleString('en-US');
    const lines = [
        `Touhou Daily Attack #${daily?.dayNumber ?? '—'} (${diffLabel})`,
        `${bossName} — ${spellName}${rec.usedFallback ? ' [Fallback]' : ''}`,
        `Rank: ${formatRankText(rank)} | ${statusLine} | Score: ${scoreStr}`,
    ];

    if (rec.result !== 'ABANDONED') {
        const secs = ((rec.frames ?? 0) / 60).toFixed(2);
        const mult = (0.85 ** (rec.deaths ?? 0)).toFixed(2);
        lines.push(`Time: ${secs}s | Deaths: ${rec.deaths ?? 0} (x${mult}) | Graze: ${rec.graze ?? 0} | Streak: ${streak}`);
    } else {
        lines.push(`Streak: ${streak}`);
    }

    return lines.join('\n');
}

async function copyShare(diff, rec) {
    const text = buildShareText(diff, rec);
    try {
        await navigator.clipboard.writeText(text);
        setPanelMsg('Copied result!', 'ok');
    } catch {
        setPanelMsg('Copy blocked (see console)', 'err');
        console.log(text);
    }
}

/* ---------- UI rendering ---------- */
function renderDiffTabs() {
    els.diffTabs.textContent = '';
    if (!daily) return;

    for (const diff of DIFFICULTIES) {
        const { isFallback } = resolveSpellForDifficulty(daily, diff);
        const rec = getDiffRecord(daily.date, diff);
        const isDone = rec?.status === 'done';

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tda-diff-tab';
        if (diff === selectedDiff) btn.classList.add('is-selected');
        if (isFallback) btn.classList.add('is-fallback');
        btn.disabled = running;
        btn.setAttribute('aria-pressed', String(diff === selectedDiff));

        const label = document.createElement('span');
        label.textContent = DIFF_LABELS[diff];

        const mark = document.createElement('span');
        mark.className = 'tda-diff-mark';
        if (isDone) {
            if (rec.captured) {
                mark.classList.add('tda-diff-mark--ok');
                mark.textContent = '✓';
                btn.title = `${DIFF_LABELS[diff]}: Captured`;
            } else {
                mark.classList.add('tda-diff-mark--fail');
                mark.textContent = '✗';
                btn.title = `${DIFF_LABELS[diff]}: ${rec.result === 'ABANDONED' ? 'Abandoned' : 'Failed'}`;
            }
        } else if (isFallback) {
            mark.classList.add('tda-diff-mark--fb');
            mark.textContent = 'FB';
            btn.title = `${DIFF_LABELS[diff]}: Uses fallback spell`;
        }

        btn.append(label, mark);
        btn.addEventListener('click', () => {
            if (running || diff === selectedDiff) return;
            selectDifficulty(diff);
        });
        els.diffTabs.appendChild(btn);
    }
}

function updateHud() {
    if (running) {
        const inputs = getScoreInputs();
        const preview = calculateScore(inputs);
        const mult = 0.85 ** deaths;
        const secs = Math.max(0, boss.framesLeft) / 60;
        const hpPct = Math.max(0, Math.min(100, (boss.hp / Math.max(1, boss.maxHp)) * 100));

        els.score.textContent = '0';
        els.time.textContent = `${secs.toFixed(2)}s`;
        els.graze.textContent = graze.toLocaleString('en-US');
        els.deaths.textContent = String(deaths);
        els.deaths.className = deaths > 0 ? 'tda-stat-val tda-stat-val--bad' : 'tda-stat-val';
        els.mult.textContent = `x${mult.toFixed(2)}`;
        els.mult.className = deaths > 0 ? 'tda-stat-val tda-stat-val--warn' : 'tda-stat-val';
        els.bonus.textContent = preview.score.toLocaleString('en-US');
        els.hpFill.style.width = `${hpPct}%`;
        els.hpText.textContent = `${Math.ceil(hpPct)}%`;
        return;
    }

    const rec = daily ? getDiffRecord(daily.date, selectedDiff) : null;
    if (rec?.status === 'done') {
        const d = rec.deaths ?? 0;
        const mult = 0.85 ** d;
        const timeStr = rec.result === 'ABANDONED' ? '—' : `${((rec.frames ?? 0) / 60).toFixed(2)}s`;

        els.score.textContent = (rec.score ?? 0).toLocaleString('en-US');
        els.time.textContent = timeStr;
        els.graze.textContent = (rec.graze ?? 0).toLocaleString('en-US');
        els.deaths.textContent = String(d);
        els.deaths.className = d > 0 ? 'tda-stat-val tda-stat-val--bad' : 'tda-stat-val';
        els.mult.textContent = `x${mult.toFixed(2)}`;
        els.mult.className = d > 0 ? 'tda-stat-val tda-stat-val--warn' : 'tda-stat-val';
        els.bonus.textContent = rec.captured ? (rec.score ?? 0).toLocaleString('en-US') : '0';
        return;
    }

    const timerSecs = Math.max(0, boss.pattern.timer) / 60;
    els.score.textContent = '0';
    els.time.textContent = `${timerSecs.toFixed(2)}s`;
    els.graze.textContent = '0';
    els.deaths.textContent = '0';
    els.deaths.className = 'tda-stat-val';
    els.mult.textContent = 'x1.00';
    els.mult.className = 'tda-stat-val';
    els.bonus.textContent = '—';
}

function makeButton(label, cls, onClick, href = null) {
    const el = document.createElement(href ? 'a' : 'button');
    el.className = `tda-btn ${cls}`;
    el.textContent = label;
    if (href) el.href = href;
    else {
        el.type = 'button';
        el.addEventListener('click', onClick);
    }
    return el;
}

function renderOverlayAndControls() {
    if (!daily) return;

    const { spell, isFallback } = resolveSpellForDifficulty(daily, selectedDiff);
    const rec = getDiffRecord(daily.date, selectedDiff);
    const isDone = rec?.status === 'done';

    const bossLabel = formatBoss(spell.bossId);
    const spellEnglish = formatSpell(spell.patternId);
    const spellJp = boss.pattern?.spell ?? '';

    els.bossName.textContent = bossLabel;
    els.spellName.textContent = spellEnglish;
    els.fallbackTag.hidden = !isFallback;
    els.hudSpell.textContent = spellJp || spellEnglish;

    renderDiffTabs();
    updateHud();

    // Panel buttons
    if (running) {
        els.spellHud.hidden = false;
        els.overlay.hidden = true;
        els.playBtn.disabled = true;
        els.playBtn.textContent = 'In Progress…';
        els.shareBtn.hidden = true;
        els.bottomRow.classList.add('tda-panel-row--single');
        return;
    }

    els.spellHud.hidden = true;
    els.overlay.hidden = false;
    els.ovActions.textContent = '';

    if (isDone) {
        els.playBtn.disabled = true;
        els.playBtn.textContent = 'Attempt Used';
        els.shareBtn.hidden = false;
        els.bottomRow.classList.remove('tda-panel-row--single');

        const remaining = DIFFICULTIES.filter(d => !getDiffRecord(daily.date, d));
        els.ovBadge.className = 'tda-ov-badge';
        if (rec.captured) {
            els.ovBadge.classList.add('tda-ov-badge--ok');
            els.ovBadge.textContent = `${DIFF_LABELS[selectedDiff]} • Captured`;
            els.ovTitle.textContent = 'CAPTURE!';
        } else if (rec.result === 'ABANDONED') {
            els.ovBadge.classList.add('tda-ov-badge--warn');
            els.ovBadge.textContent = `${DIFF_LABELS[selectedDiff]} • Locked`;
            els.ovTitle.textContent = 'ATTEMPT ABANDONED';
        } else {
            els.ovBadge.classList.add('tda-ov-badge--fail');
            els.ovBadge.textContent = `${DIFF_LABELS[selectedDiff]} • Failed`;
            els.ovTitle.textContent = 'TIMEOUT!';
        }

        els.ovSub.textContent = `${bossLabel} — ${spellJp || spellEnglish}${rec.usedFallback ? ' (Fallback)' : ''}`;
        els.ovDetails.hidden = false;

        if (rec.result === 'ABANDONED') {
            els.ovDetails.textContent =
                `You left or reloaded mid-run.\n` +
                `score: 0\n` +
                `attempt used for ${DIFF_LABELS[selectedDiff]}`;
        } else {
            const timeStr = ((rec.frames ?? 0) / 60).toFixed(2);
            const d = rec.deaths ?? 0;
            const mult = (0.85 ** d).toFixed(2);
            const resScore = rec.score ?? 0;
            let calcLine = '';
            if (rec.captured && rec.timer) {
                try {
                    const br = calculateScore({
                        timeout: Boolean(boss.pattern?.timeout),
                        deaths: d,
                        frames: Math.max(1, d, rec.frames ?? 1),
                        timer: rec.timer,
                        difficulty: selectedDiff,
                    });
                    calcLine = br.timeout
                        ? `timeout bonus: 1,000,000\n`
                        : `base: 250,000  time: ${br.timeBonus.toLocaleString('en-US')}\n`;
                } catch {
                    calcLine = '';
                }
            }
            els.ovDetails.textContent =
                `time: ${timeStr}s  graze: ${rec.graze ?? 0}\n` +
                calcLine +
                `deaths: ${d} (x${mult})  diff: x${selectedDiff === 'easy' ? 0.5 : selectedDiff === 'normal' ? 1 : selectedDiff === 'hard' ? 2 : 3}\n` +
                `score: ${resScore.toLocaleString('en-US')}`;
        }

        const rank = getRank(selectedDiff, rec);
        const rankWrap = document.createElement('div');
        const rankEl = document.createElement('span');
        rankEl.className = `tda-rank tda-rank--${rank.slug}`;
        rankEl.textContent = formatRankText(rank);
        rankWrap.append(rankEl);
        els.ovDetails.prepend(rankWrap);

        els.ovActions.append(
            makeButton('Share Result', 'tda-btn-primary', () => copyShare(selectedDiff, rec)),
            makeButton('Back Home', 'tda-btn-secondary', null, './'),
        );
        els.ovNote.textContent = remaining.length > 0
            ? `Unplayed today: ${remaining.map(d => DIFF_LABELS[d]).join(', ')}.`
            : 'All 4 difficulties played today. See you at 00:00 UTC!';
        return;
    }

    // Unplayed difficulty — show pre-run card.
    els.playBtn.disabled = false;
    els.playBtn.textContent = `Play ${DIFF_LABELS[selectedDiff]}`;
    els.shareBtn.hidden = true;
    els.bottomRow.classList.add('tda-panel-row--single');

    els.ovBadge.className = isFallback ? 'tda-ov-badge tda-ov-badge--warn' : 'tda-ov-badge';
    els.ovBadge.textContent = isFallback
        ? `Daily #${daily.dayNumber} • ${DIFF_LABELS[selectedDiff]} Fallback`
        : `Daily #${daily.dayNumber} • ${DIFF_LABELS[selectedDiff]}`;
    els.ovTitle.textContent = bossLabel;
    els.ovSub.textContent = spellJp ? `${spellEnglish}\n${spellJp}` : spellEnglish;
    els.ovDetails.hidden = false;
    els.ovDetails.textContent =
        `1 attempt today on ${DIFF_LABELS[selectedDiff]}.\n` +
        `Hits cost -15% score (0.5s i-frames).\n` +
        `Arrows: Move  •  Z: Shoot  •  Shift: Focus`;

    const startBtn = makeButton('Start Attempt', 'tda-btn-primary', () => startAttempt());
    els.ovActions.append(startBtn);
    els.ovNote.textContent = isFallback
        ? `Today's primary excludes ${DIFF_LABELS[selectedDiff]} — fallback loaded.`
        : 'Leaving or reloading mid-run forfeits this attempt.';
}

function selectDifficulty(diff) {
    if (!daily || running) return;
    selectedDiff = normalizeDiff(diff);

    const url = new URL(location.href);
    url.searchParams.set('diff', selectedDiff);
    history.replaceState(null, '', `${url.pathname}${url.search}`);

    const { spell } = resolveSpellForDifficulty(daily, selectedDiff);
    resetPlayer();
    boss.selectPattern(spell.patternId, selectedDiff, spell.bossId);
    renderOverlayAndControls();
}

function startAttempt() {
    if (running || !daily) return;
    if (getDiffRecord(daily.date, selectedDiff)) return;

    const { spell, isFallback } = resolveSpellForDifficulty(daily, selectedDiff);
    resetPlayer();
    boss.selectPattern(spell.patternId, selectedDiff, spell.bossId);

    const timerSecs = Math.max(1, Math.min(145, Math.ceil(boss.pattern.timer / 60)));
    if (!beginAttempt(daily.date, selectedDiff, spell, isFallback, timerSecs)) {
        renderOverlayAndControls();
        return;
    }

    activeRun = { date: daily.date, diff: selectedDiff, spell, isFallback };
    score = 0;
    graze = 0;
    deaths = 0;
    running = true;

    // Blur focused button so keyboard play doesn't accidentally interact with it.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();

    playMusic(selectedDiff, { restart: true, fadeMs: 120 });
    renderOverlayAndControls();
}

function finishRun(result) {
    if (!running || !activeRun) return;
    const run = activeRun;
    running = false;
    activeRun = null;

    player.shots.clear();
    iframeFrames = 0;
    deathFlashFrames = 0;
    player.view.alpha = 1;
    els.flash.style.opacity = '0';

    stopMusic({ fadeMs: 700, reset: false });

    const inputs = getScoreInputs();
    const cleared = result === 'CAPTURE' || (result === 'TIMEOUT' && inputs.timeout);
    const finalScore = cleared ? calculateScore(inputs).score : 0;
    score = finalScore;

    finalizeAttempt(run.date, run.diff, {
        captured: cleared,
        result,
        score: finalScore,
        deaths,
        graze,
        frames: inputs.frames,
        timer: inputs.timer,
        usedFallback: run.isFallback,
        bossId: run.spell.bossId,
        patternId: run.spell.patternId,
    });

    if (pendingRollover) {
        pendingRollover = false;
        void loadDaily();
        return;
    }
    renderOverlayAndControls();
}

boss.onFinish = result => finishRun(result);

/* ---------- countdown & daily fetch ---------- */
function startCountdown(resetsAt, loadedDate) {
    if (countdownTimer) clearInterval(countdownTimer);
    const targetMs = Date.parse(resetsAt);
    if (Number.isNaN(targetMs)) {
        els.countdown.textContent = '--:--:--';
        return;
    }

    let rolloverFired = targetMs <= Date.now();
    const tick = () => {
        const diffMs = Math.max(0, targetMs - Date.now());
        const totalSec = Math.floor(diffMs / 1000);
        const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
        const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
        const s = String(totalSec % 60).padStart(2, '0');
        els.countdown.textContent = `${h}:${m}:${s}`;

        if (diffMs === 0 && !rolloverFired) {
            rolloverFired = true;
            clearInterval(countdownTimer);
            if (running) {
                pendingRollover = true;
            } else {
                setTimeout(() => void loadDaily(loadedDate), 1500);
            }
        }
    };

    tick();
    countdownTimer = setInterval(tick, 1000);
}

async function loadDaily(previousDate = null) {
    try {
        const res = await fetch(getDailyApiUrl(), { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        daily = await res.json();

        // Any mid-run attempt left behind from a refresh/crash is forfeited immediately.
        finalizeAbandonedOnDate(daily.date);
        if (!new URLSearchParams(location.search).has('diff') && getDiffRecord(daily.date, selectedDiff)) {
            const firstUnplayed = DIFFICULTIES.find(d => !getDiffRecord(daily.date, d));
            if (firstUnplayed) selectedDiff = firstUnplayed;
        }
        const override = getDateOverride();
        els.dayBadge.textContent = override ? `Daily #${daily.dayNumber} (OVR)` : `Daily #${daily.dayNumber}`;
        startCountdown(daily.resetsAt, daily.date);
        selectDifficulty(selectedDiff);

        if (previousDate && daily.date === previousDate) {
            els.countdown.textContent = '00:00:00';
        }
    } catch (err) {
        els.ovBadge.className = 'tda-ov-badge tda-ov-badge--fail';
        els.ovBadge.textContent = 'Offline';
        els.ovTitle.textContent = 'Unavailable';
        els.ovSub.textContent = `Could not reach /api/daily (${err.message}).`;
        els.ovDetails.hidden = false;
        els.ovDetails.textContent = 'Make sure server.py is running and reload.';
        els.ovActions.textContent = '';
        els.ovActions.append(makeButton('Retry', 'tda-btn-primary', () => void loadDaily()));
        els.ovNote.textContent = '';
        els.playBtn.disabled = true;
        els.playBtn.textContent = 'Unavailable';
    }
}

/* ---------- events ---------- */
els.playBtn.addEventListener('click', () => startAttempt());

els.shareBtn.addEventListener('click', () => {
    if (!daily) return;
    const rec = getDiffRecord(daily.date, selectedDiff);
    if (rec?.status === 'done') void copyShare(selectedDiff, rec);
});

// Forfeit an active run if the player navigates away or reloads the page.
window.addEventListener('pagehide', () => {
    if (window.__tdaClearingStorage || !running || !activeRun) return;
    const run = activeRun;
    running = false;
    activeRun = null;
    finalizeAttempt(run.date, run.diff, {
        captured: false,
        result: 'ABANDONED',
        score: 0,
        deaths,
        graze,
        frames: getScoreInputs().frames,
        timer: getScoreInputs().timer,
        usedFallback: run.isFallback,
        bossId: run.spell.bossId,
        patternId: run.spell.patternId,
    });
});

window.addEventListener('storage', e => {
    if (e.key === STATS_KEY && daily && !running) {
        renderOverlayAndControls();
    }
});

/* ---------- main ticker ---------- */
app.ticker.add(ticker => {
    if (!running) return;
    const dt = Math.min(ticker.deltaTime, 4);

    player.update(input, dt, boss);
    boss.update(dt, player.shots, player.view);

    // 0.5s i-frames blink
    if (iframeFrames > 0) {
        iframeFrames = Math.max(0, iframeFrames - dt);
        player.view.alpha = iframeFrames > 0
            ? (Math.floor(iframeFrames / 3) % 2 === 0 ? 0.25 : 0.9)
            : 1;
    }

    // brief red hit flash
    if (deathFlashFrames > 0) {
        deathFlashFrames = Math.max(0, deathFlashFrames - dt);
        els.flash.style.opacity = String((deathFlashFrames / DEATH_FLASH_FRAMES) * 0.45);
    } else if (els.flash.style.opacity !== '0') {
        els.flash.style.opacity = '0';
    }

    // Guard in case boss.onFinish already ended the run on this tick.
    if (running) {
        const res = boss.bullets.checkPlayer(
            player.view.x,
            player.view.y,
            player.hitRadius,
            player.grazeRadius,
        );
        if (iframeFrames <= 0) {
            if (res.grazed > 0) graze += res.grazed;
            const bodyHit = boss.checkPlayerBody(player.view.x, player.view.y, player.hitRadius);
            if (res.hit || bodyHit) {
                deaths++;
                iframeFrames = DEATH_IFRAMES;
                deathFlashFrames = DEATH_FLASH_FRAMES;
                pichuun.play();
            }
        }
        updateHud();
    }
});

void loadDaily();