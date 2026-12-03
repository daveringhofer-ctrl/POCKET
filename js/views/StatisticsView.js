import { esc, h, qs, qsa, Sheet, emptyState } from './ViewHelpers.js';
import { FinancialChartView } from './FinancialChartView.js';
import { transactionRow } from './TransactionView.js';
import { DonutChart } from '../components/DonutChart.js';
import { BarChart } from '../components/BarChart.js';

/** Statistik: Aktiengraph, weitere Verläufe, Kreis- und Balkendiagramme. */
export class StatisticsView {
  constructor(ctx) {
    this.ctx = ctx;
    this.period = ctx.state.statsPeriod ?? '1M';
    this.flowTab = 'expense';
    this.categoryTab = 'EXPENSE';
    this.trendCategory = 'cat_groceries';
    this.disposables = [];
  }

  async render() {
    const { t } = this.ctx;
    this.el = h(`
      <div class="view view--statistics">
        <header class="page-header"><h1 class="page-title">${esc(t('statistics.title'))}</h1></header>
        <section class="card card--chart" data-ref="main"></section>

        <section class="card">
          <div class="card__head"><h2 class="card__title">${esc(t('statistics.moreCharts'))}</h2></div>
          <div class="segmented segmented--scroll" data-ref="flow-tabs">
            <button type="button" data-flow="expense">${esc(t('statistics.expenseHistory'))}</button>
            <button type="button" data-flow="income">${esc(t('statistics.incomeHistory'))}</button>
            <button type="button" data-flow="savings">${esc(t('statistics.savingsHistory'))}</button>
            <button type="button" data-flow="surplus">${esc(t('statistics.surplus'))}</button>
          </div>
          <div data-ref="flow" class="chart-host"></div>
        </section>

        <section class="card">
          <div class="card__head"><h2 class="card__title">${esc(t('statistics.byCategory'))}</h2><span class="card__sub" data-ref="range"></span></div>
          <div class="segmented" data-ref="cat-tabs">
            <button type="button" data-cat-type="EXPENSE">${esc(t('common.expenses'))}</button>
            <button type="button" data-cat-type="INCOME">${esc(t('common.income'))}</button>
          </div>
          <div data-ref="donut" class="donut-wrap"></div>
          <ul data-ref="legend" class="legend"></ul>
        </section>

        <section class="card">
          <div class="card__head"><h2 class="card__title">${esc(t('statistics.monthComparison'))}</h2></div>
          <div class="legend-inline"><span class="dot dot--income"></span>${esc(t('common.income'))}<span class="dot dot--expense"></span>${esc(t('common.expenses'))}</div>
          <div data-ref="months" class="chart-host"></div>
        </section>

        <section class="card">
          <div class="card__head"><h2 class="card__title">${esc(t('statistics.categoryTrend'))}</h2></div>
          <select class="input" data-ref="trend-select"></select>
          <div data-ref="trend" class="chart-host"></div>
        </section>
      </div>`);

    const chart = new FinancialChartView(this.ctx, {
      period: this.period,
      title: t('statistics.balanceHistory'),
      loadData: (p) => this.ctx.services.statistics.getBalanceHistory(p),
      onPeriodChange: (p) => {
        this.period = p;
        this.ctx.state.statsPeriod = p;
        this.#renderFlow();
        this.#renderCategories();
      },
    });
    qs(this.el, '[data-ref=main]').appendChild(chart.el);
    this.disposables.push(chart);
    await chart.load();

    this.el.addEventListener('click', (e) => {
      const flow = e.target.closest('[data-flow]');
      if (flow) { this.flowTab = flow.dataset.flow; this.#renderFlow(); return; }
      const catType = e.target.closest('[data-cat-type]');
      if (catType) { this.categoryTab = catType.dataset.catType; this.#renderCategories(); return; }
      const legendItem = e.target.closest('[data-legend]');
      if (legendItem) this.#openCategory(legendItem.dataset.legend);
    });
    qs(this.el, '[data-ref=trend-select]').addEventListener('change', (e) => {
      this.trendCategory = e.target.value;
      this.#renderTrend();
    });

    await Promise.all([this.#renderFlow(), this.#renderCategories(), this.#renderMonths(), this.#renderTrend(true)]);
    return this.el;
  }

  #track(component) {
    this.disposables.push(component);
    return component;
  }

  async #renderFlow() {
    const { t, currency, language, services } = this.ctx;
    qsa(this.el, '[data-flow]').forEach((b) => b.classList.toggle('is-active', b.dataset.flow === this.flowTab));
    const host = qs(this.el, '[data-ref=flow]');
    host.replaceChildren();
    const money = (v) => currency.format(v);
    const axis = (v) => currency.format(v, { compact: Math.abs(v) >= 10000_00 });

    if (this.flowTab === 'savings') {
      const data = await services.statistics.getSavingsHistory(this.period);
      if (!data.points.length) return;
      const chart = this.#track(new FinancialChartView(this.ctx, { period: this.period, showPeriods: false, height: 180, loadData: async () => data }));
      host.appendChild(chart.el);
      chart.setData({ ...data, from: data.points[0].date, to: data.points.at(-1).date });
      return;
    }

    if (this.flowTab === 'surplus') {
      const months = await services.statistics.getMonthlySurplusHistory(6);
      const bars = this.#track(new BarChart({
        labels: months.map((m) => language.formatDate(m.date, { month: 'short' })),
        series: [{ name: t('statistics.surplus'), values: months.map((m) => m.net) }],
        formatValue: money,
        formatAxis: axis,
      }));
      host.appendChild(bars.el);
      bars.draw();
      return;
    }

    const data = this.flowTab === 'income'
      ? await services.statistics.getIncomeHistory(this.period)
      : await services.statistics.getExpenseHistory(this.period);
    const labelFor = (d) => (data.granularity === 'hour' ? language.formatTime(d)
      : data.granularity === 'month' ? language.formatDate(d, { month: 'short' })
      : language.formatDate(d, { day: 'numeric', month: 'numeric' }));
    const bars = this.#track(new BarChart({
      labels: data.points.map((p) => labelFor(p.date)),
      series: [{ name: t(this.flowTab === 'income' ? 'common.income' : 'common.expenses'), values: data.points.map((p) => p.value), className: this.flowTab === 'income' ? 'bar--income' : 'bar--expense' }],
      formatValue: money,
      formatAxis: axis,
    }));
    host.appendChild(bars.el);
    bars.draw();
  }

  async #range() {
    return this.ctx.services.statistics.getPeriodRange(this.period);
  }

  async #renderCategories() {
    const { t, currency, language, services } = this.ctx;
    qsa(this.el, '[data-cat-type]').forEach((b) => b.classList.toggle('is-active', b.dataset.catType === this.categoryTab));
    const { from, to } = await this.#range();
    qs(this.el, '[data-ref=range]').textContent = `${language.formatShortDate(from)} – ${language.formatShortDate(to)}`;
    const data = this.categoryTab === 'EXPENSE'
      ? await services.statistics.getExpensesByCategory(from, to)
      : await services.statistics.getIncomeByCategory(from, to);
    const map = await services.categories.getMap();
    const donutHost = qs(this.el, '[data-ref=donut]');
    const legend = qs(this.el, '[data-ref=legend]');

    if (!data.length) {
      donutHost.innerHTML = emptyState('📊', t('statistics.noData'));
      legend.innerHTML = '';
      return;
    }
    const total = data.reduce((s, d) => s + d.amount, 0);
    const donut = new DonutChart({
      segments: data.map((d) => ({ id: d.categoryId, value: d.amount, color: map.get(d.categoryId)?.color ?? '#94a3b8', label: services.categories.getDisplayName(map.get(d.categoryId)) })),
      size: 210,
      centerLabel: t(this.categoryTab === 'EXPENSE' ? 'common.expenses' : 'common.income'),
      centerValue: currency.format(total),
      onSelect: (id) => this.#openCategory(id),
    });
    donutHost.replaceChildren(donut.el);

    const maxAmount = data[0].amount;
    legend.innerHTML = data.map((d) => {
      const c = map.get(d.categoryId);
      return `
        <li class="legend__item" data-legend="${esc(d.categoryId)}" role="button" tabindex="0">
          <span class="legend__swatch" style="background:${esc(c?.color ?? '#94a3b8')}"></span>
          <span class="legend__name">${esc(c?.icon ?? '')} ${esc(services.categories.getDisplayName(c))}</span>
          <span class="legend__pct">${esc(language.formatPercent(d.share))}</span>
          <span class="legend__amount">${esc(currency.format(d.amount))}</span>
          <span class="legend__bar"><span style="width:${((d.amount / maxAmount) * 100).toFixed(1)}%;background:${esc(c?.color ?? '#94a3b8')}"></span></span>
        </li>`;
    }).join('');
  }

  async #openCategory(categoryId) {
    const { t, services, currency } = this.ctx;
    const { from, to } = await this.#range();
    const category = await services.categories.getById(categoryId);
    const list = await services.transactions.getAll({ categoryId, from, to });
    const content = h(`<div>
      <p class="sheet-summary">${esc(t('transactions.count', { count: list.length }))} · ${esc(currency.format(list.reduce((s, x) => s + x.amount, 0)))}</p>
      <ul class="tx-list">${list.map((tx) => transactionRow(this.ctx, tx, category)).join('')}</ul>
    </div>`);
    const sheet = new Sheet({ title: `${category?.icon ?? ''} ${services.categories.getDisplayName(category)}`, content });
    content.addEventListener('click', (e) => {
      const row = e.target.closest('[data-tx]');
      if (row) { sheet.close(); this.ctx.openTransactionForm(row.dataset.tx); }
    });
    sheet.open();
  }

  async #renderMonths() {
    const { t, currency, language, services } = this.ctx;
    const months = await services.statistics.getMonthlySurplusHistory(6);
    const bars = this.#track(new BarChart({
      labels: months.map((m) => language.formatDate(m.date, { month: 'short' })),
      series: [
        { name: t('common.income'), values: months.map((m) => m.income), className: 'bar--income' },
        { name: t('common.expenses'), values: months.map((m) => m.expense), className: 'bar--expense' },
      ],
      formatValue: (v) => currency.format(v),
      formatAxis: (v) => currency.format(v, { compact: Math.abs(v) >= 10000_00 }),
    }));
    qs(this.el, '[data-ref=months]').replaceChildren(bars.el);
    bars.draw();
  }

  async #renderTrend(initial = false) {
    const { currency, language, services } = this.ctx;
    if (initial) {
      const cats = await services.categories.getAll({ type: 'EXPENSE' });
      if (!cats.some((c) => c.id === this.trendCategory) && cats.length) this.trendCategory = cats[0].id;
      qs(this.el, '[data-ref=trend-select]').innerHTML = cats.map((c) => `<option value="${esc(c.id)}" ${c.id === this.trendCategory ? 'selected' : ''}>${esc(c.icon)} ${esc(services.categories.getDisplayName(c))}</option>`).join('');
    }
    const trend = await services.statistics.getCategoryTrend(this.trendCategory, 6);
    const bars = this.#track(new BarChart({
      labels: trend.map((m) => language.formatDate(m.date, { month: 'short' })),
      series: [{ name: '', values: trend.map((m) => m.value), className: 'bar--expense' }],
      formatValue: (v) => currency.format(v),
      formatAxis: (v) => currency.format(v, { compact: Math.abs(v) >= 10000_00 }),
      height: 150,
    }));
    qs(this.el, '[data-ref=trend]').replaceChildren(bars.el);
    bars.draw();
  }

  destroy() {
    this.disposables.forEach((x) => x.destroy?.());
  }
}
