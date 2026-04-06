// ============================================================
//  analytics-view.js  –  Task 6: Advanced Analytics Dashboard
// ============================================================
window.TradingApp = window.TradingApp || {};

TradingApp.AnalyticsView = (() => {
    let charts = {};
    let ohlcData = [];
    let streamTimer = null;
    let currentSymbol = 'AAPL';
    let currentDays = 180;

    const METRICS = [
        { id: 'price', label: 'Price + Moving Averages', icon: '📈', color: '#00d4ff' },
        { id: 'bb', label: 'Bollinger Bands', icon: '🎯', color: '#22c55e' },
        { id: 'rsi', label: 'RSI (14)', icon: '💪', color: '#e879f9' },
        { id: 'macd', label: 'MACD', icon: '📊', color: '#f59e0b' },
        { id: 'vol', label: 'Volatility (Ann.)', icon: '🌊', color: '#f97316' },
        { id: 'stoch', label: 'Stochastic %K/%D', icon: '⚙', color: '#a78bfa' },
    ];

    function render(container) {
        container.innerHTML = `
        <div class="view-header">
            <h2 class="view-title">📉 Analytics Dashboard</h2>
            <p class="view-sub">Professional-grade metrics updated in real time. Toggle indicators and adjust time range.</p>
        </div>

        <div class="ctrl-bar">
            <div class="ctrl-group">
                <label>Asset</label>
                <select id="av-symbol" class="select-input">
                    ${TradingApp.MarketData.getAllAssets().map(a => `<option value="${a.symbol}">${a.symbol} – ${a.name}</option>`).join('')}
                </select>
            </div>
            <div class="ctrl-group">
                <label>Time Range</label>
                <select id="av-period" class="select-input">
                    <option value="30">1 Month</option>
                    <option value="90">3 Months</option>
                    <option value="180" selected>6 Months</option>
                    <option value="365">1 Year</option>
                    <option value="730">2 Years</option>
                </select>
            </div>
            <button id="av-regen" class="btn btn-primary">⟳ Regenerate</button>
            <button id="av-live"  class="btn btn-outline">▶ Live</button>
        </div>

        <!-- Metric Toggles -->
        <div class="glass-card">
            <h3 class="card-title">Active Indicators</h3>
            <div class="metric-toggles">
                ${METRICS.map(m => `
                    <label class="metric-toggle" data-metric="${m.id}" style="--mc:${m.color}">
                        <input type="checkbox" value="${m.id}" checked>
                        <span class="mt-icon">${m.icon}</span>
                        <span class="mt-label">${m.label}</span>
                    </label>`).join('')}
            </div>
        </div>

        <!-- Stat Summary Row -->
        <div id="av-stats" class="stats-row"></div>

        <!-- Chart Panels (dynamically shown/hidden) -->
        ${METRICS.map(m => `
        <div class="glass-card chart-card metric-panel" id="panel-${m.id}" style="height:${m.id === 'price' ? '380px' : '220px'}">
            <div class="panel-header">
                <span class="ph-icon">${m.icon}</span>
                <span class="ph-label">${m.label}</span>
                <span id="ph-current-${m.id}" class="ph-current"></span>
            </div>
            <canvas id="chart-${m.id}"></canvas>
        </div>`).join('')}`;

        _bindEvents(container);
        _load();
    }

    function _bindEvents(container) {
        container.querySelector('#av-regen').addEventListener('click', _load);
        container.querySelector('#av-symbol').addEventListener('change', e => { currentSymbol = e.target.value; _load(); });
        container.querySelector('#av-period').addEventListener('change', e => { currentDays = +e.target.value; _load(); });

        container.querySelectorAll('.metric-toggle input').forEach(cb => {
            cb.addEventListener('change', e => {
                const panel = document.getElementById(`panel-${e.target.value}`);
                if (panel) panel.style.display = e.target.checked ? '' : 'none';
            });
        });

        container.querySelector('#av-live').addEventListener('click', function () {
            if (streamTimer) {
                clearInterval(streamTimer); streamTimer = null;
                this.textContent = '▶ Live'; this.classList.remove('btn-danger'); this.classList.add('btn-outline');
            } else {
                this.textContent = '⏹ Stop'; this.classList.remove('btn-outline'); this.classList.add('btn-danger');
                streamTimer = setInterval(_appendAndUpdate, 2000);
            }
        });
    }

    function _load() {
        ohlcData = TradingApp.MarketData.generateOHLC(currentSymbol, currentDays);
        _renderAll();
    }

    function _appendAndUpdate() {
        if (!ohlcData.length) return;
        const next = TradingApp.MarketData.generateNextBar(ohlcData[ohlcData.length - 1], currentSymbol);
        ohlcData.push(next);
        if (ohlcData.length > 750) ohlcData.shift();
        _renderAll();
    }

    function _renderAll() {
        _renderStats();
        METRICS.forEach(m => {
            const panel = document.getElementById(`panel-${m.id}`);
            if (!panel || panel.style.display === 'none') return;
            _renderMetric(m.id);
        });
    }

    function _renderStats() {
        const el = document.getElementById('av-stats');
        if (!el || !ohlcData.length) return;
        const closes = ohlcData.map(d => d.close);
        const last = closes[closes.length - 1];
        const first = closes[0];
        const high = Math.max(...ohlcData.map(d => d.high));
        const low = Math.min(...ohlcData.map(d => d.low));
        const rsi = TradingApp.Indicators.calcRSI(closes).filter(v => v !== null).pop() || 0;
        const vols = TradingApp.Indicators.calcVolatility(closes).filter(v => v !== null);
        const vol = vols.pop() || 0;
        const chg = last - first;
        const chgPct = chg / first * 100;
        const c = chg >= 0 ? '#22c55e' : '#ef4444';

        el.innerHTML = `
            <div class="stat-chip"><span class="sc-lbl">Price</span><span class="sc-val">$${last.toFixed(2)}</span></div>
            <div class="stat-chip"><span class="sc-lbl">Change</span><span class="sc-val" style="color:${c}">${chg >= 0 ? '+' : ''}${chgPct.toFixed(2)}%</span></div>
            <div class="stat-chip"><span class="sc-lbl">Period High</span><span class="sc-val" style="color:#22c55e">$${high.toFixed(2)}</span></div>
            <div class="stat-chip"><span class="sc-lbl">Period Low</span><span class="sc-val" style="color:#ef4444">$${low.toFixed(2)}</span></div>
            <div class="stat-chip"><span class="sc-lbl">RSI (14)</span><span class="sc-val" style="color:${rsi > 70 ? '#ef4444' : rsi < 30 ? '#22c55e' : '#94a3b8'}">${rsi.toFixed(1)}</span></div>
            <div class="stat-chip"><span class="sc-lbl">Volatility</span><span class="sc-val">${vol.toFixed(1)}%</span></div>
            <div class="stat-chip"><span class="sc-lbl">Bars</span><span class="sc-val">${ohlcData.length}</span></div>`;
    }

    function _renderMetric(id) {
        const canvas = document.getElementById(`chart-${id}`);
        if (!canvas) return;
        if (charts[id]) { charts[id].destroy(); delete charts[id]; }

        const closes = ohlcData.map(d => d.close);
        const labels = ohlcData.map(d => d.date);
        const I = TradingApp.Indicators;

        const opts = (yLabel) => ({
            responsive: true, maintainAspectRatio: false, animation: { duration: 200 },
            plugins: { legend: { labels: { color: '#94a3b8', font: { size: 10 } } }, tooltip: { mode: 'index', intersect: false } },
            scales: {
                x: { ticks: { color: '#64748b', maxTicksLimit: 8, font: { size: 10 } }, grid: { color: 'rgba(255,255,255,0.04)' } },
                y: { ticks: { color: '#94a3b8', callback: v => v !== null ? `${yLabel}${v.toFixed(2)}` : '' }, grid: { color: 'rgba(255,255,255,0.06)' } }
            }
        });

        const _current = (val, suffix = '') => {
            const el = document.getElementById(`ph-current-${id}`);
            if (el && val !== null && val !== undefined) el.textContent = `${suffix}${typeof val === 'number' ? val.toFixed(2) : val}`;
        };

        if (id === 'price') {
            const sma20 = I.calcSMA(closes, 20);
            const sma50 = I.calcSMA(closes, 50);
            const ema20 = I.calcEMA(closes, 20);
            _current(closes[closes.length - 1], '$');
            charts[id] = new Chart(canvas, {
                type: 'line',
                data: {
                    labels, datasets: [
                        { label: 'Price', data: closes, borderColor: '#00d4ff', borderWidth: 2, pointRadius: 0, fill: false, tension: 0.25 },
                        { label: 'SMA 20', data: sma20, borderColor: '#f59e0b', borderWidth: 1.5, pointRadius: 0, fill: false },
                        { label: 'SMA 50', data: sma50, borderColor: '#a78bfa', borderWidth: 1.5, pointRadius: 0, fill: false },
                        { label: 'EMA 20', data: ema20, borderColor: '#f97316', borderWidth: 1.2, pointRadius: 0, fill: false, borderDash: [4, 3] },
                    ]
                }, options: opts('$')
            });

        } else if (id === 'bb') {
            const bb = I.calcBollingerBands(closes, 20);
            _current(bb.upper[closes.length - 1], 'Upper $');
            charts[id] = new Chart(canvas, {
                type: 'line',
                data: {
                    labels, datasets: [
                        { label: 'Price', data: closes, borderColor: '#00d4ff', borderWidth: 1.5, pointRadius: 0, fill: false },
                        { label: 'BB Upper', data: bb.upper, borderColor: '#22c55e', borderWidth: 1, pointRadius: 0, fill: '+1', backgroundColor: 'rgba(34,197,94,0.06)' },
                        { label: 'BB Middle', data: bb.middle, borderColor: 'rgba(34,197,94,0.5)', borderWidth: 1, pointRadius: 0, fill: false, borderDash: [4, 3] },
                        { label: 'BB Lower', data: bb.lower, borderColor: '#22c55e', borderWidth: 1, pointRadius: 0, fill: false },
                    ]
                }, options: opts('$')
            });

        } else if (id === 'rsi') {
            const rsi = I.calcRSI(closes);
            _current(rsi.filter(v => v !== null).pop(), '');
            charts[id] = new Chart(canvas, {
                type: 'line',
                data: {
                    labels, datasets: [
                        { label: 'RSI', data: rsi, borderColor: '#e879f9', borderWidth: 1.5, pointRadius: 0, fill: false },
                        { label: '70', data: new Array(labels.length).fill(70), borderColor: 'rgba(239,68,68,0.35)', borderWidth: 1, pointRadius: 0, fill: false, borderDash: [4, 4] },
                        { label: '30', data: new Array(labels.length).fill(30), borderColor: 'rgba(34,197,94,0.35)', borderWidth: 1, pointRadius: 0, fill: false, borderDash: [4, 4] },
                    ]
                }, options: { ...opts(''), scales: { ...opts('').scales, y: { ...opts('').scales.y, min: 0, max: 100 } } }
            });

        } else if (id === 'macd') {
            const macd = I.calcMACD(closes);
            const lastH = macd.histogram.filter(v => v !== null).pop();
            _current(lastH, 'Hist: ');
            charts[id] = new Chart(canvas, {
                type: 'bar',
                data: {
                    labels, datasets: [
                        { type: 'bar', label: 'Histogram', data: macd.histogram, backgroundColor: macd.histogram.map(v => v >= 0 ? 'rgba(34,197,94,0.5)' : 'rgba(239,68,68,0.5)') },
                        { type: 'line', label: 'MACD', data: macd.macdLine, borderColor: '#00d4ff', borderWidth: 1.5, pointRadius: 0, fill: false },
                        { type: 'line', label: 'Signal', data: macd.signalLine, borderColor: '#f59e0b', borderWidth: 1.5, pointRadius: 0, fill: false },
                    ]
                }, options: opts('')
            });

        } else if (id === 'vol') {
            const vol = I.calcVolatility(closes, 20);
            _current(vol.filter(v => v !== null).pop(), '');
            charts[id] = new Chart(canvas, {
                type: 'line',
                data: {
                    labels, datasets: [
                        { label: 'Ann. Volatility %', data: vol, borderColor: '#f97316', backgroundColor: 'rgba(249,115,22,0.08)', borderWidth: 1.5, pointRadius: 0, fill: true }
                    ]
                }, options: opts('')
            });

        } else if (id === 'stoch') {
            const highs = ohlcData.map(d => d.high);
            const lows = ohlcData.map(d => d.low);
            const st = I.calcStochastic(highs, lows, closes);
            _current(st.kLine.filter(v => v !== null).pop(), '%K: ');
            charts[id] = new Chart(canvas, {
                type: 'line',
                data: {
                    labels, datasets: [
                        { label: '%K', data: st.kLine, borderColor: '#a78bfa', borderWidth: 1.5, pointRadius: 0, fill: false },
                        { label: '%D', data: st.dLine, borderColor: '#f9a8d4', borderWidth: 1.5, pointRadius: 0, fill: false, borderDash: [4, 3] },
                        { label: '80', data: new Array(labels.length).fill(80), borderColor: 'rgba(239,68,68,0.3)', borderWidth: 1, pointRadius: 0, fill: false, borderDash: [3, 3] },
                        { label: '20', data: new Array(labels.length).fill(20), borderColor: 'rgba(34,197,94,0.3)', borderWidth: 1, pointRadius: 0, fill: false, borderDash: [3, 3] },
                    ]
                }, options: { ...opts(''), scales: { ...opts('').scales, y: { ...opts('').scales.y, min: 0, max: 100 } } }
            });
        }
    }

    function destroy() {
        if (streamTimer) { clearInterval(streamTimer); streamTimer = null; }
        Object.values(charts).forEach(c => c.destroy());
        charts = {};
    }

    return { render, destroy };
})();
