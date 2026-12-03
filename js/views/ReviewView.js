import { esc, h, qs, qsa } from './ViewHelpers.js';
import { FinancialChartView } from './FinancialChartView.js';
import { addDays, addMonths, startOfDay } from '../utils/helpers.js';

/** Tages-, Wochen- und Monatsrückblicke. */
export class ReviewView {
  constructor(ctx, params = {}) {
    this.ctx = ctx;
    this.mode = ['day', 'week', 'month'].includes(params.mode) ? params.mode : 'month';
    this.date = ctx.state.reviewDate ? new Date(ctx.state.reviewDate) : new Date();
    this.disposables = [];
  }

  async render() {
    const { t } = this.ctx;
    this.el = h(`
      <div class="view view--review">
        <header class="page-header">
          <a class="icon-btn" href="#/more" aria-label="${esc(t('common.back'))}">‹</a>
          <h1 class="page-title page-title--sm">${esc(t('review.title'))}</h1>
          <span></span>
        </header>
        <div class="segmented">
          <button type="button" data-mode="day">${esc(t('review.day'))}</button>
          <button type="button" data-mode="week">${esc(t('review.week'))}</button>
          <button type="button" data-mode="month">${esc(t('review.month'))}</button>
        </div>
        <div class="date-nav">
          <button class="icon-btn" data-nav="-1" aria-label="${esc(t('common.previous'))}">‹</button>
          <strong data-ref="label"></strong>
          <button class="icon-btn" data-nav="1" aria-label="${esc(t('common.next'))}">›</button>
        </div>
        <div data-ref="content"></div>
      </div>`);

    this.el.addEventListener('click', (e) => {
      const mode = e.target.closest('[data-mode]');
      if (mode) { this.mode = mode.dataset.mode; history.replaceState(null, '', `#/more/review?mode=${this.mode}`); this.#renderContent(); return; }
      const nav = e.target.closest('[data-nav]');
      if (nav) {
        const step = Number(nav.dataset.nav);
        this.date = this.mode === 'day' ? addDays(this.date, step) : this.mode === 'week' ? addDays(this.date, step * 7) : addMonths(this.date, step);
        this.ctx.state.reviewDate = this.date.getTime();
        this.#renderContent();
      }
    });
    await this.#renderContent();
    return this.el;
  }

  #delta(value, inverse = false) {
    const { currency } = this.ctx;
    const good = inverse ? value <= 0 : value >= 0;
    return `<span class="delta ${value === 0 ? '' : good ? 'is-up' : 'is-down'}">${esc(currency.format(value, { sign: true }))}</span>`;
  }

  async #renderContent() {
    this.disposables.forEach((x) => x.destroy?.());
    this.disposables = [];
    const { t, language, currency, services } = this.ctx;
    const fmt = (v, o) => currency.format(v, o);
    const map = await services.categories.getMap();
    const catName = (id) => `${map.get(id)?.icon ?? ''} ${services.categories.getDisplayName(map.get(id))}`;
    qsa(this.el, '[data-mode]').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === this.mode));
    const nextBtn = qs(this.el, '[data-nav="1"]');
    const label = qs(this.el, '[data-ref=label]');
    const content = qs(this.el, '[data-ref=content]');

    if (this.mode === 'day') {
      const r = await services.review.getDailyReview(this.date);
      label.textContent = language.formatDate(r.from, { weekday: 'long', day: 'numeric', month: 'long' });
      nextBtn.disabled = startOfDay(addDays(this.date, 1)) > new Date();
      content.innerHTML = `
        <section class="card">
          <div class="kpis">
            <div class="kpi"><span>${esc(t('common.income'))}</span><strong class="is-income">${esc(fmt(r.income))}</strong></div>
            <div class="kpi"><span>${esc(t('common.expenses'))}</span><strong class="is-expense">${esc(fmt(r.expense))}</strong></div>
            <div class="kpi"><span>${esc(t('review.difference'))}</span><strong>${esc(fmt(r.net, { sign: true }))}</strong></div>
          </div>
        </section>
        <section class="card">
          <h2 class="card__title">${esc(t('review.largestExpense'))}</h2>
          <p>${r.largestExpense ? `${esc(r.largestExpense.title)} · <strong>${esc(fmt(r.largestExpense.amount))}</strong>` : esc(t('review.none'))}</p>
          <h2 class="card__title">${esc(t('review.usedCategories'))}</h2>
          <div class="tag-list">${r.categoryIds.length ? r.categoryIds.map((id) => `<span class="tag">${esc(catName(id))}</span>`).join('') : esc(t('review.none'))}</div>
        </section>`;
      return;
    }

    if (this.mode === 'week') {
      const r = await services.review.getWeeklyReview(this.date);
      label.textContent = `${language.formatShortDate(r.from)} – ${language.formatShortDate(r.to)}`;
      nextBtn.disabled = addDays(r.to, 1) > new Date();
      content.innerHTML = `
        <section class="card">
          <div class="kpis">
            <div class="kpi"><span>${esc(t('common.income'))}</span><strong class="is-income">${esc(fmt(r.income))}</strong>${this.#delta(r.incomeChange)}</div>
            <div class="kpi"><span>${esc(t('common.expenses'))}</span><strong class="is-expense">${esc(fmt(r.expense))}</strong>${this.#delta(r.expenseChange, true)}</div>
            <div class="kpi"><span>${esc(t('review.difference'))}</span><strong>${esc(fmt(r.net, { sign: true }))}</strong></div>
          </div>
          <p class="hint">${esc(t('review.comparedToPreviousWeek'))}</p>
        </section>
        <section class="card">
          <h2 class="card__title">${esc(t('review.topCategory'))}</h2>
          <p>${r.topCategory ? `${esc(catName(r.topCategory.categoryId))} · <strong>${esc(fmt(r.topCategory.amount))}</strong>` : esc(t('review.none'))}</p>
          <h2 class="card__title">${esc(t('review.previousWeek'))}</h2>
          <p>${esc(t('common.income'))}: ${esc(fmt(r.previous.income))} · ${esc(t('common.expenses'))}: ${esc(fmt(r.previous.expense))}</p>
        </section>`;
      return;
    }

    const r = await services.review.getMonthlyReview(this.date.getMonth(), this.date.getFullYear());
    label.textContent = language.formatMonth(r.from);
    nextBtn.disabled = addMonths(r.from, 1) > new Date();
    content.innerHTML = `
      <section class="card card--chart" data-ref="chart"></section>
      <section class="card">
        <div class="kpis kpis--2">
          <div class="kpi"><span>${esc(t('review.startBalance'))}</span><strong>${esc(fmt(r.startBalance))}</strong></div>
          <div class="kpi"><span>${esc(t('review.endBalance'))}</span><strong>${esc(fmt(r.endBalance))}</strong></div>
          <div class="kpi"><span>${esc(t('common.income'))}</span><strong class="is-income">${esc(fmt(r.income))}</strong>${this.#delta(r.incomeChange)}</div>
          <div class="kpi"><span>${esc(t('common.expenses'))}</span><strong class="is-expense">${esc(fmt(r.expense))}</strong>${this.#delta(r.expenseChange, true)}</div>
          <div class="kpi"><span>${esc(t(r.net >= 0 ? 'review.surplus' : 'review.deficit'))}</span><strong>${esc(fmt(r.net, { sign: true }))}</strong>${this.#delta(r.netChange)}</div>
          <div class="kpi"><span>${esc(t('review.savingsRate'))}</span><strong>${r.savingsRate != null ? esc(language.formatPercent(r.savingsRate, 1)) : '–'}</strong></div>
        </div>
        <p class="hint">${esc(t('review.comparedToPreviousMonth'))}</p>
      </section>
      <section class="card">
        <h2 class="card__title">${esc(t('review.largestExpense'))}</h2>
        <p>${r.largestExpense ? `${esc(r.largestExpense.title)} · <strong>${esc(fmt(r.largestExpense.amount))}</strong>` : esc(t('review.none'))}</p>
        <h2 class="card__title">${esc(t('review.mostFrequentCategory'))}</h2>
        <p>${r.mostFrequentCategory ? `${esc(catName(r.mostFrequentCategory.categoryId))} · ${esc(t('review.times', { count: r.mostFrequentCategory.count }))}` : esc(t('review.none'))}</p>
      </section>
      <section class="card">
        <h2 class="card__title">${esc(t('review.goalProgress'))}</h2>
        ${r.goalProgress.length ? `<ul class="simple-list">${r.goalProgress.map((g) => `
          <li class="simple-list__item">
            <span class="simple-list__main"><strong>${esc(g.goal.name)}</strong><small>${esc(language.formatPercent(g.progress))}</small>
              <span class="progress progress--goal" style="--goal:${esc(g.goal.color)}"><span class="progress__bar" style="width:${(g.progress * 100).toFixed(1)}%"></span></span></span>
            <span class="simple-list__value ${g.savedThisMonth >= 0 ? 'is-income' : 'is-expense'}">${esc(fmt(g.savedThisMonth, { sign: true }))}</span>
          </li>`).join('')}</ul>` : `<p class="hint">${esc(t('savings.empty'))}</p>`}
      </section>`;

    const chart = new FinancialChartView(this.ctx, {
      period: '1M',
      showPeriods: false,
      title: t('review.balanceTrend'),
      periodLabel: language.formatMonth(r.from),
      loadData: async () => r.history,
    });
    chart.setData({ ...r.history, from: r.from, to: r.to });
    qs(content, '[data-ref=chart]').appendChild(chart.el);
    this.disposables.push(chart);
  }

  destroy() {
    this.disposables.forEach((x) => x.destroy?.());
  }
}
