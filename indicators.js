// ============================================================
//  indicators.js  –  Technical Indicator Calculations
// ============================================================
window.TradingApp = window.TradingApp || {};

TradingApp.Indicators = (() => {

    /* ── Simple Moving Average ── */
    function calcSMA(closes, period) {
        const r = new Array(closes.length).fill(null);
        for (let i = period - 1; i < closes.length; i++) {
            let sum = 0;
            for (let j = i - period + 1; j <= i; j++) sum += closes[j];
            r[i] = parseFloat((sum / period).toFixed(4));
        }
        return r;
    }

    /* ── Exponential Moving Average ── */
    function calcEMA(closes, period) {
        const r = new Array(closes.length).fill(null);
        const k = 2 / (period + 1);
        let sum = 0;
        for (let i = 0; i < period; i++) sum += closes[i];
        r[period - 1] = sum / period;
        for (let i = period; i < closes.length; i++) {
            r[i] = parseFloat((closes[i] * k + r[i - 1] * (1 - k)).toFixed(4));
        }
        return r;
    }

    /* ── Bollinger Bands ── */
    function calcBollingerBands(closes, period = 20, mult = 2) {
        const sma = calcSMA(closes, period);
        const upper = new Array(closes.length).fill(null);
        const lower = new Array(closes.length).fill(null);

        for (let i = period - 1; i < closes.length; i++) {
            const slice = closes.slice(i - period + 1, i + 1);
            const mean = sma[i];
            const variance = slice.reduce((s, v) => s + (v - mean) ** 2, 0) / period;
            const sd = Math.sqrt(variance);
            upper[i] = parseFloat((mean + mult * sd).toFixed(4));
            lower[i] = parseFloat((mean - mult * sd).toFixed(4));
        }
        return { upper, middle: sma, lower };
    }

    /* ── Relative Strength Index ── */
    function calcRSI(closes, period = 14) {
        const r = new Array(closes.length).fill(null);
        let avgGain = 0, avgLoss = 0;

        for (let i = 1; i <= period; i++) {
            const d = closes[i] - closes[i - 1];
            if (d > 0) avgGain += d; else avgLoss += Math.abs(d);
        }
        avgGain /= period;
        avgLoss /= period;
        r[period] = avgLoss === 0 ? 100 : parseFloat((100 - 100 / (1 + avgGain / avgLoss)).toFixed(2));

        for (let i = period + 1; i < closes.length; i++) {
            const d = closes[i] - closes[i - 1];
            const gain = d > 0 ? d : 0;
            const loss = d < 0 ? Math.abs(d) : 0;
            avgGain = (avgGain * (period - 1) + gain) / period;
            avgLoss = (avgLoss * (period - 1) + loss) / period;
            r[i] = avgLoss === 0 ? 100 : parseFloat((100 - 100 / (1 + avgGain / avgLoss)).toFixed(2));
        }
        return r;
    }

    /* ── MACD (12/26/9) ── */
    function calcMACD(closes, fast = 12, slow = 26, signal = 9) {
        const fastEMA = calcEMA(closes, fast);
        const slowEMA = calcEMA(closes, slow);

        const macdLine = closes.map((_, i) =>
            fastEMA[i] !== null && slowEMA[i] !== null
                ? parseFloat((fastEMA[i] - slowEMA[i]).toFixed(4))
                : null
        );

        const firstIdx = macdLine.findIndex(v => v !== null);
        const validMacd = macdLine.slice(firstIdx).map(v => v ?? 0);
        const sigRaw = calcEMA(validMacd, signal);

        const signalLine = new Array(closes.length).fill(null);
        const histogram = new Array(closes.length).fill(null);

        sigRaw.forEach((v, j) => {
            const idx = firstIdx + j;
            if (v !== null && idx < closes.length) {
                signalLine[idx] = v;
                if (macdLine[idx] !== null) histogram[idx] = parseFloat((macdLine[idx] - v).toFixed(4));
            }
        });

        return { macdLine, signalLine, histogram };
    }

    /* ── Annualised Volatility (%) ── */
    function calcVolatility(closes, period = 20) {
        const r = new Array(closes.length).fill(null);
        const logReturns = closes.map((v, i) => i === 0 ? null : Math.log(v / closes[i - 1]));

        for (let i = period; i < closes.length; i++) {
            const slice = logReturns.slice(i - period + 1, i + 1).filter(v => v !== null);
            const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
            const variance = slice.reduce((s, v) => s + (v - mean) ** 2, 0) / slice.length;
            r[i] = parseFloat((Math.sqrt(variance) * Math.sqrt(252) * 100).toFixed(2));
        }
        return r;
    }

    /* ── Stochastic Oscillator %K/%D ── */
    function calcStochastic(highs, lows, closes, kPeriod = 14, dPeriod = 3) {
        const kLine = new Array(closes.length).fill(null);
        const dLine = new Array(closes.length).fill(null);

        for (let i = kPeriod - 1; i < closes.length; i++) {
            const hh = Math.max(...highs.slice(i - kPeriod + 1, i + 1));
            const ll = Math.min(...lows.slice(i - kPeriod + 1, i + 1));
            kLine[i] = hh === ll ? 50 : parseFloat(((closes[i] - ll) / (hh - ll) * 100).toFixed(2));
        }

        for (let i = kPeriod + dPeriod - 2; i < closes.length; i++) {
            const slice = kLine.slice(i - dPeriod + 1, i + 1).filter(v => v !== null);
            if (slice.length === dPeriod)
                dLine[i] = parseFloat((slice.reduce((a, b) => a + b, 0) / dPeriod).toFixed(2));
        }
        return { kLine, dLine };
    }

    /* ── Average True Range ── */
    function calcATR(highs, lows, closes, period = 14) {
        const r = new Array(closes.length).fill(null);
        const trs = closes.map((c, i) => {
            if (i === 0) return highs[i] - lows[i];
            return Math.max(highs[i] - lows[i], Math.abs(highs[i] - closes[i - 1]), Math.abs(lows[i] - closes[i - 1]));
        });
        let sum = trs.slice(0, period).reduce((a, b) => a + b, 0);
        r[period - 1] = sum / period;
        for (let i = period; i < closes.length; i++) {
            r[i] = parseFloat(((r[i - 1] * (period - 1) + trs[i]) / period).toFixed(4));
        }
        return r;
    }

    return { calcSMA, calcEMA, calcBollingerBands, calcRSI, calcMACD, calcVolatility, calcStochastic, calcATR };
})();
