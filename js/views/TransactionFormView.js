import { esc, h, qs, qsa, Sheet, toast, confirmDialog, showErrors } from './ViewHelpers.js';
import { TransactionType } from '../models/Transaction.js';
import { parseAmountToCents, centsToInputValue, toLocalDateTimeString } from '../utils/helpers.js';

/** Bottom-Sheet zum Erfassen und Bearbeiten von Transaktionen. */
export class TransactionFormView {
  constructor(ctx, transactionId = null, defaults = {}) {
    this.ctx = ctx;
    this.transactionId = transactionId;
    this.defaults = defaults;
  }

  async open() {
    const { t, services, currency } = this.ctx;
    const tx = this.transactionId ? await services.transactions.getById(this.transactionId) : null;
    this.type = tx?.type ?? this.defaults.type ?? TransactionType.EXPENSE;
    const recurring = await services.budget.getRecurringExpenses({ activeOnly: false });

    const form = h(`
      <form class="form tx-form" novalidate>
        <div class="segmented segmented--type" role="tablist">
          <button type="button" data-type="EXPENSE">${esc(t('common.expense'))}</button>
          <button type="button" data-type="INCOME">${esc(t('common.incomeSingle'))}</button>
        </div>
        <label class="amount-field">
          <span class="sr-only">${esc(t('common.amount'))}</span>
          <input name="amount" class="amount-input" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${tx ? esc(centsToInputValue(tx.amount).replace('.', ',')) : ''}" required>
          <span class="amount-currency">${esc(currency.getSymbol())}</span>
        </label>
        <label class="field"><span>${esc(t('common.title'))}</span>
          <input name="title" class="input" maxlength="60" value="${esc(tx?.title ?? '')}" placeholder="${esc(t('transactions.titlePlaceholder'))}" required>
        </label>
        <fieldset class="field"><legend>${esc(t('common.category'))}</legend>
          <div class="category-grid" data-ref="categories"></div>
        </fieldset>
        <label class="field"><span>${esc(t('common.date'))}</span>
          <input name="date" type="datetime-local" class="input" value="${esc(tx?.date ?? toLocalDateTimeString())}" required>
        </label>
        <label class="field" data-ref="recurring-field"><span>${esc(t('transactions.linkFixedCost'))}</span>
          <select name="recurringExpenseId" class="input">
            <option value="">${esc(t('transactions.noFixedCost'))}</option>
            ${recurring.map((r) => `<option value="${esc(r.id)}" ${tx?.recurringExpenseId === r.id ? 'selected' : ''}>${esc(r.title)} (${esc(currency.format(r.amount))})</option>`).join('')}
          </select>
          <small class="hint">${esc(t('transactions.linkFixedCostHint'))}</small>
        </label>
        <label class="field"><span>${esc(t('common.description'))}</span>
          <textarea name="description" class="input" rows="2" maxlength="200" placeholder="${esc(t('common.optional'))}">${esc(tx?.description ?? '')}</textarea>
        </label>
        <div class="form-actions">
          ${tx ? `<button type="button" class="btn btn--danger-ghost" data-action="delete">${esc(t('common.delete'))}</button>` : ''}
          <button type="submit" class="btn btn--primary btn--block">${esc(t('common.save'))}</button>
        </div>
      </form>`);

    if (!recurring.length) qs(form, '[data-ref=recurring-field]').hidden = true;
    this.selectedCategory = tx?.categoryId ?? this.defaults.categoryId ?? null;
    this.form = form;
    await this.#renderType();

    qs(form, '.segmented--type').addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-type]');
      if (!btn || btn.dataset.type === this.type) return;
      this.type = btn.dataset.type;
      this.selectedCategory = null;
      await this.#renderType();
    });

    qs(form, '[data-ref=categories]').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-category]');
      if (!btn) return;
      this.selectedCategory = btn.dataset.category;
      qsa(form, '[data-category]').forEach((b) => b.classList.toggle('is-selected', b === btn));
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const data = new FormData(form);
      const payload = {
        title: data.get('title'),
        amount: parseAmountToCents(data.get('amount')),
        type: this.type,
        categoryId: this.selectedCategory,
        date: data.get('date'),
        description: data.get('description'),
        recurringExpenseId: this.type === TransactionType.EXPENSE ? data.get('recurringExpenseId') || null : null,
      };
      try {
        if (tx) await services.transactions.update(tx.id, payload);
        else await services.transactions.create(payload);
        toast(t(tx ? 'transactions.updated' : 'transactions.created'), 'success');
        this.sheet.close();
      } catch (err) {
        showErrors(err, t);
      }
    });

    qs(form, '[data-action=delete]')?.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: t('transactions.deleteTitle'),
        message: t('transactions.deleteMessage', { title: tx.title }),
        confirmLabel: t('common.delete'),
        cancelLabel: t('common.cancel'),
        danger: true,
      });
      if (!ok) return;
      await services.transactions.delete(tx.id);
      toast(t('transactions.deleted'), 'success');
      this.sheet.close();
    });

    this.sheet = new Sheet({ title: t(tx ? 'transactions.edit' : 'transactions.new'), content: form });
    this.sheet.open();
    return this;
  }

  async #renderType() {
    const { services } = this.ctx;
    const form = this.form;
    qsa(form, '.segmented--type [data-type]').forEach((b) => b.classList.toggle('is-active', b.dataset.type === this.type));
    form.classList.toggle('is-income', this.type === TransactionType.INCOME);
    qs(form, '[data-ref=recurring-field]').classList.toggle('is-hidden', this.type !== TransactionType.EXPENSE);

    const cats = await services.categories.getAll({ type: this.type });
    // Archivierte Kategorie der bestehenden Buchung trotzdem anzeigen
    if (this.selectedCategory && !cats.some((c) => c.id === this.selectedCategory)) {
      const current = await services.categories.getById(this.selectedCategory);
      if (current && current.type === this.type) cats.push(current);
    }
    if (!this.selectedCategory && cats.length) this.selectedCategory = cats[0].id;
    qs(form, '[data-ref=categories]').innerHTML = cats.map((c) => `
      <button type="button" class="category-chip ${c.id === this.selectedCategory ? 'is-selected' : ''}" data-category="${esc(c.id)}" style="--cat:${esc(c.color)}">
        <span class="category-chip__icon">${esc(c.icon)}</span>
        <span class="category-chip__name">${esc(services.categories.getDisplayName(c))}</span>
      </button>`).join('');
  }
}
