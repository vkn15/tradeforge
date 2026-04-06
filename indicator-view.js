// ============================================================
//  indicator-view.js  –  Task 1: Indicator Builder & Backtester
// ============================================================
window.TradingApp = window.TradingApp || {};

TradingApp.IndicatorView = (() => {
    let chart = null;
    let rsiChart = null;
    let macdChart = null;
    let ohlcData = [];
    let currentSymbol = 'AAPL';
    let currentDays = 180;

    const colors = {
        price: '#00d4ff', sma20: '#f59e0b', sma50: '#a78bfa',
        ema: '#f97316', bbUpper: 'rgba(34,197,94,0.7)', bbLower: 'rgba(34,197,94,0.7)',
        bbFill: 'rgba(34,197,94,0.08)', rsi: '#e879f9', macd: '#00d4ff', signal: '#f59e0b'
    };

    function render(container) {
        container.innerHTML = `
        <div class="view-header">
            <h2 class="view-title">🔧 Indicator & Strategy Builder</h2>
            <p class="view-sub">Create indicators, build trading rules, and run a backtest.</p>
        </div>

        <div class="ctrl-bar">
            <div class="ctrl-group">
                <label>Asset</label>
                <select id="iv-symbol" class="select-input">
                    ${TradingApp.MarketData.getAllAssets().map(a => `<option value="${a.symbol}">${a.symbol} – ${a.name}</option>`).join('')}
                </select>
            </div>
            <div class="ctrl-group">
                <label>Period</label>
                <select id="iv-period" class="select-input">
                    <option value="90">3 Months</option>
                    <option value="180" selected>6 Months</option>
                    <option value="365">1 Year</option>
                    <option value="730">2 Years</option>
                </select>
            </div>
            <button id="iv-regen" class="btn btn-primary">⟳ Regenerate Data</button>
        </div>

        <!-- Indicator Toggles -->
        <div class="glass-card">
            <h3 class="card-title">📈 Active Indicators</h3>
            <div class="indicator-toggles">
                <label class="toggle-chip" data-ind="sma20"><input type="checkbox" checked> SMA 20</label>
                <label class="toggle-chip" data-ind="sma50"><input type="checkbox" checked> SMA 50</label>
                <label class="toggle-chip" data-ind="ema"><input type="checkbox" checked> EMA 20</label>
                <label class="toggle-chip" data-ind="bb"><input type="checkbox"> Bollinger Bands</label>
                <label class="toggle-chip rsi-chip" data-ind="rsi"><input type="checkbox" checked> RSI (14)</label>
                <label class="toggle-chip macd-chip" data-ind="macd"><input type="checkbox"> MACD</label>
            </div>
        </div>

        <!-- Main Chart -->
        <div class="glass-card chart-card">
            <canvas id="iv-main-chart"></canvas>
        </div>

        <!-- RSI Sub-chart -->
        <div class="glass-card chart-card rsi-panel" id="rsi-panel" style="height:180px">
            <div class="sub-chart-label">RSI (14)</div>
            <canvas id="iv-rsi-chart"></canvas>
        </div>

        <!-- MACD Sub-chart -->
        <div class="glass-card chart-card macd-panel" id="macd-panel" style="height:180px;display:none">
            <div class="sub-chart-label">MACD (12/26/9)</div>
            <canvas id="iv-macd-chart"></canvas>
        </div>

        <!-- Strategy Builder -->
        <div class="glass-card">
            <h3 class="card-title">⚡ Strategy Rule Builder</h3>
            <div class="strategy-grid">
                <div class="strategy-col">
                    <div class="strategy-label">🟢 BUY when:</div>
                    <select id="buy-type" class="select-input cond-select" data-role="buy">
                        ${TradingApp.Strategy.CONDITIONS.map(c => `<option value="${c.id}">${c.label}</option>`).join('')}
                    </select>
                    <div id="buy-params" class="param-row"></div>
                </div>
                <div class="strategy-col">
                    <div class="strategy-label">🔴 SELL when:</div>
                    <select id="sell-type" class="select-input cond-select" data-role="sell">
                        ${TradingApp.Strategy.CONDITIONS.map((c, i) => `<option value="${c.id}" ${i === 2 ? 'selected' : ''}>${c.label}</option>`).join('')}
                    </select>
                    <div id="sell-params" class="param-row"></div>
                </div>
            </div>
            <div class="strategy-actions">
                <button id="run-backtest" class="btn btn-success btn-lg">▶ Run Backtest</button>
            </div>
        </div>

        <!-- Backtest Results -->
        <div id="bt-results" class="glass-card" style="display:none">
            <h3 class="card-title">📊 Backtest Results</h3>
            <div id="bt-stats" class="stats-grid"></div>
            <div id="bt-trades" class="trade-log"></div>
        </div>`;

        _bindEvents(container);
        _loadChart();
    }

    function _bindEvents(container) {
        container.querySelector('#iv-regen').addEventListener('click', _loadChart);
        container.querySelector('#iv-symbol').addEventListener('change', e => { currentSymbol = e.target.value; _loadChart(); });
        container.querySelector('#iv-period').addEventListener('change', e => { currentDays = +e.target.value; _loadChart(); });

        // Indicator toggles
        container.querySelectorAll('.toggle-chip input').forEach(cb => {
            cb.addEventListener('change', () => _updateMainChart());
        });
        container.querySelectorAll('.rsi-chip input').forEach(cb =>
            cb.addEventListener('change', e => { document.getElementById('rsi-panel').style.display = e.target.checked ? '' : 'none'; })
        );
        container.querySelectorAll('.macd-chip input').forEach(cb =>
            cb.addEventListener('change', e => { document.getElementById('macd-panel').style.display = e.target.checked ? '' : 'none'; })
        );

        // Condition selectors
        container.querySelectorAll('.cond-select').forEach(sel => {
            sel.addEventListener('change', () => _updateParams(sel));
            _updateParams(sel);
        });

        container.querySelector('#run-backtest').addEventListener('click', _runBacktest);
    }

    function _updateParams(sel) {
        const role = sel.dataset.role;
        const cond = TradingApp.Strategy.CONDITIONS.find(c => c.id === sel.value);
        const panel = document.getElementById(`${role}-params`);
        panel.innerHTML = cond.params.map(p => `
            <div class="param-item">
                <label>${p.label}</label>
                <input type="number" class="num-input" id="${role}-p-${p.name}" value="${p.default}" min="${p.min}" max="${p.max}">
            </div>`).join('');
    }

    function _getRule(role) {
        const sel = document.getElementById(`${role}-type`);
        const cond = TradingApp.Strategy.CONDITIONS.find(c => c.id === sel.value);
        const params = {};
        cond.params.forEach(p => {
            const el = document.getElementById(`${role}-p-${p.name}`);
            if (el) params[p.name] = +el.value;
        });
        return { type: sel.value, params };
    }

    function _loadChart() {
        ohlcData = TradingApp.MarketData.generateOHLC(currentSymbol, currentDays);
        _buildMainChart();
        _buildRSIChart();
        _buildMACDChart();
    }

    function _activeInds() {
        const active = {};
        document.querySelectorAll('.indicator-toggles .toggle-chip input').forEach(cb => {
            const ind = cb.closest('[data-ind]').dataset.ind;
            active[ind] = cb.checked;
        });
        return active;
    }

    function _buildMainChart() {
        if (chart) { chart.destroy(); chart = null; }
        const canvas = document.getElementById('iv-main-chart');
        if (!canvas) return;
        const active = _activeInds();
        const labels = ohlcData.map(d => d.date);
        const closes = ohlcData.map(d => d.close);
        const I = TradingApp.Indicators;

        const datasets = [
            { label: currentSymbol, data: closes, borderColor: colors.price, borderWidth: 2, fill: false, pointRadius: 0, tension: 0.3 }
        ];

        if (active.sma20) {
            const sma = I.calcSMA(closes, 20);
            datasets.push({ label: 'SMA 20', data: sma, borderColor: colors.sma20, borderWidth: 1.5, pointRadius: 0, fill: false });
        }
        if (active.sma50) {
            const sma = I.calcSMA(closes, 50);
            datasets.push({ label: 'SMA 50', data: sma, borderColor: colors.sma50, borderWidth: 1.5, pointRadius: 0, fill: false });
        }
        if (active.ema) {
            const ema = I.calcEMA(closes, 20);
            datasets.push({ label: 'EMA 20', data: ema, borderColor: colors.ema, borderWidth: 1.5, pointRadius: 0, fill: false, borderDash: [5, 3] });
        }
        if (active.bb) {
            const bb = I.calcBollingerBands(closes, 20);
            datasets.push(
                { label: 'BB Upper', data: bb.upper, borderColor: colors.bbUpper, borderWidth: 1, pointRadius: 0, fill: '+1', backgroundColor: colors.bbFill },
                { label: 'BB Middle', data: bb.middle, borderColor: 'rgba(34,197,94,0.5)', borderWidth: 1, pointRadius: 0, fill: false, borderDash: [3, 3] },
                { label: 'BB Lower', data: bb.lower, borderColor: colors.bbLower, borderWidth: 1, pointRadius: 0, fill: false }
            );
        }

        chart = new Chart(canvas, {
            type: 'line',
            data: { labels, datasets },
            options: _chartOptions(`${currentSymbol} Price`, '$')
        });
    }

    function _updateMainChart() { _buildMainChart(); }

    function _buildRSIChart() {
        if (rsiChart) { rsiChart.destroy(); rsiChart = null; }
        const canvas = document.getElementById('iv-rsi-chart');
        if (!canvas) return;
        const closes = ohlcData.map(d => d.close);
        const rsi = TradingApp.Indicators.calcRSI(closes, 14);
        const labels = ohlcData.map(d => d.date);

        rsiChart = new Chart(canvas, {
            type: 'line',
            data: {
                labels,
                datasets: [
                    { label: 'RSI', data: rsi, borderColor: colors.rsi, borderWidth: 1.5, pointRadius: 0, fill: false },
                    { label: 'Overbought', data: new Array(labels.length).fill(70), borderColor: 'rgba(239,68,68,0.4)', borderWidth: 1, pointRadius: 0, fill: false, borderDash: [4, 4] },
                    { label: 'Oversold', data: new Array(labels.length).fill(30), borderColor: 'rgba(34,197,94,0.4)', borderWidth: 1, pointRadius: 0, fill: false, borderDash: [4, 4] }
                ]
            },
            options: { ..._chartOptions('RSI', ''), scales: { y: { ..._chartOptions('', '').scales.y, min: 0, max: 100 } } }
        });
    }

    function _buildMACDChart() {
        if (macdChart) { macdChart.destroy(); macdChart = null; }
        const canvas = document.getElementById('iv-macd-chart');
        if (!canvas) return;
        const closes = ohlcData.map(d => d.close);
        const macd = TradingApp.Indicators.calcMACD(closes);
        const labels = ohlcData.map(d => d.date);

        macdChart = new Chart(canvas, {
            type: 'bar',
            data: {
                labels,
                datasets: [
                    { label: 'Histogram', data: macd.histogram, backgroundColor: macd.histogram.map(v => v >= 0 ? 'rgba(34,197,94,0.5)' : 'rgba(239,68,68,0.5)'), type: 'bar' },
                    { label: 'MACD', data: macd.macdLine, borderColor: colors.macd, borderWidth: 1.5, pointRadius: 0, type: 'line', fill: false },
                    { label: 'Signal', data: macd.signalLine, borderColor: colors.signal, borderWidth: 1.5, pointRadius: 0, type: 'line', fill: false }
                ]
            },
            options: _chartOptions('MACD', '')
        });
    }

    function _chartOptions(title, prefix) {
        return {
            responsive: true, maintainAspectRatio: false, animation: { duration: 400 },
            plugins: { legend: { labels: { color: '#94a3b8', font: { size: 11 } } }, tooltip: { mode: 'index', intersect: false } },
            scales: {
                x: { ticks: { color: '#64748b', maxTicksLimit: 8, font: { size: 10 } }, grid: { color: 'rgba(255,255,255,0.04)' } },
                y: { ticks: { color: '#94a3b8', callback: v => v !== null ? `${prefix}${typeof v === 'number' ? v.toFixed(2) : v}` : '' }, grid: { color: 'rgba(255,255,255,0.06)' } }
            }
        };
    }

    function _runBacktest() {
        const buyRule = _getRule('buy');
        const sellRule = _getRule('sell');
        const result = TradingApp.Strategy.runBacktest(ohlcData, buyRule, sellRule);
        const s = result.stats;

        const rPanel = document.getElementById('bt-results');
        rPanel.style.display = '';

        const pct = s.totalReturn;
        const color = pct >= 0 ? '#22c55e' : '#ef4444';
        document.getElementById('bt-stats').innerHTML = `
            <div class="stat-card"><div class="stat-val" style="color:${color}">${pct >= 0 ? '+' : ''}${pct}%</div><div class="stat-lbl">Total Return</div></div>
            <div class="stat-card"><div class="stat-val" style="color:${pct >= 0 ? '#22c55e' : '#ef4444'}">${pct >= 0 ? '+' : ''}$${s.totalPnL}</div><div class="stat-lbl">Net P&L</div></div>
            <div class="stat-card"><div class="stat-val">$${s.finalCash.toLocaleString()}</div><div class="stat-lbl">Final Balance</div></div>
            <div class="stat-card"><div class="stat-val">${s.tradeCount}</div><div class="stat-lbl">Total Trades</div></div>
            <div class="stat-card"><div class="stat-val" style="color:#22c55e">${s.winRate}%</div><div class="stat-lbl">Win Rate</div></div>
            <div class="stat-card"><div class="stat-val" style="color:#ef4444">-${s.maxDrawdown}%</div><div class="stat-lbl">Max Drawdown</div></div>`;

        const sells = result.trades.filter(t => t.type === 'SELL').slice(0, 20);
        document.getElementById('bt-trades').innerHTML = `
            <h4 style="color:#94a3b8;margin-bottom:8px">Recent Trades (last ${sells.length})</h4>
            <div class="trade-table-wrap">
            <table class="trade-table">
                <thead><tr><th>Date</th><th>Type</th><th>Price</th><th>Qty</th><th>P&L</th></tr></thead>
                <tbody>
                ${result.trades.slice(0, 30).map(t => `
                    <tr>
                        <td>${t.date}</td>
                        <td><span class="badge ${t.type === 'BUY' ? 'badge-buy' : 'badge-sell'}">${t.type}</span></td>
                        <td>$${t.price.toFixed(2)}</td>
                        <td>${t.qty}</td>
                        <td style="color:${t.pnl >= 0 ? '#22c55e' : '#ef4444'}">${t.pnl !== undefined ? (t.pnl >= 0 ? '+' : '') + '$' + t.pnl.toFixed(2) : '—'}</td>
                    </tr>`).join('')}
                </tbody>
            </table></div>`;
    }

    return { render };
})();
