// ============================================================
//  pattern-view.js  –  Task 4: Candlestick Pattern Recognition
// ============================================================
window.TradingApp = window.TradingApp || {};

TradingApp.PatternView = (() => {
    let chart = null;
    let ohlcData = [];
    let detectedPatterns = [];
    let activeFilters = new Set();      // empty = show all
    let currentSymbol = 'AAPL';
    let streamInterval = null;

    function render(container) {
        const patternNames = TradingApp.Patterns.getPatternNames();

        container.innerHTML = `
        <div class="view-header">
            <h2 class="view-title">🕯 Candlestick Pattern Recognition</h2>
            <p class="view-sub">Automatically detect and highlight chart patterns in real time.</p>
        </div>

        <div class="ctrl-bar">
            <div class="ctrl-group">
                <label>Asset</label>
                <select id="pv-symbol" class="select-input">
                    ${TradingApp.MarketData.getAllAssets().map(a => `<option value="${a.symbol}">${a.symbol} – ${a.name}</option>`).join('')}
                </select>
            </div>
            <div class="ctrl-group">
                <label>Timeframe</label>
                <select id="pv-period" class="select-input">
                    <option value="60">2 Months</option>
                    <option value="120" selected>4 Months</option>
                    <option value="240">8 Months</option>
                </select>
            </div>
            <button id="pv-regen" class="btn btn-primary">⟳ Regenerate</button>
            <button id="pv-stream" class="btn btn-outline">▶ Live Feed</button>
        </div>

        <!-- Pattern Filters -->
        <div class="glass-card">
            <h3 class="card-title">Pattern Filters <span class="badge-count" id="pv-count">0 detected</span></h3>
            <div class="pattern-chips">
                ${patternNames.map(p => `
                    <label class="pattern-chip" data-key="${p.key}" style="--chip-color:${p.color}">
                        <input type="checkbox" value="${p.key}" checked>
                        <span>${p.emoji} ${p.name}</span>
                    </label>`).join('')}
            </div>
        </div>

        <!-- Chart -->
        <div class="glass-card chart-card" style="height:450px;position:relative">
            <canvas id="pv-chart"></canvas>
            <div id="pv-tooltip" class="pattern-tooltip" style="display:none"></div>
        </div>

        <!-- Detected Patterns Log -->
        <div class="glass-card">
            <h3 class="card-title">Detected Patterns</h3>
            <div id="pv-pattern-log" class="pattern-log"></div>
        </div>`;

        _bindEvents(container);
        _load();
    }

    function _bindEvents(container) {
        container.querySelector('#pv-regen').addEventListener('click', _load);
        container.querySelector('#pv-symbol').addEventListener('change', e => { currentSymbol = e.target.value; _load(); });
        container.querySelector('#pv-period').addEventListener('change', _load);

        container.querySelector('#pv-stream').addEventListener('click', function () {
            if (streamInterval) {
                clearInterval(streamInterval);
                streamInterval = null;
                this.textContent = '▶ Live Feed';
                this.classList.remove('btn-danger');
                this.classList.add('btn-outline');
            } else {
                this.textContent = '⏹ Stop';
                this.classList.remove('btn-outline');
                this.classList.add('btn-danger');
                streamInterval = setInterval(_appendBar, 2000);
            }
        });

        container.querySelector('.pattern-chips').addEventListener('change', e => {
            const key = e.target.value;
            if (e.target.checked) activeFilters.delete(key); else activeFilters.add(key);
            _drawChart();
            _updateLog();
        });
    }

    function _load() {
        const days = +(document.getElementById('pv-period')?.value || 120);
        ohlcData = TradingApp.MarketData.generateOHLC(currentSymbol, days);
        _scan();
        _drawChart();
        _updateLog();
    }

    function _scan() {
        detectedPatterns = TradingApp.Patterns.detectPatterns(ohlcData);
        const cnt = document.getElementById('pv-count');
        if (cnt) cnt.textContent = `${detectedPatterns.length} detected`;
    }

    function _appendBar() {
        if (!ohlcData.length) return;
        const next = TradingApp.MarketData.generateNextBar(ohlcData[ohlcData.length - 1], currentSymbol);
        ohlcData.push(next);
        if (ohlcData.length > 300) ohlcData.shift();
        _scan();
        _drawChart();
        _updateLog();
    }

    function _visiblePatterns() {
        return detectedPatterns.filter(p => !activeFilters.has(p.patternKey));
    }

    function _drawChart() {
        if (chart) { chart.destroy(); chart = null; }
        const canvas = document.getElementById('pv-chart');
        if (!canvas) return;

        const labels = ohlcData.map(d => d.date);
        const closes = ohlcData.map(d => d.close);

        // Build scatter datasets for each visible pattern
        const patternDatasets = [];
        const byKey = {};
        _visiblePatterns().forEach(p => {
            if (!byKey[p.patternKey]) byKey[p.patternKey] = [];
            byKey[p.patternKey].push({
                x: p.index,
                y: p.price,
                desc: p.description,
                name: p.name,
                emoji: p.emoji,
                bullish: p.bullish
            });
        });

        Object.entries(byKey).forEach(([key, pts]) => {
            const meta = TradingApp.Patterns.PATTERN_META[key];
            patternDatasets.push({
                type: 'scatter',
                label: meta.name,
                data: pts.map(p => ({ x: p.x, y: p.y * (p.bullish === false ? 0.992 : 1.008), meta: p })),
                backgroundColor: meta.color,
                borderColor: meta.color,
                pointRadius: 8,
                pointStyle: 'triangle',
                pointRotation: pts[0]?.bullish === false ? 180 : 0,
                showLine: false,
            });
        });

        chart = new Chart(canvas, {
            type: 'line',
            data: {
                labels,
                datasets: [
                    {
                        label: currentSymbol,
                        data: closes,
                        borderColor: '#00d4ff',
                        borderWidth: 1.5,
                        pointRadius: 0,
                        fill: false,
                        tension: 0.2,
                        order: 10
                    },
                    ...patternDatasets
                ]
            },
            options: {
                responsive: true, maintainAspectRatio: false, animation: { duration: 200 },
                interaction: { mode: 'nearest', intersect: true },
                plugins: {
                    legend: { labels: { color: '#94a3b8', boxWidth: 10, font: { size: 10 } } },
                    tooltip: {
                        callbacks: {
                            title: ctx => ctx[0].dataset.label === currentSymbol ? labels[ctx[0].dataIndex] : ctx[0].dataset.label,
                            label: ctx => {
                                if (ctx.raw?.meta) return [ctx.raw.meta.name, ctx.raw.meta.desc.substring(0, 60) + '...'];
                                return `$${ctx.parsed.y.toFixed(2)}`;
                            }
                        },
                        backgroundColor: 'rgba(10,14,26,0.95)',
                        borderColor: 'rgba(0,212,255,0.3)',
                        borderWidth: 1,
                        padding: 10,
                        titleColor: '#00d4ff',
                        bodyColor: '#94a3b8'
                    }
                },
                scales: {
                    x: { ticks: { color: '#64748b', maxTicksLimit: 10, font: { size: 10 } }, grid: { color: 'rgba(255,255,255,0.04)' } },
                    y: { ticks: { color: '#94a3b8', callback: v => `$${v.toFixed(2)}` }, grid: { color: 'rgba(255,255,255,0.06)' } }
                }
            }
        });
    }

    function _updateLog() {
        const el = document.getElementById('pv-pattern-log');
        if (!el) return;
        const visible = _visiblePatterns().slice(-30).reverse();
        if (!visible.length) { el.innerHTML = '<p style="color:#64748b">No matching patterns detected.</p>'; return; }
        el.innerHTML = visible.map(p => {
            const bar = ohlcData[p.index] || {};
            const s = p.bullish === true ? 'bull' : p.bullish === false ? 'bear' : 'neutral';
            return `<div class="pattern-entry ${s}">
                <div class="pe-head">
                    <span class="pe-emoji">${p.emoji}</span>
                    <span class="pe-name" style="color:${p.color}">${p.name}</span>
                    <span class="pe-date">${bar.date || ''}</span>
                    <span class="pe-price">$${p.price.toFixed(2)}</span>
                </div>
                <div class="pe-desc">${p.description}</div>
            </div>`;
        }).join('');
    }

    function destroy() {
        if (streamInterval) { clearInterval(streamInterval); streamInterval = null; }
        if (chart) { chart.destroy(); chart = null; }
    }

    return { render, destroy };
})();
