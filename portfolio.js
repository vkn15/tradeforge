// ============================================================
//  portfolio.js  –  Portfolio Simulation Engine
// ============================================================
window.TradingApp = window.TradingApp || {};

TradingApp.Portfolio = (() => {
    const INITIAL_CASH = 100000;
    const TX_COST_RATE = 0.001; // 0.1% per transaction

    let state = {
        cash: INITIAL_CASH,
        holdings: {},   // { symbol: { qty, avgCost, totalCost } }
        tradeHistory: [],
        currentPrices: {},
        valueHistory: [],   // [{ date, value }]
    };

    /* ── State hydration (from Firestore) ── */
    function loadState(saved) {
        if (saved) state = { ...state, ...saved };
    }

    function getSerializableState() {
        return JSON.parse(JSON.stringify(state));
    }

    /* ── Price feed ── */
    function updatePrice(symbol, price) {
        state.currentPrices[symbol] = price;
    }

    function currentPrice(symbol) {
        return state.currentPrices[symbol] ?? null;
    }

    /* ── Trade execution ── */
    function buyAsset(symbol, qty, price) {
        qty = Math.floor(Number(qty));
        price = Number(price);
        if (qty <= 0 || price <= 0) return { ok: false, error: 'Invalid quantity or price' };

        const cost = qty * price;
        const fee = parseFloat((cost * TX_COST_RATE).toFixed(2));
        const total = cost + fee;

        if (total > state.cash) return { ok: false, error: `Insufficient cash (need $${total.toFixed(2)}, have $${state.cash.toFixed(2)})` };

        state.cash -= total;
        state.currentPrices[symbol] = price;

        if (!state.holdings[symbol]) state.holdings[symbol] = { qty: 0, avgCost: 0, totalCost: 0 };
        const h = state.holdings[symbol];
        h.totalCost += cost;
        h.qty += qty;
        h.avgCost = h.totalCost / h.qty;

        _recordTrade({ type: 'BUY', symbol, qty, price, fee, total, cash_after: state.cash });
        _snapValue();
        return { ok: true, fee, total };
    }

    function sellAsset(symbol, qty, price) {
        qty = Math.floor(Number(qty));
        price = Number(price);
        if (qty <= 0 || price <= 0) return { ok: false, error: 'Invalid quantity or price' };

        const h = state.holdings[symbol];
        if (!h || h.qty < qty) return { ok: false, error: `Insufficient shares (have ${h?.qty ?? 0})` };

        const proceeds = qty * price;
        const fee = parseFloat((proceeds * TX_COST_RATE).toFixed(2));
        const net = proceeds - fee;
        const costBasis = h.avgCost * qty;
        const realizedPnL = parseFloat((net - costBasis).toFixed(2));

        h.qty -= qty;
        h.totalCost = h.avgCost * h.qty;
        state.cash += net;
        state.currentPrices[symbol] = price;

        if (h.qty === 0) delete state.holdings[symbol];
        _recordTrade({ type: 'SELL', symbol, qty, price, fee, total: net, realizedPnL, cash_after: state.cash });
        _snapValue();
        return { ok: true, fee, net, realizedPnL };
    }

    function _recordTrade(trade) {
        state.tradeHistory.unshift({ id: Date.now(), timestamp: new Date().toISOString(), ...trade });
        if (state.tradeHistory.length > 200) state.tradeHistory.length = 200;
    }

    function _snapValue() {
        const summary = getSummary();
        state.valueHistory.push({ date: new Date().toISOString(), value: summary.totalValue });
        if (state.valueHistory.length > 500) state.valueHistory.shift();
    }

    /* ── Portfolio analytics ── */
    function getSummary() {
        let equityValue = 0;
        const holdings = {};

        for (const [sym, h] of Object.entries(state.holdings)) {
            const cp = state.currentPrices[sym] ?? h.avgCost;
            const mv = h.qty * cp;
            const uPnL = mv - h.totalCost;
            equityValue += mv;
            holdings[sym] = {
                symbol: sym, qty: h.qty, avgCost: h.avgCost,
                currentPrice: cp, marketValue: mv,
                totalCost: h.totalCost,
                unrealizedPnL: uPnL,
                unrealizedPnLPct: h.totalCost > 0 ? (uPnL / h.totalCost) * 100 : 0,
                info: TradingApp.MarketData.getAssetInfo(sym)
            };
        }

        const totalValue = state.cash + equityValue;
        const totalCostBasis = Object.values(state.holdings).reduce((s, h) => s + h.totalCost, 0);
        const totalUPnL = equityValue - totalCostBasis;
        const realizedPnL = state.tradeHistory
            .filter(t => t.type === 'SELL').reduce((s, t) => s + (t.realizedPnL || 0), 0);

        const allocation = { Cash: state.cash };
        Object.values(holdings).forEach(h => { allocation[h.symbol] = h.marketValue; });

        return {
            cash: state.cash, equityValue, totalValue,
            totalUPnL, realizedPnL,
            totalReturn: totalValue - INITIAL_CASH,
            totalReturnPct: ((totalValue - INITIAL_CASH) / INITIAL_CASH) * 100,
            holdings, allocation,
            tradeHistory: state.tradeHistory.slice(0, 50),
            valueHistory: state.valueHistory
        };
    }

    function resetPortfolio() {
        state = { cash: INITIAL_CASH, holdings: {}, tradeHistory: [], currentPrices: {}, valueHistory: [] };
    }

    return { loadState, getSerializableState, updatePrice, currentPrice, buyAsset, sellAsset, getSummary, resetPortfolio, INITIAL_CASH };
})();
