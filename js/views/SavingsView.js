import { esc, h, qs, qsa, Sheet, toast, confirmDialog, showErrors, emptyState } from './ViewHelpers.js';
import { SavingsOrb } from '../components/SavingsOrb.js';
import { openGoalForm } from './SavingsGoalView.js';
import { BudgetService } from '../services/BudgetService.js';
import { RecurrenceInterval } from '../models/RecurringExpense.js';
import { parseAmountToCents, centsToInputValue } from '../utils/helpers.js';

/** Sparen: Sparziele mit Spar-Kugeln und Budget-Rechner. */
export class SavingsView {
  constructor(ctx, params = {}) {
    this.ctx = ctx;
    this.tab = params.tab === 'budget' ? 'budget' : 'goals';
    this.openNew = params.new === '1';
    this.disposables = [];
  }

  async render() {
    const { t } = this.ctx;
    this.el = h(`
      <div class="view view--savings">
        <header class="page-header">
          <h1 class="page-title">${esc(t('savings.pageTitle'))}</h1>
          <button class="btn btn--primary btn--sm" data-action="new-goal">＋ ${esc(t('savings.newGoal'))}</button>
        </header>
        <div class="segmented" data-ref="tabs">
          <button type="button" data-tab="goals">${esc(t('savings.title'))}</button>
          <button type="button" data-tab="budget">${esc(t('budget.calculator'))}</button>
        </div>
        <div data-ref="content"></div>
      </div>`);

    this.el.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-tab]');
      if (tab) {
        this.tab = tab.dataset.tab;
        history.replaceState(null, '', this.tab === 'budget' ? '#/savings?tab=budget' : '#/savings');
        this.#renderTab();
      }
      if (e.target.closest('[data-action=new-goal]')) openGoalForm(this.ctx);
    });

    await this.#renderTab();
    if (this.openNew) {
      history.replaceState(null, '', '#/savings');
      openGoalForm(this.ctx);
    }
    return this.el;
  }

  async #renderTab() {
    this.disposables.forEach((x) => x.destroy?.());
    this.disposables = [];
    qsa(this.el, '[data-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.tab === this.tab));
    const content = qs(this.el, '[data-ref=content]');
    content.replaceChildren(this.tab === 'goals' ? await this.#renderGoals() : await this.#renderBudget());
  }

  /* ---------- Sparziele ---------- */

  async #renderGoals() {
    const { t, currency, language, services } = this.ctx;
    const overviews = await services.savings.getAllOverviews();
    const totalSaved = overviews.reduce((s, o) => s + o.saved, 0);
    const wrap = h(`<div>
      <section class="card card--total">
        <p class="card__label">${esc(t('savings.totalSaved'))}</p>
        <p class="balance">${esc(currency.format(totalSaved))}</p>
        <p class="hint">${esc(t('savings.goalCount', { count: overviews.length }))}</p>
      </section>
      <div class="goal-list" data-ref="list"></div>
    </div>`);
    const list = qs(wrap, '[data-ref=list]');

    if (!overviews.length) {
      list.innerHTML = emptyState('🎯', t('savings.empty'), t('savings.newGoal'), 'new-goal');
      return wrap;
    }

    for (const o of overviews) {
      const { goal } = o;
      const card = h(`
        <a class="goal-card card status-${goal.status.toLowerCase()}" href="#/savings/goal/${esc(goal.id)}" style="--goal:${esc(goal.color)}">
          <div class="goal-card__orb"></div>
          <div class="goal-card__body">
            <div class="goal-card__top">
              ${o.imageUrl ? `<img class="goal-thumb" src="${esc(o.imageUrl)}" alt="">` : ''}
              <h3>${esc(goal.name)}</h3>
              ${goal.status !== 'ACTIVE' ? `<span class="badge badge--${goal.status.toLowerCase()}">${esc(t(`savings.status.${goal.status}`))}</span>` : ''}
            </div>
            <p class="goal-card__amounts"><strong>${esc(currency.format(o.saved))}</strong> / ${esc(currency.format(goal.targetAmount))}</p>
            <div class="progress progress--goal"><div class="progress__bar" style="width:${(o.progress * 100).toFixed(1)}%"></div></div>
            <p class="hint">${goal.targetDate ? esc(t('savings.until', { date: language.formatDate(goal.targetDate) })) : ''}
              ${o.monthlyRateNeeded ? ` · ${esc(t('savings.perMonthNeeded', { amount: currency.format(o.monthlyRateNeeded) }))}` : ''}</p>
          </div>
        </a>`);
      const orb = new SavingsOrb({ progress: o.progress, size: 92, rimColor: goal.color, ariaLabel: goal.name });
      qs(card, '.goal-card__orb').appendChild(orb.el);
      this.disposables.push(orb);
      list.appendChild(card);
    }
    return wrap;
  }

  /* ---------- Budget-Rechner ---------- */

  async #renderBudget() {
    const { t, currency, services } = this.ctx;
    const [summary, budget, recurring, goals, categoryMap] = await Promise.all([
      services.budget.getSummary(),
      services.budget.getBudget(),
      services.budget.getRecurringExpenses(),
      services.savings.getAllOverviews(),
      services.categories.getMap(),
    ]);
    const fmt = (v, o) => currency.format(v, o);
    const input = (v) => (v ? centsToInputValue(v).replace('.', ',') : '');
    const s = summary;
    const statusText = s.status === 'EXCEEDED' ? t('budget.statusExceeded') : s.status === 'WARNING' ? t('budget.statusWarning') : t('budget.statusOk', { days: s.daysLeft });

    const wrap = h(`<div class="budget-view">
      <section class="card card--budget status-${s.status.toLowerCase()}">
        <h2 class="card__title">${esc(t('budget.thisMonth'))}</h2>
        <dl class="calc">
          <div><dt>${esc(s.usesPlannedIncome ? t('budget.plannedIncome') : t('budget.actualIncome'))}</dt><dd>${esc(fmt(s.income))}</dd></div>
          <div><dt>− ${esc(t('budget.fixedCosts'))}</dt><dd>${esc(fmt(s.fixedCosts))}</dd></div>
          <div><dt>− ${esc(t('budget.savingsRate'))}</dt><dd>${esc(fmt(s.savingsRate))}</dd></div>
          <div class="calc__total"><dt>= ${esc(t('budget.available'))}</dt><dd>${esc(fmt(s.available))}</dd></div>
          <div><dt>− ${esc(t('budget.variableSpent'))}</dt><dd>${esc(fmt(s.variableSpent))}</dd></div>
          <div class="calc__total calc__total--strong"><dt>= ${esc(t('budget.remaining'))}</dt><dd>${esc(fmt(s.remaining))}</dd></div>
        </dl>
        <div class="stat-row">
          <div class="stat"><span class="stat__label">${esc(t('budget.perDay'))}</span><span class="stat__value">${esc(fmt(s.daily))}</span></div>
          <div class="stat"><span class="stat__label">${esc(t('budget.perWeek'))}</span><span class="stat__value">${esc(fmt(s.weekly))}</span></div>
        </div>
        <p class="hint status-text">${esc(statusText)}</p>
        ${s.fixedBooked ? `<p class="hint">${esc(t('budget.fixedBookedHint', { amount: fmt(s.fixedBooked) }))}</p>` : ''}
      </section>

      <form class="card form" data-ref="budget-form">
        <h2 class="card__title">${esc(t('budget.settings'))}</h2>
        <label class="field"><span>${esc(t('budget.plannedIncome'))}</span>
          <input class="input" name="plannedIncome" inputmode="decimal" value="${esc(input(budget.plannedIncome))}" placeholder="${esc(t('budget.plannedIncomePlaceholder'))}">
          <small class="hint">${esc(t('budget.plannedIncomeHint'))}</small>
        </label>
        <label class="field"><span>${esc(t('budget.savingsRate'))}</span>
          <input class="input" name="savingsRate" inputmode="decimal" value="${esc(input(budget.savingsRate))}" placeholder="0,00">
        </label>
        <label class="field"><span>${esc(t('budget.warningThreshold'))} <output data-ref="threshold">${Math.round(budget.warningThreshold * 100)} %</output></span>
          <input type="range" name="warningThreshold" min="50" max="100" step="5" value="${Math.round(budget.warningThreshold * 100)}">
        </label>
        <button class="btn btn--primary btn--block" type="submit">${esc(t('common.save'))}</button>
      </form>

      <section class="card">
        <div class="card__head">
          <h2 class="card__title">${esc(t('budget.fixedCosts'))}</h2>
          <button class="btn btn--ghost btn--sm" data-action="add-recurring">＋ ${esc(t('common.add'))}</button>
        </div>
        <ul class="simple-list">
          ${recurring.length ? recurring.map((r) => `
            <li class="simple-list__item ${r.active ? '' : 'is-muted'}" data-recurring="${esc(r.id)}" role="button" tabindex="0">
              <span class="cat-icon" style="--cat:${esc(categoryMap.get(r.categoryId)?.color ?? '#64748b')}">${esc(categoryMap.get(r.categoryId)?.icon ?? '📄')}</span>
              <span class="simple-list__main"><strong>${esc(r.title)}</strong><small>${esc(t(`recurring.${r.interval}`))} · ${esc(t('recurring.dayOfMonth', { day: r.dayOfMonth }))}${r.active ? '' : ` · ${esc(t('recurring.inactive'))}`}</small></span>
              <span class="simple-list__value">${esc(fmt(r.amount))}<small>${esc(t('recurring.perMonth', { amount: fmt(r.monthlyAmount) }))}</small></span>
            </li>`).join('') : `<li class="hint">${esc(t('budget.noFixedCosts'))}</li>`}
        </ul>
        <p class="hint">${esc(t('budget.fixedCostsHint'))}</p>
      </section>

      <section class="card form" data-ref="simulator">
        <h2 class="card__title">${esc(t('budget.simulator'))}</h2>
        <p class="hint">${esc(t('budget.simulatorHint'))}</p>
        <div class="grid-2">
          <label class="field"><span>${esc(t('budget.monthlyIncome'))}</span><input class="input" name="income" inputmode="decimal" value="${esc(input(s.income))}"></label>
          <label class="field"><span>${esc(t('budget.fixedCosts'))}</span><input class="input" name="fixed" inputmode="decimal" value="${esc(input(s.fixedCosts))}"></label>
          <label class="field"><span>${esc(t('budget.savingsRate'))}</span><input class="input" name="rate" inputmode="decimal" value="${esc(input(s.savingsRate))}"></label>
          <label class="field"><span>${esc(t('budget.goal'))}</span>
            <select class="input" name="goal"><option value="">–</option>
              ${goals.filter((o) => o.goal.status === 'ACTIVE').map((o) => `<option value="${esc(o.goal.id)}" data-rate="${o.monthlyRateNeeded ?? ''}">${esc(o.goal.name)}</option>`).join('')}
            </select>
          </label>
        </div>
        <div class="sim-result" data-ref="sim-result"></div>
      </section>
    </div>`);

    // Budget-Einstellungen
    const form = qs(wrap, '[data-ref=budget-form]');
    form.warningThreshold.addEventListener('input', (e) => { qs(wrap, '[data-ref=threshold]').textContent = `${e.target.value} %`; });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const planned = parseAmountToCents(form.plannedIncome.value || '0');
      const rate = parseAmountToCents(form.savingsRate.value || '0');
      if (Number.isNaN(planned) || Number.isNaN(rate) || planned < 0 || rate < 0) return toast(t('validation.amountInvalid'), 'error');
      await services.budget.updateBudget({ plannedIncome: planned, savingsRate: rate, warningThreshold: Number(form.warningThreshold.value) / 100 });
      toast(t('common.saved'), 'success');
    });

    // Fixkosten
    wrap.addEventListener('click', (e) => {
      if (e.target.closest('[data-action=add-recurring]')) return this.#openRecurringForm();
      const item = e.target.closest('[data-recurring]');
      if (item) this.#openRecurringForm(recurring.find((r) => r.id === item.dataset.recurring));
    });

    // Was-wäre-wenn-Rechner
    const sim = qs(wrap, '[data-ref=simulator]');
    const update = () => {
      const val = (name) => { const v = parseAmountToCents(qs(sim, `[name=${name}]`).value || '0'); return Number.isNaN(v) ? 0 : v; };
      const goalOpt = qs(sim, '[name=goal]').selectedOptions[0];
      const goalRate = goalOpt?.dataset.rate ? Number(goalOpt.dataset.rate) : null;
      const r = BudgetService.simulate({ income: val('income'), fixedCosts: val('fixed'), savingsRate: val('rate'), alreadySpent: 0, daysLeft: 30 });
      qs(wrap, '[data-ref=sim-result]').innerHTML = `
        <div class="sim-big ${r.available < 0 ? 'is-negative' : ''}"><span>${esc(t('budget.freeBudget'))}</span><strong>${esc(fmt(r.available))}</strong></div>
        <p>${esc(t('budget.simPerDay', { day: fmt(Math.max(0, Math.floor(r.available / 30))), week: fmt(Math.max(0, Math.floor((r.available * 7) / 30))) }))}</p>
        ${goalRate != null ? `<p class="hint">${esc(t('budget.goalRateHint', { amount: fmt(goalRate) }))}</p>
          ${goalRate !== val('rate') ? `<button type="button" class="btn btn--ghost btn--sm" data-action="use-rate" data-rate="${goalRate}">${esc(t('budget.useRate'))}</button>` : ''}` : ''}
        ${r.available < 0 ? `<p class="warning">${esc(t('budget.simNegative'))}</p>` : ''}`;
    };
    sim.addEventListener('input', update);
    sim.addEventListener('change', update);
    sim.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action=use-rate]');
      if (btn) { qs(sim, '[name=rate]').value = centsToInputValue(Number(btn.dataset.rate)).replace('.', ','); update(); }
    });
    update();
    return wrap;
  }

  async #openRecurringForm(item = null) {
    const { t, services } = this.ctx;
    const cats = await services.categories.getAll({ type: 'EXPENSE' });
    const form = h(`
      <form class="form" novalidate>
        <label class="field"><span>${esc(t('common.title'))}</span><input class="input" name="title" value="${esc(item?.title ?? '')}" placeholder="${esc(t('recurring.placeholder'))}" required></label>
        <div class="grid-2">
          <label class="field"><span>${esc(t('common.amount'))}</span><input class="input" name="amount" inputmode="decimal" value="${item ? esc(centsToInputValue(item.amount).replace('.', ',')) : ''}" required></label>
          <label class="field"><span>${esc(t('recurring.interval'))}</span>
            <select class="input" name="interval">${Object.values(RecurrenceInterval).map((i) => `<option value="${i}" ${(item?.interval ?? 'MONTHLY') === i ? 'selected' : ''}>${esc(t(`recurring.${i}`))}</option>`).join('')}</select>
          </label>
          <label class="field"><span>${esc(t('common.category'))}</span>
            <select class="input" name="categoryId">${cats.map((c) => `<option value="${esc(c.id)}" ${item?.categoryId === c.id ? 'selected' : ''}>${esc(c.icon)} ${esc(services.categories.getDisplayName(c))}</option>`).join('')}</select>
          </label>
          <label class="field"><span>${esc(t('recurring.day'))}</span><input class="input" type="number" min="1" max="31" name="dayOfMonth" value="${item?.dayOfMonth ?? 1}"></label>
        </div>
        <label class="switch"><input type="checkbox" name="active" ${item?.active === false ? '' : 'checked'}><span>${esc(t('recurring.active'))}</span></label>
        <div class="form-actions">
          ${item ? `<button type="button" class="btn btn--danger-ghost" data-action="delete">${esc(t('common.delete'))}</button>` : ''}
          <button type="submit" class="btn btn--primary btn--block">${esc(t('common.save'))}</button>
        </div>
      </form>`);
    const sheet = new Sheet({ title: t(item ? 'recurring.edit' : 'recurring.new'), content: form });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await services.budget.saveRecurringExpense({
          id: item?.id,
          title: form.elements.title.value,
          amount: parseAmountToCents(form.amount.value),
          interval: form.interval.value,
          categoryId: form.categoryId.value,
          dayOfMonth: Number(form.dayOfMonth.value),
          active: form.active.checked,
        });
        toast(t('common.saved'), 'success');
        sheet.close();
      } catch (err) { showErrors(err, t); }
    });
    qs(form, '[data-action=delete]')?.addEventListener('click', async () => {
      if (!(await confirmDialog({ title: t('recurring.deleteTitle'), message: t('recurring.deleteMessage'), confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), danger: true }))) return;
      await services.budget.deleteRecurringExpense(item.id);
      sheet.close();
    });
    sheet.open();
  }

  destroy() {
    this.disposables.forEach((x) => x.destroy?.());
  }
}
