window.TradingApp = window.TradingApp || {};

TradingApp.MarketData = (() => {
    const ASSETS = {
        stocks: [
            { symbol: 'AAPL', name: 'Apple Inc.', startPrice: 175, color: '#00d4ff' },
            { symbol: 'MSFT', name: 'Microsoft Corp.', startPrice: 380, color: '#7c3aed' },
            { symbol: 'GOOGL', name: 'Alphabet Inc.', startPrice: 142, color: '#f59e0b' },
            { symbol: 'TSLA', name: 'Tesla Inc.', startPrice: 245, color: '#ef4444' },
            { symbol: 'AMZN', name: 'Amazon.com', startPrice: 185, color: '#10b981' },
            { symbol: 'NVDA', name: 'NVIDIA Corp.', startPrice: 875, color: '#84cc16' },
            { symbol: 'META', name: 'Meta Platforms', startPrice: 505, color: '#f97316' },
            { symbol: 'NFLX', name: 'Netflix Inc.', startPrice: 625, color: '#06b6d4' },
        ],
        crypto: [
            { symbol: 'BTC', name: 'Bitcoin', startPrice: 68000, color: '#fbbf24' },
            { symbol: 'ETH', name: 'Ethereum', startPrice: 3800, color: '#8b5cf6' },
            { symbol: 'SOL', name: 'Solana', startPrice: 185, color: '#34d399' },
        ],
        bonds: [
            { symbol: 'TLT', name: '20Y Treasury ETF', startPrice: 93, color: '#94a3b8' },
            { symbol: 'AGG', name: 'US Aggregate Bond ETF', startPrice: 97, color: '#cbd5e1' },
        ]
    };

    function getAssetInfo(symbol) {
        return getAllAssets().find(a => a.symbol === symbol) || { symbol, name: symbol, startPrice: 100, color: '#00d4ff' };
    }

    function getAllAssets() {
        return [...ASSETS.stocks, ...ASSETS.crypto, ...ASSETS.bonds];
    }

    function isCryptoAsset(symbol) {
        return ASSETS.crypto.some(a => a.symbol === symbol);
    }
    function generateOHLC(symbol, days = 365, startPrice = null) {
        const info = getAssetInfo(symbol);
        let price = startPrice || info.startPrice;
        const crypto = isCryptoAsset(symbol);

        // Volatility per bar
        const vol = crypto ? 0.035 : 0.018;
        const drift = 0.0002; // slight upward drift

        const data = [];
        const today = new Date('2026-04-06'); // match current date

        for (let i = days - 1; i >= 0; i--) {
            const date = new Date(today);
            date.setDate(date.getDate() - i);

            // Skip weekends for stocks/bonds
            if (!crypto && (date.getDay() === 0 || date.getDay() === 6)) continue;

            const dailyVol = vol * price;
            const change = (Math.random() - (0.5 - drift)) * dailyVol;

            const open = price;
            const close = Math.max(open + change, open * 0.05);

            // Intraday range
            const rangeExtra = Math.random() * vol * price * 0.5;
            const high = Math.max(open, close) + rangeExtra * Math.random();
            const low = Math.min(open, close) - rangeExtra * Math.random();

            const volume = Math.floor((Math.random() * 0.8 + 0.2) * (crypto ? 5000 : 10000000));

            data.push({
                date: date.toISOString().split('T')[0],
                timestamp: date.getTime(),
                open: parseFloat(open.toFixed(4)),
                high: parseFloat(high.toFixed(4)),
                low: parseFloat(low.toFixed(4)),
                close: parseFloat(close.toFixed(4)),
                volume
            });

            price = close;
        }

        return data;
    }

    // Generate multiple assets' closing prices, normalized to % return from start
    function generateNormalizedReturns(symbols, days = 180) {
        const result = {};
        symbols.forEach(sym => {
            const ohlc = generateOHLC(sym, days);
            const base = ohlc[0].close;
            result[sym] = ohlc.map(d => ({
                date: d.date,
                value: parseFloat(((d.close - base) / base * 100).toFixed(4)),
                raw: d.close
            }));
        });
        return result;
    }

    // Simulate a live price tick (returns updated OHLC bar appended to existing data)
    function generateNextBar(lastBar, symbol) {
        const crypto = isCryptoAsset(symbol);
        const vol = crypto ? 0.035 : 0.018;
        const price = lastBar.close;
        const change = (Math.random() - 0.498) * vol * price;

        const open = price;
        const close = Math.max(open + change, open * 0.05);
        const rangeExtra = Math.random() * vol * price * 0.4;
        const high = Math.max(open, close) + rangeExtra * Math.random();
        const low = Math.min(open, close) - rangeExtra * Math.random();

        const nextDate = new Date(lastBar.timestamp + 24 * 60 * 60 * 1000);
        return {
            date: nextDate.toISOString().split('T')[0],
            timestamp: nextDate.getTime(),
            open: parseFloat(open.toFixed(4)),
            high: parseFloat(high.toFixed(4)),
            low: parseFloat(low.toFixed(4)),
            close: parseFloat(close.toFixed(4)),
            volume: Math.floor(Math.random() * 8000000 + 1000000)
        };
    }

    const _streams = {};

    function startStream(symbol, onTick, intervalMs = 2000) {
        stopStream(symbol);
        _streams[symbol] = setInterval(() => onTick(symbol), intervalMs);
    }

    function stopStream(symbol) {
        if (_streams[symbol]) { clearInterval(_streams[symbol]); delete _streams[symbol]; }
    }

    function stopAllStreams() {
        Object.keys(_streams).forEach(stopStream);
    }

    return { ASSETS, getAllAssets, getAssetInfo, isCryptoAsset, generateOHLC, generateNormalizedReturns, generateNextBar, startStream, stopStream, stopAllStreams };
})();
