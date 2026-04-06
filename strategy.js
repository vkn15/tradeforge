// ============================================================
//  strategy.js  –  Strategy Rule Builder & Backtester
// ============================================================
window.TradingApp = window.TradingApp || {};

TradingApp.Strategy = (() => {

    /* All supported conditions */
    const CONDITIONS = [
        { id: 'PRICE_ABOVE_SMA', label: 'Price crosses above SMA', params: [{ name: 'period', label: 'Period', default: 50, min: 2, max: 200 }] },
        { id: 'PRICE_BELOW_SMA', label: 'Price crosses below SMA', params: [{ name: 'period', label: 'Period', default: 50, min: 2, max: 200 }] },
        { id: 'RSI_ABOVE', label: 'RSI exceeds level', params: [{ name: 'level', label: 'Level', default: 70, min: 1, max: 99 }] },
        { id: 'RSI_BELOW', label: 'RSI drops below level', params: [{ name: 'level', label: 'Level', default: 30, min: 1, max: 99 }] },
        { id: 'PRICE_ABOVE_BB', label: 'Price crosses above BB Upper', params: [{ name: 'period', label: 'Period', default: 20, min: 5, max: 100 }] },
        { id: 'PRICE_BELOW_BB', label: 'Price crosses below BB Lower', params: [{ name: 'period', label: 'Period', default: 20, min: 5, max: 100 }] },
        { id: 'MACD_BULL_CROSS', label: 'MACD bullish crossover', params: [] },
        { id: 'MACD_BEAR_CROSS', label: 'MACD bearish crossunder', params: [] },
        {
            id: 'EMA_BULL_CROSS', label: 'Fast EMA crosses above Slow EMA', params: [
                { name: 'fast', label: 'Fast', default: 10, min: 2, max: 100 },
                { name: 'slow', label: 'Slow', default: 50, min: 5, max: 200 }
            ]
        },
        {
            id: 'EMA_BEAR_CROSS', label: 'Fast EMA crosses below Slow EMA', params: [
                { name: 'fast', label: 'Fast', default: 10, min: 2, max: 100 },
                { name: 'slow', label: 'Slow', default: 50, min: 5, max: 200 }
            ]
        },
        { id: 'STOCH_BULL_CROSS', label: 'Stochastic %K crosses above %D', params: [{ name: 'period', label: 'Period', default: 14, min: 3, max: 50 }] },
        { id: 'STOCH_BEAR_CROSS', label: 'Stochastic %K crosses below %D', params: [{ name: 'period', label: 'Period', default: 14, min: 3, max: 50 }] },
    ];

    /* Indicator cache per backtest run to avoid expensive recalculations */
    function buildCache(ohlcData) {
        const closes = ohlcData.map(d => d.close);
        const highs = ohlcData.map(d => d.high);
        const lows = ohlcData.map(d => d.low);
        const I = TradingApp.Indicators;

        return {
            closes, highs, lows,
            sma: {},        // memoized by period
            ema: {},
            rsi: I.calcRSI(closes),
            macd: I.calcMACD(closes),
            bb: {},
            stoch: {},
            getSMA(p) { if (!this.sma[p]) this.sma[p] = I.calcSMA(closes, p); return this.sma[p]; },
            getEMA(p) { if (!this.ema[p]) this.ema[p] = I.calcEMA(closes, p); return this.ema[p]; },
            getBB(p) { if (!this.bb[p]) this.bb[p] = I.calcBollingerBands(closes, p); return this.bb[p]; },
            getStoch(p) { if (!this.stoch[p]) this.stoch[p] = I.calcStochastic(highs, lows, closes, p); return this.stoch[p]; },
        };
    }

    function isMet(cond, cache, i) {
        const p = cond.params || {};
        const pr = cond.params || {};
        const prev = i - 1;
        const c = cache.closes;

        switch (cond.type) {
            case 'PRICE_ABOVE_SMA': {
                const s = cache.getSMA(p.period || 50);
                return s[i] && c[i] > s[i] && (i === 0 || c[prev] <= s[prev]);
            }
            case 'PRICE_BELOW_SMA': {
                const s = cache.getSMA(p.period || 50);
                return s[i] && c[i] < s[i] && (i === 0 || c[prev] >= s[prev]);
            }
            case 'RSI_ABOVE': {
                const lvl = p.level || 70;
                const r = cache.rsi;
                return r[i] !== null && r[i] > lvl && (i === 0 || r[prev] <= lvl);
            }
            case 'RSI_BELOW': {
                const lvl = p.level || 30;
                const r = cache.rsi;
                return r[i] !== null && r[i] < lvl && (i === 0 || r[prev] >= lvl);
            }
            case 'PRICE_ABOVE_BB': {
                const bb = cache.getBB(p.period || 20);
                return bb.upper[i] !== null && c[i] > bb.upper[i] && (i === 0 || c[prev] <= bb.upper[prev]);
            }
            case 'PRICE_BELOW_BB': {
                const bb = cache.getBB(p.period || 20);
                return bb.lower[i] !== null && c[i] < bb.lower[i] && (i === 0 || c[prev] >= bb.lower[prev]);
            }
            case 'MACD_BULL_CROSS': {
                const h = cache.macd.histogram;
                return h[i] !== null && h[i] > 0 && (i === 0 || h[prev] <= 0);
            }
            case 'MACD_BEAR_CROSS': {
                const h = cache.macd.histogram;
                return h[i] !== null && h[i] < 0 && (i === 0 || h[prev] >= 0);
            }
            case 'EMA_BULL_CROSS': {
                const f = cache.getEMA(p.fast || 10);
                const s = cache.getEMA(p.slow || 50);
                return f[i] && s[i] && f[i] > s[i] && (i === 0 || f[prev] <= s[prev]);
            }
            case 'EMA_BEAR_CROSS': {
                const f = cache.getEMA(p.fast || 10);
                const s = cache.getEMA(p.slow || 50);
                return f[i] && s[i] && f[i] < s[i] && (i === 0 || f[prev] >= s[prev]);
            }
            case 'STOCH_BULL_CROSS': {
                const st = cache.getStoch(p.period || 14);
                return st.kLine[i] !== null && st.dLine[i] !== null &&
                    st.kLine[i] > st.dLine[i] && (i === 0 || st.kLine[prev] <= st.dLine[prev]);
            }
            case 'STOCH_BEAR_CROSS': {
                const st = cache.getStoch(p.period || 14);
                return st.kLine[i] !== null && st.dLine[i] !== null &&
                    st.kLine[i] < st.dLine[i] && (i === 0 || st.kLine[prev] >= st.dLine[prev]);
            }
            default: return false;
        }
    }

    /**
     * runBacktest — evaluates buy/sell rules against historical OHLC data.
     * Returns { trades, stats } where stats includes return, win-rate, drawdown.
     */
    function runBacktest(ohlcData, buyRule, sellRule, initialCash = 10000) {
        const cache = buildCache(ohlcData);
        const trades = [];
        let cash = initialCash;
        let position = null;

        for (let i = 1; i < ohlcData.length; i++) {
            const bar = ohlcData[i];
            const price = bar.close;

            if (!position && isMet(buyRule, cache, i)) {
                const qty = Math.floor(cash / price);
                if (qty < 1) continue;
                cash -= qty * price;
                position = { entryPrice: price, entryDate: bar.date, qty };
                trades.push({ type: 'BUY', date: bar.date, price, qty, cash: parseFloat(cash.toFixed(2)) });
            } else if (position && isMet(sellRule, cache, i)) {
                const proceeds = position.qty * price;
                cash += proceeds;
                const pnl = proceeds - position.qty * position.entryPrice;
                trades.push({
                    type: 'SELL', date: bar.date, price, qty: position.qty,
                    cash: parseFloat(cash.toFixed(2)), pnl,
                    entryPrice: position.entryPrice, entryDate: position.entryDate
                });
                position = null;
            }
        }

        // Force-close at end
        if (position) {
            const last = ohlcData[ohlcData.length - 1];
            cash += position.qty * last.close;
        }

        return { trades, stats: calcStats(trades, initialCash, cash) };
    }

    function calcStats(trades, initial, finalCash) {
        const sells = trades.filter(t => t.type === 'SELL');
        const wins = sells.filter(t => t.pnl > 0);
        const totalPnL = sells.reduce((s, t) => s + t.pnl, 0);

        let peak = initial, maxDD = 0, runCash = initial;
        trades.forEach(t => {
            runCash = t.cash;
            if (runCash > peak) peak = runCash;
            const dd = (peak - runCash) / peak * 100;
            if (dd > maxDD) maxDD = dd;
        });

        return {
            finalCash: parseFloat(finalCash.toFixed(2)),
            totalReturn: parseFloat(((finalCash - initial) / initial * 100).toFixed(2)),
            totalPnL: parseFloat(totalPnL.toFixed(2)),
            tradeCount: sells.length,
            winRate: sells.length > 0 ? parseFloat((wins.length / sells.length * 100).toFixed(1)) : 0,
            maxDrawdown: parseFloat(maxDD.toFixed(2)),
        };
    }

    return { CONDITIONS, runBacktest };
})();
