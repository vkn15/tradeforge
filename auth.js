// ============================================================
//  auth.js  –  Firebase Auth + localStorage Demo Auth Fallback
// ============================================================
window.TradingApp = window.TradingApp || {};

TradingApp.Auth = (() => {
    let _currentUser = null;
    let _authListeners = [];

    // ── Key helpers ──
    const LS_USERS = 'tf_users';
    const LS_SESSION = 'tf_session';
    const LS_DATA = uid => `tf_data_${uid}`;

    function _broadcast(user) {
        _currentUser = user;
        _authListeners.forEach(fn => fn(user));
    }

    // ── LocalStorage demo auth ──────────────────────────────
    const DemoAuth = {
        _users() { try { return JSON.parse(localStorage.getItem(LS_USERS)) || {}; } catch { return {}; } },
        _save(users) { localStorage.setItem(LS_USERS, JSON.stringify(users)); },

        register(email, password, displayName) {
            const users = this._users();
            const key = email.toLowerCase().trim();
            if (users[key]) return { ok: false, error: 'An account with this email already exists.' };
            if (!email || !password || password.length < 6) return { ok: false, error: 'Email and password (min 6 chars) required.' };
            const uid = 'demo_' + Date.now();
            users[key] = { uid, email: key, displayName: displayName || email.split('@')[0], password };
            this._save(users);
            return { ok: true, user: { uid, email: key, displayName: users[key].displayName } };
        },

        login(email, password) {
            const users = this._users();
            const key = email.toLowerCase().trim();
            const acct = users[key];
            if (!acct) return { ok: false, error: 'No account found with this email.' };
            if (acct.password !== password) return { ok: false, error: 'Incorrect password.' };
            return { ok: true, user: { uid: acct.uid, email: acct.email, displayName: acct.displayName } };
        },

        saveSession(user) { localStorage.setItem(LS_SESSION, JSON.stringify(user)); },
        loadSession() { try { return JSON.parse(localStorage.getItem(LS_SESSION)); } catch { return null; } },
        clearSession() { localStorage.removeItem(LS_SESSION); },

        saveData(uid, data) { localStorage.setItem(LS_DATA(uid), JSON.stringify(data)); },
        loadData(uid) { try { return JSON.parse(localStorage.getItem(LS_DATA(uid))); } catch { return null; } },
    };

    // ── Initialise ──────────────────────────────────────────
    function init() {
        if (TradingApp.firebaseReady) {
            // Firebase path — real auth
            TradingApp.auth.onAuthStateChanged(user => {
                _broadcast(user);
                if (user) _loadFirestoreData(user.uid);
            });
        } else {
            // Demo path — restore from localStorage
            const saved = DemoAuth.loadSession();
            if (saved) {
                _broadcast(saved);
                _loadLocalData(saved.uid);
            } else {
                _broadcast(null);
            }
        }
    }

    function onAuthChange(fn) {
        _authListeners.push(fn);
        // Immediately emit current state if already resolved
        if (_currentUser !== undefined) fn(_currentUser);
    }

    // ── Register ────────────────────────────────────────────
    async function register(email, password, displayName) {
        if (TradingApp.firebaseReady) {
            // Firebase register
            try {
                const cred = await TradingApp.auth.createUserWithEmailAndPassword(email, password);
                await cred.user.updateProfile({ displayName });
                await _initFirestoreDoc(cred.user.uid, email, displayName);
                return { ok: true, user: cred.user };
            } catch (e) {
                return { ok: false, error: e.message };
            }
        } else {
            // Demo register
            const result = DemoAuth.register(email, password, displayName);
            if (result.ok) {
                DemoAuth.saveSession(result.user);
                _broadcast(result.user);
            }
            return result;
        }
    }

    // ── Login ───────────────────────────────────────────────
    async function login(email, password) {
        if (TradingApp.firebaseReady) {
            try {
                const cred = await TradingApp.auth.signInWithEmailAndPassword(email, password);
                return { ok: true, user: cred.user };
            } catch (e) {
                return { ok: false, error: e.message };
            }
        } else {
            // Demo login
            const result = DemoAuth.login(email, password);
            if (result.ok) {
                DemoAuth.saveSession(result.user);
                _broadcast(result.user);
                _loadLocalData(result.user.uid);
            }
            return result;
        }
    }

    // ── Logout ──────────────────────────────────────────────
    async function logout() {
        if (TradingApp.firebaseReady) {
            await TradingApp.auth.signOut();
        } else {
            DemoAuth.clearSession();
            _broadcast(null);
        }
    }

    // ── Save / Load data ────────────────────────────────────
    async function saveUserData(extraData = {}) {
        if (!_currentUser) return;

        const payload = {
            portfolio: TradingApp.Portfolio.getSerializableState(),
            watchlist: TradingApp.watchlist || [],
            updatedAt: new Date().toISOString(),
            ...extraData,
        };

        if (TradingApp.firebaseReady) {
            try {
                await TradingApp.db.collection('users').doc(_currentUser.uid).update(payload);
            } catch (e) { console.error('[Auth] Firestore save:', e); }
        } else {
            DemoAuth.saveData(_currentUser.uid, payload);
        }
    }

    function _loadLocalData(uid) {
        const data = DemoAuth.loadData(uid);
        if (data) {
            if (data.portfolio) TradingApp.Portfolio.loadState(data.portfolio);
            if (data.watchlist) TradingApp.watchlist = data.watchlist;
            console.log('[Auth] Demo user data loaded from localStorage');
        }
    }

    // ── Firestore helpers (Firebase-only) ────────────────────
    async function _initFirestoreDoc(uid, email, displayName) {
        const ref = TradingApp.db.collection('users').doc(uid);
        const snap = await ref.get();
        if (!snap.exists) {
            await ref.set({
                email, displayName,
                createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                portfolio: null,
                watchlist: ['AAPL', 'MSFT', 'BTC'],
                preferences: { theme: 'dark', defaultSymbol: 'AAPL' }
            });
        }
    }

    async function _loadFirestoreData(uid) {
        try {
            const snap = await TradingApp.db.collection('users').doc(uid).get();
            if (snap.exists) {
                const data = snap.data();
                if (data.portfolio) TradingApp.Portfolio.loadState(data.portfolio);
                if (data.watchlist) TradingApp.watchlist = data.watchlist;
                console.log('[Auth] Firestore user data loaded');
            }
        } catch (e) { console.error('[Auth] Firestore load:', e); }
    }

    async function getUserProfile() {
        if (!_currentUser) return null;
        if (TradingApp.firebaseReady) {
            const snap = await TradingApp.db.collection('users').doc(_currentUser.uid).get();
            return snap.exists ? snap.data() : null;
        }
        return DemoAuth.loadData(_currentUser.uid);
    }

    // ── Accessors ────────────────────────────────────────────
    function currentUser() { return _currentUser; }
    function isLoggedIn() { return !!_currentUser; }
    function isDemo() { return !TradingApp.firebaseReady; }

    return { init, onAuthChange, register, login, logout, currentUser, isLoggedIn, isDemo, saveUserData, getUserProfile };
})();


