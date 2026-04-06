// ============================================================
//  portfolio-view.js  –  Task 5: Advanced Portfolio Simulation
// ============================================================
window.TradingApp = window.TradingApp || {};

TradingApp.PortfolioView = (() => {
    let pieChart = null;
    let lineChart = null;
    let priceData = {};   // { symbol: ohlcData[] }
    let streamTimer = null;
    const SYMBOLS = ['AAPL', 'MSFT', 'GOOGL', 'TSLA', 'AMZN', 'NVDA', 'BTC', 'ETH', 'META'];

    function render(container) {
        // Pre-populate current prices
        SYMBOLS.forEach(sym => {
            const data = TradingApp.MarketData.generateOHLC(sym, 120);
            priceData[sym] = data;
            const cp = data[data.length - 1].close;
            TradingApp.Portfolio.updatePrice(sym, cp);
        });

        container.innerHTML = `
        <div class="view-header">
            <h2 class="view-title">💼 Portfolio Simulation</h2>
            <p class="view-sub">Buy and sell assets with simulated money. 0.1% transaction fee applies.</p>
        </div>

        <!-- Summary Cards -->
        <div id="pf-cards" class="summary-cards"></div>

        <div class="pf-grid">
            <!-- Trade Panel -->
            <div class="glass-card">
                <h3 class="card-title">📤 Execute Trade</h3>
                <div class="trade-form">
                    <div class="form-row">
                        <label>Asset</label>
                        <select id="pf-sym" class="select-input">
                            ${SYMBOLS.map(s => `<option value="${s}">${s}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-row">
                        <label>Quantity</label>
                        <input type="number" id="pf-qty" class="num-input" value="10" min="1" max="10000">
                    </div>
                    <div class="price-preview" id="pf-price-preview">Market Price: —</div>
                    <div class="form-row btn-row">
                        <button id="pf-buy"  class="btn btn-success">🟢 Buy</button>
                        <button id="pf-sell" class="btn btn-danger">🔴 Sell</button>
                    </div>
                    <div id="pf-msg" class="trade-msg"></div>
                </div>
                <div class="form-divider"></div>
                <button id="pf-reset" class="btn btn-outline btn-sm">⟳ Reset Portfolio</button>
            </div>

            <!-- Allocation Pie -->
            <div class="glass-card">
                <h3 class="card-title">🥧 Asset Allocation</h3>
                <div style="height:260px;position:relative">
                    <canvas id="pf-pie"></canvas>
                </div>
            </div>

            <!-- Portfolio Value Line Chart -->
            <div class="glass-card" style="grid-column:1/-1">
                <h3 class="card-title">📈 Portfolio Value</h3>
                <div style="height:200px">
                    <canvas id="pf-line"></canvas>
                </div>
            </div>
        </div>

        <!-- Holdings Table -->
        <div class="glass-card">
            <h3 class="card-title">📋 Holdings</h3>
            <div id="pf-holdings"></div>
        </div>

        <!-- Trade History -->
        <div class="glass-card">
            <h3 class="card-title">🕐 Trade History</h3>
            <div id="pf-history" class="trade-log"></div>
        </div>`;

        _bindEvents(container);
        _updateUI();
        _startPriceTick();
    }

    function _bindEvents(container) {
        const symSel = container.querySelector('#pf-sym');
        symSel.addEventListener('change', _updatePricePreview);

        container.querySelector('#pf-buy').addEventListener('click', () => _trade('buy'));
        container.querySelector('#pf-sell').addEventListener('click', () => _trade('sell'));
        container.querySelector('#pf-reset').addEventListener('click', () => {
            if (confirm('Reset portfolio to $100,000 cash? All trades will be lost.')) {
                TradingApp.Portfolio.resetPortfolio();
                _updateUI();
            }
        });
        _updatePricePreview();
    }

    function _updatePricePreview() {
        const sym = document.getElementById('pf-sym')?.value;
        if (!sym) return;
        const cp = TradingApp.Portfolio.currentPrice(sym) || (priceData[sym]?.slice(-1)[0]?.close ?? 0);
        const el = document.getElementById('pf-price-preview');
        if (el) el.textContent = `Market Price: $${cp.toFixed(2)}`;
    }

    function _trade(dir) {
        const sym = document.getElementById('pf-sym').value;
        const qty = document.getElementById('pf-qty').value;
        const cp = TradingApp.Portfolio.currentPrice(sym) || (priceData[sym]?.slice(-1)[0]?.close ?? 0);
        const msg = document.getElementById('pf-msg');

        const result = dir === 'buy'
            ? TradingApp.Portfolio.buyAsset(sym, qty, cp)
            : TradingApp.Portfolio.sellAsset(sym, qty, cp);

        if (result.ok) {
            const details = dir === 'buy'
                ? `Bought ${qty} ${sym} @ $${cp.toFixed(2)} | Fee: $${result.fee.toFixed(2)}`
                : `Sold ${qty} ${sym} @ $${cp.toFixed(2)} | P&L: ${result.realizedPnL >= 0 ? '+' : ''}$${result.realizedPnL.toFixed(2)}`;
            msg.className = 'trade-msg success';
            msg.textContent = details;
            _savePortfolio();
        } else {
            msg.className = 'trade-msg error';
            msg.textContent = result.error;
        }

        setTimeout(() => { if (msg) msg.textContent = ''; }, 4000);
        _updateUI();
    }

    function _startPriceTick() {
        if (streamTimer) clearInterval(streamTimer);
        streamTimer = setInterval(() => {
            SYMBOLS.forEach(sym => {
                const data = priceData[sym];
                if (!data?.length) return;
                const next = TradingApp.MarketData.generateNextBar(data[data.length - 1], sym);
                data.push(next);
                if (data.length > 300) data.shift();
                TradingApp.Portfolio.updatePrice(sym, next.close);
            });
            _updatePricePreview();
            _updateUI();
        }, 3000);
    }

    function _updateUI() {
        const s = TradingApp.Portfolio.getSummary();
        _renderCards(s);
        _renderHoldings(s);
        _renderHistory(s);
        _renderPie(s);
        _renderLine(s);
    }

    function _renderCards(s) {
        const el = document.getElementById('pf-cards');
        if (!el) return;
        const fmt = (n, prefix = '$') => `${prefix}${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        const pctColor = v => v >= 0 ? '#22c55e' : '#ef4444';
        el.innerHTML = `
            <div class="sum-card"><div class="sc-val">$${s.totalValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div><div class="sc-lbl">Total Value</div></div>
            <div class="sum-card"><div class="sc-val">${fmt(s.cash)}</div><div class="sc-lbl">Cash Balance</div></div>
            <div class="sum-card"><div class="sc-val" style="color:${pctColor(s.totalReturn)}">${s.totalReturn >= 0 ? '+' : ''}${fmt(s.totalReturn)}</div><div class="sc-lbl">Total Return</div></div>
            <div class="sum-card"><div class="sc-val" style="color:${pctColor(s.totalReturnPct)}">${s.totalReturnPct >= 0 ? '+' : ''}${s.totalReturnPct.toFixed(2)}%</div><div class="sc-lbl">Return %</div></div>
            <div class="sum-card"><div class="sc-val" style="color:${pctColor(s.totalUPnL)}">${s.totalUPnL >= 0 ? '+' : ''}${fmt(s.totalUPnL)}</div><div class="sc-lbl">Unrealized P&L</div></div>
            <div class="sum-card"><div class="sc-val" style="color:${pctColor(s.realizedPnL)}">${s.realizedPnL >= 0 ? '+' : ''}${fmt(s.realizedPnL)}</div><div class="sc-lbl">Realized P&L</div></div>`;
    }

    function _renderHoldings(s) {
        const el = document.getElementById('pf-holdings');
        if (!el) return;
        const rows = Object.values(s.holdings);
        if (!rows.length) { el.innerHTML = '<p style="color:#64748b">No holdings. Use the trade panel to buy assets.</p>'; return; }
        el.innerHTML = `
        <div class="trade-table-wrap">
        <table class="trade-table">
            <thead><tr><th>Symbol</th><th>Qty</th><th>Avg Cost</th><th>Current</th><th>Mkt Value</th><th>Unr. P&L</th><th>Return %</th></tr></thead>
            <tbody>
            ${rows.map(h => {
            const c = '#22c55e', r = '#ef4444';
            return `<tr>
                    <td><span style="color:${h.info?.color || '#00d4ff'};font-weight:600">${h.symbol}</span></td>
                    <td>${h.qty}</td>
                    <td>$${h.avgCost.toFixed(2)}</td>
                    <td>$${h.currentPrice.toFixed(2)}</td>
                    <td>$${h.marketValue.toFixed(2)}</td>
                    <td style="color:${h.unrealizedPnL >= 0 ? c : r}">${h.unrealizedPnL >= 0 ? '+' : ''}$${h.unrealizedPnL.toFixed(2)}</td>
                    <td style="color:${h.unrealizedPnLPct >= 0 ? c : r}">${h.unrealizedPnLPct >= 0 ? '+' : ''}${h.unrealizedPnLPct.toFixed(2)}%</td>
                </tr>`;
        }).join('')}
            </tbody>
        </table></div>`;
    }

    function _renderHistory(s) {
        const el = document.getElementById('pf-history');
        if (!el) return;
        if (!s.tradeHistory.length) { el.innerHTML = '<p style="color:#64748b">No trades yet.</p>'; return; }
        el.innerHTML = `
        <div class="trade-table-wrap">
        <table class="trade-table">
            <thead><tr><th>Time</th><th>Type</th><th>Symbol</th><th>Qty</th><th>Price</th><th>Fee</th><th>P&L</th><th>Balance</th></tr></thead>
            <tbody>
            ${s.tradeHistory.map(t => `<tr>
                <td style="font-size:11px;color:#64748b">${new Date(t.timestamp).toLocaleTimeString()}</td>
                <td><span class="badge ${t.type === 'BUY' ? 'badge-buy' : 'badge-sell'}">${t.type}</span></td>
                <td>${t.symbol}</td>
                <td>${t.qty}</td>
                <td>$${t.price.toFixed(2)}</td>
                <td style="color:#64748b">$${t.fee.toFixed(2)}</td>
                <td style="color:${(t.realizedPnL || 0) >= 0 ? '#22c55e' : '#ef4444'}">${t.realizedPnL !== undefined ? (t.realizedPnL >= 0 ? '+' : '') + '$' + t.realizedPnL.toFixed(2) : '—'}</td>
                <td>$${t.cash_after.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            </tr>`).join('')}
            </tbody>
        </table></div>`;
    }

    function _renderPie(s) {
        const canvas = document.getElementById('pf-pie');
        if (!canvas) return;
        if (pieChart) { pieChart.destroy(); pieChart = null; }
        const labels = Object.keys(s.allocation);
        const vals = Object.values(s.allocation);
        if (!vals.some(v => v > 0)) return;
        const COLORS = ['#00d4ff', '#7c3aed', '#f59e0b', '#ef4444', '#10b981', '#84cc16', '#f97316', '#06b6d4', '#94a3b8', '#c084fc'];

        pieChart = new Chart(canvas, {
            type: 'doughnut',
            data: {
                labels,
                datasets: [{ data: vals, backgroundColor: labels.map((_, i) => COLORS[i % COLORS.length]), borderColor: '#0a0e1a', borderWidth: 2 }]
            },
            options: {
                responsive: true, maintainAspectRatio: false, cutout: '60%',
                plugins: {
                    legend: { position: 'right', labels: { color: '#94a3b8', font: { size: 11 } } },
                    tooltip: { callbacks: { label: ctx => `${ctx.label}: $${ctx.raw.toFixed(2)} (${(ctx.raw / vals.reduce((a, b) => a + b, 0) * 100).toFixed(1)}%)` } }
                }
            }
        });
    }

    function _renderLine(s) {
        const canvas = document.getElementById('pf-line');
        if (!canvas) return;
        if (lineChart) { lineChart.destroy(); lineChart = null; }
        const vh = s.valueHistory;
        if (vh.length < 2) return;
        const labels = vh.map((_, i) => i);
        const values = vh.map(v => v.value);

        lineChart = new Chart(canvas, {
            type: 'line',
            data: {
                labels,
                datasets: [{
                    label: 'Portfolio Value',
                    data: values,
                    borderColor: '#00d4ff',
                    backgroundColor: 'rgba(0,212,255,0.08)',
                    borderWidth: 2,
                    fill: true,
                    pointRadius: 0,
                    tension: 0.4
                }, {
                    label: 'Initial ($100k)',
                    data: new Array(values.length).fill(100000),
                    borderColor: 'rgba(255,255,255,0.2)',
                    borderWidth: 1,
                    borderDash: [5, 5],
                    pointRadius: 0,
                    fill: false
                }]
            },
            options: {
                responsive: true, maintainAspectRatio: false, animation: false,
                plugins: { legend: { labels: { color: '#94a3b8', font: { size: 11 } } } },
                scales: {
                    x: { display: false },
                    y: { ticks: { color: '#94a3b8', callback: v => `$${(v / 1000).toFixed(0)}k` }, grid: { color: 'rgba(255,255,255,0.05)' } }
                }
            }
        });
    }

    function _savePortfolio() {
        if (TradingApp.Auth.isLoggedIn()) TradingApp.Auth.saveUserData();
    }

    function destroy() {
        if (streamTimer) { clearInterval(streamTimer); streamTimer = null; }
        if (pieChart) { pieChart.destroy(); pieChart = null; }
        if (lineChart) { lineChart.destroy(); lineChart = null; }
    }

    return { render, destroy };
})();
