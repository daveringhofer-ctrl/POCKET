import { esc, h, qs, emptyState } from './ViewHelpers.js';
import { FinancialChartView } from './FinancialChartView.js';
import { SavingsOrb } from '../components/SavingsOrb.js';
import { transactionRow } from './TransactionView.js';

/** Startseite: Kontostand, Budget, Sparziele, letzte Buchungen. */
export class DashboardView {
  constructor(ctx) {
    this.ctx = ctx;
    this.disposables = [];
  }

  async render() {
    const { t, currency: cur, services } = this.ctx;
    const d = await services.dashboard.getDashboardData();
    const fmt = (v, o) => cur.format(v, o);
    const hour = new Date().getHours();
    const greetingKey = hour < 11 ? 'home.morning' : hour < 18 ? 'home.day' : 'home.evening';
    const name = d.profile.name;
    const avatar = d.profile.imageUrl
      ? `<img class="avatar" src="${esc(d.profile.imageUrl)}" alt="">`
      : `<span class="avatar avatar--placeholder">${esc((name || 'P').slice(0, 1).toUpperCase())}</span>`;

    const b = d.budget;
    const budgetPct = b.available > 0 ? Math.min(1, b.variableSpent / b.available) : b.variableSpent > 0 ? 1 : 0;
    const tip = services.tips.getRandomTip();

    const el = h(`
      <div class="view view--dashboard">
        <header class="page-header page-header--home">
          <a href="#/more/settings" class="avatar-link" aria-label="${esc(t('nav.settings'))}">${avatar}</a>
          <div>
            <p class="eyebrow">${esc(t(greetingKey))}</p>
            <h1 class="page-title">${esc(name ? t('home.greeting', { name }) : t('app.name'))}</h1>
          </div>
        </header>

        <section class="card card--balance">
          <p class="card__label">${esc(t('home.balance'))}</p>
          <p class="balance ${d.balance < 0 ? 'is-negative' : ''}">${esc(fmt(d.balance))}</p>
          <p class="balance-change ${d.trend.change >= 0 ? 'is-up' : 'is-down'}">${esc(fmt(d.trend.change, { sign: true }))} <span>${esc(t('periods.long.1M'))}</span></p>
          <div data-ref="spark" class="spark"></div>
          <div class="stat-row">
            <div class="stat"><span class="stat__label">${esc(t('home.incomeMonth'))}</span><span class="stat__value is-income">${esc(fmt(d.monthTotals.income))}</span></div>
            <div class="stat"><span class="stat__label">${esc(t('home.expenseMonth'))}</span><span class="stat__value is-expense">${esc(fmt(d.monthTotals.expense))}</span></div>
          </div>
        </section>

        <section class="card card--budget status-${b.status.toLowerCase()}">
          <div class="card__head">
            <h2 class="card__title">${esc(t('budget.title'))}</h2>
            <a class="link" href="#/savings?tab=budget">${esc(t('common.details'))}</a>
          </div>
          <div class="budget-main">
            <div>
              <p class="card__label">${esc(t('budget.remaining'))}</p>
              <p class="budget-amount">${esc(fmt(b.remaining))}</p>
            </div>
            <div class="budget-side">
              <p><span>${esc(t('budget.perDay'))}</span><strong>${esc(fmt(b.daily))}</strong></p>
              <p><span>${esc(t('budget.perWeek'))}</span><strong>${esc(fmt(b.weekly))}</strong></p>
            </div>
          </div>
          <div class="progress"><div class="progress__bar" style="width:${(budgetPct * 100).toFixed(1)}%"></div></div>
          <p class="hint">${esc(b.status === 'EXCEEDED' ? t('budget.statusExceeded') : b.status === 'WARNING' ? t('budget.statusWarning') : t('budget.statusOk', { days: b.daysLeft }))}</p>
        </section>

        <section class="card">
          <div class="card__head">
            <h2 class="card__title">${esc(t('savings.title'))}</h2>
            <a class="link" href="#/savings">${esc(t('common.all'))}</a>
          </div>
          <div data-ref="goals" class="mini-goals"></div>
        </section>

        <section class="card">
          <div class="card__head">
            <h2 class="card__title">${esc(t('home.recent'))}</h2>
            <a class="link" href="#/transactions">${esc(t('common.all'))}</a>
          </div>
          <ul class="tx-list" data-ref="recent"></ul>
        </section>

        <section class="card card--tip">
          <span class="tip-icon">${tip.icon}</span>
          <div><h3>${esc(t(tip.titleKey))}</h3><p>${esc(t(tip.textKey))}</p></div>
        </section>
      </div>`);

    // Mini-Graph
    const spark = new FinancialChartView(this.ctx, { compact: true, loadData: async () => d.trend });
    qs(el, '[data-ref=spark]').appendChild(spark.el);
    spark.setData(d.trend);
    this.disposables.push(spark);

    // Sparziele
    const goalsHost = qs(el, '[data-ref=goals]');
    if (!d.goals.length) {
      goalsHost.innerHTML = emptyState('🎯', t('savings.empty'), t('savings.newGoal'), 'new-goal');
    } else {
      for (const o of d.goals) {
        const item = h(`<a class="mini-goal" href="#/savings/goal/${esc(o.goal.id)}">
            <div class="mini-goal__orb"></div>
            <div class="mini-goal__name">${esc(o.goal.name)}</div>
            <div class="mini-goal__amount">${esc(fmt(o.saved))}</div>
          </a>`);
        const orb = new SavingsOrb({ progress: o.progress, size: 84, rimColor: o.goal.color, ariaLabel: o.goal.name });
        qs(item, '.mini-goal__orb').appendChild(orb.el);
        this.disposables.push(orb);
        goalsHost.appendChild(item);
      }
    }

    // Letzte Buchungen
    const recent = qs(el, '[data-ref=recent]');
    if (!d.recent.length) recent.innerHTML = `<li>${emptyState('🧾', t('transactions.empty'), t('transactions.add'), 'add-tx')}</li>`;
    else recent.innerHTML = d.recent.map((tx) => transactionRow(this.ctx, tx, d.categoryMap.get(tx.categoryId))).join('');

    el.addEventListener('click', (e) => {
      const row = e.target.closest('[data-tx]');
      if (row) return this.ctx.openTransactionForm(row.dataset.tx);
      const action = e.target.closest('[data-action]')?.dataset.action;
      if (action === 'add-tx') this.ctx.openTransactionForm();
      if (action === 'new-goal') this.ctx.router.navigate('#/savings?new=1');
    });

    return el;
  }

  destroy() {
    this.disposables.forEach((x) => x.destroy?.());
  }
}
