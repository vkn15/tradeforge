// ============================================================
//  patterns.js  –  Candlestick Pattern Recognition
// ============================================================
window.TradingApp = window.TradingApp || {};

TradingApp.Patterns = (() => {

    const PATTERN_META = {
        DOJI: { name: 'Doji', emoji: '◆', color: '#f59e0b', bullish: null, description: 'Open ≈ Close — signal of market indecision. Watch for a directional break.' },
        HAMMER: { name: 'Hammer', emoji: '🔨', color: '#22c55e', bullish: true, description: 'Long lower wick, small body. Bullish reversal after a downtrend.' },
        INVERTED_HAMMER: { name: 'Inverted Hammer', emoji: '⬆', color: '#86efac', bullish: true, description: 'Long upper wick after a downtrend. Potential bullish reversal.' },
        SHOOTING_STAR: { name: 'Shooting Star', emoji: '⭐', color: '#ef4444', bullish: false, description: 'Long upper wick after an uptrend. Bearish reversal signal.' },
        HANGING_MAN: { name: 'Hanging Man', emoji: '💀', color: '#f87171', bullish: false, description: 'Hammer shape at top of uptrend. Bearish reversal warning.' },
        BULLISH_ENGULFING: { name: 'Bullish Engulfing', emoji: '↑', color: '#16a34a', bullish: true, description: 'Large green candle engulfs prior red candle. Strong bullish reversal.' },
        BEARISH_ENGULFING: { name: 'Bearish Engulfing', emoji: '↓', color: '#dc2626', bullish: false, description: 'Large red candle engulfs prior green candle. Strong bearish reversal.' },
        MORNING_STAR: { name: 'Morning Star', emoji: '🌅', color: '#22c55e', bullish: true, description: '3-candle: bearish → small body → bullish. Strong trend reversal upward.' },
        EVENING_STAR: { name: 'Evening Star', emoji: '🌆', color: '#ef4444', bullish: false, description: '3-candle: bullish → small body → bearish. Strong trend reversal downward.' },
        SPINNING_TOP: { name: 'Spinning Top', emoji: '🌀', color: '#a78bfa', bullish: null, description: 'Small body, nearly equal upper and lower wicks. Market uncertainty.' },
        MARUBOZU: { name: 'Marubozu', emoji: '▮', color: '#00d4ff', bullish: null, description: 'Full-body candle with no wicks. Strong momentum in that direction.' },
        THREE_WHITE_SOLDIERS: { name: 'Three White Soldiers', emoji: '✊', color: '#22c55e', bullish: true, description: '3 consecutive bullish candles ascending. Very bullish continuation.' },
        THREE_BLACK_CROWS: { name: 'Three Black Crows', emoji: '🐦', color: '#ef4444', bullish: false, description: '3 consecutive bearish candles descending. Very bearish continuation.' },
        PIERCING_LINE: { name: 'Piercing Line', emoji: '⚡', color: '#34d399', bullish: true, description: 'Bullish candle opens below prior low, closes above midpoint. Bullish reversal.' },
        DARK_CLOUD_COVER: { name: 'Dark Cloud Cover', emoji: '☁', color: '#fca5a5', bullish: false, description: 'Bearish candle opens above prior high, closes below midpoint. Bearish reversal.' },
    };

    function bodySize(c) { return Math.abs(c.close - c.open); }
    function range(c) { return c.high - c.low; }
    function isBull(c) { return c.close >= c.open; }
    function isBear(c) { return c.close < c.open; }
    function upperWick(c) { return c.high - Math.max(c.open, c.close); }
    function lowerWick(c) { return Math.min(c.open, c.close) - c.low; }
    function midpoint(c) { return (c.open + c.close) / 2; }

    function detectPatterns(ohlcData) {
        const detected = [];

        for (let i = 0; i < ohlcData.length; i++) {
            const c = ohlcData[i];
            const r = range(c);
            const b = bodySize(c);
            const uw = upperWick(c);
            const lw = lowerWick(c);
            if (r < 0.0001) continue;

            const bodyRatio = b / r;

            // Single-candle patterns
            if (bodyRatio < 0.05) {
                push(detected, i, 'DOJI', c.close);
            } else if (lw > b * 2.0 && uw < b * 0.5 && bodyRatio < 0.4) {
                push(detected, i, isBull(c) ? 'HAMMER' : 'HANGING_MAN', c.close);
            } else if (uw > b * 2.0 && lw < b * 0.5 && bodyRatio < 0.4) {
                push(detected, i, isBull(c) ? 'INVERTED_HAMMER' : 'SHOOTING_STAR', c.close);
            } else if (bodyRatio < 0.30 && uw > b * 0.5 && lw > b * 0.5) {
                push(detected, i, 'SPINNING_TOP', c.close);
            } else if (bodyRatio > 0.95) {
                push(detected, i, 'MARUBOZU', c.close);
            }

            // 2-candle patterns
            if (i >= 1) {
                const p = ohlcData[i - 1];
                if (isBear(p) && isBull(c) && c.open < p.close && c.close > p.open) {
                    push(detected, i, 'BULLISH_ENGULFING', c.close);
                }
                if (isBull(p) && isBear(c) && c.open > p.close && c.close < p.open) {
                    push(detected, i, 'BEARISH_ENGULFING', c.close);
                }
                // Piercing Line
                if (isBear(p) && isBull(c) && c.open < p.low && c.close > midpoint(p) && c.close < p.open) {
                    push(detected, i, 'PIERCING_LINE', c.close);
                }
                // Dark Cloud Cover
                if (isBull(p) && isBear(c) && c.open > p.high && c.close < midpoint(p) && c.close > p.open) {
                    push(detected, i, 'DARK_CLOUD_COVER', c.close);
                }
            }

            // 3-candle patterns
            if (i >= 2) {
                const c1 = ohlcData[i - 2];
                const c2 = ohlcData[i - 1];
                const c3 = c;

                // Morning Star
                if (isBear(c1) && bodySize(c2) < bodySize(c1) * 0.35 && isBull(c3) && c3.close > midpoint(c1)) {
                    push(detected, i, 'MORNING_STAR', c3.close);
                }
                // Evening Star
                if (isBull(c1) && bodySize(c2) < bodySize(c1) * 0.35 && isBear(c3) && c3.close < midpoint(c1)) {
                    push(detected, i, 'EVENING_STAR', c3.close);
                }
                // Three White Soldiers
                if (isBull(c1) && isBull(c2) && isBull(c3) &&
                    c2.close > c1.close && c3.close > c2.close &&
                    c2.open > c1.open && c3.open > c2.open) {
                    push(detected, i, 'THREE_WHITE_SOLDIERS', c3.close);
                }
                // Three Black Crows
                if (isBear(c1) && isBear(c2) && isBear(c3) &&
                    c2.close < c1.close && c3.close < c2.close &&
                    c2.open < c1.open && c3.open < c2.open) {
                    push(detected, i, 'THREE_BLACK_CROWS', c3.close);
                }
            }
        }
        return detected;
    }

    function push(arr, index, patternKey, price) {
        arr.push({ index, patternKey, price, ...PATTERN_META[patternKey] });
    }

    function getPatternNames() {
        return Object.entries(PATTERN_META).map(([k, v]) => ({ key: k, ...v }));
    }

    return { detectPatterns, PATTERN_META, getPatternNames };
})();
