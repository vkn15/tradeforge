// ============================================================
//  multi-asset-view.js  –  Task 3: Multi-Asset Chart Comparison
// ============================================================
window.TradingApp = window.TradingApp || {};

TradingApp.MultiAssetView = (() => {
    let chart = null;
    let ohlcMap = {};    // { symbol: ohlcData[] }
    let streamStop = null;
    let normalizedData = {};
    let chartType = 'line';
    let days = 180;

    const ALL_SYMBOLS = ['AAPL', 'MSFT', 'BTC', 'ETH', 'GOOGL', 'TSLA', 'NVDA', 'TLT'];
    let selected = ['AAPL', 'MSFT', 'BTC'];

    function render(container) {
        container.innerHTML = `
        <div class="view-header">
            <h2 class="view-title">📊 Multi-Asset Chart Comparison</h2>
            <p class="view-sub">Compare up to 5 assets on the same chart. Prices normalized to % return from start.</p>
        </div>

        <div class="ctrl-bar">
            <div class="ctrl-group">
                <label>Chart Type</label>
                <select id="ma-charttype" class="select-input">
                    <option value="line">Line</option>
                    <option value="bar">Bar</option>
                </select>
            </div>
            <div class="ctrl-group">
                <label>Period</label>
                <select id="ma-period" class="select-input">
                    <option value="30">1 Month</option>
                    <option value="90">3 Months</option>
                    <option value="180" selected>6 Months</option>
                    <option value="365">1 Year</option>
                </select>
            </div>
            <button id="ma-regen" class="btn btn-primary">⟳ Regenerate</button>
            <div class="live-badge" id="ma-live">● LIVE</div>
        </div>

        <!-- Asset selector chips -->
        <div class="glass-card">
            <h3 class="card-title">Select Assets (max 5)</h3>
            <div class="asset-chips">
                ${ALL_SYMBOLS.map(sym => {
            const info = TradingApp.MarketData.getAssetInfo(sym);
            return `<label class="asset-chip ${selected.includes(sym) ? 'active' : ''}" data-sym="${sym}">
                        <input type="checkbox" value="${sym}" ${selected.includes(sym) ? 'checked' : ''}>
                        <span class="chip-sym">${sym}</span>
                        <span class="chip-name">${info.name}</span>
                    </label>`;
        }).join('')}
            </div>
        </div>

        <!-- Asset performance table -->
        <div class="glass-card">
            <h3 class="card-title">Performance Summary</h3>
            <div id="ma-perf-table"></div>
        </div>

        <!-- Chart -->
        <div class="glass-card chart-card" style="height:420px">
            <canvas id="ma-chart"></canvas>
        </div>`;

        _bindEvents(container);
        _loadData();
    }

    function _bindEvents(container) {
        container.querySelector('#ma-regen').addEventListener('click', _loadData);
        container.querySelector('#ma-charttype').addEventListener('change', e => {
            chartType = e.target.value;
            _drawChart();
        });
        container.querySelector('#ma-period').addEventListener('change', e => {
            days = +e.target.value;
            _loadData();
        });

        container.querySelector('.asset-chips').addEventListener('change', e => {
            const sym = e.target.value;
            if (e.target.checked) {
                if (selected.length >= 5) { e.target.checked = false; return; }
                if (!selected.includes(sym)) selected.push(sym);
                e.target.closest('.asset-chip').classList.add('active');
            } else {
                selected = selected.filter(s => s !== sym);
                e.target.closest('.asset-chip').classList.remove('active');
            }
            _loadData();
        });
    }

    function _loadData() {
        if (streamStop) { clearInterval(streamStop); streamStop = null; }
        if (selected.length === 0) return;

        ohlcMap = {};
        selected.forEach(sym => { ohlcMap[sym] = TradingApp.MarketData.generateOHLC(sym, days); });
        _buildNormalized();
        _drawChart();
        _updatePerfTable();
        _startStream();
    }

    function _buildNormalized() {
        normalizedData = {};
        selected.forEach(sym => {
            const data = ohlcMap[sym];
            if (!data.length) return;
            const base = data[0].close;
            normalizedData[sym] = data.map(d => ({
                date: d.date,
                pct: parseFloat(((d.close - base) / base * 100).toFixed(4)),
                raw: d.close
            }));
        });
    }

    function _drawChart() {
        if (chart) { chart.destroy(); chart = null; }
        const canvas = document.getElementById('ma-chart');
        if (!canvas || !selected.length) return;

        // Use the longest common label set
        const allDates = selected.map(sym => (normalizedData[sym] || []).map(d => d.date));
        const labels = allDates.reduce((a, b) => a.length < b.length ? a : b, allDates[0] || []);

        const datasets = selected.map(sym => {
            const info = TradingApp.MarketData.getAssetInfo(sym);
            const values = (normalizedData[sym] || []).map(d => d.pct);
            return {
                label: sym,
                data: values.slice(0, labels.length),
                borderColor: info.color,
                backgroundColor: info.color.replace(')', ',0.15)').replace('rgb', 'rgba'),
                borderWidth: chartType === 'line' ? 2 : 1,
                pointRadius: 0,
                fill: chartType === 'line' ? false : { target: 'origin', above: info.color.replace(')', ',0.1)').replace('rgb', 'rgba') },
                tension: 0.3
            };
        });

        chart = new Chart(canvas, {
            type: chartType,
            data: { labels, datasets },
            options: {
                responsive: true, maintainAspectRatio: false, animation: { duration: 300 },
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: { labels: { color: '#94a3b8' } },
                    tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${ctx.raw >= 0 ? '+' : ''}${ctx.raw.toFixed(2)}%` } }
                },
                scales: {
                    x: { ticks: { color: '#64748b', maxTicksLimit: 10, font: { size: 10 } }, grid: { color: 'rgba(255,255,255,0.04)' } },
                    y: { ticks: { color: '#94a3b8', callback: v => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%` }, grid: { color: 'rgba(255,255,255,0.06)' } }
                }
            }
        });
    }

    function _updatePerfTable() {
        const el = document.getElementById('ma-perf-table');
        if (!el) return;
        const rows = selected.map(sym => {
            const data = normalizedData[sym];
            if (!data || !data.length) return '';
            const info = TradingApp.MarketData.getAssetInfo(sym);
            const last = data[data.length - 1];
            const pct = last.pct;
            const price = last.raw;
            const color = pct >= 0 ? '#22c55e' : '#ef4444';
            const max = Math.max(...data.map(d => d.pct));
            const min = Math.min(...data.map(d => d.pct));
            const vol = (() => {
                const d = ohlcMap[sym].map(b => b.close);
                const v = TradingApp.Indicators.calcVolatility(d, 20);
                const validV = v.filter(x => x !== null);
                return validV.length ? validV[validV.length - 1] : 0;
            })();

            return `<div class="perf-row">
                <div class="perf-sym" style="color:${info.color}">${sym}</div>
                <div class="perf-name">${info.name}</div>
                <div class="perf-price">$${price.toFixed(2)}</div>
                <div class="perf-ret" style="color:${color}">${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%</div>
                <div class="perf-hi" style="color:#22c55e">▲${max.toFixed(2)}%</div>
                <div class="perf-lo" style="color:#ef4444">▼${Math.abs(min).toFixed(2)}%</div>
                <div class="perf-vol">${vol.toFixed(1)}% vol</div>
            </div>`;
        });
        el.innerHTML = `
            <div class="perf-header">
                <div>Symbol</div><div>Name</div><div>Price</div><div>Return</div><div>Peak</div><div>Trough</div><div>Volatility</div>
            </div>${rows.join('')}`;
    }

    function _startStream() {
        let tick = 0;
        streamStop = setInterval(() => {
            // Add next bar to each asset
            selected.forEach(sym => {
                const data = ohlcMap[sym];
                const last = data[data.length - 1];
                const next = TradingApp.MarketData.generateNextBar(last, sym);
                data.push(next);
                if (data.length > 500) data.shift();
            });
            _buildNormalized();
            tick++;
            if (tick % 1 === 0) {  // update chart every tick
                _drawChart();
                _updatePerfTable();
            }
        }, 3000);
    }

    function destroy() {
        if (streamStop) { clearInterval(streamStop); streamStop = null; }
        if (chart) { chart.destroy(); chart = null; }
    }

    return { render, destroy };
})();
