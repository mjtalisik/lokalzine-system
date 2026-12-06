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

function ipakitaToast(mensahe) {
    const toast = document.getElementById('toastNotification');
    if (!toast) return;
    toast.textContent = mensahe;
    toast.classList.add('toast-show');
    setTimeout(() => { toast.classList.remove('toast-show'); }, 3000);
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
// (stories, poems, essays, quizzes), so it works even if the next page
// does not load this script.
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
// The browser keeps a copy (SCORE_KEY) so pages load fast and
// still work if Firebase can't be reached.
//
// DAILY RESET: every score is stamped with today's date
// (Philippine time). The leaderboard only shows today's scores,
// so it starts fresh every midnight. Older days are kept in
// Firebase and shown as "Past Champions" (see getHistory).
// ========================================================
const SCORE_KEY = 'lokalzineScores';

// Today's date in the Philippines (UTC+8) as YYYY-MM-DD.
// The leaderboard resets when this changes.
function todayKey() {
    return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
}

// Loads firebase-scores.js only when needed. Returns null if it fails.
let cloudPromise = null;
function getCloud() {
    if (!cloudPromise) {
        cloudPromise = import('./firebase-scores.js').catch(err => {
            console.warn('Firebase is not available:', err);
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

// Call saveScore('Game name', points, maxPoints) when a game ends.
// Keeps each person's BEST score per game for today. Returns true right away;
// the online save finishes in the background.
function saveScore(game, score, max) {
    if (localStorage.getItem('isLoggedIn') !== 'true') return false;
    const email = localStorage.getItem('userEmail');
    if (!email || !game || typeof score !== 'number') return false;

    const name = displayName(email);

    (async () => {
        const user = await ensureUserKey();
        if (!user) return;

        // 1) Save in this browser straight away
        const scores = loadScores();
        const existing = scores.find(s => s.user === user && s.game === game);
        if (!existing) {
            scores.push({ user: user, name: name, game: game, score: score, max: max, day: todayKey(), time: Date.now(), plays: 1 });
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

        // 2) Save online so everyone can see it
        const cloud = await getCloud();
        if (cloud) {
            try { await cloud.saveScoreOnline({ user, name, game, score, max }); }
            catch (err) { console.warn('Could not save score online:', err); }
        }
    })();

    return true;
}

// Gets today's latest scores from Firebase into this browser, then tells the
// page to redraw. Skips if it already refreshed in the last 20 seconds.
async function refreshScores() {
    const last = Number(sessionStorage.getItem('scoresRefreshedAt') || 0);
    if (Date.now() - last > 20000) {
        const cloud = await getCloud();
        if (cloud) {
            try {
                const rows = await cloud.fetchAllScores();
                localStorage.setItem(SCORE_KEY, JSON.stringify(rows));
                rows.forEach(r => { if (r.name) localStorage.setItem('userName_' + r.user, r.name); });
                sessionStorage.setItem('scoresRefreshedAt', String(Date.now()));
            } catch (err) { console.warn('Could not load scores online:', err); }
        }
    }
    window.dispatchEvent(new Event('lokalzine-scores-updated'));
}

// Top 3 of each previous day (not including today). Returns [] if it fails.
async function getHistory(days) {
    const cloud = await getCloud();
    if (!cloud) return [];
    try { return await cloud.fetchHistory(days || 7); }
    catch (err) { console.warn('Could not load history:', err); return []; }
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
    const nakaLogIn = localStorage.getItem('isLoggedIn');

    // If this is a game page, log it as the person's latest activity
    const currentPage = window.location.pathname.split('/').pop();
    if (GAME_PAGES[currentPage]) recordActivity(GAME_PAGES[currentPage], 'Played');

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

// HANDLER PARA SA REGISTER: WALANG AUTO-CLOSE AT WALANG LIPAT VIEW
async function prosesoRegister() {
    const name = document.getElementById('signupName').value;
    const email = document.getElementById('signupEmail').value;
    const password = document.getElementById('signupPassword').value;

    if (!name || !email || !password) {
        ipakitaToast('⚠️ Pakisagutan ang lahat ng fields, boi!');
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
            ipakitaToast('✨ Rehistrado ka na, boi! Pwede mo nang pindutin ang Mag-log in dito sa ilalim.');
            
            document.getElementById('signupName').value = "";
            document.getElementById('signupEmail').value = "";
            document.getElementById('signupPassword').value = "";
        } else { 
            ipakitaToast('❌ Error: ' + result.message); 
        }
    } catch (err) { 
        ipakitaToast('⚠️ Hindi makakonekta sa backend server!'); 
    }
}

// HANDLER PARA SA LOGIN (SELYADO NA ANG MGA BRACKETS, BOI)
async function prosesoLogin() {
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;

    if (!email || !password) {
        ipakitaToast('⚠️ Pakisulat ang iyong email at password, boi!');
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
            saveName(email, result.name || (result.user && result.user.name));
            ipakitaToast('🎉 Pasok ka, boi! Welcome sa LokalZine.');
            isaraAuthModal();
            setTimeout(() => { window.location.reload(); }, 1500);
        } else { 
            ipakitaToast('❌ Maling email o password, boi!'); 
        }
    } catch (err) { 
        ipakitaToast('⚠️ Hindi makakonekta sa server!'); 
    }
}

// HANDLER PARA SA FORGOT PASSWORD
function prosesoForgot() {
    const email = document.getElementById('forgotEmail').value;
    if (!email) {
        ipakitaToast('⚠️ Isulat mo muna ang email mo, boi!');
        return;
    }
    ipakitaToast('📧 Reset link sent to ' + email + ', boi!');
    document.getElementById('forgotEmail').value = "";
    setTimeout(() => { lipatForm('loginView', 'forgotView'); }, 2000);
}

function pindotLogOut(e) {
    if (e) e.stopPropagation();
    localStorage.removeItem('isLoggedIn'); 
    localStorage.removeItem('userEmail');
    localStorage.removeItem('userKey');
    localStorage.removeItem('userKeyFor');
    document.getElementById('profileDropdown').classList.remove('show-menu');
    ipakitaToast('👋 Naka-Log Out ka na, boi!');
    setTimeout(() => { window.location.reload(); }, 1500);
}

// FIXED: CHROME CHROME PROTECTION CLICK CONTROLLER
window.addEventListener('click', (e) => {
    // Isasara lang ang profile header menu kapag labas nito ang kinlik
    if (!e.target.closest('.profile-icon')) {
        const dropdown = document.getElementById('profileDropdown');
        if (dropdown && dropdown.classList.contains('show-menu')) { 
            dropdown.classList.remove('show-menu'); 
        }
    }   
});
