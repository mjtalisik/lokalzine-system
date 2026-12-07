// ========================================================
// MONETIZATION MODULE
// Load this AFTER script.js:  <script src="monetization.js"></script>
//
// 1) SPONSOR_CONFIG   : the partner shown on the home and quizzes pages
// 2) LZ               : small helper for talking to the server
// 3) Account menu     : Plus / Supporter badges and the Admin link
// 4) Page shell       : theme picker + account card for admin.html
// ========================================================

// ---------- EDIT THE SPONSOR HERE (one place for every page) ----------
const SPONSOR_CONFIG = {
    enabled: false,
    name: 'Partner Name',
    logoText: 'PN',
    tagline: 'Proudly supporting Filipino readers and learners.',
    url: 'https://example.com'
};

// ---------- Saves the login token from /login automatically, whichever page or form sent it ----------
(function () {
    const originalFetch = window.fetch;
    window.fetch = function (input, init) {
        const url = String(typeof input === 'string' ? input : (input && input.url) || '').split('?')[0];
        const promise = originalFetch.apply(this, arguments);
        if (!/\/login$/.test(url)) return promise;
        return promise.then(res => {
            if (!res.ok) return res;
            return res.clone().json().then(data => {
                if (data && data.token) localStorage.setItem('authToken', data.token);
                return res;
            }).catch(() => res);
        });
    };
})();

// ---------- Helper for the server (adds the login token automatically) ----------
const LZ = {
    offline: false,
    _me: null,

    token() { return localStorage.getItem('isLoggedIn') === 'true' ? (localStorage.getItem('authToken') || '') : ''; },
    loggedIn() { return localStorage.getItem('isLoggedIn') === 'true' && !!localStorage.getItem('userEmail'); },

    async api(url, options) {
        options = options || {};
        const headers = {};
        if (options.body) headers['Content-Type'] = 'application/json';
        if (LZ.token()) headers['Authorization'] = 'Bearer ' + LZ.token();
        try {
            const res = await fetch(url, {
                method: options.method || 'GET',
                headers: headers,
                body: options.body ? JSON.stringify(options.body) : undefined
            });
            const type = res.headers.get('content-type') || '';
            if (options.blob && res.ok && type.indexOf('application/json') === -1) {
                return { ok: true, status: res.status, blob: await res.blob() };
            }
            let data = {};
            try { data = await res.json(); } catch (err) { data = {}; }
            return { ok: res.ok, status: res.status, data: data };
        } catch (err) {
            return { ok: false, status: 0, data: {} };
        }
    },

    // The signed-in person as the server sees them (null if not signed in)
    me(force) {
        if (!LZ.token()) return Promise.resolve(null);
        if (force || !LZ._me) {
            LZ._me = LZ.api('/api/me').then(r => {
                if (r.status === 0) { LZ.offline = true; LZ._me = null; return null; }
                LZ.offline = false;
                return (r.ok && r.data.success) ? r.data : null;
            });
        }
        return LZ._me;
    },

    // Use before any action that needs an account. Returns the person, or null
    // after showing a message and opening the log in window.
    async requireSession(message) {
        const me = await LZ.me();
        if (me) return me;
        if (LZ.offline) {
            ipakitaToast('Unable to reach the server. Please check your connection and try again.', 'error', 'Connection problem');
            return null;
        }
        const wasLoggedIn = LZ.loggedIn();
        if (wasLoggedIn) {
            ['isLoggedIn', 'userEmail', 'authToken', 'userKey', 'userKeyFor'].forEach(k => localStorage.removeItem(k));
            LZ._me = null;
        }
        ipakitaToast(wasLoggedIn ? 'For your security, please log in once more to continue.' : (message || 'Please log in or create an account to continue.'), 'info', wasLoggedIn ? 'Session expired' : 'Log in to continue');
        if (typeof buksanAuthModal === 'function') buksanAuthModal();
        return null;
    },

    peso(amount) { return '\u20B1' + Number(amount || 0).toLocaleString('en-PH'); },
    date(ts) { return new Date(ts).toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Manila' }); },
    dateTime(ts) { return new Date(ts).toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' }); }
};

function lzEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
}
function lzSafeUrl(value) {
    try {
        const u = new URL(value);
        return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : '#';
    } catch (err) { return '#'; }
}

// ---------- Styles for sponsors and badges (carried here so every page looks right) ----------
function lzInjectStyles() {
    if (document.getElementById('lzMonetizationStyles')) return;
    const style = document.createElement('style');
    style.id = 'lzMonetizationStyles';
    style.textContent = `
.sponsor-strip[hidden], .sponsor-card[hidden] { display: none; }
.sponsor-strip { display: flex; justify-content: center; padding: 9px 16px; background: var(--paper, #fffdf9); border-bottom: 1px solid var(--line, #e6d9c2); }
.sponsor-link { display: inline-flex; align-items: center; gap: 10px; text-decoration: none; color: var(--ink-soft, #5a4a47); font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
.sponsor-label { font-size: .66rem; font-weight: 700; letter-spacing: 1.2px; text-transform: uppercase; color: var(--muted, #7d6b68); }
.sponsor-logo { display: inline-flex; align-items: center; justify-content: center; min-width: 26px; height: 26px; padding: 0 7px; border-radius: 8px; font-family: 'Georgia', 'Times New Roman', serif; font-weight: bold; font-size: .78rem; color: #fff; background: var(--btn, var(--maroon, #801a24)); }
.sponsor-name { font-family: 'Georgia', 'Times New Roman', serif; font-weight: bold; font-size: .95rem; color: var(--maroon, #801a24); }
.sponsor-link:hover .sponsor-name { text-decoration: underline; }
.sponsor-card { margin-top: 30px; display: flex; align-items: center; gap: 16px; padding: 18px 20px; background: var(--paper, #fffdf9); border: 1px solid var(--line, #e6d9c2); border-radius: 18px; }
.sponsor-card .sponsor-logo { flex: 0 0 auto; width: 52px; height: 52px; border-radius: 14px; font-size: 1.05rem; }
.sponsor-card-body { min-width: 0; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
.sponsor-card-body .sponsor-label { display: block; margin-bottom: 2px; }
.sponsor-card-body strong { display: block; font-family: 'Georgia', 'Times New Roman', serif; font-size: 1.08rem; color: var(--ink, #3b2321); }
.sponsor-card-body p { margin: 2px 0 0; font-size: .86rem; line-height: 1.45; color: var(--muted, #7d6b68); }
.sponsor-card-body a { display: inline-block; margin-top: 6px; font-size: .84rem; font-weight: 700; color: var(--maroon, #801a24); text-decoration: none; }
.sponsor-card-body a:hover { text-decoration: underline; }
.pd-badges { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.pd-badges:empty { display: none; }
.lz-badge { display: inline-flex; align-items: center; gap: 5px; padding: 3px 11px; border-radius: 999px; font-size: .66rem; font-weight: 700; letter-spacing: .9px; text-transform: uppercase; }
.lz-badge.plus { background: linear-gradient(135deg, #ecca75, #c9a24a); color: #3b2321; }
.lz-badge.supporter { background: rgba(255, 255, 255, .92); color: #5f1119; }
.pd-links a.pd-admin, .pd-links a.pd-plus { grid-column: 1 / -1; }
@media (max-width: 600px) {
    .sponsor-card { align-items: flex-start; padding: 16px; }
}`;
    document.head.appendChild(style);
}
lzInjectStyles();

// ---------- Sponsor placements (hidden for Plus members: ad-free reading) ----------
function lzRenderSponsors(me) {
    const strip = document.getElementById('sponsorStrip');
    const card = document.getElementById('sponsorCard');
    if (!strip && !card) return;

    const hidden = !SPONSOR_CONFIG.enabled || (me && me.plus);
    if (hidden) {
        if (strip) strip.hidden = true;
        if (card) card.hidden = true;
        return;
    }
    const url = lzSafeUrl(SPONSOR_CONFIG.url);

    if (strip) {
        strip.className = 'sponsor-strip';
        strip.innerHTML = '';
        const link = lzEl('a', 'sponsor-link');
        link.href = url; link.target = '_blank'; link.rel = 'sponsored noopener noreferrer';
        link.appendChild(lzEl('span', 'sponsor-label', 'Presented by'));
        link.appendChild(lzEl('span', 'sponsor-logo', SPONSOR_CONFIG.logoText));
        link.appendChild(lzEl('span', 'sponsor-name', SPONSOR_CONFIG.name));
        strip.appendChild(link);
        strip.hidden = false;
    }
    if (card) {
        card.className = 'sponsor-card';
        card.innerHTML = '';
        card.appendChild(lzEl('span', 'sponsor-logo', SPONSOR_CONFIG.logoText));
        const body = lzEl('div', 'sponsor-card-body');
        body.appendChild(lzEl('span', 'sponsor-label', 'Our partner'));
        body.appendChild(lzEl('strong', '', SPONSOR_CONFIG.name));
        if (SPONSOR_CONFIG.tagline) body.appendChild(lzEl('p', '', SPONSOR_CONFIG.tagline));
        const link = lzEl('a', '', 'Visit ' + SPONSOR_CONFIG.name);
        link.href = url; link.target = '_blank'; link.rel = 'sponsored noopener noreferrer';
        body.appendChild(link);
        card.appendChild(body);
        card.hidden = false;
    }
}

// ---------- Account menu: Plus / Supporter badges and the Admin link ----------
function lzRenderAccountExtras(me) {
    if (!me) return;

    const status = document.getElementById('pdStatus');
    if (status) {
        let box = document.getElementById('pdBadges');
        if (!box) {
            box = lzEl('div', 'pd-badges');
            box.id = 'pdBadges';
            status.insertAdjacentElement('afterend', box);
        }
        box.innerHTML = '';
        if (me.plus) box.appendChild(lzEl('span', 'lz-badge plus', 'Plus'));
        if (me.supporter) box.appendChild(lzEl('span', 'lz-badge supporter', 'Supporter'));
    }

    // A quiet way to find LokalZine Plus for people who are not members yet
    const linksBox = document.getElementById('pdLinks');
    if (linksBox && !me.plus && !document.getElementById('pdPlusLink')) {
        const plusLink = lzEl('a', 'pd-plus', '\u2B50 LokalZine Plus');
        plusLink.id = 'pdPlusLink';
        plusLink.href = 'index.html#plus';
        linksBox.appendChild(plusLink);
    }

    // The link is only a convenience. The server still checks admin status on every request.
    if (me.isAdmin && !document.getElementById('pdAdminLink')) {
        const link = lzEl('a', 'pd-admin', '\uD83D\uDCCA Admin Dashboard');
        link.id = 'pdAdminLink';
        link.href = 'admin.html';
        const links = document.getElementById('pdLinks');
        if (links) {
            links.appendChild(link);
        } else {
            const footer = document.querySelector('#profileDropdown .dropdown-footer');
            if (footer) { link.style.cssText = 'display:block;text-align:center;margin-bottom:8px;font-weight:700;color:var(--maroon);text-decoration:none;'; footer.insertBefore(link, footer.firstChild); }
        }
    }
}

// ---------- Page shell for plus.html and admin.html (index.html has its own copy of this) ----------
function lzInitShell() {
    // Theme picker (saves the choice in this browser)
    const THEME_COLORS = { maroon: '#801a24', night: '#221719', forest: '#2f6b3f', ocean: '#1f5f8b' };
    const themeBtn = document.getElementById('themeBtn');
    const themeMenu = document.getElementById('themeMenu');
    const themeOpts = document.querySelectorAll('.theme-option');

    function applyTheme(name, save) {
        if (!THEME_COLORS[name]) name = 'maroon';
        if (name === 'maroon') document.documentElement.removeAttribute('data-theme');
        else document.documentElement.setAttribute('data-theme', name);
        themeOpts.forEach(o => o.setAttribute('aria-checked', o.dataset.theme === name ? 'true' : 'false'));
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', THEME_COLORS[name]);
        if (save) { try { localStorage.setItem('lokalzine-theme', name); } catch (err) {} }
    }
    if (themeBtn && themeMenu) {
        let saved = 'maroon';
        try { saved = localStorage.getItem('lokalzine-theme') || 'maroon'; } catch (err) {}
        applyTheme(saved, false);
        const closeThemeMenu = () => { themeMenu.classList.remove('open'); themeBtn.setAttribute('aria-expanded', 'false'); };
        themeBtn.addEventListener('click', e => {
            e.stopPropagation();
            const open = themeMenu.classList.toggle('open');
            themeBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        });
        themeOpts.forEach(o => o.addEventListener('click', e => { e.stopPropagation(); applyTheme(o.dataset.theme, true); closeThemeMenu(); }));
        document.addEventListener('click', e => { if (!themeMenu.contains(e.target)) closeThemeMenu(); });
        document.addEventListener('keydown', e => { if (e.key === 'Escape') closeThemeMenu(); });
    }

    // Log in window: Enter submits, Esc or an outside click closes
    const overlay = document.getElementById('authModalOverlay');
    if (overlay) {
        document.querySelectorAll('.modal-form-element').forEach(box => {
            box.addEventListener('keydown', e => {
                if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
                    e.preventDefault();
                    const btn = box.querySelector('.modal-btn-submit');
                    if (btn) btn.click();
                }
            });
        });
        document.addEventListener('keydown', e => { if (e.key === 'Escape' && overlay.style.display === 'flex') isaraAuthModal(); });
        overlay.addEventListener('mousedown', e => { if (e.target === overlay) isaraAuthModal(); });
    }

    // Account menu card: avatar, name, email, today's numbers
    const pd = {
        avatar: document.getElementById('dropdownAvatar'),
        iconText: document.getElementById('profileIconText'),
        sub: document.getElementById('userEmailSub'),
        status: document.getElementById('pdStatus'),
        statusText: document.getElementById('pdStatusText'),
        stats: document.getElementById('pdStats'),
        links: document.getElementById('pdLinks'),
        guest: document.getElementById('guestPanel'),
        rank: document.getElementById('pdRank'),
        points: document.getElementById('pdPoints'),
        games: document.getElementById('pdGames'),
        name: document.getElementById('userEmailDisplay')
    };
    if (pd.avatar && pd.name) {
        async function updateProfileCard() {
            const loggedIn = localStorage.getItem('isLoggedIn') === 'true';
            const email = localStorage.getItem('userEmail') || '';
            if (!loggedIn || !email) {
                pd.avatar.textContent = '\uD83D\uDC64';
                pd.iconText.textContent = '\uD83D\uDC64';
                pd.iconText.classList.remove('is-initial');
                pd.name.textContent = 'Guest';
                pd.sub.textContent = 'Log in to save your progress';
                pd.status.classList.remove('online');
                pd.statusText.textContent = 'Guest';
                pd.stats.style.display = 'none';
                pd.links.style.display = 'none';
                pd.guest.style.display = 'block';
                return;
            }
            const name = displayName(email);
            const initial = (String(name).trim().charAt(0) || '?').toUpperCase();
            pd.avatar.textContent = initial;
            pd.iconText.textContent = initial;
            pd.iconText.classList.add('is-initial');
            pd.name.textContent = name;
            pd.sub.textContent = email;
            pd.status.classList.add('online');
            pd.statusText.textContent = 'Online';
            pd.guest.style.display = 'none';
            pd.stats.style.display = 'grid';
            pd.links.style.display = 'grid';
            try {
                const key = await ensureUserKey();
                const rows = getLeaderboard('all');
                const i = rows.findIndex(r => r.user === key);
                pd.rank.textContent = i === -1 ? '\u2014' : '#' + (i + 1);
                pd.points.textContent = i === -1 ? '0' : rows[i].score;
                pd.games.textContent = i === -1 ? '0' : rows[i].games;
            } catch (err) {}
        }
        updateProfileCard();
        window.addEventListener('lokalzine-scores-updated', updateProfileCard);
    }
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
            const dd = document.getElementById('profileDropdown');
            if (dd) dd.classList.remove('show-menu');
        }
    });
}

// ---------- Start ----------
document.addEventListener('DOMContentLoaded', async () => {
    if (document.body.hasAttribute('data-shell')) lzInitShell();
    const me = await LZ.me();
    lzRenderSponsors(me);
    lzRenderAccountExtras(me);
});
