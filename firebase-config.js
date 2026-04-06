// ============================================================
//  firebase-config.js  –  Replace with YOUR Firebase credentials
//
//  Setup steps:
//  1. Go to https://console.firebase.google.com/
//  2. Create a project → Add Web App → copy the config object below
//  3. Enable Email/Password in Authentication → Sign-in method
//  4. Create a Firestore Database (test mode)
// ============================================================

window.TradingApp = window.TradingApp || {};

const firebaseConfig = {
    apiKey: "YOUR_API_KEY",
    authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
    projectId: "YOUR_PROJECT_ID",
    storageBucket: "YOUR_PROJECT_ID.appspot.com",
    messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
    appId: "YOUR_APP_ID"
};

// ── Check for placeholder values before trying to connect ──
const _isConfigured = !Object.values(firebaseConfig).some(v =>
    typeof v === 'string' && v.startsWith('YOUR_')
);

if (_isConfigured) {
    try {
        firebase.initializeApp(firebaseConfig);
        TradingApp.auth = firebase.auth();
        TradingApp.db = firebase.firestore();
        TradingApp.firebaseReady = true;
        console.log('[Firebase] Initialized successfully');
    } catch (e) {
        TradingApp.firebaseReady = false;
        console.warn('[Firebase] Init error:', e.message);
    }
} else {
    TradingApp.firebaseReady = false;
    console.info('[Firebase] Running in offline demo mode – replace placeholder values in firebase-config.js to enable cloud sync.');
}
