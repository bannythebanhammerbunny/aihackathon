// header.js — shared navigation bar, How to Play modal & Konami-gated Admin dropdown
// Used by index.html, game.html, and admin/engine_test.html

const STORAGE_KEY = 'tda_audio';
const ADMIN_KEY = 'tda_admin_unlocked';
const DATE_OVERRIDE_KEY = 'tda_date_override';
const HEADER_H = 48;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const HOME_URL = new URL('./', import.meta.url).href;
const GAME_URL = new URL('game.html', import.meta.url).href;
const ENGINE_TEST_URL = new URL('admin/engine_test.html', import.meta.url).href;
const UNLOCK_SFX_URL = new URL('sound/unlock.mp3', import.meta.url).href;

const KONAMI_SEQ = [
    'arrowup', 'arrowup',
    'arrowdown', 'arrowdown',
    'arrowleft', 'arrowright',
    'arrowleft', 'arrowright',
    'b', 'a',
];

if (!document.querySelector('link[rel~="icon"]')) {
    const icon = document.createElement('link');
    icon.rel = 'icon';
    icon.type = 'image/png';
    icon.setAttribute('sizes', '16x16');
    icon.href = '/favicon.png';
    document.head.appendChild(icon);
}

let unlockAudio = null;

/* ---------- shared audio settings (persisted for music/SFX) ---------- */
function clampVolume(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0.5;
    return Math.min(1, Math.max(0, n));
}

function applyUnlockAudioVolume(vol) {
    if (!unlockAudio || unlockAudio.paused) return;
    const clamped = clampVolume(vol);
    unlockAudio.volume = clamped;
    unlockAudio.muted = clamped <= 0;
}

function playUnlockSound() {
    const vol = getEffectiveVolume();
    if (vol <= 0) return;
    const audio = new Audio(UNLOCK_SFX_URL);
    audio.volume = clampVolume(vol);
    audio.muted = vol <= 0;
    unlockAudio = audio;
    audio.addEventListener('ended', () => {
        if (unlockAudio === audio) unlockAudio = null;
    }, { once: true });
    audio.play().catch((err) => {
        if (unlockAudio === audio) unlockAudio = null;
        console.warn('[header] Could not play sound/unlock.mp3:', err);
    });
}

export function getAudioSettings() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            const volume = clampVolume(parsed.volume);
            const muted = Boolean(parsed.muted);
            return { volume, muted, effectiveVolume: muted ? 0 : volume };
        }
    } catch {
        // Ignore storage errors (e.g. blocked storage)
    }
    return { volume: 0.5, muted: false, effectiveVolume: 0.5 };
}

export function getEffectiveVolume() {
    return getAudioSettings().effectiveVolume;
}

export function setAudioSettings({ volume, muted }) {
    const current = getAudioSettings();
    const next = {
        volume: volume !== undefined ? clampVolume(volume) : current.volume,
        muted: muted !== undefined ? Boolean(muted) : current.muted,
    };
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
        // Ignore storage errors
    }
    const detail = { ...next, effectiveVolume: next.muted ? 0 : next.volume };
    applyUnlockAudioVolume(detail.effectiveVolume);
    window.dispatchEvent(new CustomEvent('tda:volumechange', { detail }));
    return detail;
}

/* ---------- admin date override helpers ---------- */
function todayUTC() {
    return new Date().toISOString().slice(0, 10);
}

function isValidIsoDate(str) {
    if (typeof str !== 'string' || !DATE_RE.test(str)) return false;
    const d = new Date(`${str}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === str;
}

function shiftIsoDate(dateStr, deltaDays) {
    const base = isValidIsoDate(dateStr) ? dateStr : todayUTC();
    const d = new Date(`${base}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + deltaDays);
    return d.toISOString().slice(0, 10);
}

export function getDateOverride() {
    try {
        const raw = localStorage.getItem(DATE_OVERRIDE_KEY);
        return isValidIsoDate(raw) ? raw : null;
    } catch {
        return null;
    }
}

export function getDailyApiUrl() {
    const override = getDateOverride();
    return override ? `/api/daily?date=${encodeURIComponent(override)}` : '/api/daily';
}

function setDateOverride(dateStr) {
    try {
        if (!dateStr) {
            localStorage.removeItem(DATE_OVERRIDE_KEY);
        } else if (isValidIsoDate(dateStr)) {
            localStorage.setItem(DATE_OVERRIDE_KEY, dateStr);
        } else {
            return;
        }
    } catch {
        // Ignore storage errors
    }
    location.reload();
}

/* ---------- admin unlock state ---------- */
function readAdminUnlocked() {
    try {
        return localStorage.getItem(ADMIN_KEY) === '1';
    } catch {
        return false;
    }
}

/* ---------- styles ---------- */
const STYLES = `
html {
    scroll-padding-top: ${HEADER_H}px;
}

.tda-header, .tda-header *,
.tda-modal-backdrop, .tda-modal-backdrop * {
    box-sizing: border-box;
}

.tda-header {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    height: ${HEADER_H}px;
    z-index: 9999;
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 0 18px;
    background: rgba(20, 17, 24, 0.96);
    border-bottom: 1px solid #4a1e2a;
    backdrop-filter: blur(6px);
    color: #f3eef5;
    font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
    font-size: 14px;
    line-height: 1;
}

.tda-brand {
    color: #f8f3fa;
    font-weight: 700;
    font-size: 15px;
    text-decoration: underline;
    text-underline-offset: 3px;
    text-decoration-thickness: 2px;
    text-decoration-color: #d64561;
    white-space: nowrap;
}

.tda-brand:hover {
    color: #ff9eb0;
}

.tda-link,
.tda-drop-btn,
.tda-nav-btn {
    color: #e6dde9;
    background: transparent;
    border: 1px solid transparent;
    border-radius: 6px;
    padding: 7px 10px;
    font: inherit;
    text-decoration: none;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    white-space: nowrap;
    transition: background 0.12s ease, color 0.12s ease, border-color 0.12s ease;
}

.tda-link:hover,
.tda-drop-btn:hover,
.tda-nav-btn:hover,
.tda-drop-btn[aria-expanded="true"],
.tda-nav-btn[aria-expanded="true"] {
    background: rgba(214, 69, 97, 0.16);
    color: #ffffff;
}

.tda-link.is-active,
.tda-drop-btn.is-active {
    border-color: rgba(214, 69, 97, 0.55);
    background: rgba(214, 69, 97, 0.12);
    color: #ffffff;
}

.tda-caret {
    font-size: 10px;
    opacity: 0.8;
    transition: transform 0.12s ease;
}

.tda-drop-btn[aria-expanded="true"] .tda-caret {
    transform: rotate(180deg);
}

.tda-override-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #f0b35e;
    box-shadow: 0 0 6px rgba(240, 179, 94, 0.8);
}

.tda-override-dot[hidden] {
    display: none;
}

.tda-spacer {
    margin-left: auto;
}

.tda-dropdown {
    position: relative;
}

@keyframes tda-admin-pop {
    from {
        opacity: 0;
        transform: translateY(-4px) scale(0.95);
    }
    to {
        opacity: 1;
        transform: translateY(0) scale(1);
    }
}

.tda-dropdown.is-just-unlocked {
    animation: tda-admin-pop 0.22s ease-out;
}

.tda-menu {
    position: absolute;
    top: calc(100% + 8px);
    left: 0;
    min-width: 170px;
    padding: 8px;
    background: #1d1824;
    border: 1px solid #4a1e2a;
    border-radius: 8px;
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.5);
    display: none;
}

.tda-menu--right {
    left: auto;
    right: 0;
    min-width: 244px;
}

.tda-menu--options {
    min-width: 230px;
    padding: 12px;
}

.tda-dropdown.is-open .tda-menu {
    display: block;
}

.tda-menu-link {
    display: block;
    padding: 8px 10px;
    border-radius: 5px;
    color: #e6dde9;
    text-decoration: none;
    white-space: nowrap;
}

.tda-menu-link:hover {
    background: rgba(214, 69, 97, 0.2);
    color: #ffffff;
}

.tda-menu-link.is-active {
    color: #ff9eb0;
    font-weight: 600;
}

.tda-menu-divider {
    height: 1px;
    margin: 6px 2px;
    background: rgba(255, 255, 255, 0.08);
}

.tda-override-box {
    padding: 6px 6px 4px;
    display: flex;
    flex-direction: column;
    gap: 7px;
}

.tda-override-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}

.tda-override-label {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: #c9bed4;
}

.tda-override-pill {
    padding: 2px 6px;
    border-radius: 999px;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    background: rgba(240, 179, 94, 0.16);
    border: 1px solid rgba(240, 179, 94, 0.45);
    color: #f6cf93;
}

.tda-override-pill[hidden] {
    display: none;
}

.tda-date-input {
    width: 100%;
    padding: 6px 8px;
    border-radius: 5px;
    border: 1px solid #4a1e2a;
    background: #282132;
    color: #f3eef5;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
    color-scheme: dark;
}

.tda-date-input:focus {
    outline: none;
    border-color: #d64561;
}

.tda-date-actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
}

.tda-mini-btn {
    padding: 6px 8px;
    border-radius: 5px;
    border: 1px solid #4a1e2a;
    background: #282132;
    color: #f3eef5;
    font: inherit;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.12s ease, border-color 0.12s ease, opacity 0.12s ease;
}

.tda-mini-btn:hover:not(:disabled) {
    background: #352b42;
    border-color: rgba(214, 69, 97, 0.65);
}

.tda-mini-btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}

.tda-mini-btn--primary {
    background: #d64561;
    border-color: #d64561;
    color: #ffffff;
}

.tda-mini-btn--primary:hover:not(:disabled) {
    background: #e35773;
    border-color: #e35773;
}

.tda-menu-danger {
    display: block;
    width: 100%;
    padding: 8px 10px;
    border: 1px solid transparent;
    border-radius: 5px;
    background: transparent;
    color: #ff9eb0;
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    text-align: left;
    white-space: nowrap;
    cursor: pointer;
    transition: background 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}

.tda-menu-danger:hover {
    background: rgba(214, 69, 97, 0.24);
    border-color: rgba(214, 69, 97, 0.5);
    color: #ffffff;
}

.tda-vol-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 8px;
    font-size: 13px;
    color: #e6dde9;
}

.tda-vol-pct {
    font-variant-numeric: tabular-nums;
    color: #ff9eb0;
    font-weight: 600;
}

.tda-vol-slider {
    width: 100%;
    height: 6px;
    appearance: none;
    border-radius: 999px;
    background: #3a3044;
    outline: none;
    cursor: pointer;
    margin-bottom: 10px;
}

.tda-vol-slider::-webkit-slider-thumb {
    appearance: none;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: #d64561;
    border: 2px solid #f8f3fa;
    cursor: pointer;
}

.tda-vol-slider::-moz-range-thumb {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: #d64561;
    border: 2px solid #f8f3fa;
    cursor: pointer;
}

.tda-mute-btn {
    width: 100%;
    padding: 6px 10px;
    border-radius: 5px;
    border: 1px solid #4a1e2a;
    background: #282132;
    color: #f3eef5;
    font: inherit;
    font-size: 13px;
    cursor: pointer;
}

.tda-mute-btn:hover {
    background: #352b42;
}

.tda-mute-btn[aria-pressed="true"] {
    border-color: #d64561;
    background: rgba(214, 69, 97, 0.22);
    color: #ffd5dc;
}

/* ---------- How to Play modal ---------- */
.tda-modal-backdrop {
    position: fixed;
    inset: 0;
    z-index: 10000;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    background: rgba(10, 8, 13, 0.74);
    backdrop-filter: blur(4px);
    font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
    color: #f3eef5;
}

.tda-modal-backdrop[hidden] {
    display: none;
}

.tda-modal {
    width: 100%;
    max-width: 520px;
    max-height: calc(100vh - 48px);
    overflow-y: auto;
    padding: 22px 24px;
    background: #1d1824;
    border: 1px solid #4a1e2a;
    border-radius: 12px;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.6);
    line-height: 1.5;
}

.tda-modal-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 14px;
    padding-bottom: 10px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.tda-modal-title {
    margin: 0;
    font-size: 18px;
    font-weight: 700;
    color: #f8f3fa;
}

.tda-modal-close {
    width: 30px;
    height: 30px;
    border-radius: 6px;
    border: 1px solid transparent;
    background: transparent;
    color: #c9bed4;
    font-size: 20px;
    line-height: 1;
    cursor: pointer;
}

.tda-modal-close:hover {
    background: rgba(214, 69, 97, 0.2);
    color: #ffffff;
}

.tda-howto-section {
    margin: 0 0 16px;
}

.tda-howto-section:last-child {
    margin-bottom: 0;
}

.tda-howto-heading {
    margin: 0 0 8px;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #ff9eb0;
}

.tda-howto-text {
    margin: 0;
    font-size: 14px;
    color: #d9cfe2;
}

.tda-howto-list {
    margin: 0;
    padding-left: 18px;
    font-size: 14px;
    color: #d9cfe2;
}

.tda-howto-list li + li {
    margin-top: 6px;
}

.tda-keys {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 8px 14px;
    align-items: center;
    margin: 0;
    font-size: 14px;
    color: #d9cfe2;
}

.tda-kbd {
    display: inline-block;
    min-width: 24px;
    padding: 3px 8px;
    border-radius: 5px;
    border: 1px solid #594a66;
    background: #2a2234;
    color: #f8f3fa;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
    font-weight: 600;
    text-align: center;
    white-space: nowrap;
}

@media (max-width: 640px) {
    .tda-header {
        gap: 6px;
        padding: 0 10px;
        font-size: 13px;
    }

    .tda-brand {
        font-size: 13px;
    }

    .tda-link,
    .tda-drop-btn,
    .tda-nav-btn {
        padding: 6px 7px;
    }
}
`;

/* ---------- mount ---------- */
function normalizePath(pathname) {
    return pathname.replace(/\/index\.html$/i, '/');
}

function mountHeader() {
    if (document.querySelector('.tda-header')) return;

    if (!document.getElementById('tda-header-style')) {
        const style = document.createElement('style');
        style.id = 'tda-header-style';
        style.textContent = STYLES;
        document.head.appendChild(style);
    }

    const curPath = location.pathname;
    const isHome = normalizePath(curPath) === normalizePath(new URL(HOME_URL).pathname);
    const isGame = curPath === new URL(GAME_URL).pathname;
    const isEngineTest = curPath === new URL(ENGINE_TEST_URL).pathname;

    const header = document.createElement('header');
    header.className = 'tda-header';
    header.innerHTML = `
        <a class="tda-brand" href="${HOME_URL}"${isHome ? ' aria-current="page"' : ''}>Touhou Daily Attack</a>

        <a class="tda-link${isGame ? ' is-active' : ''}" href="${GAME_URL}"${isGame ? ' aria-current="page"' : ''}>Game</a>

        <div class="tda-dropdown" data-dropdown>
            <button type="button" class="tda-drop-btn" aria-expanded="false" aria-controls="tda-options-menu">
                Options <span class="tda-caret" aria-hidden="true">▾</span>
            </button>
            <div id="tda-options-menu" class="tda-menu tda-menu--options">
                <div class="tda-vol-row">
                    <label for="tda-volume-slider">Volume</label>
                    <span class="tda-vol-pct" id="tda-volume-pct">50%</span>
                </div>
                <input id="tda-volume-slider" class="tda-vol-slider" type="range" min="0" max="100" step="1" />
                <button type="button" id="tda-mute-btn" class="tda-mute-btn" aria-pressed="false">Mute</button>
            </div>
        </div>

        <button type="button" class="tda-nav-btn" id="tda-howto-btn" aria-expanded="false" aria-controls="tda-howto-modal">How to Play</button>

        <div class="tda-spacer"></div>
    `;

    // How to Play modal — update keybinds below if engine.js uses different keys.
    const modalBackdrop = document.createElement('div');
    modalBackdrop.className = 'tda-modal-backdrop';
    modalBackdrop.id = 'tda-howto-modal';
    modalBackdrop.setAttribute('role', 'dialog');
    modalBackdrop.setAttribute('aria-modal', 'true');
    modalBackdrop.setAttribute('aria-labelledby', 'tda-howto-title');
    modalBackdrop.hidden = true;
    modalBackdrop.innerHTML = `
        <div class="tda-modal">
            <div class="tda-modal-head">
                <h2 class="tda-modal-title" id="tda-howto-title">How to Play</h2>
                <button type="button" class="tda-modal-close" id="tda-howto-close" aria-label="Close How to Play">&times;</button>
            </div>

            <div class="tda-howto-section">
                <h3 class="tda-howto-heading">Goal</h3>
                <p class="tda-howto-text">
                    Defeat today's seeded spell card before the timer expires (or survive to zero on timeout cards) to capture it and keep your streak alive.
                    A new spell rotates in every day at <strong>00:00 UTC</strong>.
                </p>
            </div>

            <div class="tda-howto-section">
                <h3 class="tda-howto-heading">Controls</h3>
                <div class="tda-keys">
                    <kbd class="tda-kbd">Arrow Keys</kbd>
                    <span>Move your character</span>
                    <kbd class="tda-kbd">Z</kbd>
                    <span>Shoot</span>
                    <kbd class="tda-kbd">Shift</kbd>
                    <span>Focus (move slower &amp; show hitbox)</span>
                </div>
                <p class="tda-howto-text" style="margin-top: 8px;">
                    There are <strong>no bombs</strong> in this mode—dodging is everything.
                </p>
            </div>

            <div class="tda-howto-section">
                <h3 class="tda-howto-heading">Daily Rules</h3>
                <ul class="tda-howto-list">
                    <li>Every player gets the same primary spell card each day across four difficulties: Easy (0.5&times;), Normal (1&times;), Hard (2&times;), and Lunatic (3&times;).</li>
                    <li><strong>1 attempt per difficulty, per day.</strong> Easy, Normal, Hard, and Lunatic are tracked separately.</li>
                    <li><strong>No mid-run resets:</strong> leaving or reloading the page during a run forfeits that difficulty's attempt with a score of <strong>0</strong>.</li>
                    <li><strong>Death penalty:</strong> getting hit grants <strong>0.5 seconds</strong> of invincibility frames and multiplies your score by <strong>0.85&times;</strong> per hit (stacking, -15% each).</li>
                    <li>If today's primary card isn't available on your chosen difficulty, a compatible <strong>Fallback</strong> spell loads automatically instead.</li>
                    <li>Your streak, total captures, and daily results are saved locally in this browser.</li>
                </ul>
            </div>
        </div>
    `;

    // Push body content down cleanly without breaking row-flex layouts (like engine_test.html).
    const existingPadTop = parseFloat(getComputedStyle(document.body).paddingTop) || 0;
    document.body.style.paddingTop = `${existingPadTop + HEADER_H}px`;
    document.body.prepend(header);
    document.body.appendChild(modalBackdrop);

    // Dropdown open/close handling (queries live so dynamically mounted Admin dropdown works too)
    const closeAll = () => {
        for (const dd of header.querySelectorAll('[data-dropdown]')) {
            dd.classList.remove('is-open');
            dd.querySelector('.tda-drop-btn')?.setAttribute('aria-expanded', 'false');
        }
    };

    const bindDropdown = (dd) => {
        const btn = dd.querySelector('.tda-drop-btn');
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const willOpen = !dd.classList.contains('is-open');
            closeAll();
            if (willOpen) {
                dd.classList.add('is-open');
                btn.setAttribute('aria-expanded', 'true');
            }
        });
    };

    for (const dd of header.querySelectorAll('[data-dropdown]')) {
        bindDropdown(dd);
    }

    // Dynamic Admin dropdown — only created and appended to DOM after Konami unlock.
    let adminUnlocked = readAdminUnlocked();
    let syncDateOverrideUI = null;

    const mountAdminDropdown = ({ animate = false } = {}) => {
        if (header.querySelector('#tda-admin-dropdown')) return;

        const dd = document.createElement('div');
        dd.className = `tda-dropdown${animate ? ' is-just-unlocked' : ''}`;
        dd.id = 'tda-admin-dropdown';
        dd.setAttribute('data-dropdown', '');
        dd.innerHTML = `
            <button type="button" class="tda-drop-btn${isEngineTest ? ' is-active' : ''}" aria-expanded="false" aria-controls="tda-admin-menu">
                Admin <span class="tda-override-dot" id="tda-override-dot" title="Date override active" hidden></span><span class="tda-caret" aria-hidden="true">▾</span>
            </button>
            <div id="tda-admin-menu" class="tda-menu tda-menu--right">
                <a class="tda-menu-link${isEngineTest ? ' is-active' : ''}" href="${ENGINE_TEST_URL}"${isEngineTest ? ' aria-current="page"' : ''}>Engine Test</a>
                <div class="tda-menu-divider" aria-hidden="true"></div>
                <div class="tda-override-box">
                    <div class="tda-override-head">
                        <label class="tda-override-label" for="tda-date-input">Date Override (UTC)</label>
                        <span class="tda-override-pill" id="tda-override-pill" hidden>Active</span>
                    </div>
                    <input id="tda-date-input" class="tda-date-input" type="date" min="2000-01-01" max="2099-12-31" />
                    <div class="tda-date-actions">
                        <button type="button" class="tda-mini-btn" id="tda-date-prev" title="Previous day &amp; reload">-1d</button>
                        <button type="button" class="tda-mini-btn" id="tda-date-next" title="Next day &amp; reload">+1d</button>
                        <button type="button" class="tda-mini-btn tda-mini-btn--primary" id="tda-date-apply">Apply</button>
                        <button type="button" class="tda-mini-btn" id="tda-date-reset">Reset</button>
                    </div>
                </div>
                <div class="tda-menu-divider" aria-hidden="true"></div>
                <button type="button" class="tda-menu-danger" id="tda-clear-storage-btn">Erase LocalStorage &amp; Refresh</button>
            </div>
        `;

        header.appendChild(dd);
        bindDropdown(dd);

        const dateInput = dd.querySelector('#tda-date-input');
        const overridePill = dd.querySelector('#tda-override-pill');
        const overrideDot = dd.querySelector('#tda-override-dot');
        const prevBtn = dd.querySelector('#tda-date-prev');
        const nextBtn = dd.querySelector('#tda-date-next');
        const applyBtn = dd.querySelector('#tda-date-apply');
        const resetBtn = dd.querySelector('#tda-date-reset');

        syncDateOverrideUI = () => {
            const ov = getDateOverride();
            dateInput.value = ov ?? todayUTC();
            overridePill.hidden = !ov;
            overrideDot.hidden = !ov;
            resetBtn.disabled = !ov;
        };
        syncDateOverrideUI();

        prevBtn.addEventListener('click', () => {
            const base = isValidIsoDate(dateInput.value) ? dateInput.value : (getDateOverride() ?? todayUTC());
            setDateOverride(shiftIsoDate(base, -1));
        });

        nextBtn.addEventListener('click', () => {
            const base = isValidIsoDate(dateInput.value) ? dateInput.value : (getDateOverride() ?? todayUTC());
            setDateOverride(shiftIsoDate(base, 1));
        });

        applyBtn.addEventListener('click', () => {
            if (!isValidIsoDate(dateInput.value)) return;
            setDateOverride(dateInput.value);
        });

        dateInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && isValidIsoDate(dateInput.value)) {
                setDateOverride(dateInput.value);
            }
        });

        resetBtn.addEventListener('click', () => {
            setDateOverride(null);
        });

        dd.querySelector('#tda-clear-storage-btn').addEventListener('click', () => {
            if (!confirm('Erase all localStorage data for this site and refresh?')) return;
            window.__tdaClearingStorage = true;
            try {
                localStorage.clear();
            } catch {
                // Ignore storage errors
            }
            location.reload();
        });
    };

    const unlockAdmin = () => {
        if (adminUnlocked || header.querySelector('#tda-admin-dropdown')) return;
        adminUnlocked = true;
        try {
            localStorage.setItem(ADMIN_KEY, '1');
        } catch {
            // Ignore storage errors
        }
        playUnlockSound();
        mountAdminDropdown({ animate: true });
    };

    if (adminUnlocked) {
        mountAdminDropdown();
    }

    // Konami code listener (capture phase so it works even if game input stops propagation)
    let konamiBuffer = [];
    window.addEventListener('keydown', (e) => {
        if (adminUnlocked || e.repeat || e.ctrlKey || e.altKey || e.metaKey || !e.key) return;
        const target = e.target;
        const tag = target?.tagName;
        if ((tag === 'INPUT' && target.type !== 'range') || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
            return;
        }

        konamiBuffer.push(e.key.toLowerCase());
        if (konamiBuffer.length > KONAMI_SEQ.length) konamiBuffer.shift();

        if (
            konamiBuffer.length === KONAMI_SEQ.length &&
            KONAMI_SEQ.every((key, i) => konamiBuffer[i] === key)
        ) {
            konamiBuffer = [];
            unlockAdmin();
        }
    }, { capture: true });

    // How to Play modal open/close handling
    const howtoBtn = header.querySelector('#tda-howto-btn');
    const howtoClose = modalBackdrop.querySelector('#tda-howto-close');

    const openHowTo = () => {
        closeAll();
        modalBackdrop.hidden = false;
        howtoBtn.setAttribute('aria-expanded', 'true');
        howtoClose.focus();
    };

    const closeHowTo = ({ returnFocus = true } = {}) => {
        if (modalBackdrop.hidden) return;
        modalBackdrop.hidden = true;
        howtoBtn.setAttribute('aria-expanded', 'false');
        if (returnFocus) howtoBtn.focus();
    };

    howtoBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (modalBackdrop.hidden) openHowTo();
        else closeHowTo();
    });

    howtoClose.addEventListener('click', () => closeHowTo());

    modalBackdrop.addEventListener('click', (e) => {
        if (e.target === modalBackdrop) closeHowTo();
    });

    document.addEventListener('click', (e) => {
        if (!e.target.closest?.('.tda-dropdown')) closeAll();
    });

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        if (!modalBackdrop.hidden) {
            closeHowTo();
            return;
        }
        const openBtn = header.querySelector('.tda-dropdown.is-open .tda-drop-btn');
        if (openBtn) {
            closeAll();
            openBtn.focus();
        }
    });

    // Volume controls
    const slider = header.querySelector('#tda-volume-slider');
    const pctLabel = header.querySelector('#tda-volume-pct');
    const muteBtn = header.querySelector('#tda-mute-btn');

    function syncVolumeUI(settings) {
        const pct = Math.round(settings.volume * 100);
        const fill = settings.muted ? 0 : pct;
        slider.value = String(pct);
        slider.style.background = `linear-gradient(to right, #d64561 0%, #d64561 ${fill}%, #3a3044 ${fill}%, #3a3044 100%)`;
        pctLabel.textContent = settings.muted ? 'Muted' : `${pct}%`;
        muteBtn.setAttribute('aria-pressed', String(settings.muted));
        muteBtn.textContent = settings.muted ? 'Unmute' : 'Mute';
    }

    syncVolumeUI(getAudioSettings());

    slider.addEventListener('input', () => {
        const volume = Number(slider.value) / 100;
        const settings = setAudioSettings({
            volume,
            muted: volume === 0,
        });
        syncVolumeUI(settings);
    });

    muteBtn.addEventListener('click', () => {
        const cur = getAudioSettings();
        const settings = setAudioSettings({
            muted: !cur.muted,
            volume: cur.muted && cur.volume === 0 ? 0.5 : cur.volume,
        });
        syncVolumeUI(settings);
    });

    // Keep open tabs in sync when volume, admin unlock, or date override changes elsewhere
    window.addEventListener('storage', (e) => {
        if (e.key === STORAGE_KEY || e.key === null) {
            const settings = getAudioSettings();
            syncVolumeUI(settings);
            applyUnlockAudioVolume(settings.effectiveVolume);
        }
        if (e.key === ADMIN_KEY || e.key === null) {
            adminUnlocked = readAdminUnlocked();
            if (adminUnlocked) {
                mountAdminDropdown();
            } else {
                header.querySelector('#tda-admin-dropdown')?.remove();
                syncDateOverrideUI = null;
            }
        }
        if (e.key === DATE_OVERRIDE_KEY || e.key === null) {
            syncDateOverrideUI?.();
        }
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountHeader, { once: true });
} else {
    mountHeader();
}