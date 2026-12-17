// music.js — difficulty-based looping BGM synced with header.js volume controls

import { getEffectiveVolume } from './header.js';

const AUDIO_STORAGE_KEY = 'tda_audio';
const resolveAsset = p => new URL(p, import.meta.url).href;

const RANK_KEYS = ['easy', 'normal', 'hard', 'lunatic'];
const TRACK_FILES = {
    easy: 'music/easy.mp3',
    normal: 'music/medium.mp3',
    hard: 'music/hard.mp3',
    lunatic: 'music/lunatic.mp3',
};

const clamp01 = v => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));

const tracks = new Map(); // canonical key -> { key, audio, gain, fadeTimer }
let masterVolume = clamp01(getEffectiveVolume());
let activeKey = null;
let isPaused = false;
let isStopped = true;
let pendingUnlock = false;
let unlockBound = false;

function normalizeDifficulty(diff) {
    if (typeof diff === 'number' && RANK_KEYS[diff]) return RANK_KEYS[diff];
    const key = String(diff ?? 'normal').trim().toLowerCase();
    if (key === 'medium') return 'normal';
    return key in TRACK_FILES ? key : 'normal';
}

function applyVolume(entry, gain = entry.gain) {
    entry.gain = clamp01(gain);
    entry.audio.volume = clamp01(entry.gain * masterVolume);
    // Also toggle .muted so browsers where audio.volume is read-only (e.g. iOS Safari) silence cleanly.
    entry.audio.muted = masterVolume <= 0;
}

function syncAllVolumes() {
    masterVolume = clamp01(getEffectiveVolume());
    for (const entry of tracks.values()) applyVolume(entry);
}

function clearFade(entry) {
    if (entry.fadeTimer !== null) {
        clearInterval(entry.fadeTimer);
        entry.fadeTimer = null;
    }
}

// Uses setInterval instead of requestAnimationFrame so fades still finish if the tab loses focus.
function fadeTo(entry, targetGain, durationMs, onDone) {
    clearFade(entry);
    const goal = clamp01(targetGain);
    if (durationMs <= 0 || Math.abs(entry.gain - goal) < 0.001) {
        applyVolume(entry, goal);
        onDone?.();
        return;
    }

    const startGain = entry.gain;
    const startTime = performance.now();
    entry.fadeTimer = setInterval(() => {
        const t = Math.min(1, (performance.now() - startTime) / durationMs);
        applyVolume(entry, startGain + (goal - startGain) * t);
        if (t >= 1) {
            clearFade(entry);
            onDone?.();
        }
    }, 20);
}

function getEntry(key) {
    let entry = tracks.get(key);
    if (entry) return entry;

    const url = resolveAsset(TRACK_FILES[key]);
    const audio = new Audio(url);
    audio.loop = true;
    audio.preload = 'auto';

    entry = { key, audio, gain: 0, fadeTimer: null };
    audio.addEventListener('error', () => {
        console.warn(`[music] Could not load ${TRACK_FILES[key]} (${url})`);
    });
    applyVolume(entry, 0);
    tracks.set(key, entry);
    return entry;
}

/* ---------- autoplay unlock ---------- */
const UNLOCK_EVENTS = ['pointerdown', 'keydown', 'touchstart'];

function onFirstGesture() {
    if (!pendingUnlock || isPaused || isStopped || !activeKey) {
        removeUnlockListeners();
        return;
    }
    const entry = tracks.get(activeKey);
    if (entry) void attemptPlay(entry);
}

function installUnlockListeners() {
    if (unlockBound) return;
    unlockBound = true;
    for (const evt of UNLOCK_EVENTS) {
        window.addEventListener(evt, onFirstGesture, { capture: true, passive: true });
    }
}

function removeUnlockListeners() {
    if (!unlockBound) return;
    unlockBound = false;
    for (const evt of UNLOCK_EVENTS) {
        window.removeEventListener(evt, onFirstGesture, { capture: true });
    }
}

async function attemptPlay(entry) {
    try {
        await entry.audio.play();
        if (isPaused || isStopped || (activeKey !== entry.key && entry.fadeTimer === null)) {
            entry.audio.pause();
            return false;
        }
        pendingUnlock = false;
        removeUnlockListeners();
        return true;
    } catch (err) {
        if (err?.name === 'NotAllowedError') {
            pendingUnlock = true;
            installUnlockListeners();
        } else if (err?.name !== 'AbortError') {
            console.warn(`[music] Playback error for ${TRACK_FILES[entry.key]}:`, err);
        }
        return false;
    }
}

/* ---------- live sync with header.js volume/mute ---------- */
window.addEventListener('tda:volumechange', (e) => {
    masterVolume = clamp01(e.detail?.effectiveVolume ?? getEffectiveVolume());
    for (const entry of tracks.values()) applyVolume(entry);
});

// Keep volume synced if changed in another tab.
window.addEventListener('storage', (e) => {
    if (e.key === AUDIO_STORAGE_KEY) syncAllVolumes();
});

/* ---------- public API ---------- */
export function preloadMusic(difficulties = RANK_KEYS) {
    for (const diff of difficulties) {
        getEntry(normalizeDifficulty(diff));
    }
}

export function playMusic(difficulty, { restart = false, fadeMs = 250 } = {}) {
    const key = normalizeDifficulty(difficulty);
    const sameTrack = activeKey === key;

    // Fade out any other active or lingering track.
    for (const other of tracks.values()) {
        if (other.key === key) continue;
        if (!other.audio.paused || other.fadeTimer !== null) {
            fadeTo(other, 0, fadeMs, () => {
                if (activeKey !== other.key) {
                    other.audio.pause();
                    other.audio.currentTime = 0;
                }
            });
        }
    }

    const entry = getEntry(key);
    activeKey = key;
    isPaused = false;
    isStopped = false;

    if (restart || !sameTrack) {
        entry.audio.currentTime = 0;
    }

    if (entry.audio.paused && fadeMs > 0) {
        applyVolume(entry, 0);
    }

    fadeTo(entry, 1, fadeMs);

    if (sameTrack && !restart && !entry.audio.paused) {
        pendingUnlock = false;
        removeUnlockListeners();
        return Promise.resolve(true);
    }
    return attemptPlay(entry);
}

export function pauseMusic({ fadeMs = 150 } = {}) {
    if (isStopped || isPaused) return;
    isPaused = true;
    pendingUnlock = false;
    removeUnlockListeners();

    for (const entry of tracks.values()) {
        if (!entry.audio.paused || entry.fadeTimer !== null) {
            fadeTo(entry, 0, fadeMs, () => {
                if (isPaused || isStopped || activeKey !== entry.key) {
                    entry.audio.pause();
                }
            });
        }
    }
}

export function resumeMusic({ fadeMs = 150 } = {}) {
    if (isStopped || !activeKey) return Promise.resolve(false);
    const entry = tracks.get(activeKey);
    if (!entry) return Promise.resolve(false);

    isPaused = false;
    if (entry.audio.paused && fadeMs > 0) applyVolume(entry, 0);
    fadeTo(entry, 1, fadeMs);
    return attemptPlay(entry);
}

export function stopMusic({ fadeMs = 250, reset = true } = {}) {
    isStopped = true;
    isPaused = false;
    activeKey = null;
    pendingUnlock = false;
    removeUnlockListeners();

    for (const entry of tracks.values()) {
        if (!entry.audio.paused || entry.fadeTimer !== null) {
            fadeTo(entry, 0, fadeMs, () => {
                if (activeKey !== entry.key) {
                    entry.audio.pause();
                    if (reset) entry.audio.currentTime = 0;
                }
            });
        } else if (reset) {
            entry.audio.currentTime = 0;
        }
    }
}

export function getCurrentTrack() {
    return activeKey ? { difficulty: activeKey, src: TRACK_FILES[activeKey] } : null;
}

export function isMusicPlaying() {
    if (!activeKey || isPaused || isStopped) return false;
    const entry = tracks.get(activeKey);
    return Boolean(entry && !entry.audio.paused);
}