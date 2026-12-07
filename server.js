const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// ========================================================
// SETTINGS
// ========================================================
const PORT = process.env.PORT || 3000;
const ROOT = __dirname;

// Used only when Firestore is not configured (these files are lost when Render restarts).
const DATA_DIR = process.env.DATA_DIR || __dirname;

// The admin account is created from these two environment variables.
// They are never written in any file the browser can read.
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';

// Durable storage: paste your Firebase service account JSON into this variable.
const SERVICE_ACCOUNT = readServiceAccount();
const GOOGLE_TOKEN_URL = process.env.LZ_TOKEN_URL || 'https://oauth2.googleapis.com/token';
const FIRESTORE_URL = process.env.LZ_FIRESTORE_URL || 'https://firestore.googleapis.com/v1';
const FIRESTORE_COLLECTION = 'lokalzine_server';

// Prices are decided here, never by the browser.
const PLANS = {
    monthly: { label: 'Monthly', amount: 49, days: 30 },
    yearly: { label: 'Yearly', amount: 499, days: 365 }
};
const CONTRIBUTION_MIN = 10;
const CONTRIBUTION_MAX = 10000;

const ALLOWED_GAMES = ['Alamat at Pabula Trivia', 'Wika Word Scramble', 'Mitolohiya Matching Game'];

// Study guide PDFs live in a "guides" folder next to this file.
const GUIDES = {
    stories: 'stories-study-guide.pdf',
    poems: 'poems-study-guide.pdf',
    essays: 'essays-study-guide.pdf'
};

const DAY = 86400000;

const mimeTypes = {
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'text/javascript',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2'
};

// These files are never sent to the browser.
const PRIVATE_FILES = new Set([
    path.basename(__filename).toLowerCase(),
    'users.json', 'store.json', 'subscriptions.json', 'contributions.json', 'plays.json',
    'package.json', 'package-lock.json'
]);

const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// Today's date in the Philippines (UTC+8) as YYYY-MM-DD.
function todayKey(ts) {
    return new Date((ts || Date.now()) + 8 * 3600000).toISOString().slice(0, 10);
}
function newId() { return crypto.randomBytes(8).toString('hex'); }

function readServiceAccount() {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!raw) return null;
    try {
        const sa = JSON.parse(raw);
        if (sa.client_email && sa.private_key && sa.project_id) {
            sa.private_key = String(sa.private_key).replace(/\\n/g, '\n');
            return sa;
        }
    } catch (err) { /* reported below */ }
    console.error('FIREBASE_SERVICE_ACCOUNT is set, but it is not a valid service account JSON.');
    return null;
}

// ========================================================
// STORAGE
// Firestore when configured (survives restarts), local files otherwise.
// ========================================================
let cloud = !!SERVICE_ACCOUNT;
let storageNote = '';

function loadFile(name, fallback) {
    try { return JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), 'utf8')); }
    catch (err) { return fallback; }
}
function saveFile(name, data) {
    const target = path.join(DATA_DIR, name);
    const temp = target + '.tmp';
    fs.writeFileSync(temp, JSON.stringify(data, null, 2));
    fs.renameSync(temp, target);
}

let accessToken = null;
let accessTokenExpiry = 0;

async function getAccessToken() {
    if (accessToken && Date.now() < accessTokenExpiry - 60000) return accessToken;
    const now = Math.floor(Date.now() / 1000);
    const enc = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
    const unsigned = enc({ alg: 'RS256', typ: 'JWT' }) + '.' + enc({
        iss: SERVICE_ACCOUNT.client_email,
        scope: 'https://www.googleapis.com/auth/datastore',
        aud: GOOGLE_TOKEN_URL, iat: now, exp: now + 3600
    });
    const signature = crypto.createSign('RSA-SHA256').update(unsigned).sign(SERVICE_ACCOUNT.private_key, 'base64url');
    const res = await fetch(GOOGLE_TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + unsigned + '.' + signature
    });
    if (!res.ok) throw new Error('Google sign-in failed (' + res.status + '): ' + (await res.text()).slice(0, 200));
    const data = await res.json();
    accessToken = data.access_token;
    accessTokenExpiry = Date.now() + (data.expires_in || 3600) * 1000;
    return accessToken;
}

function docUrl(name) {
    return FIRESTORE_URL + '/projects/' + SERVICE_ACCOUNT.project_id + '/databases/(default)/documents/' + FIRESTORE_COLLECTION + '/' + name;
}

async function cloudRead(name) {
    const res = await fetch(docUrl(name), { headers: { Authorization: 'Bearer ' + await getAccessToken() } });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error('Firestore read failed (' + res.status + '): ' + (await res.text()).slice(0, 200));
    const doc = await res.json();
    const text = doc.fields && doc.fields.json && doc.fields.json.stringValue;
    return text ? JSON.parse(text) : null;
}

async function cloudWrite(name, json) {
    const res = await fetch(docUrl(name), {
        method: 'PATCH',
        headers: { Authorization: 'Bearer ' + await getAccessToken(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: { json: { stringValue: json } } })
    });
    if (!res.ok) throw new Error('Firestore write failed (' + res.status + '): ' + (await res.text()).slice(0, 200));
}

async function loadData(name, fallback) {
    if (cloud) {
        const value = await cloudRead(name);
        return value === null ? fallback : value;
    }
    return loadFile(name + '.json', fallback);
}

// Writes are queued per document, and always send the latest state.
const latest = {};
const dirty = {};
const busy = {};
function saveData(name, data) {
    if (!cloud) { saveFile(name + '.json', data); return; }
    latest[name] = JSON.stringify(data);
    dirty[name] = true;
    pump(name);
}
async function pump(name) {
    if (busy[name]) return;
    busy[name] = true;
    try {
        while (dirty[name]) {
            dirty[name] = false;
            try { await cloudWrite(name, latest[name]); }
            catch (err) {
                console.error('Could not save "' + name + '":', err.message);
                dirty[name] = true;
                await sleep(5000);
            }
        }
    } finally { busy[name] = false; }
}

let users = [];
let store = { subscriptions: [], contributions: [], plays: [] };
function saveUsers() { saveData('users', users); }
function saveStore() {
    const names = arguments.length ? Array.prototype.slice.call(arguments) : ['subscriptions', 'contributions', 'plays'];
    names.forEach(n => saveData(n, store[n]));
}

// ========================================================
// PASSWORDS AND SESSIONS
// ========================================================
function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    return salt + ':' + crypto.scryptSync(password, salt, 64).toString('hex');
}
function verifyPassword(password, stored) {
    if (!stored || stored.indexOf(':') === -1) return false;
    const parts = stored.split(':');
    const known = Buffer.from(parts[1], 'hex');
    const test = crypto.scryptSync(password, parts[0], 64);
    return known.length === test.length && crypto.timingSafeEqual(known, test);
}

// The signing key stays the same after every restart, so people are not logged out.
function loadSecret() {
    if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
    if (ADMIN_PASSWORD) return crypto.createHash('sha256').update('lokalzine-session|' + ADMIN_EMAIL + '|' + ADMIN_PASSWORD).digest('hex');
    const file = path.join(DATA_DIR, '.session-secret');
    try { return fs.readFileSync(file, 'utf8').trim(); } catch (err) { /* create one below */ }
    const generated = crypto.randomBytes(32).toString('hex');
    try { fs.writeFileSync(file, generated, { mode: 0o600 }); } catch (err) { /* keep it in memory */ }
    return generated;
}
const SECRET = loadSecret();

// A signed token proves who the person is. Admin rights are always
// checked again in the user records, never read from the token.
function signToken(email) {
    const payload = Buffer.from(JSON.stringify({ e: email, x: Date.now() + 30 * DAY })).toString('base64url');
    const sig = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
    return payload + '.' + sig;
}
function readToken(token) {
    const parts = String(token || '').split('.');
    if (parts.length !== 2) return null;
    const expected = crypto.createHmac('sha256', SECRET).update(parts[0]).digest('base64url');
    const a = Buffer.from(parts[1]);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    try {
        const data = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
        return data.x > Date.now() ? data.e : null;
    } catch (err) { return null; }
}

// ========================================================
// USERS AND RECORDS
// ========================================================
function importLegacyUsers() {
    // Reads the old mga-user.txt (email|password|name) once and hashes the passwords.
    let text = '';
    try { text = fs.readFileSync(path.join(DATA_DIR, 'mga-user.txt'), 'utf8'); } catch (err) { /* no old file */ }
    const byEmail = {};
    text.split('\n').forEach(line => {
        if (!line.trim()) return;
        const parts = line.replace(/\r$/, '').split('|');
        const email = (parts[0] || '').trim().toLowerCase();
        const password = parts[1];
        if (!email || !password) return;
        const name = parts.slice(2).join('|').trim() || email.split('@')[0];
        byEmail[email] = { email, name, passwordHash: hashPassword(password), isAdmin: false, createdAt: Date.now() };
    });
    return Object.values(byEmail);
}

// Creates (or updates) the single admin account from the environment variables.
function ensureAdmin() {
    if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
        console.warn('ADMIN_EMAIL and ADMIN_PASSWORD are not set, so no admin account is available.');
        return;
    }
    let admin = users.find(u => u.email === ADMIN_EMAIL);
    if (!admin) {
        admin = { email: ADMIN_EMAIL, name: 'Administrator', passwordHash: hashPassword(ADMIN_PASSWORD), isAdmin: true, createdAt: Date.now() };
        users.push(admin);
    } else {
        admin.isAdmin = true;
        if (!verifyPassword(ADMIN_PASSWORD, admin.passwordHash)) admin.passwordHash = hashPassword(ADMIN_PASSWORD);
    }
    users.forEach(u => { if (u !== admin) u.isAdmin = false; });
    saveUsers();
}

const isRefunded = rec => rec.status === 'refunded';
const planLabel = key => has(PLANS, key) ? PLANS[key].label : key;
const sumAmount = list => list.filter(x => !isRefunded(x)).reduce((t, x) => t + x.amount, 0);

function activeSubscription(email) {
    const now = Date.now();
    return store.subscriptions
        .filter(s => s.email === email && !isRefunded(s) && s.expiresAt > now)
        .sort((a, b) => b.expiresAt - a.expiresAt)[0] || null;
}

function describeUser(user) {
    const sub = activeSubscription(user.email);
    const contributed = store.contributions.some(c => c.email === user.email && !isRefunded(c));
    return {
        success: true,
        email: user.email,
        name: user.name,
        isAdmin: !!user.isAdmin,
        plus: sub ? { active: true, plan: sub.plan, expiresAt: sub.expiresAt } : null,
        supporter: contributed || !!sub
    };
}

// ========================================================
// REQUEST HELPERS
// ========================================================
function sendJson(res, status, body) {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
}

function readBody(req) {
    return new Promise((resolve, reject) => {
        let body = '';
        req.on('data', chunk => {
            body += chunk;
            if (body.length > 100000) {
                const err = new Error('Request too large');
                err.code = 'TOO_LARGE';
                reject(err);
                req.destroy();
            }
        });
        req.on('end', () => {
            try { resolve(body ? JSON.parse(body) : {}); }
            catch (err) { err.code = 'BAD_JSON'; reject(err); }
        });
        req.on('error', reject);
    });
}

function getUser(req) {
    const header = req.headers['authorization'] || '';
    if (header.indexOf('Bearer ') !== 0) return null;
    const email = readToken(header.slice(7));
    return email ? (users.find(u => u.email === email) || null) : null;
}
function requireUser(req, res) {
    const user = getUser(req);
    if (!user) sendJson(res, 401, { success: false, message: 'Please log in to continue.' });
    return user;
}
// 401 if nobody is logged in, 403 if the person is not the admin.
function requireAdmin(req, res) {
    const user = requireUser(req, res);
    if (!user) return null;
    if (!user.isAdmin) {
        sendJson(res, 403, { success: false, message: 'Administrator access is required.' });
        return null;
    }
    return user;
}

// Slows down repeated wrong passwords (10 tries per 15 minutes).
const failures = new Map();
function isLocked(key) {
    const rec = failures.get(key);
    return !!rec && Date.now() - rec.start < 15 * 60000 && rec.count >= 10;
}
function noteFailure(key) {
    const rec = failures.get(key);
    if (!rec || Date.now() - rec.start >= 15 * 60000) failures.set(key, { start: Date.now(), count: 1 });
    else rec.count++;
}

// ========================================================
// ACCOUNT ROUTES
// ========================================================
async function handleRegister(req, res) {
    const data = await readBody(req);
    const name = String(data.name || '').trim();
    const email = String(data.email || '').trim().toLowerCase();
    const password = String(data.password || '');

    if (!name || name.length > 80) return sendJson(res, 400, { success: false, message: 'Please enter your name.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) return sendJson(res, 400, { success: false, message: 'Please enter a valid email address.' });
    if (password.length < 6 || password.length > 200) return sendJson(res, 400, { success: false, message: 'Your password must have at least 6 characters.' });
    if (users.some(u => u.email === email)) return sendJson(res, 409, { success: false, message: 'An account with this email already exists. Please log in instead.' });

    users.push({ email, name, passwordHash: hashPassword(password), isAdmin: false, createdAt: Date.now() });
    saveUsers();
    sendJson(res, 200, { success: true, message: 'Your account has been created.' });
}

async function handleLogin(req, res) {
    const data = await readBody(req);
    const email = String(data.email || '').trim().toLowerCase();
    const password = String(data.password || '');
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    const key = ip + '|' + email;

    if (isLocked(key)) return sendJson(res, 429, { success: false, message: 'Too many attempts. Please wait a few minutes and try again.' });

    const user = users.find(u => u.email === email);
    if (user && verifyPassword(password, user.passwordHash)) {
        failures.delete(key);
        return sendJson(res, 200, { success: true, message: 'Welcome back.', name: user.name, token: signToken(user.email) });
    }
    noteFailure(key);
    sendJson(res, 401, { success: false, message: 'Incorrect email or password.' });
}

function handleMe(req, res) {
    const user = requireUser(req, res);
    if (user) sendJson(res, 200, describeUser(user));
}

// ========================================================
// PLUS, CONTRIBUTIONS, PLAYS, MEMBER FEATURES
// ========================================================
async function handleSubscribe(req, res) {
    const user = requireUser(req, res);
    if (!user) return;
    const data = await readBody(req);
    if (!has(PLANS, data.plan)) return sendJson(res, 400, { success: false, message: 'Please choose a valid plan.' });

    const plan = PLANS[data.plan];
    const now = Date.now();
    const current = activeSubscription(user.email);
    const startsAt = current ? current.expiresAt : now; // renewing adds time to the end
    const sub = {
        id: newId(), email: user.email, name: user.name, plan: data.plan, amount: plan.amount,
        createdAt: now, startsAt: startsAt, expiresAt: startsAt + plan.days * DAY
    };
    store.subscriptions.push(sub);
    saveStore('subscriptions');
    sendJson(res, 200, { success: true, plan: sub.plan, amount: sub.amount, expiresAt: sub.expiresAt });
}

async function handleContribute(req, res) {
    const user = requireUser(req, res);
    if (!user) return;
    const data = await readBody(req);
    const amount = Number(data.amount);
    if (!Number.isInteger(amount) || amount < CONTRIBUTION_MIN || amount > CONTRIBUTION_MAX) {
        return sendJson(res, 400, { success: false, message: 'Please enter a whole amount between ₱' + CONTRIBUTION_MIN + ' and ₱' + CONTRIBUTION_MAX.toLocaleString('en-US') + '.' });
    }
    store.contributions.push({ id: newId(), email: user.email, name: user.name, amount: amount, createdAt: Date.now() });
    saveStore('contributions');
    sendJson(res, 200, { success: true, amount: amount });
}

async function handlePlay(req, res) {
    const user = requireUser(req, res);
    if (!user) return;
    const data = await readBody(req);
    if (ALLOWED_GAMES.indexOf(data.game) === -1) return sendJson(res, 400, { success: false });

    const now = Date.now();
    const last = store.plays[store.plays.length - 1];
    const duplicate = last && last.email === user.email && last.game === data.game && now - last.time < 3000;
    if (!duplicate) {
        store.plays.push({ email: user.email, game: data.game, day: todayKey(now), time: now });
        saveStore('plays');
    }
    sendJson(res, 200, { success: true });
}

function handleProgress(req, res) {
    const user = requireUser(req, res);
    if (!user) return;
    if (!activeSubscription(user.email)) return sendJson(res, 403, { success: false, message: 'Progress reports are available to LokalZine Plus members.' });

    const mine = store.plays.filter(p => p.email === user.email);
    const last7 = [];
    for (let i = 6; i >= 0; i--) {
        const day = todayKey(Date.now() - i * DAY);
        last7.push({ day: day, count: mine.filter(p => p.day === day).length });
    }
    sendJson(res, 200, {
        success: true,
        totalPlays: mine.length,
        byGame: ALLOWED_GAMES.map(g => ({ game: g, count: mine.filter(p => p.game === g).length })),
        last7: last7,
        lastPlayedAt: mine.length ? mine[mine.length - 1].time : null
    });
}

function handleGuide(req, res, slug) {
    const user = requireUser(req, res);
    if (!user) return;
    if (!activeSubscription(user.email)) return sendJson(res, 403, { success: false, message: 'Study guides are available to LokalZine Plus members.' });
    if (!has(GUIDES, slug)) return sendJson(res, 404, { success: false, message: 'That study guide does not exist.' });

    fs.readFile(path.join(ROOT, 'guides', GUIDES[slug]), (err, content) => {
        if (err) return sendJson(res, 404, { success: false, message: 'This guide is being prepared. Please check back soon.' });
        res.writeHead(200, {
            'Content-Type': 'application/pdf',
            'Content-Disposition': 'attachment; filename="' + GUIDES[slug] + '"',
            'Cache-Control': 'private, no-store'
        });
        res.end(content);
    });
}

// ========================================================
// ADMIN ROUTES (the server checks admin status itself)
// ========================================================
function allTransactions() {
    const subs = store.subscriptions.map(s => ({
        id: s.id, kind: 'subscription', name: s.name, email: s.email,
        type: (s.source === 'admin' ? 'Plus granted by admin' : 'Plus subscription') + ' (' + planLabel(s.plan) + ')',
        amount: s.amount, status: isRefunded(s) ? 'Refunded' : 'Completed', createdAt: s.createdAt
    }));
    const cons = store.contributions.map(c => ({
        id: c.id, kind: 'contribution', name: c.name, email: c.email, type: 'Contribution',
        amount: c.amount, status: isRefunded(c) ? 'Refunded' : 'Completed', createdAt: c.createdAt
    }));
    return subs.concat(cons).sort((a, b) => b.createdAt - a.createdAt);
}

function handleAdminStats(req, res) {
    if (!requireAdmin(req, res)) return;

    const subRevenue = sumAmount(store.subscriptions);
    const conRevenue = sumAmount(store.contributions);
    const members = new Set(store.subscriptions.filter(s => !isRefunded(s) && s.expiresAt > Date.now()).map(s => s.email));

    const counts = ALLOWED_GAMES.map(g => ({ game: g, count: store.plays.filter(p => p.game === g).length }));
    const top = counts.slice().sort((a, b) => b.count - a.count)[0];
    const transactions = allTransactions();

    const days = {};
    const order = [];
    for (let i = 13; i >= 0; i--) {
        const key = todayKey(Date.now() - i * DAY);
        days[key] = { day: key, subscriptions: 0, contributions: 0 };
        order.push(key);
    }
    store.subscriptions.forEach(s => { const k = todayKey(s.createdAt); if (days[k] && !isRefunded(s)) days[k].subscriptions += s.amount; });
    store.contributions.forEach(c => { const k = todayKey(c.createdAt); if (days[k] && !isRefunded(c)) days[k].contributions += c.amount; });

    sendJson(res, 200, {
        success: true,
        storage: cloud ? 'firestore' : 'file',
        storageNote: storageNote,
        revenue: { total: subRevenue + conRevenue, subscriptions: subRevenue, contributions: conRevenue },
        plusMembers: members.size,
        registeredUsers: users.filter(u => !u.isAdmin).length,
        quizzesPlayed: store.plays.length,
        popularGame: top && top.count > 0 ? top : null,
        games: counts,
        transactionCount: transactions.length,
        recent: transactions.slice(0, 200),
        revenueByDay: order.map(k => days[k])
    });
}

function handleAdminUsers(req, res) {
    if (!requireAdmin(req, res)) return;
    const list = users.filter(u => !u.isAdmin).map(u => {
        const sub = activeSubscription(u.email);
        return {
            name: u.name, email: u.email, createdAt: u.createdAt,
            plus: sub ? { plan: sub.plan, expiresAt: sub.expiresAt } : null,
            contributed: sumAmount(store.contributions.filter(c => c.email === u.email)),
            plays: store.plays.filter(p => p.email === u.email).length
        };
    }).sort((a, b) => b.createdAt - a.createdAt);
    sendJson(res, 200, { success: true, users: list });
}

async function handleAdminRefund(req, res) {
    if (!requireAdmin(req, res)) return;
    const data = await readBody(req);
    const id = String(data.id || '');

    let record = store.subscriptions.find(s => s.id === id);
    let table = 'subscriptions';
    if (!record) { record = store.contributions.find(c => c.id === id); table = 'contributions'; }
    if (!record) return sendJson(res, 404, { success: false, message: 'That transaction could not be found.' });
    if (isRefunded(record)) return sendJson(res, 400, { success: false, message: 'That transaction is already refunded.' });

    record.status = 'refunded';
    record.refundedAt = Date.now();
    if (table === 'subscriptions' && record.expiresAt > Date.now()) record.expiresAt = Date.now();
    saveStore(table);
    sendJson(res, 200, { success: true, message: 'The transaction was marked as refunded.' });
}

async function handleAdminGrant(req, res) {
    if (!requireAdmin(req, res)) return;
    const data = await readBody(req);
    const email = String(data.email || '').trim().toLowerCase();
    const target = users.find(u => u.email === email && !u.isAdmin);
    if (!target) return sendJson(res, 404, { success: false, message: 'That user could not be found.' });
    if (!has(PLANS, data.plan)) return sendJson(res, 400, { success: false, message: 'Please choose a valid plan.' });

    const now = Date.now();
    const current = activeSubscription(email);
    const startsAt = current ? current.expiresAt : now;
    store.subscriptions.push({
        id: newId(), email: email, name: target.name, plan: data.plan, amount: 0, source: 'admin',
        createdAt: now, startsAt: startsAt, expiresAt: startsAt + PLANS[data.plan].days * DAY
    });
    saveStore('subscriptions');
    sendJson(res, 200, { success: true, message: 'LokalZine Plus was granted to ' + target.name + '.' });
}

async function handleAdminRevoke(req, res) {
    if (!requireAdmin(req, res)) return;
    const data = await readBody(req);
    const email = String(data.email || '').trim().toLowerCase();
    const now = Date.now();
    const active = store.subscriptions.filter(s => s.email === email && !isRefunded(s) && s.expiresAt > now);
    if (!active.length) return sendJson(res, 400, { success: false, message: 'That user has no active Plus membership.' });

    active.forEach(s => { s.expiresAt = now; });
    saveStore('subscriptions');
    sendJson(res, 200, { success: true, message: 'Plus access was ended for that user.' });
}

async function handleAdminDeleteUser(req, res) {
    if (!requireAdmin(req, res)) return;
    const data = await readBody(req);
    const email = String(data.email || '').trim().toLowerCase();
    const index = users.findIndex(u => u.email === email && !u.isAdmin);
    if (index === -1) return sendJson(res, 404, { success: false, message: 'That user could not be found.' });

    const removed = users.splice(index, 1)[0];
    const now = Date.now();
    store.subscriptions.forEach(s => { if (s.email === email && s.expiresAt > now) s.expiresAt = now; });
    saveUsers();
    saveStore('subscriptions');
    sendJson(res, 200, { success: true, message: removed.name + ' was removed. Their transaction history is kept for your records.' });
}

async function handleAdminReset(req, res) {
    if (!requireAdmin(req, res)) return;
    const data = await readBody(req);
    if (data.confirm !== 'RESET') return sendJson(res, 400, { success: false, message: 'Confirmation text did not match.' });

    // Accounts are kept. Only subscriptions, contributions and play records are cleared.
    store.subscriptions = [];
    store.contributions = [];
    store.plays = [];
    saveStore();
    sendJson(res, 200, { success: true, message: 'Subscriptions, contributions and play records were cleared.' });
}

// ========================================================
// STATIC FILES (HTML, CSS, JS and images only)
// ========================================================
function notFound(res) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Page not found.');
}

function serveStatic(pathname, res) {
    let rel;
    try { rel = decodeURIComponent(pathname); } catch (err) { return notFound(res); }
    if (rel === '/') rel = '/index.html';
    // The Plus page now lives on the home page
    if (rel === '/plus.html') { res.writeHead(301, { Location: '/#plus' }); return res.end(); }

    const filePath = path.join(ROOT, rel);
    if (filePath.indexOf(ROOT + path.sep) !== 0) return notFound(res);

    const parts = rel.split('/').filter(Boolean);
    const blocked = parts.some(p => p.charAt(0) === '.') ||
        PRIVATE_FILES.has(path.basename(filePath).toLowerCase()) ||
        parts[0] === 'guides' || parts[0] === 'node_modules';
    const contentType = mimeTypes[path.extname(filePath).toLowerCase()];
    if (blocked || !contentType) return notFound(res);

    fs.readFile(filePath, (err, content) => {
        if (err) {
            if (err.code === 'ENOENT' || err.code === 'EISDIR') return notFound(res);
            res.writeHead(500, { 'Content-Type': 'text/plain' });
            return res.end('A server error occurred.');
        }
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(content);
    });
}

// ========================================================
// SERVER
// ========================================================
const server = http.createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (req.method === 'OPTIONS') {
        res.writeHead(200);
        res.end();
        return;
    }

    let pathname;
    try { pathname = new URL(req.url, 'http://' + (req.headers.host || 'localhost')).pathname; }
    catch (err) { return sendJson(res, 400, { success: false, message: 'Bad request.' }); }

    try {
        if (req.method === 'POST') {
            if (pathname === '/register') return await handleRegister(req, res);
            if (pathname === '/login') return await handleLogin(req, res);
            if (pathname === '/api/subscribe') return await handleSubscribe(req, res);
            if (pathname === '/api/contribute') return await handleContribute(req, res);
            if (pathname === '/api/play') return await handlePlay(req, res);
            if (pathname === '/admin/refund') return await handleAdminRefund(req, res);
            if (pathname === '/admin/grant') return await handleAdminGrant(req, res);
            if (pathname === '/admin/revoke') return await handleAdminRevoke(req, res);
            if (pathname === '/admin/delete-user') return await handleAdminDeleteUser(req, res);
            if (pathname === '/admin/reset') return await handleAdminReset(req, res);
            return sendJson(res, 404, { success: false, message: 'Not found.' });
        }
        if (req.method === 'GET') {
            if (pathname === '/api/plans') return sendJson(res, 200, { success: true, plans: PLANS });
            if (pathname === '/api/me') return handleMe(req, res);
            if (pathname === '/api/progress') return handleProgress(req, res);
            if (pathname.indexOf('/api/guides/') === 0) return handleGuide(req, res, pathname.slice('/api/guides/'.length));
            if (pathname === '/admin/stats') return handleAdminStats(req, res);
            if (pathname === '/admin/users') return handleAdminUsers(req, res);
            if (pathname.indexOf('/api/') === 0 || pathname.indexOf('/admin/') === 0) return sendJson(res, 404, { success: false, message: 'Not found.' });
            return serveStatic(pathname, res);
        }
        res.writeHead(404);
        res.end('Page not found.');
    } catch (err) {
        if (res.headersSent) return;
        if (err && err.code === 'BAD_JSON') return sendJson(res, 400, { success: false, message: 'The request could not be read.' });
        if (err && err.code === 'TOO_LARGE') return sendJson(res, 413, { success: false, message: 'The request is too large.' });
        console.error(err);
        sendJson(res, 500, { success: false, message: 'A server error occurred. Please try again.' });
    }
});

// ========================================================
// START
// ========================================================
async function start() {
    fs.mkdirSync(DATA_DIR, { recursive: true });

    if (cloud) {
        try {
            await cloudRead('users'); // proves the key and the database both work
            console.log('Storage: Firestore (data survives restarts).');
        } catch (err) {
            cloud = false;
            storageNote = 'Firestore could not be reached: ' + err.message;
            console.error('Firestore could not be reached, so temporary local files are being used instead.', err.message);
        }
    }
    if (!cloud) {
        if (!storageNote) storageNote = 'FIREBASE_SERVICE_ACCOUNT is not set.';
        console.warn('Storage: local files. Accounts and records are lost when the server restarts.');
    }

    const savedUsers = await loadData('users', null);
    if (savedUsers) users = savedUsers;
    else { users = importLegacyUsers(); saveUsers(); }

    const legacyStore = loadFile('store.json', {});
    store.subscriptions = await loadData('subscriptions', legacyStore.subscriptions || []);
    store.contributions = await loadData('contributions', legacyStore.contributions || []);
    store.plays = await loadData('plays', legacyStore.plays || []);

    ensureAdmin();

    server.listen(PORT, () => {
        console.log(`LokalZine server is running on port ${PORT}`);
    });
}

// Give pending saves a moment to finish when Render stops the server.
process.on('SIGTERM', async () => {
    const started = Date.now();
    while (Object.keys(busy).some(k => busy[k]) && Date.now() - started < 8000) await sleep(100);
    process.exit(0);
});

start().catch(err => {
    console.error('The server could not start:', err);
    process.exit(1);
});
