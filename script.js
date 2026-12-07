// ========================================================
// DATABASE AT LIVE SEARCH MODULE (PART 1)
// ========================================================
const siteDatabase = [
    { title: "Biag ni Lam-ang (Summary & Analysis)", type: "Stories", url: "stories.html" },
    { title: "Ang Pagong at ang Matsing (Fable)", type: "Stories", url: "stories.html" },
    { title: "Alamat ni Maria Makiling (Legend)", type: "Stories", url: "stories.html" },
    { title: "Sa Aking Mga Kababata (Jose Rizal Poem)", type: "Poems", url: "poems.html" },
    { title: "Mi Ultimo Adios (Jose Rizal Poem)", type: "Poems", url: "poems.html" },
    { title: "Florante at Laura (Francisco Balagtas Poem)", type: "Poems", url: "poems.html" },
    { title: "Ang Edukasyon sa Pilipinas (Essay)", type: "Essays", url: "essays.html" },
    { title: "Sobre la Indolencia de los Filipinos (Essay)", type: "Essays", url: "essays.html" },
    { title: "Wika, Kultura, at Identidad (Essay)", type: "Essays", url: "essays.html" },
    { title: "Alamat at Pabula Trivia Game", type: "Quizzes", url: "quizzes.html" },
    { title: "Wika Word Scramble Game", type: "Quizzes", url: "quizzes.html" },
    { title: "Mitolohiya Matching Game", type: "Quizzes", url: "quizzes.html" },
    { title: "Authors Flashcards (Meet the Writers)", type: "Activities", url: "activities.html" },
    { title: "Quote Completion Exercise", type: "Activities", url: "activities.html" },
    { title: "Literature Word Search Game", type: "Activities", url: "activities.html" },
    { title: "LokalZine Plus (Membership & Support)", type: "Plus", url: "index.html#plus" },
    { title: "Platform Creators & Project Details", type: "About Us", url: "about.html" }
];

function liveSearch() {
    const input = document.getElementById("searchInput");
    const dropdown = document.getElementById("searchResults");
    if (!input || !dropdown) return;
    const query = input.value.toLowerCase().trim();
    if (!query) { dropdown.style.display = "none"; return; }
    
    const filteredResults = siteDatabase.filter(item => 
        item.title.toLowerCase().includes(query) || 
        item.type.toLowerCase().includes(query)
    );
    dropdown.innerHTML = "";
    if (filteredResults.length > 0) {
        filteredResults.forEach(item => {
            const div = document.createElement("div");
            div.className = "result-item";
            div.onclick = () => window.location.href = item.url;
            div.innerHTML = `<span class="result-title">${item.title}</span><span class="result-type">${item.type}</span>`;
            dropdown.appendChild(div);
        });
        dropdown.style.display = "block";
    } else {
        dropdown.innerHTML = '<div class="no-results">No results found</div>';
        dropdown.style.display = "block";
    }
}

document.addEventListener("click", function(e) {
    const dropdown = document.getElementById("searchResults");
    const input = document.getElementById("searchInput");
    if (dropdown && e.target !== dropdown && e.target !== input) { dropdown.style.display = "none"; }
});

// ========================================================
// TOAST NOTIFICATIONS
//
// Usage:
//   ipakitaToast('Message');                              -> info
//   ipakitaToast('Message', 'success', 'Title');
//   ipakitaToast('Message', 'error', 'Title', 6000);      -> custom duration (ms)
// Types: 'success' | 'error' | 'warning' | 'info'
//
// queueToast(...) takes the same arguments but shows the toast on the
// NEXT page load (used before a reload so the message is not cut off).
// ========================================================
const TOAST_ICONS = {
    success: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    error:   '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    warning: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7v6.5"/><circle cx="12" cy="17.2" r="0.6"/></svg>',
    info:    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 11v6"/><circle cx="12" cy="7.6" r="0.6"/></svg>'
};
const TOAST_TITLES = { success: 'Success', error: 'Something went wrong', warning: 'Please check', info: 'Notice' };
const TOAST_PENDING_KEY = 'lokalzinePendingToast';
let toastTimer = null;

// The toast carries its own styles, so it looks right on every page
// even if the page's CSS does not include toast rules.
function injectToastStyles() {
    if (document.getElementById('toastStyles')) return;
    const style = document.createElement('style');
    style.id = 'toastStyles';
    style.textContent = `
#toastNotification.toast-notification {
    --toast-accent: #801a24; --toast-duration: 3500ms;
    position: fixed; top: 24px; left: 50%; right: auto; bottom: auto; z-index: 100001;
    display: flex; align-items: center; gap: 14px; box-sizing: border-box;
    width: min(420px, calc(100vw - 24px)); padding: 16px 14px 19px 16px;
    background: var(--paper, #fffdf9); color: var(--ink, #3b2321);
    border: 1px solid var(--line, #e6d9c2); border-radius: 16px;
    box-shadow: 0 20px 44px rgba(0,0,0,.20), 0 2px 8px rgba(0,0,0,.08);
    font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
    font-size: 1rem; font-weight: 400; line-height: 1.4; text-align: left;
    overflow: hidden; opacity: 0; pointer-events: none;
    transform: translate(-50%, -30px);
    transition: transform .45s cubic-bezier(.22,1,.36,1), opacity .3s ease;
}
#toastNotification.toast-notification.toast-show { opacity: 1; pointer-events: auto; transform: translate(-50%, 0); right: auto; }
#toastNotification.toast-notification::before { content: none; }
#toastNotification.toast-success { --toast-accent: #1e8a4c; }
#toastNotification.toast-error   { --toast-accent: #c0392b; }
#toastNotification.toast-warning { --toast-accent: #c98a1a; }
#toastNotification.toast-info    { --toast-accent: #801a24; }
#toastNotification .toast-icon {
    flex: 0 0 auto; width: 38px; height: 38px; border-radius: 50%;
    display: flex; align-items: center; justify-content: center;
    color: #fff; background: var(--toast-accent); box-shadow: 0 4px 10px rgba(0,0,0,.18);
}
#toastNotification .toast-icon svg { width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
#toastNotification .toast-icon svg circle { fill: currentColor; stroke-width: 1.6; }
#toastNotification .toast-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
#toastNotification .toast-title { display: block; font-size: .98rem; font-weight: 700; color: var(--ink, #3b2321); }
#toastNotification .toast-message { display: block; font-size: .88rem; font-weight: 400; color: var(--ink-soft, #5a4a47); word-break: break-word; }
#toastNotification .toast-close {
    flex: 0 0 auto; width: 28px; height: 28px; padding: 0; border: none; border-radius: 50%;
    background: transparent; color: var(--muted, #7d6b68); font-size: 1.35rem; line-height: 1; cursor: pointer;
    transition: background .2s, color .2s;
}
#toastNotification .toast-close:hover { background: var(--maroon-soft, #f3e6e3); color: var(--maroon, #801a24); }
#toastNotification.toast-notification::after {
    content: ""; position: absolute; left: 0; bottom: 0; width: 100%; height: 3px;
    background: var(--toast-accent); transform-origin: left; transform: scaleX(0);
}
#toastNotification.toast-show::after { animation: toastTimer var(--toast-duration) linear forwards; }
@keyframes toastTimer { from { transform: scaleX(1); } to { transform: scaleX(0); } }
@media (prefers-reduced-motion: reduce) {
    #toastNotification.toast-notification { transition: opacity .2s; }
    #toastNotification.toast-show::after { animation: none; }
}`;
    document.head.appendChild(style);
}

function ipakitaToast(message, type, title, duration) {
    const toast = document.getElementById('toastNotification');
    if (!toast) return;
    injectToastStyles();

    if (!TOAST_ICONS[type]) type = 'info';
    const ms = duration || (type === 'error' ? 5000 : 3500);

    // Build the content (message is set with textContent, so it is always safe)
    toast.innerHTML = '';
    const icon = document.createElement('span');
    icon.className = 'toast-icon';
    icon.innerHTML = TOAST_ICONS[type];

    const body = document.createElement('div');
    body.className = 'toast-body';
    const titleEl = document.createElement('strong');
    titleEl.className = 'toast-title';
    titleEl.textContent = title || TOAST_TITLES[type];
    const msgEl = document.createElement('span');
    msgEl.className = 'toast-message';
    msgEl.textContent = message;
    body.appendChild(titleEl);
    body.appendChild(msgEl);

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'toast-close';
    close.setAttribute('aria-label', 'Dismiss notification');
    close.innerHTML = '&times;';
    close.onclick = hideToast;

    toast.appendChild(icon);
    toast.appendChild(body);
    toast.appendChild(close);

    toast.className = 'toast-notification toast-' + type;
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
    toast.style.setProperty('--toast-duration', ms + 'ms');

    // Restart the show animation and progress bar if a toast is already visible
    void toast.offsetWidth;
    toast.classList.add('toast-show');

    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, ms);
}

function hideToast() {
    const toast = document.getElementById('toastNotification');
    clearTimeout(toastTimer);
    if (toast) toast.classList.remove('toast-show');
}

function queueToast(message, type, title, duration) {
    try {
        sessionStorage.setItem(TOAST_PENDING_KEY, JSON.stringify({ message, type, title, duration }));
    } catch (err) {}
}

function showPendingToast() {
    let data = null;
    try {
        data = JSON.parse(sessionStorage.getItem(TOAST_PENDING_KEY));
        sessionStorage.removeItem(TOAST_PENDING_KEY);
    } catch (err) { data = null; }
    if (data && data.message) {
        setTimeout(() => ipakitaToast(data.message, data.type, data.title, data.duration), 250);
    }
}

function buksanAuthModal(e) {
    if (e) e.stopPropagation();
    document.getElementById('profileDropdown').classList.remove('show-menu');
    document.getElementById('authModalOverlay').style.display = 'flex';
}
function isaraAuthModal() { document.getElementById('authModalOverlay').style.display = 'none'; }

function lipatForm(ipapakita, itatago) {
    document.getElementById(ipapakita).style.display = 'block';
    document.getElementById(itatago).style.display = 'none';
}
function pindotForgot() { lipatForm('forgotView', 'loginView'); }
// ========================================================
// RECENT ACTIVITY (real data, saved per user)
// ========================================================
const GAME_PAGES = {
    'trivia.html': 'Alamat at Pabula Trivia',
    'scramble.html': 'Wika Word Scramble',
    'mitolohiya-game.html': 'Mitolohiya Matching Game'
};

function activityKey(email) {
    return 'lastActivity_' + (email || '').toLowerCase();
}

// Call recordActivity('Game name') whenever someone plays something.
function recordActivity(gameName, verb) {
    if (localStorage.getItem('isLoggedIn') !== 'true') return;
    const email = localStorage.getItem('userEmail');
    if (!email || !gameName) return;
    localStorage.setItem(activityKey(email), JSON.stringify({ game: gameName, verb: verb || 'Played', time: Date.now() }));
}

// Records activity when someone clicks "Read ..." or "Start Quiz" on any card
document.addEventListener('click', function (e) {
    const link = e.target.closest ? e.target.closest('a') : null;
    if (!link) return;
    const card = link.closest('.reading-card, .poem-row-card, .essay-editorial-card');
    if (!card) return;
    const heading = card.querySelector('h3');
    if (!heading) return;

    const label = link.textContent.trim().toLowerCase();
    const title = heading.textContent.trim();
    if (label.indexOf('start') === 0) recordActivity(title, 'Played');
    else if (label.indexOf('read') === 0) recordActivity(title, 'Read');
});

function timeAgo(timestamp) {
    const seconds = Math.floor((Date.now() - timestamp) / 1000);
    if (seconds < 60) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return minutes + (minutes === 1 ? ' minute ago' : ' minutes ago');
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return hours + (hours === 1 ? ' hour ago' : ' hours ago');
    const days = Math.floor(hours / 24);
    if (days < 7) return days + (days === 1 ? ' day ago' : ' days ago');
    return new Date(timestamp).toLocaleDateString();
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function showRecentActivity(recentBox, email) {
    if (!recentBox) return;
    let activity = null;
    try { activity = JSON.parse(localStorage.getItem(activityKey(email))); } catch (err) { activity = null; }

    if (activity && activity.game && activity.time) {
        const verb = activity.verb || 'Played';
        recentBox.innerHTML =
            '<div class="act-item"><span class="act-ico" aria-hidden="true">' + (verb === 'Read' ? '📖' : '🎮') + '</span>' +
            '<div class="act-txt">' + escapeHtml(verb) + ' <strong>' + escapeHtml(activity.game) + '</strong>' +
            '<small>' + timeAgo(activity.time) + '</small></div></div>';
    } else {
        recentBox.textContent = "No activities recorded yet.";
    }
}
// ========================================================
// SCORES AND LEADERBOARD (shared online with Firebase)
//
// FIXES IN THIS VERSION:
//  1) PENDING QUEUE: a score is written to the browser first and put in a
//     queue (PENDING_KEY). It is removed only AFTER Firebase confirms it.
//     If the page changes before the upload finishes, the upload is retried
//     automatically on the next page load. (Old version lost these scores.)
//  2) MERGE, NOT OVERWRITE: refreshScores() now combines Firebase data with
//     this browser's data (best score wins) instead of replacing everything,
//     so a score that hasn't uploaded yet no longer disappears.
// ========================================================
const SCORE_KEY = 'lokalzineScores';
const PENDING_KEY = 'lokalzinePendingScores';

// Today's date in the Philippines (UTC+8) as YYYY-MM-DD.
function todayKey() {
    return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
}

// Loads firebase-scores.js only when needed. Returns null if it fails.
// (If it fails, the file name/path is wrong or the network is blocked.)
let cloudPromise = null;
function getCloud() {
    if (!cloudPromise) {
        cloudPromise = import('./firebase-scores.js').catch(err => {
            console.error('Firebase is not available (check file name firebase-scores.js):', err);
            cloudPromise = null; // allow retry later
            return null;
        });
    }
    return cloudPromise;
}

// Emails are never sent to the database. Each person gets a short
// anonymous ID made from their email instead.
async function hashEmail(email) {
    const data = new TextEncoder().encode((email || '').toLowerCase().trim());
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
}

// Returns the logged-in person's anonymous ID ('' if not logged in).
async function ensureUserKey() {
    const email = (localStorage.getItem('userEmail') || '').toLowerCase();
    if (localStorage.getItem('isLoggedIn') !== 'true' || !email) return '';
    if (localStorage.getItem('userKeyFor') !== email || !localStorage.getItem('userKey')) {
        try {
            localStorage.setItem('userKey', await hashEmail(email));
            localStorage.setItem('userKeyFor', email);
        } catch (err) { return ''; }
    }
    return localStorage.getItem('userKey');
}

// Only returns TODAY's scores (older days are ignored).
function loadScores() {
    try {
        const all = JSON.parse(localStorage.getItem(SCORE_KEY)) || [];
        const today = todayKey();
        return all.filter(s => s.day === today);
    } catch (err) { return []; }
}

// Combines two lists of score rows. For the same person + game, the BEST wins.
function mergeScores(a, b) {
    const map = {};
    a.concat(b).forEach(s => {
        if (!s || !s.user || !s.game) return;
        const k = s.user + '|' + s.game;
        const cur = map[k];
        if (!cur) { map[k] = Object.assign({}, s); return; }
        const plays = Math.max(cur.plays || 1, s.plays || 1);
        if (s.score > cur.score) map[k] = Object.assign({}, s, { plays: plays });
        else cur.plays = plays;
    });
    return Object.values(map);
}

// ---- Pending queue helpers ----
function loadPending() {
    try { return JSON.parse(localStorage.getItem(PENDING_KEY)) || []; }
    catch (err) { return []; }
}
function savePending(list) {
    localStorage.setItem(PENDING_KEY, JSON.stringify(list));
}
function addPending(item) {
    const list = loadPending();
    const same = list.find(p => p.user === item.user && p.game === item.game && p.day === item.day);
    if (!same) list.push(item);
    else if (item.score > same.score) { same.score = item.score; same.max = item.max; same.time = item.time; }
    savePending(list);
}

// Uploads everything waiting in the queue. Items are removed ONLY after
// Firebase confirms. Safe to call many times.
let flushing = null;
function flushPending() {
    if (flushing) return flushing;
    if (loadPending().length === 0) return Promise.resolve(0);

    flushing = (async () => {
        let sent = 0;
        const cloud = await getCloud();
        if (!cloud) return 0;

        const snapshot = loadPending();
        for (const p of snapshot) {
            try {
                await cloud.saveScoreOnline(p);
                // remove only this item (re-read in case new ones were added)
                savePending(loadPending().filter(x =>
                    !(x.user === p.user && x.game === p.game && x.day === p.day && x.score <= p.score)));
                sent++;
            } catch (err) {
                console.error('SAVE FAILED:', err.code, err.message);
            }
        }
        if (sent > 0) sessionStorage.removeItem('scoresRefreshedAt'); // force fresh board
        return sent;
    })().finally(() => { flushing = null; });

    return flushing;
}

// Tells the LokalZine server that a quiz was completed. The admin dashboard
// and the Plus progress report use this. It never blocks or breaks the game.
function reportPlay(game) {
    const token = localStorage.getItem('authToken');
    if (!token) return;
    try {
        fetch('/api/play', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
            body: JSON.stringify({ game: game }),
            keepalive: true
        }).catch(() => {});
    } catch (err) {}
}

// Call saveScore('Game name', points, maxPoints) when a game ends.
// Keeps each person's BEST score per game for today. Returns true right away.
// The browser copy and the queue are written IMMEDIATELY (before any await),
// so nothing is lost if the page changes right after.
function saveScore(game, score, max) {
    if (localStorage.getItem('isLoggedIn') !== 'true') return false;
    const email = (localStorage.getItem('userEmail') || '').toLowerCase();
    if (!email || !game || typeof score !== 'number') return false;

    const name = displayName(email);
    reportPlay(game);

    (async () => {
        // Use the saved ID right away if we have it (no waiting)
        const cachedOk = localStorage.getItem('userKeyFor') === email && localStorage.getItem('userKey');
        const user = cachedOk ? localStorage.getItem('userKey') : await ensureUserKey();
        if (!user) return;

        const day = todayKey();

        // 1) Save in this browser straight away
        const scores = loadScores();
        const existing = scores.find(s => s.user === user && s.game === game);
        if (!existing) {
            scores.push({ user: user, name: name, game: game, score: score, max: max, day: day, time: Date.now(), plays: 1 });
        } else {
            existing.plays = (existing.plays || 1) + 1;
            if (score > existing.score) {
                existing.score = score;
                existing.max = max;
                existing.time = Date.now();
            }
        }
        localStorage.setItem(SCORE_KEY, JSON.stringify(scores));
        localStorage.setItem('userName_' + user, name);

        // 2) Put it in the upload queue (survives page changes)
        addPending({ user, name, game, score, max, day, time: Date.now() });

        // 3) Try to upload now. If the page closes first, it retries next load.
        flushPending();
    })();

    return true;
}

// Gets today's latest scores from Firebase into this browser, then tells the
// page to redraw. Uploads pending scores FIRST so they are included.
async function refreshScores() {
    await flushPending();

    const last = Number(sessionStorage.getItem('scoresRefreshedAt') || 0);
    if (Date.now() - last > 20000) {
        const cloud = await getCloud();
        if (cloud) {
            try {
                const rows = await cloud.fetchAllScores();
                // MERGE with what this browser already has (never wipe it)
                const merged = mergeScores(rows, loadScores());
                localStorage.setItem(SCORE_KEY, JSON.stringify(merged));
                rows.forEach(r => { if (r.name) localStorage.setItem('userName_' + r.user, r.name); });
                sessionStorage.setItem('scoresRefreshedAt', String(Date.now()));
            } catch (err) { console.error('Could not load scores online:', err.code, err.message); }
        }
    }
    window.dispatchEvent(new Event('lokalzine-scores-updated'));
}

// Top 3 of each previous day (not including today). Returns [] if it fails.
async function getHistory(days) {
    const cloud = await getCloud();
    if (!cloud) return [];
    try { return await cloud.fetchHistory(days || 7); }
    catch (err) { console.error('Could not load history:', err.code, err.message); return []; }
}

// Remembers each account's name in this browser.
function saveName(email, name) {
    if (email && name) localStorage.setItem('userName_' + email.toLowerCase(), name.trim());
}

// Shows the person's name. Works with emails and with anonymous IDs.
function displayName(user) {
    const key = (user || '').toLowerCase();
    return localStorage.getItem('userName_' + key) || (key.indexOf('@') > -1 ? key.split('@')[0] : 'Player');
}

// game = 'all' for overall totals, or a game name for that game's board.
function getLeaderboard(game) {
    const scores = loadScores();

    if (!game || game === 'all') {
        const totals = {};
        scores.forEach(s => {
            if (!totals[s.user]) totals[s.user] = { user: s.user, score: 0, games: 0, time: s.time };
            totals[s.user].score += s.score;
            totals[s.user].games += 1;
            if (s.time > totals[s.user].time) totals[s.user].time = s.time;
        });
        return Object.values(totals).sort((a, b) => b.score - a.score || a.time - b.time);
    }

    return scores
        .filter(s => s.game === game)
        .sort((a, b) => b.score - a.score || a.time - b.time);
}

// "My Best Scores" list inside the profile dropdown
async function showMyScores() {
    const section = document.getElementById('scoresSection');
    const box = document.getElementById('myScoresBox');
    if (!section || !box) return;

    const key = await ensureUserKey();
    const mine = loadScores().filter(s => s.user === key);
    section.style.display = 'block';

    if (mine.length === 0) {
        box.innerHTML = '<div class="sc-empty">No scores yet today.<br><a href="quizzes.html">Play a quiz &rarr;</a></div>';
        return;
    }
    box.innerHTML = mine.map(s => {
        const pct = s.max ? Math.max(0, Math.min(100, Math.round(s.score / s.max * 100))) : 0;
        return '<div class="sc-item"><div class="sc-top"><span>' + escapeHtml(s.game) + '</span><strong>' + s.score + ' / ' + s.max + '</strong></div>' +
               '<div class="sc-bar"><i style="width:' + pct + '%"></i></div></div>';
    }).join('');
}

function hideMyScores() {
    const section = document.getElementById('scoresSection');
    if (section) section.style.display = 'none';
}
// ========================================================
// CONTROLLERS, PASSWORD TOGGLE AT LOGOUT SYSTEM (PART 2)
// ========================================================
function togglePassword(inputId, btnElement) {
    const passInput = document.getElementById(inputId);
    if (passInput.type === "password") {
        passInput.type = "text";
        btnElement.textContent = "Hide";
    } else {
        passInput.type = "password";
        btnElement.textContent = "Show";
    }
}

document.addEventListener("DOMContentLoaded", () => {
    // Show a toast that was queued before a page reload (login / logout)
    showPendingToast();

    const nakaLogIn = localStorage.getItem('isLoggedIn');

    // If this is a game page, log it as the person's latest activity
    const currentPage = window.location.pathname.split('/').pop();
    if (GAME_PAGES[currentPage]) recordActivity(GAME_PAGES[currentPage], 'Played');

    // On EVERY page: make sure the user ID is ready, and upload any
    // scores that were left in the queue (e.g. page changed too early).
    ensureUserKey().then(() => { flushPending(); });

    // Pages that show scores (quizzes page + account menu) load the latest from Firebase
    if (document.getElementById('leaderboard') || document.getElementById('myScoresBox')) {
        ensureUserKey().then(refreshScores);
    }

    const emailDisplay = document.getElementById('userEmailDisplay');
    const statusDot = document.getElementById('statusDot');
    const loginBtn = document.getElementById('loginActionBtn');
    const logoutBtn = document.getElementById('logoutActionBtn');
    const recentBox = document.getElementById('recentActivityBox');
    const activitySection = document.getElementById('activitySection');

    // Pages without the account menu (like the game pages) stop here
    if (!emailDisplay || !statusDot || !loginBtn || !logoutBtn || !activitySection) return;

    if (nakaLogIn === 'true') {
        const userEmail = localStorage.getItem('userEmail') || 'Active User';
        emailDisplay.textContent = displayName(userEmail);
        statusDot.classList.add('online');
        loginBtn.style.display = "none";
        logoutBtn.style.display = "block";
        activitySection.style.display = "block";
        showRecentActivity(recentBox, userEmail);
        showMyScores();
        window.addEventListener('lokalzine-scores-updated', showMyScores);
    } else {
        emailDisplay.textContent = "Guest User";
        statusDot.classList.remove('online');
        loginBtn.style.display = "block";
        logoutBtn.style.display = "none";
        activitySection.style.display = "none";
        hideMyScores();
    }
});

function toggleProfileMenu(e) { 
    if (e) e.stopPropagation();
    document.getElementById('profileDropdown').classList.toggle('show-menu'); 
}

// REGISTER HANDLER (stays on the form so the user can switch to Log In)
async function prosesoRegister() {
    const name = document.getElementById('signupName').value.trim();
    const email = document.getElementById('signupEmail').value.trim();
    const password = document.getElementById('signupPassword').value;

    if (!name || !email || !password) {
        ipakitaToast('Please fill in your name, email, and password.', 'warning', 'Missing information');
        return;
    }

    try {
        const response = await fetch('/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, email, password })
        });
        const result = await response.json();
        
        if (result.success) {
            saveName(email, name);
            ipakitaToast('Welcome to LokalZine! You can now log in with your new account.', 'success', 'Account created', 4500);
            
            document.getElementById('signupName').value = "";
            document.getElementById('signupEmail').value = "";
            document.getElementById('signupPassword').value = "";
        } else { 
            ipakitaToast(result.message || 'We could not create your account. Please try again.', 'error', 'Sign up failed');
        }
    } catch (err) { 
        ipakitaToast('Unable to reach the server. Please check your connection and try again.', 'error', 'Connection problem');
    }
}

// LOGIN HANDLER
async function prosesoLogin() {
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;

    if (!email || !password) {
        ipakitaToast('Please enter your email and password.', 'warning', 'Missing information');
        return;
    }

    try {
        const response = await fetch('/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });
        const result = await response.json();
        
        if (result.success) {
            localStorage.setItem('isLoggedIn', 'true');
            localStorage.setItem('userEmail', email);
            if (result.token) localStorage.setItem('authToken', result.token);
            saveName(email, result.name || (result.user && result.user.name));
            await ensureUserKey(); // ready the anonymous ID right at login

            // Show the welcome message on the reloaded page so it is never cut off
            const who = displayName(email);
            queueToast("You're logged in, and your scores and progress will now be saved.", 'success', 'Welcome back, ' + who + '!', 4000);
            isaraAuthModal();
            window.location.reload();
        } else { 
            ipakitaToast(result.message || 'The email or password you entered is incorrect.', 'error', 'Login failed');
        }
    } catch (err) { 
        ipakitaToast('Unable to reach the server. Please check your connection and try again.', 'error', 'Connection problem');
    }
}

// FORGOT PASSWORD HANDLER
function prosesoForgot() {
    const email = document.getElementById('forgotEmail').value.trim();
    if (!email) {
        ipakitaToast('Please enter the email address linked to your account.', 'warning', 'Email required');
        return;
    }
    ipakitaToast('If an account exists for ' + email + ', a reset link has been sent.', 'info', 'Check your inbox', 4500);
    document.getElementById('forgotEmail').value = "";
    setTimeout(() => { lipatForm('loginView', 'forgotView'); }, 2000);
}

function pindotLogOut(e) {
    if (e) e.stopPropagation();
    // Upload any waiting scores before the ID is removed
    flushPending();
    localStorage.removeItem('isLoggedIn'); 
    localStorage.removeItem('userEmail');
    localStorage.removeItem('authToken');
    localStorage.removeItem('userKey');
    localStorage.removeItem('userKeyFor');
    document.getElementById('profileDropdown').classList.remove('show-menu');

    queueToast('Come back anytime to keep reading and playing.', 'info', "You've been logged out", 3500);
    window.location.reload();
}

// CLICK CONTROLLER: close the profile menu when clicking outside it
window.addEventListener('click', (e) => {
    if (!e.target.closest('.profile-icon')) {
        const dropdown = document.getElementById('profileDropdown');
        if (dropdown && dropdown.classList.contains('show-menu')) { 
            dropdown.classList.remove('show-menu'); 
        }
    }   
});
