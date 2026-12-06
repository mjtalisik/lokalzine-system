// ========================================================
// FIREBASE: shared quiz scores for LokalZine
// Put this file in the SAME folder as script.js and quizzes.html
//
// DAILY LEADERBOARD: every score is saved with the day it was earned
// (Philippine time). The board only shows TODAY's scores, and
// fetchHistory() gives the top 3 of each previous day.
// ========================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, collection, doc, getDocs, runTransaction, query, limit, where }
    from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// >>> PASTE YOUR OWN CONFIG HERE (Firebase console > Project settings > Your apps > Config)
// Replace everything between the { } with your values. Keep the quotes.
const firebaseConfig = {
  apiKey: "AIzaSyBB6HpYsWqxhyHSfaup_EtYzoK3VLPYRho",
  authDomain: ["lokalzine-54e70", "firebaseapp.com"].join("."),
  projectId: "lokalzine-54e70",
  storageBucket: "lokalzine-54e70.firebasestorage.app",
  messagingSenderId: "940799854197",
  appId: "1:940799854197:web:ce7b521358b50bed81da3c",
  measurementId: "G-0K4LQNLWXD"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// Today's date in the Philippines (UTC+8) as YYYY-MM-DD
function dayKey(ms = Date.now()) {
    return new Date(ms + 8 * 3600000).toISOString().slice(0, 10);
}

// The day is part of the document ID, so every day starts fresh
function docId(day, user, game) {
    return day + '_' + user + '_' + game.replace(/[^A-Za-z0-9]+/g, '-');
}

// Saves one person's score for TODAY. Keeps their BEST score per game per day.
export async function saveScoreOnline({ user, name, game, score, max }) {
    const day = dayKey();
    const ref = doc(db, 'scores', docId(day, user, game));
    const safeName = String(name || 'Player').slice(0, 60);
    await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        const now = Date.now();
        if (!snap.exists()) {
            tx.set(ref, { day, user, name: safeName, game, score, max, time: now, plays: 1 });
        } else {
            const old = snap.data();
            const better = score > old.score;
            tx.set(ref, {
                day, user, name: safeName, game,
                score: better ? score : old.score,
                max: better ? max : old.max,
                time: better ? now : old.time,
                plays: (old.plays || 1) + 1
            });
        }
    });
}

// Gets only TODAY's scores for the leaderboard.
// (Name kept the same so script.js does not need to change.)
export async function fetchAllScores() {
    const snap = await getDocs(query(
        collection(db, 'scores'),
        where('day', '==', dayKey()),
        limit(1000)
    ));
    return snap.docs.map(d => d.data());
}

// Top 3 players (overall) for each of the last N days, NOT counting today.
export async function fetchHistory(days = 7) {
    const snap = await getDocs(query(
        collection(db, 'scores'),
        where('day', '>=', dayKey(Date.now() - days * 86400000)),
        where('day', '<', dayKey()),
        limit(3000)
    ));

    const byDay = {};
    snap.docs.forEach(d => {
        const r = d.data();
        if (!byDay[r.day]) byDay[r.day] = {};
        if (!byDay[r.day][r.user]) byDay[r.day][r.user] = { user: r.user, name: r.name, score: 0, time: 0 };
        const u = byDay[r.day][r.user];
        u.score += r.score;
        if (r.time > u.time) u.time = r.time;
    });

    return Object.keys(byDay).sort().reverse().map(day => ({
        day,
        top: Object.values(byDay[day])
            .sort((a, b) => b.score - a.score || a.time - b.time)
            .slice(0, 3)
    }));
}
