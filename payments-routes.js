/* LokalZine Plus: payment requests + admin approval (Express routes)

   HOW TO USE
   1) In your server file:
        const payments = require('./payments-routes');
        app.use(payments({ store, requireAuth, requireAdmin, activatePlus, markSupporter }));
   2) REMOVE or LOCK your old open routes, otherwise anyone can still get Plus / the badge for free:
        app.post('/api/subscribe',  (req, res) => res.status(403).json({ message: 'Payment required.' }));
        app.post('/api/contribute', (req, res) => res.status(403).json({ message: 'Payment required.' }));
   3) Connect the 3 adapters below to YOUR database/auth (I can fill these in if you tell me
      what you use: SQLite, MongoDB, Postgres...).

   ADAPTERS
   requireAuth(req,res,next)  -> sets req.user = { id, email, name }, 401 if not logged in
   requireAdmin(req,res,next) -> 403 unless the user is an admin (reuse your existing admin check)
   markSupporter(userId, amount) -> adds the Supporter badge (and totals the amount) for the user
   activatePlus(userId, planKey, days) -> sets/extends the user's Plus.
        Extend from the LATER of (now, current expiry):
          const base = Math.max(Date.now(), currentExpiry || 0);
          expiresAt = base + days * 86400000;
   store (table/collection "payments"):
        insert(doc) -> doc with id
        findById(id)
        listByUser(userId)            newest first
        listAll(status|null)          newest first
        referenceExists(reference)    true if any payment already used this reference
        update(id, patch)
*/
const express = require('express');

const PLANS = { monthly: { amount: 49, days: 30, name: 'Monthly' }, yearly: { amount: 499, days: 365, name: 'Yearly' } };
// EDIT to your real accounts. Shown to users on the payment step.
const METHODS = [
    { id: 'gcash', label: 'GCash', accountName: 'LokalZine', accountNumber: '09XX XXX XXXX', note: 'Send the exact amount, then copy the Ref. No. from your receipt.' },
    { id: 'maya', label: 'Maya', accountName: 'LokalZine', accountNumber: '09XX XXX XXXX', note: 'Send the exact amount, then copy the Reference ID from your receipt.' },
    { id: 'bank', label: 'Bank transfer', accountName: 'LokalZine', accountNumber: '0000 0000 0000', note: 'Use the transaction reference number from your bank receipt.' }
];

module.exports = function ({ store, requireAuth, requireAdmin, activatePlus, markSupporter }) {
    const r = express.Router();
    r.use(express.json({ limit: '10kb' }));

    const pub = p => ({
        id: p.id, kind: p.kind || 'plus', plan: p.plan, amount: p.amount, method: p.method, reference: p.reference,
        status: p.status, reason: p.reason || '', createdAt: p.createdAt, seen: p.status === 'approved'
    });

    r.get('/api/payment-info', (req, res) => res.json({ methods: METHODS }));

    /* user submits a payment (Plus plan OR a contribution): creates a PENDING request, activates nothing */
    r.post('/api/payments', requireAuth, async (req, res) => {
        try {
            const { kind, plan, method, reference, senderName } = req.body || {};
            const isSupport = kind === 'support';
            let amount, days = 0, planKey;
            if (isSupport) {
                amount = Number(req.body.amount);
                if (!Number.isInteger(amount) || amount < 10 || amount > 10000)
                    return res.status(400).json({ message: 'Enter a whole amount from 10 to 10,000.' });
                planKey = 'support';
            } else {
                const p = PLANS[plan];
                if (!p) return res.status(400).json({ message: 'Choose a valid plan.' });
                amount = p.amount; days = p.days; planKey = plan;   // price comes from the server, never the browser
            }
            if (!['gcash', 'maya', 'maribank'].includes(method)) return res.status(400).json({ message: 'Invalid payment method.' });
            const ref = String(reference || '').trim();
            if (ref && !/^[A-Za-z0-9-]{6,30}$/.test(ref)) return res.status(400).json({ message: 'The reference number is not valid. You can leave it empty.' });
            const name = String(senderName || '').trim().slice(0, 60);
            if (name.length < 2) return res.status(400).json({ message: 'Enter the sender name.' });

            const mine = await store.listByUser(req.user.id);
            if (mine.some(x => x.status === 'pending'))
                return res.status(409).json({ message: 'You already have a payment waiting for review.' });
            if (ref && await store.referenceExists(ref.toUpperCase()))   // reference is optional
                return res.status(409).json({ message: 'That reference number was already submitted.' });

            await store.insert({
                userId: req.user.id, userEmail: req.user.email, userName: req.user.name || '',
                kind: isSupport ? 'support' : 'plus', plan: planKey, amount, days, method, reference: ref.toUpperCase(), senderName: name,
                status: 'pending', reason: '', createdAt: new Date().toISOString(), reviewedAt: null, reviewedBy: null
            });
            res.json({ success: true });
        } catch (e) { console.error(e); res.status(500).json({ message: 'Server error. Please try again.' }); }
    });

    /* user sees their own payments */
    r.get('/api/payments/mine', requireAuth, async (req, res) => {
        try { res.json({ payments: (await store.listByUser(req.user.id)).map(pub) }); }
        catch (e) { console.error(e); res.status(500).json({ message: 'Server error.' }); }
    });

    /* ---------- admin ---------- */
    r.get('/api/admin/payments', requireAuth, requireAdmin, async (req, res) => {
        try {
            const s = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : null;
            res.json({ payments: await store.listAll(s) });
        } catch (e) { console.error(e); res.status(500).json({ message: 'Server error.' }); }
    });

    r.post('/api/admin/payments/:id/approve', requireAuth, requireAdmin, async (req, res) => {
        try {
            const p = await store.findById(req.params.id);
            if (!p) return res.status(404).json({ message: 'Payment not found.' });
            if (p.status !== 'pending') return res.status(409).json({ message: 'This payment was already reviewed.' });
            // mark first so a double click cannot activate twice
            await store.update(p.id, { status: 'approved', reviewedAt: new Date().toISOString(), reviewedBy: req.user.email });
            if (p.kind === 'support') await markSupporter(p.userId, p.amount);   // Supporter badge
            else await activatePlus(p.userId, p.plan, p.days);
            res.json({ success: true });
        } catch (e) { console.error(e); res.status(500).json({ message: 'Server error.' }); }
    });

    r.post('/api/admin/payments/:id/reject', requireAuth, requireAdmin, async (req, res) => {
        try {
            const p = await store.findById(req.params.id);
            if (!p) return res.status(404).json({ message: 'Payment not found.' });
            if (p.status !== 'pending') return res.status(409).json({ message: 'This payment was already reviewed.' });
            const reason = String((req.body && req.body.reason) || '').trim().slice(0, 200);
            if (!reason) return res.status(400).json({ message: 'Give a short reason.' });
            await store.update(p.id, { status: 'rejected', reason, reviewedAt: new Date().toISOString(), reviewedBy: req.user.email });
            res.json({ success: true });
        } catch (e) { console.error(e); res.status(500).json({ message: 'Server error.' }); }
    });

    return r;
};
