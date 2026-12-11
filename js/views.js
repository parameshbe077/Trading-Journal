import {
  formatCurrency, formatDate, formatTime, formatPct, escapeHtml,
  calcTradePnl, calcTradePoints, todayISO, monthKey, MOODS, SETUPS, MARKETS, MISTAKES, uid, parseNum,
  dateInputHtml,
} from './utils.js?v=19';
import {
  getStats, getDailyStats, getDailyPnl, getDailyPoints, getCumulativePnl, getSetupStats,
  getRulesCompliance, getStreak, getTodayPnl, getThisWeekPnl, getThisMonthPnl,
  getTradesForDate, filterTrades, getAvailableBalance, getAccountEquity, getMaxDrawdown,
  getMistakeStats, countNoTradeDays,
} from './analytics.js?v=20';
import { destroyCharts, renderEquityChart, renderDailyPnlChart, renderSetupChart, renderWinLossChart } from './charts.js?v=2';
import { getMarketHoliday, holidaysInMonth } from './holidays.js';

const ICONS = {
  dashboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>',
  trades: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>',
  journal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
  analytics: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
  rules: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
};

export const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: ICONS.dashboard },
  { id: 'trades', label: 'Trades', icon: ICONS.trades },
  { id: 'journal', label: 'Journal', icon: ICONS.journal },
  { id: 'calendar', label: 'Calendar', icon: ICONS.calendar },
  { id: 'analytics', label: 'Analytics', icon: ICONS.analytics },
  { id: 'rules', label: 'Rules', icon: ICONS.rules },
  { id: 'settings', label: 'Settings', icon: ICONS.settings },
];

function pnlClass(n) {
  if (n > 0) return 'profit';
  if (n < 0) return 'loss';
  return 'neutral';
}

function pnlText(n, settings) {
  const cls = n > 0 ? 'text-profit' : n < 0 ? 'text-loss' : '';
  return `<span class="${cls}">${formatCurrency(n, settings)}</span>`;
}

function resultBadge(pnl) {
  if (pnl > 0) return '<span class="badge badge-win">Win</span>';
  if (pnl < 0) return '<span class="badge badge-loss">Loss</span>';
  return '<span class="badge badge-be">BE</span>';
}

function formatPoints(n) {
  const rounded = Math.round(n * 100) / 100;
  return rounded.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function tradeRow(t, settings, { showActions = true } = {}) {
  const pnl = calcTradePnl(t);
  const points = calcTradePoints(t.entryPrice, t.exitPrice, t.direction || 'long');
  return `
    <tr data-id="${t.id}">
      <td>${formatDate(t.date)}</td>
      <td><strong>${escapeHtml(t.symbol)}</strong></td>
      <td><span class="badge badge-${t.direction}">${t.direction}</span></td>
      <td class="td-mono">${escapeHtml(t.setup || '—')}</td>
      <td class="td-mono">${formatCurrency(t.entryPrice, settings)}</td>
      <td class="td-mono">${formatCurrency(t.exitPrice, settings)}</td>
      <td class="td-mono">${t.quantity}</td>
      <td class="td-mono ${pnlClass(pnl)}">${formatCurrency(pnl, settings)}</td>
      <td class="td-mono ${pnlClass(points)}">${formatPoints(points)}</td>
      <td>${resultBadge(pnl)}</td>
      ${showActions ? `<td class="td-actions">
        <button type="button" class="btn-icon btn-edit-trade" data-id="${t.id}" aria-label="Edit">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        </button>
        <button type="button" class="btn-icon btn-delete-trade" data-id="${t.id}" aria-label="Delete">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
        </button>
      </td>` : ''}
    </tr>`;
}

function tradeCard(t, settings) {
  const pnl = calcTradePnl(t);
  return `
    <div class="trade-card" data-id="${t.id}">
      <div class="trade-card-top">
        <span class="trade-card-symbol">${escapeHtml(t.symbol)}</span>
        <span class="trade-card-pnl ${pnlClass(pnl)}">${formatCurrency(pnl, settings)}</span>
      </div>
      <div class="trade-card-meta">
        <span class="badge badge-${t.direction}">${t.direction}</span>
        ${resultBadge(pnl)}
        <span class="trade-card-when">${formatDate(t.date)} ${formatTime(t.time)}</span>
        <span class="trade-card-setup">${escapeHtml(t.setup || '')}</span>
      </div>
      <div class="trade-card-actions">
        <button type="button" class="btn btn-secondary btn-sm btn-edit-trade" data-id="${t.id}">Edit</button>
        <button type="button" class="btn btn-danger btn-sm btn-delete-trade" data-id="${t.id}">Delete</button>
      </div>
    </div>`;
}

export function renderNav(activeId, container) {
  container.innerHTML = NAV_ITEMS.map(item => `
    <button type="button" class="nav-item ${item.id === activeId ? 'active' : ''}" data-page="${item.id}">
      ${item.icon}
      <span>${item.label}</span>
    </button>
  `).join('');
}

export function renderPage(page, state, ctx = {}, user = null) {
  destroyCharts();
  const renderers = {
    dashboard: () => renderDashboard(state),
    trades: () => renderTrades(state, ctx.filters),
    journal: () => renderJournal(state, ctx.date),
    calendar: () => renderCalendar(state, ctx.calYear, ctx.calMonth),
    analytics: () => renderAnalytics(state),
    rules: () => renderRules(state),
    settings: () => renderSettings(state, user),
  };
  return (renderers[page] || renderers.dashboard)();
}

function sortedTransfers(flows) {
  return [...(flows || [])].sort((a, b) => (b.date + (b.createdAt || '')).localeCompare(a.date + (a.createdAt || '')));
}

function renderTransferList(flows, settings, emptyText) {
  const rows = sortedTransfers(flows);
  if (!rows.length) {
    return `<p class="text-muted card" style="padding:24px;text-align:center">${emptyText}</p>`;
  }
  return `<div class="card cash-list">${rows.map(flow => {
    const outgoing = flow.type === 'withdrawal';
    return `<div class="cash-row">
      <div class="cash-row-main">
        <strong>${outgoing ? 'Withdrawal' : 'Deposit'}</strong>
        <span class="cash-row-date">${formatDate(flow.date)}</span>
        ${flow.note ? `<div class="stat-sub">${escapeHtml(flow.note)}</div>` : ''}
      </div>
      <div class="cash-row-right">
        <span class="td-mono ${outgoing ? 'text-loss' : 'text-profit'}">${outgoing ? '−' : '+'}${formatCurrency(flow.amount, settings)}</span>
        <button type="button" class="btn btn-ghost btn-sm btn-delete-cash" data-id="${flow.id}">Delete</button>
      </div>
    </div>`;
  }).join('')}</div>`;
}

function renderTransferSection(flows, settings) {
  const rows = sortedTransfers(flows).slice(0, 8);
  return `
    <div class="section">
      <div class="card-header">
        <span class="section-title" style="margin:0">Deposits & Withdrawals</span>
        <div class="balance-actions">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-withdraw">Withdraw</button>
          <button type="button" class="btn btn-primary btn-sm" id="btn-deposit">Deposit</button>
        </div>
      </div>
      ${rows.length
        ? renderTransferList(rows, settings, '')
        : '<p class="text-muted card" style="padding:24px;text-align:center">No deposits or withdrawals yet.</p>'}
    </div>
  `;
}

function renderDashboard(state) {
  const { trades, settings, dailyLogs, rules } = state;
  const stats = getStats(trades, settings);
  const todayPnl = getTodayPnl(trades);
  const weekPnl = getThisWeekPnl(trades);
  const monthPnl = getThisMonthPnl(trades);
  const compliance = getRulesCompliance(dailyLogs, rules);
  const streak = getStreak(trades);
  const noTradeMonth = countNoTradeDays(dailyLogs, trades, monthKey());
  const flows = state.transfers || [];
  const { balance, startingBalance, deposited, withdrawn } = getAvailableBalance(settings, trades, flows);
  const recent = [...trades].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)).slice(0, 5);
  const equityData = getAccountEquity(settings, trades);
  const balanceParts = [
    `Starting: ${formatCurrency(startingBalance, settings)}`,
  ];
  if (deposited) balanceParts.push(`Deposited: ${formatCurrency(deposited, settings)}`);
  if (withdrawn) balanceParts.push(`Withdrawn: ${formatCurrency(withdrawn, settings)}`);

  const todayPoints = getDailyPoints(trades, todayISO());
  const moneyPct = settings.dailyLossLimit
    ? Math.min(100, Math.abs(Math.min(0, todayPnl)) / settings.dailyLossLimit * 100)
    : 0;
  const pointsPct = settings.dailyLossPoints
    ? Math.min(100, Math.abs(Math.min(0, todayPoints)) / settings.dailyLossPoints * 100)
    : 0;
  const dailyLimitPct = Math.max(moneyPct, pointsPct);
  const todayCount = getTradesForDate(trades, todayISO()).length;
  const lossHit = settings.dailyLossLimit > 0 && todayPnl <= -settings.dailyLossLimit;
  const pointsHit = settings.dailyLossPoints > 0 && todayPoints <= -settings.dailyLossPoints;
  const tradesHit = settings.maxTradesPerDay > 0 && todayCount >= settings.maxTradesPerDay;
  const limitNotes = [];
  if (lossHit) limitNotes.push(`Today's loss has reached your daily limit of ${formatCurrency(settings.dailyLossLimit, settings)}.`);
  if (pointsHit) limitNotes.push(`Today's loss has reached your daily limit of ${formatPoints(settings.dailyLossPoints)} points.`);
  if (tradesHit) limitNotes.push(`You have logged ${todayCount} trades today. Your limit is ${settings.maxTradesPerDay}.`);
  const todayLimitParts = [`Limit: ${formatCurrency(settings.dailyLossLimit, settings)}`];
  if (settings.maxTradesPerDay) todayLimitParts.push(`${todayCount}/${settings.maxTradesPerDay} trades`);
  if (settings.dailyLossPoints > 0) {
    const pointsUsed = Math.abs(Math.min(0, todayPoints));
    todayLimitParts.push(`${formatPoints(pointsUsed)}/${formatPoints(settings.dailyLossPoints)} pts`);
  }
  const monthTarget = settings.monthlyProfitTarget || 0;
  const monthPct = monthTarget > 0 ? Math.min(100, Math.max(0, (monthPnl / monthTarget) * 100)) : 0;
  const drawdown = getMaxDrawdown(settings, trades);
  const todayHoliday = getMarketHoliday(todayISO());

  return `
    <div class="dash-fold">
    ${limitNotes.length ? `<div class="limit-banner">${limitNotes.map(note => `<p>${note}</p>`).join('')}</div>` : ''}
    ${todayHoliday ? `<div class="holiday-banner">NSE is closed today for ${escapeHtml(todayHoliday.name)}.</div>` : ''}
    <div class="balance-card">
      <div class="balance-main">
        <div class="stat-label">Available Balance</div>
        <div class="balance-value neutral">${formatCurrency(balance, settings)}</div>
        <div class="stat-sub">${balanceParts.join(' · ')}</div>
      </div>
    </div>

    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">Today P&L</div>
        <div class="stat-value ${pnlClass(todayPnl)}">${formatCurrency(todayPnl, settings)}</div>
        <div class="stat-sub">${todayLimitParts.join(' · ')}</div>
        <div class="compliance-bar"><div class="compliance-fill" style="width:${dailyLimitPct}%;background:var(--loss)"></div></div>
      </div>
      <div class="stat-card">
        <div class="stat-label">This Week</div>
        <div class="stat-value ${pnlClass(weekPnl)}">${formatCurrency(weekPnl, settings)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">This Month</div>
        <div class="stat-value ${pnlClass(monthPnl)}">${formatCurrency(monthPnl, settings)}</div>
        <div class="stat-sub">${noTradeMonth} no-trade day${noTradeMonth === 1 ? '' : 's'}${monthTarget ? ` · Target ${formatCurrency(monthTarget, settings)}` : ''}</div>
        ${monthTarget ? `<div class="compliance-bar"><div class="compliance-fill" style="width:${monthPct}%;background:var(--profit)"></div></div>` : ''}
      </div>
      <div class="stat-card">
        <div class="stat-label">All-Time P&L</div>
        <div class="stat-value ${pnlClass(stats.totalPnl)}">${formatCurrency(stats.totalPnl, settings)}</div>
        <div class="stat-sub">${stats.totalTrades} trades</div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <span class="card-title">Equity Curve</span>
          <span class="stat-sub" style="margin:0">Max drawdown ${formatCurrency(drawdown, settings)}</span>
        </div>
        <div class="chart-container"><canvas id="chart-equity"></canvas></div>
      </div>
      <div class="card overview-card">
        <div class="card-header"><span class="card-title">Performance Overview</span></div>
        <div class="overview-grid">
          <div class="overview-stat">
            <div class="stat-label">Win Rate</div>
            <div class="stat-value neutral">${stats.winRate.toFixed(1)}%</div>
            <div class="stat-sub"></div>
          </div>
          <div class="overview-stat">
            <div class="stat-label">Profit Factor</div>
            <div class="stat-value neutral">${stats.profitFactor === Infinity ? '∞' : stats.profitFactor.toFixed(2)}</div>
            <div class="stat-sub"></div>
          </div>
          <div class="overview-stat">
            <div class="stat-label">Avg Points</div>
            <div class="stat-value ${pnlClass(stats.avgPoints)}">${formatPoints(stats.avgPoints)}</div>
            <div class="stat-sub">Win ${formatPoints(stats.avgWinPoints)} · Loss ${formatPoints(stats.avgLossPoints)}</div>
          </div>
          <div class="overview-stat">
            <div class="stat-label">Rules Followed</div>
            <div class="stat-value ${compliance.rate >= 80 ? 'profit' : compliance.rate >= 50 ? 'neutral' : 'loss'}">${compliance.rate.toFixed(0)}%</div>
            <div class="stat-sub"></div>
          </div>
        </div>
        <p class="overview-foot">${streak.count > 0 ? `${streak.count}-day ${streak.type} streak. ` : ''}No-trade days are skipped.</p>
      </div>
    </div>
    </div>

    <div class="section">
      <div class="card-header">
        <span class="section-title" style="margin:0">Recent Trades</span>
        <button type="button" class="btn btn-ghost btn-sm" data-page="trades">View all</button>
      </div>
      ${recent.length ? renderTradesList(recent, settings) : emptyTrades()}
    </div>
    ${renderTransferSection(flows, settings)}
    <script type="application/json" id="chart-data-equity">${JSON.stringify(equityData)}</script>
  `;
}

function renderTradesList(trades, settings) {
  return `
    <div class="table-desktop table-wrap">
      <table>
        <thead><tr>
          <th>Date</th><th>Symbol</th><th>Side</th><th>Setup</th>
          <th>Entry</th><th>Exit</th><th>Qty</th><th>P&L</th><th>Points</th><th>Result</th><th></th>
        </tr></thead>
        <tbody>${trades.map(t => tradeRow(t, settings)).join('')}</tbody>
      </table>
    </div>
    <div class="trade-cards">${trades.map(t => tradeCard(t, settings)).join('')}</div>
  `;
}

function emptyTrades() {
  return `<div class="empty-state card">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
    <h3>No trades yet</h3>
    <p>Log your first trade to start tracking performance.</p>
    <button type="button" class="btn btn-primary" id="btn-empty-trade">Add Trade</button>
  </div>`;
}

function renderTrades(state, filters = {}) {
  const filtered = filterTrades(state.trades, filters);
  const sorted = [...filtered].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const activeFilters = [filters.from, filters.to, filters.symbol, filters.setup, filters.direction, filters.result].filter(Boolean).length;

  return `
    <div class="trades-page">
    <div class="filters card" style="padding:14px">
      <button type="button" class="btn btn-secondary btn-sm filters-toggle" id="btn-toggle-filters" aria-expanded="false">Filters${activeFilters ? ` · ${activeFilters}` : ''}</button>
      <div class="filters-fields">
      ${dateInputHtml('filter-from', filters.from || '')}
      ${dateInputHtml('filter-to', filters.to || '')}
      <input type="text" id="filter-symbol" value="${escapeHtml(filters.symbol || '')}" placeholder="Eg: Nifty" />
      <select id="filter-setup">
        <option value="">All setups</option>
        ${SETUPS.map(s => `<option value="${s}" ${filters.setup === s ? 'selected' : ''}>${s}</option>`).join('')}
      </select>
      <select id="filter-direction">
        <option value="">All sides</option>
        <option value="long" ${filters.direction === 'long' ? 'selected' : ''}>Long</option>
        <option value="short" ${filters.direction === 'short' ? 'selected' : ''}>Short</option>
      </select>
      <select id="filter-result">
        <option value="">All results</option>
        <option value="win" ${filters.result === 'win' ? 'selected' : ''}>Wins</option>
        <option value="loss" ${filters.result === 'loss' ? 'selected' : ''}>Losses</option>
      </select>
      <button type="button" class="btn btn-secondary btn-sm" id="btn-apply-filters">Apply</button>
      </div>
    </div>
    <p class="trades-count text-muted">${sorted.length} trade${sorted.length !== 1 ? 's' : ''}</p>
    <div class="trades-scroll">
      ${sorted.length ? renderTradesList(sorted, state.settings) : emptyTrades()}
    </div>
    </div>
  `;
}

function renderJournal(state, selectedDate) {
  const date = selectedDate || todayISO();
  const log = state.dailyLogs.find(l => l.date === date);
  const dayTrades = getTradesForDate(state.trades, date);
  const dayPnl = getDailyPnl(state.trades, date);
  const noTrade = !!log?.noTrade && !dayTrades.length;
  const holiday = getMarketHoliday(date);
  const activeRules = state.rules.filter(r => r.active);

  const ruleChecksHtml = activeRules.map(rule => {
    const checked = log?.ruleChecks?.[rule.id] ?? false;
    return `<label class="checkbox-item">
      <input type="checkbox" name="rule" value="${rule.id}" ${checked ? 'checked' : ''} />
      <span>${escapeHtml(rule.text)}</span>
    </label>`;
  }).join('');

  const mood = log?.mood || '';
  const moodHtml = MOODS.map(m => `
    <button type="button" class="mood-btn ${mood === m.id ? 'selected' : ''}" data-mood="${m.id}">${m.label}</button>
  `).join('');
  const dayFlows = (state.transfers || []).filter(flow => flow.date === date);
  const cashSummary = dayFlows.map(flow => {
    const outgoing = flow.type === 'withdrawal';
    return `${outgoing ? 'Withdrawal' : 'Deposit'} ${outgoing ? '−' : '+'}${formatCurrency(flow.amount, state.settings)}`;
  }).join(' · ');

  return `
    <div class="fit-page journal-page">
    <div class="journal-bar">
      <div class="form-group">
        <label for="journal-date">Date</label>
        ${dateInputHtml('journal-date', date, `max="${todayISO()}"`)}
      </div>
      <div class="journal-pnl">
        <div class="stat-label">Day P&L</div>
        <div id="day-pnl-value" class="stat-value ${noTrade ? 'neutral' : pnlClass(dayPnl)}">${noTrade ? 'No trade' : formatCurrency(dayPnl, state.settings)}</div>
        ${cashSummary ? `<div class="stat-sub">${cashSummary}</div>` : ''}
      </div>
      ${dayTrades.length ? '' : `<div class="journal-off">
        <label class="checkbox-item">
          <input type="checkbox" id="no-trade-day" ${noTrade ? 'checked' : ''} />
          <span>No trade day</span>
        </label>
      </div>`}
    </div>

    ${holiday ? `<div class="holiday-banner"><strong>Market holiday.</strong> NSE is closed for ${escapeHtml(holiday.name)}.</div>` : ''}

    <div class="fit-scroll">
    <div class="grid-2">
      <div class="card">
        <div class="card-header"><span class="card-title">Daily Rules Checklist</span></div>
        <div class="checkbox-group" id="rule-checks">${ruleChecksHtml || '<p class="text-muted">Add rules in the Rules page.</p>'}</div>
        ${activeRules.length ? `<p class="stat-sub mt-16" id="rules-score"></p>` : ''}
      </div>
      <div class="card">
        <div class="card-header"><span class="card-title">Mindset & Notes</span></div>
        <div class="form-group">
          <label>How did you feel today?</label>
          <div class="mood-selector" id="mood-selector">${moodHtml}</div>
        </div>
        <div class="form-group">
          <label for="pre-market">Pre-market plan</label>
          <textarea id="pre-market" placeholder="What setups are you watching? Key levels?">${escapeHtml(log?.preMarket || '')}</textarea>
        </div>
        <div class="form-group">
          <label for="post-market">Post-market review</label>
          <textarea id="post-market" placeholder="What went well? What to improve?">${escapeHtml(log?.postMarket || '')}</textarea>
        </div>
        <div class="form-group">
          <label for="lessons">Lessons learned</label>
          <textarea id="lessons" placeholder="Key takeaways from today...">${escapeHtml(log?.lessons || '')}</textarea>
        </div>
        <button type="button" class="btn btn-primary" id="btn-save-journal">Save Journal Entry</button>
      </div>
    </div>

    <div class="section mt-16">
      <div class="card-header">
        <span class="section-title" style="margin:0">Trades on ${formatDate(date)}</span>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-add-trade-day">+ Add Trade</button>
      </div>
      ${dayTrades.length
        ? renderTradesList(dayTrades, state.settings)
        : `<p id="day-trades-empty" class="text-muted card" style="padding:24px;text-align:center">${noTrade ? 'Marked as a no-trade day.' : 'No trades logged for this day.'}</p>`}
    </div>
    ${dayFlows.length ? `
    <div class="section mt-16">
      <div class="card-header">
        <span class="section-title" style="margin:0">Deposits & Withdrawals</span>
      </div>
      ${renderTransferList(dayFlows, state.settings, '')}
    </div>` : ''}
    </div>
    </div>
  `;
}

function renderCalendar(state, year, month) {
  const now = new Date();
  const y = year ?? now.getFullYear();
  const m = month ?? now.getMonth();
  const daily = getDailyStats(state.trades);
  const firstDay = new Date(y, m, 1).getDay();
  const totalDays = new Date(y, m + 1, 0).getDate();
  const monthName = new Date(y, m).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const today = todayISO();

  let cells = '';
  for (let i = 0; i < firstDay; i++) cells += '<div class="cal-day empty"></div>';

  for (let d = 1; d <= totalDays; d++) {
    const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const pnl = daily[iso]?.pnl;
    const hasCash = (state.transfers || []).some(flow => flow.date === iso);
    const noTrade = pnl === undefined && (state.dailyLogs || []).some(log => log.date === iso && log.noTrade);
    const holiday = getMarketHoliday(iso);
    const isFuture = iso > today;
    const isToday = iso === today;
    const cls = [
      isFuture ? 'future' : '',
      isToday ? 'today' : '',
      holiday && pnl === undefined ? 'holiday-day' : '',
      noTrade && !holiday ? 'no-trade-day' : '',
      pnl > 0 ? 'profit-day' : pnl < 0 ? 'loss-day' : '',
    ].filter(Boolean).join(' ');

    const pnlLabel = pnl !== undefined
      ? `<span class="day-pnl ${pnlClass(pnl)}">${pnl >= 0 ? '+' : ''}${Math.round(pnl)}</span>`
      : holiday
        ? `<span class="day-holiday" title="${escapeHtml(holiday.name)}">Holiday</span>`
        : noTrade
          ? '<span class="day-off">No trade</span>'
          : '';

    const title = holiday ? holiday.name : noTrade ? 'No trade day' : '';
    cells += `<button type="button" class="cal-day ${cls}" data-date="${iso}" title="${escapeHtml(title)}" ${isFuture ? 'disabled' : ''}>
      <span class="day-num">${d}${hasCash ? '<span class="day-cash" title="Deposit or withdrawal"></span>' : ''}</span>${pnlLabel}
    </button>`;
  }

  const monthPnl = getMonthlyPnlFromDaily(daily, y, m);
  const monthHolidays = holidaysInMonth(y, m);

  const weeks = Math.ceil((firstDay + totalDays) / 7);
  const holidayDate = iso => new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

  return `
    <div class="cal-fold">
    <div class="card calendar-card">
      <div class="calendar-header">
        <button type="button" class="btn-icon" id="cal-prev" aria-label="Previous month">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg>
        </button>
        <div>
          <div class="calendar-month">${monthName}</div>
          <div class="stat-sub ${pnlClass(monthPnl)}">${formatCurrency(monthPnl, state.settings)}</div>
        </div>
        <button type="button" class="btn-icon" id="cal-next" aria-label="Next month" ${m === now.getMonth() && y === now.getFullYear() ? 'disabled style="opacity:0.3"' : ''}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>
        </button>
      </div>
      <div class="calendar-grid" style="--cal-weeks:${weeks}">
        ${['S','M','T','W','T','F','S'].map(d => `<div class="cal-day-name">${d}</div>`).join('')}
        ${cells}
      </div>
    </div>
    <div class="holiday-pane">
    ${monthHolidays.length ? `
      <div class="holiday-list">
        <p class="holiday-list-label">NSE holidays</p>
        <ul>
          ${monthHolidays.map(item => {
            const chip = `<span class="holiday-chip-date">${holidayDate(item.date)}</span><span>${escapeHtml(item.name)}</span>`;
            return `<li>${item.date > today
              ? `<span class="holiday-chip">${chip}</span>`
              : `<button type="button" class="holiday-chip holiday-link" data-date="${item.date}">${chip}</button>`}</li>`;
          }).join('')}
        </ul>
      </div>` : '<p class="cal-note text-muted">No NSE trading holidays this month.</p>'}
    </div>
    </div>
  `;
}

function getMonthlyPnlFromDaily(daily, year, month) {
  const prefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  return Object.entries(daily)
    .filter(([d]) => d.startsWith(prefix))
    .reduce((s, [, v]) => s + v.pnl, 0);
}

function renderAnalytics(state) {
  const { trades, settings } = state;
  const stats = getStats(trades, settings);
  const setups = getSetupStats(trades);
  const daily = getDailyStats(trades);
  const last14 = Object.entries(daily).sort((a, b) => a[0].localeCompare(b[0])).slice(-14);
  const dailyChartData = last14.map(([d, v]) => ({
    label: formatDate(d).replace(/, \d{4}/, ''),
    value: v.pnl,
  }));
  const cum = getCumulativePnl(trades);
  const equityData = cum.map(c => ({ label: formatDate(c.date), value: c.cumulative }));
  const mistakes = getMistakeStats(trades);

  return `
    <div class="fit-page analytics-page">
    <div class="fit-scroll">
    <div class="analytics-stats">
      <div class="stat-card"><div class="stat-label">Win Rate</div><div class="stat-value neutral">${stats.winRate.toFixed(1)}%</div><div class="stat-sub">${stats.wins}W / ${stats.losses}L / ${stats.breakeven}BE</div></div>
      <div class="stat-card"><div class="stat-label">Avg Win</div><div class="stat-value profit">${formatCurrency(stats.avgWin, settings)}</div></div>
      <div class="stat-card"><div class="stat-label">Avg Loss</div><div class="stat-value loss">${formatCurrency(stats.avgLoss, settings)}</div></div>
      <div class="stat-card"><div class="stat-label">Expectancy</div><div class="stat-value ${pnlClass(stats.expectancy)}">${formatCurrency(stats.expectancy, settings)}</div></div>
      <div class="stat-card"><div class="stat-label">Profit Factor</div><div class="stat-value neutral">${stats.profitFactor === Infinity ? '∞' : stats.profitFactor.toFixed(2)}</div></div>
      <div class="stat-card"><div class="stat-label">Avg Points</div><div class="stat-value ${pnlClass(stats.avgPoints)}">${formatPoints(stats.avgPoints)}</div><div class="stat-sub">Win ${formatPoints(stats.avgWinPoints)} · Loss ${formatPoints(stats.avgLossPoints)}</div></div>
      <div class="stat-card"><div class="stat-label">Max Drawdown</div><div class="stat-value loss">${formatCurrency(getMaxDrawdown(settings, trades), settings)}</div></div>
      <div class="stat-card"><div class="stat-label">Best Trade</div><div class="stat-value profit">${formatCurrency(stats.bestTrade, settings)}</div></div>
      <div class="stat-card"><div class="stat-label">Worst Trade</div><div class="stat-value loss">${formatCurrency(stats.worstTrade, settings)}</div></div>
      <div class="stat-card"><div class="stat-label">No-trade Days</div><div class="stat-value neutral">${countNoTradeDays(state.dailyLogs, trades)}</div><div class="stat-sub">Not counted as wins or losses</div></div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header"><span class="card-title">Cumulative P&L</span></div>
        <div class="chart-container"><canvas id="chart-equity"></canvas></div>
      </div>
      <div class="card">
        <div class="card-header"><span class="card-title">Last 14 Trading Days</span></div>
        <div class="chart-container"><canvas id="chart-daily"></canvas></div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header"><span class="card-title">Win / Loss Distribution</span></div>
        <div class="chart-container"><canvas id="chart-winloss"></canvas></div>
      </div>
      <div class="card">
        <div class="card-header"><span class="card-title">Trades by Setup</span></div>
        <div class="chart-container"><canvas id="chart-setup"></canvas></div>
      </div>
    </div>

    ${setups.length ? `
    <div class="section card">
      <div class="card-header"><span class="card-title">Setup Performance</span></div>
      <div class="perf-list">
        <div class="perf-head"><span>Setup</span><span>Total P&L</span></div>
        ${setups.map(s => `
          <div class="perf-row">
            <div class="perf-main">
              <span class="perf-name">${escapeHtml(s.setup)}</span>
              <span class="perf-meta">${s.count} trade${s.count === 1 ? '' : 's'} · ${s.winRate.toFixed(1)}% win</span>
            </div>
            <span class="perf-pnl td-mono ${pnlClass(s.pnl)}">${formatCurrency(s.pnl, settings)}</span>
          </div>`).join('')}
      </div>
    </div>` : ''}

    <div class="section card">
      <div class="card-header"><span class="card-title">Mistake Cost</span></div>
      ${mistakes.length ? `
      <div class="perf-list">
        <div class="perf-head"><span>Mistake</span><span>Total P&L</span></div>
        ${mistakes.map(row => `
          <div class="perf-row">
            <div class="perf-main">
              <span class="perf-name">${escapeHtml(row.mistake)}</span>
              <span class="perf-meta">${row.count} trade${row.count === 1 ? '' : 's'}</span>
            </div>
            <span class="perf-pnl td-mono ${pnlClass(row.pnl)}">${formatCurrency(row.pnl, settings)}</span>
          </div>`).join('')}
      </div>` : '<p class="text-muted">Tag a mistake on a trade to see which one costs the most.</p>'}
    </div>

    <script type="application/json" id="chart-data-equity">${JSON.stringify(equityData)}</script>
    <script type="application/json" id="chart-data-daily">${JSON.stringify(dailyChartData)}</script>
    <script type="application/json" id="chart-data-setup">${JSON.stringify(setups)}</script>
    <script type="application/json" id="chart-data-stats">${JSON.stringify(stats)}</script>
    </div>
    </div>
  `;
}

function renderRules(state) {
  const compliance = getRulesCompliance(state.dailyLogs, state.rules);
  const activeCount = state.rules.filter(r => r.active).length;

  return `
    <div class="rules-page">
      <div class="rules-stats">
        <div class="stat-card">
          <div class="stat-label">Active Rules</div>
          <div class="stat-value neutral">${activeCount}</div>
          <div class="stat-sub">${state.rules.length} saved</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Compliance</div>
          <div class="stat-value ${compliance.rate >= 80 ? 'profit' : compliance.rate > 0 ? 'loss' : 'neutral'}">${compliance.rate.toFixed(0)}%</div>
          <div class="compliance-bar"><div class="compliance-fill" style="width:${Math.min(100, compliance.rate)}%;background:var(--profit)"></div></div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Perfect Days</div>
          <div class="stat-value profit">${compliance.perfect}</div>
          <div class="stat-sub">All rules followed</div>
        </div>
      </div>

      <div class="card rules-card">
        <div class="card-header">
          <span class="card-title">Your Trading Rules</span>
          <button type="button" class="btn btn-primary btn-sm" id="btn-add-rule">+ Add Rule</button>
        </div>
        <p class="rules-hint">Active rules show in the journal each day. Turn one off to skip it without deleting it.</p>
        <div class="rules-list" id="rules-list">
          ${state.rules.length ? state.rules.map((rule, i) => `
            <div class="rule-row${rule.active ? '' : ' is-off'}" data-rule-id="${rule.id}">
              <span class="rule-index">${i + 1}</span>
              <label class="rule-toggle">
                <input type="checkbox" class="rule-active" data-id="${rule.id}" ${rule.active ? 'checked' : ''} />
                <span>${escapeHtml(rule.text)}</span>
              </label>
              <div class="rule-actions">
                <button type="button" class="btn-icon btn-edit-rule" data-id="${rule.id}" aria-label="Edit rule">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                </button>
                <button type="button" class="btn-icon btn-delete-rule" data-id="${rule.id}" aria-label="Delete rule">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                </button>
              </div>
            </div>
          `).join('') : '<p class="text-muted rules-empty">No rules yet. Add the ones you want to follow.</p>'}
        </div>
      </div>
    </div>
  `;
}

function renderSettings(state, user = null) {
  const s = state.settings;
  const email = user?.email ? escapeHtml(user.email) : '';

  return `
    <div class="fit-page settings-page">
    <div class="fit-scroll">
    <div class="settings-grid">
    <div class="card settings-main">
      <div class="card-header"><span class="card-title">Account Settings</span></div>
      <form id="settings-form">
        <div class="form-row cols-2">
          <div class="form-group">
            <label for="account-size">Account Size</label>
            <input type="number" id="account-size" value="${s.accountSize}" min="0" step="any" />
            <p class="field-hint">Starting capital. Withdrawals and deposits are recorded on the dashboard and are not trading P&L.</p>
          </div>
          <div class="form-group">
            <label for="currency-symbol">Currency Symbol</label>
            <input type="text" id="currency-symbol" value="${escapeHtml(s.currencySymbol)}" maxlength="3" />
          </div>
        </div>
        <div class="form-row cols-2">
          <div class="form-group">
            <label for="daily-loss-limit">Daily Loss Limit</label>
            <input type="number" id="daily-loss-limit" value="${s.dailyLossLimit}" min="0" step="any" />
          </div>
          <div class="form-group">
            <label for="daily-loss-points">Daily Loss Points</label>
            <input type="number" id="daily-loss-points" value="${s.dailyLossPoints || 0}" min="0" step="any" />
            <p class="field-hint">Stop after this many points down on the day. Use 0 for no points limit.</p>
          </div>
        </div>
        <div class="form-row cols-2">
          <div class="form-group">
            <label for="max-trades">Max Trades / Day</label>
            <input type="number" id="max-trades" value="${s.maxTradesPerDay}" min="0" max="50" />
          </div>
          <div class="form-group">
            <label for="month-target">Monthly Profit Target</label>
            <input type="number" id="month-target" value="${s.monthlyProfitTarget || 0}" min="0" step="any" />
            <p class="field-hint">Dashboard shows how much of this month's goal you have reached.</p>
          </div>
        </div>
        <div class="form-group">
          <label for="risk-pct">Default Risk Per Trade (%)</label>
          <input type="number" id="risk-pct" value="${s.riskPerTradePct}" min="0" max="10" step="0.1" />
        </div>
        <button type="submit" class="btn btn-primary">Save Settings</button>
      </form>
    </div>

    <div class="settings-side">
      <div class="card">
        <div class="card-header"><span class="card-title">Cloud Account</span></div>
        <p class="text-muted" style="font-size:0.875rem">Signed in as <strong>${email}</strong></p>
      </div>
      <div class="card">
        <div class="card-header"><span class="card-title">Data Management</span></div>
        <p class="text-muted mb-16" style="font-size:0.875rem">Data syncs to the cloud and is cached on this device.</p>
        <div class="settings-actions">
          <button type="button" class="btn btn-secondary" id="btn-export-settings">Export Backup</button>
          <label class="btn btn-secondary import-label">
            Import Backup
            <input type="file" id="import-settings" accept=".json" hidden />
          </label>
          <button type="button" class="btn btn-danger" id="btn-clear-data">Clear All Data</button>
        </div>
      </div>
    </div>
    </div>
    </div>
    </div>
  `;
}

export function initChartsForPage(page) {
  requestAnimationFrame(() => {
    const equityEl = document.getElementById('chart-equity');
    const equityData = document.getElementById('chart-data-equity');
    if (equityEl && equityData) {
      renderEquityChart(equityEl, JSON.parse(equityData.textContent));
    }

    const dailyEl = document.getElementById('chart-daily');
    const dailyData = document.getElementById('chart-data-daily');
    if (dailyEl && dailyData) {
      renderDailyPnlChart(dailyEl, JSON.parse(dailyData.textContent));
    }

    const setupEl = document.getElementById('chart-setup');
    const setupData = document.getElementById('chart-data-setup');
    if (setupEl && setupData) {
      renderSetupChart(setupEl, JSON.parse(setupData.textContent));
    }

    const winlossEl = document.getElementById('chart-winloss');
    const statsData = document.getElementById('chart-data-stats');
    if (winlossEl && statsData) {
      renderWinLossChart(winlossEl, JSON.parse(statsData.textContent));
    }
  });
}

export function tradeFormHtml(trade = null, defaultDate = null) {
  const t = trade || {};
  const now = new Date();
  const time = t.time || `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;

  return `
    <form id="trade-form" class="trade-form">
      <div class="form-row cols-2">
        <div class="form-group">
          <label for="trade-date">Date *</label>
          ${dateInputHtml('trade-date', t.date || defaultDate || todayISO(), `max="${todayISO()}" required`)}
        </div>
        <div class="form-group">
          <label for="trade-time">Time</label>
          <input type="time" id="trade-time" value="${time}" />
        </div>
      </div>
      <div class="form-group">
        <label for="trade-symbol">Symbol *</label>
        <input type="text" id="trade-symbol" value="${escapeHtml(t.symbol || '')}" placeholder="e.g. AAPL, NIFTY, BTC" required autocomplete="off" />
      </div>
      <div class="form-row cols-2">
        <div class="form-group">
          <label for="trade-direction">Direction *</label>
          <select id="trade-direction" required>
            <option value="long" ${t.direction === 'long' || !t.direction ? 'selected' : ''}>Long (Buy)</option>
            <option value="short" ${t.direction === 'short' ? 'selected' : ''}>Short (Sell)</option>
          </select>
          <p class="field-hint">Option buying (call or put) = Long (Buy). Option selling = Short (Sell).</p>
        </div>
        <div class="form-group">
          <label for="trade-market">Market</label>
          <select id="trade-market">
            ${MARKETS.map(m => `<option value="${m}" ${(t.market || 'Options') === m ? 'selected' : ''}>${m}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-row cols-2">
        <div class="form-group">
          <label for="trade-setup">Setup</label>
          <select id="trade-setup">
            <option value="">—</option>
            ${SETUPS.map(s => `<option value="${s}" ${t.setup === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label for="trade-mistake">Mistake</label>
          <select id="trade-mistake">
            <option value="">None</option>
            ${MISTAKES.map(m => `<option value="${m}" ${t.mistake === m ? 'selected' : ''}>${m}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-group">
        <label for="trade-quantity">Quantity *</label>
        <input type="number" id="trade-quantity" value="${t.quantity ?? ''}" min="0" step="any" required />
      </div>
      <div class="form-row cols-2">
        <div class="form-group">
          <label for="trade-entry">Entry Price *</label>
          <input type="number" id="trade-entry" value="${t.entryPrice ?? ''}" min="0" step="any" required />
        </div>
        <div class="form-group">
          <label for="trade-exit">Exit Price *</label>
          <input type="number" id="trade-exit" value="${t.exitPrice ?? ''}" min="0" step="any" required />
        </div>
      </div>
      <div class="form-row cols-2">
        <div class="form-group">
          <label for="trade-fees">Fees / Commission</label>
          <input type="number" id="trade-fees" value="${t.fees ?? 0}" min="0" step="any" />
        </div>
        <div class="form-group">
          <label for="trade-points">Points</label>
          <input type="text" id="trade-points" class="input-auto" value="${pointsValue(t)}" readonly tabindex="-1" placeholder="Auto" />
          <p class="field-hint">Exit − entry for long, entry − exit for short.</p>
        </div>
      </div>
      <div class="form-group">
        <label for="trade-notes">Trade Notes</label>
        <textarea id="trade-notes" rows="3" placeholder="Entry reason, execution quality, mistakes...">${escapeHtml(t.notes || '')}</textarea>
      </div>
      <label class="checkbox-item" style="margin-bottom:0">
        <input type="checkbox" id="trade-followed-rules" ${t.followedRules ? 'checked' : ''} />
        <span>Followed all trading rules for this trade</span>
      </label>
    </form>
  `;
}

function pointsValue(trade) {
  const entry = trade?.entryPrice;
  const exit = trade?.exitPrice;
  if (entry == null || entry === '' || exit == null || exit === '') return '';
  return String(calcTradePoints(entry, exit, trade.direction || 'long'));
}

export function bindTradePoints(form) {
  const entry = form.querySelector('#trade-entry');
  const exit = form.querySelector('#trade-exit');
  const direction = form.querySelector('#trade-direction');
  const points = form.querySelector('#trade-points');
  const update = () => {
    if (entry.value === '' || exit.value === '') {
      points.value = '';
      return;
    }
    points.value = String(calcTradePoints(entry.value, exit.value, direction.value));
  };
  entry.addEventListener('input', update);
  exit.addEventListener('input', update);
  direction.addEventListener('change', update);
  update();
}

export function cashFormHtml(type, settings, balance, defaultDate = null) {
  const withdrawal = type === 'withdrawal';
  return `
    <form id="cash-form" class="trade-form">
      <p class="field-hint" style="margin-top:0">Available balance: ${formatCurrency(balance, settings)}</p>
      <div class="form-group">
        <label for="cash-date">Date *</label>
        ${dateInputHtml('cash-date', defaultDate || todayISO(), `max="${todayISO()}" required`)}
      </div>
      <div class="form-group">
        <label for="cash-amount">Amount *</label>
        <input type="number" id="cash-amount" min="0.01" step="any" required />
      </div>
      <div class="form-group">
        <label for="cash-note">Note</label>
        <input type="text" id="cash-note" maxlength="120" placeholder="${withdrawal ? 'e.g. Personal withdrawal' : 'e.g. Added capital'}" />
      </div>
      <p class="field-hint">${withdrawal
        ? 'This lowers your available balance. It is not counted as a trading loss.'
        : 'This raises your available balance. It is not counted as trading profit.'}</p>
    </form>
  `;
}

export function parseCashForm(form, type) {
  return {
    id: uid(),
    type,
    date: form.querySelector('#cash-date').value,
    amount: parseNum(form.querySelector('#cash-amount').value),
    note: form.querySelector('#cash-note').value.trim(),
    createdAt: new Date().toISOString(),
  };
}

export function parseTradeForm(form, existingId = null) {
  const entryPrice = parseNum(form.querySelector('#trade-entry').value);
  const exitPrice = parseNum(form.querySelector('#trade-exit').value);
  const direction = form.querySelector('#trade-direction').value;
  return {
    id: existingId || uid(),
    date: form.querySelector('#trade-date').value,
    time: form.querySelector('#trade-time').value || '09:30',
    symbol: form.querySelector('#trade-symbol').value.trim().toUpperCase(),
    market: form.querySelector('#trade-market').value,
    direction,
    setup: form.querySelector('#trade-setup').value,
    mistake: form.querySelector('#trade-mistake').value,
    quantity: parseNum(form.querySelector('#trade-quantity').value),
    entryPrice,
    exitPrice,
    points: calcTradePoints(entryPrice, exitPrice, direction),
    fees: parseNum(form.querySelector('#trade-fees').value),
    notes: form.querySelector('#trade-notes').value.trim(),
    followedRules: form.querySelector('#trade-followed-rules').checked,
    createdAt: existingId ? undefined : new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export { NAV_ITEMS as navItems };
