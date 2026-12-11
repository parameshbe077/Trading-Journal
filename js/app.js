import { loadState, saveState, exportData, importData, clearState, setStorageUser, clearStorageUser, setSaveErrorHandler } from './storage.js?v=20';
import { renderNav, renderPage, initChartsForPage, tradeFormHtml, parseTradeForm, bindTradePoints, cashFormHtml, parseCashForm, NAV_ITEMS } from './views.js?v=45';
import { uid, todayISO, defaultState, initDateInputs, formatCurrency, calcTradePnl, calcTradePoints } from './utils.js?v=19';
import { getAvailableBalance, getDailyPnl } from './analytics.js?v=20';
import {
  watchAuth, signOutUser, authScreenHtml, verifyEmailScreenHtml, forgotPasswordHtml,
  bindAuthScreen, bindVerifyScreen, bindForgotPasswordScreen, needsEmailVerification, getCurrentUser,
} from './auth.js?v=4';

class App {
  constructor() {
    this.state = defaultState();
    this.page = 'dashboard';
    this.ctx = { filters: {}, date: todayISO(), calYear: new Date().getFullYear(), calMonth: new Date().getMonth() };
    this.editingTradeId = null;
    this.booted = false;
    this.user = null;

    const savedPage = sessionStorage.getItem('tradevault_page');
    if (savedPage && NAV_ITEMS.some(n => n.id === savedPage)) {
      this.page = savedPage;
    }

    this.els = {
      app: document.getElementById('app'),
      authScreen: document.getElementById('auth-screen'),
      authContent: document.getElementById('auth-content'),
      authLoading: document.getElementById('auth-loading'),
      content: document.getElementById('content'),
      pageTitle: document.getElementById('page-title'),
      desktopNav: document.getElementById('desktop-nav'),
      bottomNav: document.getElementById('bottom-nav'),
      modalBackdrop: document.getElementById('modal-backdrop'),
      modalTitle: document.getElementById('modal-title'),
      modalBody: document.getElementById('modal-body'),
      modalFooter: document.getElementById('modal-footer'),
      sidebar: document.getElementById('sidebar'),
      sidebarOverlay: document.getElementById('sidebar-overlay'),
      toastContainer: document.getElementById('toast-container'),
    };

    this.bindGlobal();
    window.addEventListener('palettechange', e => {
      initChartsForPage(this.page);
      window.TradeVaultTheme?.updatePickerUI(e.detail.palette);
    });
  }

  start() {
    this.showLoading('Loading…');
    this.renderLoginScreen();
    setSaveErrorHandler(msg => this.toast(msg, 'error'));

    watchAuth(async user => {
      if (!user) {
        this.user = null;
        clearStorageUser();
        this.booted = false;
        this.showAuth();
        return;
      }

      if (needsEmailVerification(user)) {
        this.user = user;
        this.showVerifyEmail(user.email);
        return;
      }

      await this.enterApp(user);
    });
  }

  async enterApp(user) {
    this.user = user;
    setStorageUser(user.uid);
    this.showLoading('Loading your journal…');

    try {
      this.state = await loadState(user.uid);
    } catch (err) {
      this.toast(err.message, 'error');
      this.state = defaultState();
    }

    this.hideAuth();
    this.booted = true;
    this.navigate(this.page, this.ctx);
  }

  showVerifyEmail(email) {
    clearStorageUser();
    this.els.authScreen.classList.remove('hidden');
    this.els.app.classList.add('hidden');
    this.els.authLoading.classList.add('hidden');
    this.els.authContent.classList.remove('hidden');
    this.els.authContent.innerHTML = verifyEmailScreenHtml(email);
    bindVerifyScreen(this.els.authContent, {
      onVerified: () => this.enterApp(getCurrentUser()),
      onSignOut: () => this.handleSignOut(),
      onSuccess: msg => this.toast(msg),
      onError: msg => this.toast(msg, 'error'),
    });
  }

  showAuth() {
    this.els.authScreen.classList.remove('hidden');
    this.els.app.classList.add('hidden');
    this.els.authLoading.classList.add('hidden');
    this.els.authContent.classList.remove('hidden');
    this.renderLoginScreen();
  }

  renderLoginScreen() {
    this.els.authContent.innerHTML = authScreenHtml();
    bindAuthScreen(this.els.authContent, {
      onSignUpSuccess: () => this.toast('Verification email sent. Check your inbox.'),
      onForgotPassword: email => this.showForgotPassword(email),
    });
  }

  showForgotPassword(prefillEmail = '') {
    this.els.authContent.innerHTML = forgotPasswordHtml();
    const emailInput = this.els.authContent.querySelector('#forgot-email');
    if (prefillEmail && emailInput) emailInput.value = prefillEmail;
    bindForgotPasswordScreen(this.els.authContent, {
      onBack: () => this.renderLoginScreen(),
      onSuccess: msg => this.toast(msg),
      onError: msg => this.toast(msg, 'error'),
    });
  }

  showLoading(msg) {
    this.els.authScreen.classList.remove('hidden');
    this.els.app.classList.add('hidden');
    this.els.authContent.classList.add('hidden');
    this.els.authLoading.classList.remove('hidden');
    this.els.authLoading.querySelector('p').textContent = msg;
  }

  hideAuth() {
    this.els.authScreen.classList.add('hidden');
    this.els.app.classList.remove('hidden');
  }

  persist() {
    saveState(this.state);
  }

  toast(msg, type = 'success') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    this.els.toastContainer.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  bindGlobal() {
    document.getElementById('btn-menu').addEventListener('click', () => this.toggleSidebar(true));
    document.getElementById('btn-brand').addEventListener('click', () => this.navigate('dashboard'));
    this.els.sidebarOverlay.addEventListener('click', () => this.toggleSidebar(false));
    document.getElementById('modal-close').addEventListener('click', () => this.closeModal());
    this.els.modalBackdrop.addEventListener('click', e => {
      if (e.target === this.els.modalBackdrop) this.closeModal();
    });

    document.getElementById('btn-quick-trade').addEventListener('click', () => this.openTradeModal());
    document.getElementById('btn-sign-out').addEventListener('click', () => this.handleSignOut());

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') this.closeModal();
    });

    this.bindPullToRefresh();
  }

  bindPullToRefresh() {
    const phone = window.matchMedia('(max-width: 1023px)');
    let startY = 0;
    let startX = 0;
    let tracking = false;
    let armed = false;

    const atTop = (node) => {
      let el = node instanceof Element ? node : null;
      while (el && el !== document.body) {
        const style = getComputedStyle(el);
        if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1) {
          return el.scrollTop <= 0;
        }
        el = el.parentElement;
      }
      return true;
    };

    document.addEventListener('touchstart', e => {
      if (!phone.matches || this.els.modalBackdrop.classList.contains('open')) return;
      const touch = e.touches[0];
      startY = touch.clientY;
      startX = touch.clientX;
      tracking = atTop(e.target);
      armed = false;
    }, { passive: true });

    document.addEventListener('touchmove', e => {
      if (!tracking) return;
      const dy = e.touches[0].clientY - startY;
      const dx = e.touches[0].clientX - startX;
      armed = dy > 80 && dy > Math.abs(dx);
    }, { passive: true });

    document.addEventListener('touchend', () => {
      if (tracking && armed) location.reload();
      tracking = false;
      armed = false;
    }, { passive: true });
  }

  toggleSidebar(open) {
    this.els.sidebar.classList.toggle('open', open);
    this.els.sidebarOverlay.classList.toggle('visible', open);
  }

  navigate(page, ctxPatch = {}) {
    this.page = page;
    sessionStorage.setItem('tradevault_page', page);
    Object.assign(this.ctx, ctxPatch);
    this.toggleSidebar(false);

    const item = NAV_ITEMS.find(n => n.id === page);
    this.els.pageTitle.textContent = item?.label ?? 'Dashboard';

    renderNav(page, this.els.desktopNav);
    renderNav(page, this.els.bottomNav);

    this.els.content.innerHTML = renderPage(page, this.state, this.ctx, this.user);
    initChartsForPage(page);
    this.bindPageEvents();
  }

  bindPageEvents() {
    const { content } = this.els;

    content.querySelectorAll('[data-page]').forEach(btn => {
      btn.addEventListener('click', () => this.navigate(btn.dataset.page));
    });

    this.els.desktopNav.querySelectorAll('[data-page]').forEach(btn => {
      btn.onclick = () => this.navigate(btn.dataset.page);
    });
    this.els.bottomNav.querySelectorAll('[data-page]').forEach(btn => {
      btn.onclick = () => this.navigate(btn.dataset.page);
    });

    content.querySelector('#btn-empty-trade')?.addEventListener('click', () => this.openTradeModal());
    content.querySelector('#btn-withdraw')?.addEventListener('click', () => this.openCashModal('withdrawal'));
    content.querySelector('#btn-deposit')?.addEventListener('click', () => this.openCashModal('deposit'));
    content.querySelectorAll('.btn-delete-cash').forEach(btn => {
      btn.addEventListener('click', () => this.deleteTransfer(btn.dataset.id));
    });
    content.querySelectorAll('.btn-edit-trade').forEach(btn => {
      btn.addEventListener('click', () => this.openTradeModal(btn.dataset.id));
    });
    content.querySelectorAll('.btn-delete-trade').forEach(btn => {
      btn.addEventListener('click', () => this.deleteTrade(btn.dataset.id));
    });

    content.querySelector('#btn-toggle-filters')?.addEventListener('click', () => {
      const panel = content.querySelector('.filters');
      const open = panel.classList.toggle('is-open');
      content.querySelector('#btn-toggle-filters').setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    content.querySelector('#btn-apply-filters')?.addEventListener('click', () => {
      this.ctx.filters = {
        from: content.querySelector('#filter-from')?.value,
        to: content.querySelector('#filter-to')?.value,
        symbol: content.querySelector('#filter-symbol')?.value,
        setup: content.querySelector('#filter-setup')?.value,
        direction: content.querySelector('#filter-direction')?.value,
        result: content.querySelector('#filter-result')?.value,
      };
      this.navigate('trades');
    });

    content.querySelector('#journal-date')?.addEventListener('change', e => {
      this.navigate('journal', { date: e.target.value });
    });
    content.querySelector('#no-trade-day')?.addEventListener('change', e => {
      const date = content.querySelector('#journal-date')?.value || this.ctx.date;
      this.setNoTradeDay(date, e.target.checked);
    });

    content.querySelector('#btn-save-journal')?.addEventListener('click', () => this.saveJournal());
    content.querySelector('#btn-add-trade-day')?.addEventListener('click', () => {
      this.openTradeModal(null, this.ctx.date);
    });

    content.querySelectorAll('.mood-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        content.querySelectorAll('.mood-btn').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
      });
    });

    this.updateRulesScore();

    content.querySelector('#rule-checks')?.addEventListener('change', () => this.updateRulesScore());

    content.querySelector('#cal-prev')?.addEventListener('click', () => {
      let { calYear, calMonth } = this.ctx;
      calMonth--;
      if (calMonth < 0) { calMonth = 11; calYear--; }
      this.navigate('calendar', { calYear, calMonth });
    });

    content.querySelector('#cal-next')?.addEventListener('click', () => {
      let { calYear, calMonth } = this.ctx;
      const now = new Date();
      if (calYear === now.getFullYear() && calMonth >= now.getMonth()) return;
      calMonth++;
      if (calMonth > 11) { calMonth = 0; calYear++; }
      this.navigate('calendar', { calYear, calMonth });
    });

    content.querySelectorAll('.cal-day[data-date], .holiday-link[data-date]').forEach(btn => {
      btn.addEventListener('click', () => this.navigate('journal', { date: btn.dataset.date }));
    });

    content.querySelector('#btn-add-rule')?.addEventListener('click', () => this.openRuleModal());
    content.querySelectorAll('.rule-active').forEach(cb => {
      cb.addEventListener('change', () => {
        const rule = this.state.rules.find(r => r.id === cb.dataset.id);
        if (rule) { rule.active = cb.checked; this.persist(); }
      });
    });
    content.querySelectorAll('.btn-edit-rule').forEach(btn => {
      btn.addEventListener('click', () => this.openRuleModal(btn.dataset.id));
    });
    content.querySelectorAll('.btn-delete-rule').forEach(btn => {
      btn.addEventListener('click', () => this.deleteRule(btn.dataset.id));
    });

    content.querySelector('#settings-form')?.addEventListener('submit', e => {
      e.preventDefault();
      this.saveSettings();
    });
    content.querySelector('#btn-export-settings')?.addEventListener('click', () => {
      exportData(this.state);
      this.toast('Backup exported');
    });
    content.querySelector('#import-settings')?.addEventListener('change', e => this.handleImport(e.target));
    content.querySelector('#btn-clear-data')?.addEventListener('click', () => this.clearData());
    initDateInputs(content);
  }

  updateRulesScore() {
    const container = this.els.content.querySelector('#rule-checks');
    const scoreEl = this.els.content.querySelector('#rules-score');
    if (!container || !scoreEl) return;
    const total = container.querySelectorAll('input[name="rule"]').length;
    const checked = container.querySelectorAll('input[name="rule"]:checked').length;
    const pct = total ? Math.round((checked / total) * 100) : 0;
    scoreEl.textContent = `${checked}/${total} rules followed (${pct}%)`;
    scoreEl.className = `stat-sub mt-16 ${pct === 100 ? 'text-profit' : pct >= 50 ? '' : 'text-loss'}`;
  }

  openModal(title, bodyHtml, footerHtml) {
    this.els.modalTitle.textContent = title;
    this.els.modalBody.innerHTML = bodyHtml;
    this.els.modalFooter.innerHTML = footerHtml;
    this.els.modalBackdrop.classList.add('open');
    this.els.modalBackdrop.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => {
      initDateInputs(this.els.modalBody);
      const firstInput = this.els.modalBody.querySelector('input, select, textarea');
      firstInput?.focus();
    });
  }

  closeModal() {
    this.els.modalBackdrop.classList.remove('open');
    this.els.modalBackdrop.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    this.editingTradeId = null;
  }

  openCashModal(type, defaultDate = null) {
    this.cashType = type;
    const flows = this.state.transfers || [];
    const { balance } = getAvailableBalance(this.state.settings, this.state.trades, flows);
    const title = type === 'withdrawal' ? 'Withdraw' : 'Deposit';
    this.openModal(
      title,
      cashFormHtml(type, this.state.settings, balance, defaultDate),
      `<button type="button" class="btn btn-secondary" id="modal-cancel">Cancel</button>
       <button type="button" class="btn btn-primary" id="modal-save-cash">${title}</button>`
    );
    document.getElementById('modal-cancel').onclick = () => this.closeModal();
    document.getElementById('modal-save-cash').onclick = () => this.saveTransfer();
  }

  saveTransfer() {
    const form = document.getElementById('cash-form');
    if (!form.checkValidity()) { form.reportValidity(); return; }
    const entry = parseCashForm(form, this.cashType);
    if (!entry.date || entry.amount <= 0) { form.reportValidity(); return; }
    if (!this.state.transfers) this.state.transfers = [];
    this.state.transfers.push(entry);
    this.persist();
    this.closeModal();
    this.toast(entry.type === 'withdrawal' ? 'Withdrawal saved' : 'Deposit saved');
    this.navigate(this.page, this.ctx);
  }

  deleteTransfer(id) {
    const entry = (this.state.transfers || []).find(flow => flow.id === id);
    if (!entry) return;
    const label = entry.type === 'withdrawal' ? 'withdrawal' : 'deposit';
    if (!confirm(`Delete this ${label}?`)) return;
    this.state.transfers = this.state.transfers.filter(flow => flow.id !== id);
    this.persist();
    this.toast('Removed');
    this.navigate(this.page, this.ctx);
  }

  openTradeModal(tradeId = null, defaultDate = null) {
    const trade = tradeId ? this.state.trades.find(t => t.id === tradeId) : null;
    this.editingTradeId = tradeId;

    this.openModal(
      trade ? 'Edit Trade' : 'New Trade',
      tradeFormHtml(trade, defaultDate),
      `<button type="button" class="btn btn-secondary" id="modal-cancel">Cancel</button>
       <button type="button" class="btn btn-primary" id="modal-save-trade">${trade ? 'Update' : 'Save'} Trade</button>`
    );

    bindTradePoints(document.getElementById('trade-form'));
    document.getElementById('modal-cancel').onclick = () => this.closeModal();
    document.getElementById('modal-save-trade').onclick = () => this.saveTrade();
  }

  saveTrade() {
    const form = document.getElementById('trade-form');
    if (!form.checkValidity()) { form.reportValidity(); return; }

    const trade = parseTradeForm(form, this.editingTradeId);
    const limitWarning = this.tradeLimitWarning(trade);
    if (limitWarning && !confirm(`${limitWarning}\n\nSave this trade anyway?`)) return;

    if (this.editingTradeId) {
      const idx = this.state.trades.findIndex(t => t.id === this.editingTradeId);
      if (idx >= 0) {
        trade.createdAt = this.state.trades[idx].createdAt;
        this.state.trades[idx] = trade;
      }
    } else {
      this.state.trades.push(trade);
    }

    const dayLog = this.state.dailyLogs.find(l => l.date === trade.date);
    if (dayLog?.noTrade) dayLog.noTrade = false;

    const wasEdit = !!this.editingTradeId;
    this.persist();
    this.closeModal();
    this.toast(wasEdit ? 'Trade updated' : 'Trade saved');
    this.navigate(this.page, this.ctx);
  }

  tradeLimitWarning(trade) {
    const { settings } = this.state;
    const others = this.state.trades.filter(t => t.date === trade.date && t.id !== trade.id);
    const messages = [];
    if (!this.editingTradeId && settings.maxTradesPerDay > 0 && others.length >= settings.maxTradesPerDay) {
      messages.push(`This would be trade ${others.length + 1} on this day. Your limit is ${settings.maxTradesPerDay}.`);
    }
    const dayPnl = others.reduce((sum, item) => sum + calcTradePnl(item), 0) + calcTradePnl(trade);
    if (settings.dailyLossLimit > 0 && dayPnl <= -settings.dailyLossLimit) {
      messages.push(`This day's loss would reach ${formatCurrency(dayPnl, settings)}, past your daily limit of ${formatCurrency(settings.dailyLossLimit, settings)}.`);
    }
    const dayPoints = [...others, trade].reduce(
      (sum, item) => sum + calcTradePoints(item.entryPrice, item.exitPrice, item.direction || 'long'),
      0
    );
    if (settings.dailyLossPoints > 0 && dayPoints <= -settings.dailyLossPoints) {
      const pointsText = Math.abs(Math.round(dayPoints * 100) / 100).toLocaleString(undefined, { maximumFractionDigits: 2 });
      const limitText = Math.abs(settings.dailyLossPoints).toLocaleString(undefined, { maximumFractionDigits: 2 });
      messages.push(`This day's loss would reach -${pointsText} points, past your daily limit of ${limitText} points.`);
    }
    return messages.join('\n\n');
  }

  deleteTrade(id) {
    if (!confirm('Delete this trade? This cannot be undone.')) return;
    this.state.trades = this.state.trades.filter(t => t.id !== id);
    this.persist();
    this.toast('Trade deleted', 'error');
    this.navigate(this.page, this.ctx);
  }

  setNoTradeDay(date, noTrade) {
    if (!date) return;
    const hasTrades = this.state.trades.some(t => t.date === date);
    if (noTrade && hasTrades) {
      this.toast('Remove this day\'s trades before marking it as a no-trade day', 'error');
      const box = this.els.content.querySelector('#no-trade-day');
      if (box) box.checked = false;
      return;
    }

    const idx = this.state.dailyLogs.findIndex(l => l.date === date);
    if (idx >= 0) {
      this.state.dailyLogs[idx] = {
        ...this.state.dailyLogs[idx],
        noTrade,
        updatedAt: new Date().toISOString(),
      };
    } else if (noTrade) {
      this.state.dailyLogs.push({
        id: uid(),
        date,
        noTrade: true,
        ruleChecks: {},
        mood: '',
        preMarket: '',
        postMarket: '',
        lessons: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }

    this.persist();
    const pnlEl = this.els.content.querySelector('#day-pnl-value');
    if (pnlEl) {
      const pnl = getDailyPnl(this.state.trades, date);
      pnlEl.textContent = noTrade ? 'No trade' : formatCurrency(pnl, this.state.settings);
      pnlEl.className = `stat-value ${noTrade || pnl === 0 ? 'neutral' : pnl > 0 ? 'profit' : 'loss'}`;
    }
    const emptyEl = this.els.content.querySelector('#day-trades-empty');
    if (emptyEl) emptyEl.textContent = noTrade ? 'Marked as a no-trade day.' : 'No trades logged for this day.';
    this.toast(noTrade ? 'Marked as a no-trade day' : 'No-trade day cleared');
  }

  saveJournal() {
    const date = this.els.content.querySelector('#journal-date').value;
    const ruleChecks = {};
    this.els.content.querySelectorAll('input[name="rule"]').forEach(cb => {
      ruleChecks[cb.value] = cb.checked;
    });

    const moodBtn = this.els.content.querySelector('.mood-btn.selected');
    const entry = {
      id: uid(),
      date,
      ruleChecks,
      mood: moodBtn?.dataset.mood || '',
      preMarket: this.els.content.querySelector('#pre-market').value.trim(),
      postMarket: this.els.content.querySelector('#post-market').value.trim(),
      lessons: this.els.content.querySelector('#lessons').value.trim(),
      noTrade: !!this.els.content.querySelector('#no-trade-day')?.checked
        && !this.state.trades.some(t => t.date === date),
      updatedAt: new Date().toISOString(),
    };

    const idx = this.state.dailyLogs.findIndex(l => l.date === date);
    if (idx >= 0) {
      entry.id = this.state.dailyLogs[idx].id;
      entry.createdAt = this.state.dailyLogs[idx].createdAt;
      this.state.dailyLogs[idx] = entry;
    } else {
      entry.createdAt = new Date().toISOString();
      this.state.dailyLogs.push(entry);
    }

    this.persist();
    this.toast('Journal entry saved');
  }

  openRuleModal(ruleId = null) {
    const rule = ruleId ? this.state.rules.find(r => r.id === ruleId) : null;
    this.openModal(
      rule ? 'Edit Rule' : 'Add Rule',
      `<form id="rule-form">
        <div class="form-group">
          <label for="rule-text">Rule description *</label>
          <input type="text" id="rule-text" value="${rule?.text ?? ''}" placeholder="e.g. Only trade A+ setups" required />
        </div>
        <label><input type="checkbox" id="rule-active" ${rule?.active !== false ? 'checked' : ''} /> Active</label>
      </form>`,
      `<button type="button" class="btn btn-secondary" id="modal-cancel">Cancel</button>
       <button type="button" class="btn btn-primary" id="modal-save-rule">Save</button>`
    );

    document.getElementById('modal-cancel').onclick = () => this.closeModal();
    document.getElementById('modal-save-rule').onclick = () => {
      const text = document.getElementById('rule-text').value.trim();
      if (!text) return;
      const active = document.getElementById('rule-active').checked;

      if (rule) {
        rule.text = text;
        rule.active = active;
      } else {
        this.state.rules.push({ id: uid(), text, active });
      }
      this.persist();
      this.closeModal();
      this.toast('Rule saved');
      this.navigate('rules');
    };
  }

  deleteRule(id) {
    if (!confirm('Delete this rule?')) return;
    this.state.rules = this.state.rules.filter(r => r.id !== id);
    this.persist();
    this.navigate('rules');
  }

  saveSettings() {
    const form = this.els.content.querySelector('#settings-form');
    this.state.settings = {
      accountSize: parseFloat(form.querySelector('#account-size').value) || 0,
      currencySymbol: form.querySelector('#currency-symbol').value || '₹',
      dailyLossLimit: parseFloat(form.querySelector('#daily-loss-limit').value) || 0,
      dailyLossPoints: Math.max(0, parseFloat(form.querySelector('#daily-loss-points').value) || 0),
      maxTradesPerDay: parseInt(form.querySelector('#max-trades').value) || 0,
      monthlyProfitTarget: parseFloat(form.querySelector('#month-target').value) || 0,
      riskPerTradePct: parseFloat(form.querySelector('#risk-pct').value) || 0,
    };
    this.persist();
    this.toast('Settings saved');
  }

  async handleImport(input) {
    const file = input.files?.[0];
    if (!file) return;
    try {
      this.state = await importData(file);
      this.persist();
      this.toast('Data imported successfully');
      this.navigate('dashboard');
    } catch (e) {
      this.toast(e.message, 'error');
    }
    input.value = '';
  }

  async clearData() {
    if (!confirm('Delete ALL journal data? This cannot be undone. Export a backup first if needed.')) return;
    if (!this.user) return;
    await clearState(this.user.uid);
    this.state = defaultState();
    this.persist();
    this.toast('All data cleared', 'error');
    this.navigate('dashboard');
  }

  async handleSignOut() {
    try {
      await signOutUser();
      this.toast('Signed out');
    } catch (e) {
      this.toast(e.message, 'error');
    }
  }
}

document.addEventListener('DOMContentLoaded', () => new App().start());
