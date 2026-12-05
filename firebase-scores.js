// ========================================================
// FIREBASE: shared quiz scores for LokalZine
// Put this file in the SAME folder as script.js and quizzes.html
// ========================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, collection, doc, getDocs, runTransaction, query, limit }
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

function docId(user, game) {
    return user + '_' + game.replace(/[^A-Za-z0-9]+/g, '-');
}

// Saves one person's score. Keeps their BEST score per game and counts plays.
export async function saveScoreOnline({ user, name, game, score, max }) {
    const ref = doc(db, 'scores', docId(user, game));
    const safeName = String(name || 'Player').slice(0, 60);
    await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        const now = Date.now();
        if (!snap.exists()) {
            tx.set(ref, { user, name: safeName, game, score, max, time: now, plays: 1 });
        } else {
            const old = snap.data();
            const better = score > old.score;
            tx.set(ref, {
                user, name: safeName, game,
                score: better ? score : old.score,
                max: better ? max : old.max,
                time: better ? now : old.time,
                plays: (old.plays || 1) + 1
            });
        }
    });
}

// Gets everyone's scores for the leaderboard.
export async function fetchAllScores() {
    const snap = await getDocs(query(collection(db, 'scores'), limit(1000)));
    return snap.docs.map(d => d.data());
}
