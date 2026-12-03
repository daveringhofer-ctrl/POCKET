import { esc, h, qs, emptyState, categoryBadge } from './ViewHelpers.js';
import { TransactionService } from '../services/TransactionService.js';
import { toLocalDateString, parseLocalDate } from '../utils/helpers.js';

/** Eine Zeile in Transaktionslisten (wird auch auf dem Dashboard verwendet). */
export function transactionRow(ctx, tx, category) {
  const name = ctx.services.categories.getDisplayName(category);
  const sign = tx.type === 'INCOME' ? 'is-income' : 'is-expense';
  return `
    <li class="tx-row" data-tx="${esc(tx.id)}" tabindex="0" role="button">
      ${categoryBadge(category, name)}
      <div class="tx-row__main">
        <span class="tx-row__title">${esc(tx.title)}</span>
        <span class="tx-row__sub">${esc(name)} · ${esc(ctx.language.formatTime(parseLocalDate(tx.date)))}${tx.recurringExpenseId ? ` · ${esc(ctx.t('transactions.fixedCost'))}` : ''}</span>
      </div>
      <span class="tx-row__amount ${sign}">${esc(ctx.currency.format(tx.type === 'INCOME' ? tx.amount : -tx.amount, { sign: true }))}</span>
    </li>`;
}

/** Übersicht aller Einnahmen und Ausgaben mit Suche und Filtern. */
export class TransactionView {
  constructor(ctx, params = {}) {
    this.ctx = ctx;
    this.filter = { type: params.type ?? '', categoryId: params.category ?? '', search: '' };
  }

  async render() {
    const { t } = this.ctx;
    const categories = await this.ctx.services.categories.getAll({ includeArchived: true });

    this.el = h(`
      <div class="view view--transactions">
        <header class="page-header">
          <h1 class="page-title">${esc(t('transactions.title'))}</h1>
          <button class="btn btn--primary btn--sm" data-action="add">＋ ${esc(t('transactions.add'))}</button>
        </header>
        <div class="toolbar">
          <input class="input input--search" type="search" data-ref="search" placeholder="${esc(t('transactions.search'))}" aria-label="${esc(t('transactions.search'))}">
          <div class="segmented" role="tablist" data-ref="type">
            <button type="button" data-type="" class="${this.filter.type === '' ? 'is-active' : ''}">${esc(t('common.all'))}</button>
            <button type="button" data-type="INCOME" class="${this.filter.type === 'INCOME' ? 'is-active' : ''}">${esc(t('common.income'))}</button>
            <button type="button" data-type="EXPENSE" class="${this.filter.type === 'EXPENSE' ? 'is-active' : ''}">${esc(t('common.expenses'))}</button>
          </div>
          <select class="input" data-ref="category" aria-label="${esc(t('common.category'))}">
            <option value="">${esc(t('transactions.allCategories'))}</option>
            ${categories.map((c) => `<option value="${esc(c.id)}" ${c.id === this.filter.categoryId ? 'selected' : ''}>${esc(c.icon)} ${esc(this.ctx.services.categories.getDisplayName(c))}${c.archived ? ` (${esc(t('categories.archived'))})` : ''}</option>`).join('')}
          </select>
        </div>
        <div data-ref="summary" class="summary-strip"></div>
        <div data-ref="list"></div>
      </div>`);

    qs(this.el, '[data-ref=search]').addEventListener('input', (e) => {
      this.filter.search = e.target.value;
      clearTimeout(this.searchTimer);
      this.searchTimer = setTimeout(() => this.#renderList(), 150);
    });
    qs(this.el, '[data-ref=type]').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-type]');
      if (!btn) return;
      this.filter.type = btn.dataset.type;
      this.el.querySelectorAll('[data-type]').forEach((b) => b.classList.toggle('is-active', b === btn));
      this.#renderList();
    });
    qs(this.el, '[data-ref=category]').addEventListener('change', (e) => {
      this.filter.categoryId = e.target.value;
      this.#renderList();
    });
    this.el.addEventListener('click', (e) => {
      if (e.target.closest('[data-action=add]')) return this.ctx.openTransactionForm();
      const row = e.target.closest('[data-tx]');
      if (row) this.ctx.openTransactionForm(row.dataset.tx);
    });
    this.el.addEventListener('keydown', (e) => {
      const row = e.target.closest('[data-tx]');
      if (row && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); this.ctx.openTransactionForm(row.dataset.tx); }
    });

    await this.#renderList();
    return this.el;
  }

  async #renderList() {
    const { t, language, currency, services } = this.ctx;
    const list = await services.transactions.getAll({
      type: this.filter.type || null,
      categoryId: this.filter.categoryId || null,
      search: this.filter.search || null,
    });
    const categoryMap = await services.categories.getMap();
    const totals = TransactionService.sum(list);

    qs(this.el, '[data-ref=summary]').innerHTML = `
      <span>${esc(t('transactions.count', { count: list.length }))}</span>
      <span class="is-income">${esc(currency.format(totals.income, { sign: true }))}</span>
      <span class="is-expense">${esc(currency.format(-totals.expense, { sign: true }))}</span>`;

    const host = qs(this.el, '[data-ref=list]');
    if (!list.length) {
      const hasFilter = this.filter.type || this.filter.categoryId || this.filter.search;
      host.innerHTML = emptyState('🧾', hasFilter ? t('transactions.noResults') : t('transactions.empty'), hasFilter ? '' : t('transactions.add'), 'add');
      return;
    }

    const groups = new Map();
    for (const tx of list) {
      const key = toLocalDateString(parseLocalDate(tx.date));
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(tx);
    }
    const today = toLocalDateString(new Date());
    const yesterday = toLocalDateString(new Date(Date.now() - 864e5));
    host.innerHTML = [...groups.entries()].map(([day, txs]) => {
      const sum = TransactionService.sum(txs).net;
      const label = day === today ? t('common.today') : day === yesterday ? t('common.yesterday') : language.formatDate(parseLocalDate(day), { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
      return `
        <section class="tx-group">
          <h2 class="tx-group__head"><span>${esc(label)}</span><span class="${sum >= 0 ? 'is-income' : 'is-expense'}">${esc(currency.format(sum, { sign: true }))}</span></h2>
          <ul class="tx-list card">${txs.map((tx) => transactionRow(this.ctx, tx, categoryMap.get(tx.categoryId))).join('')}</ul>
        </section>`;
    }).join('');
  }

  destroy() {
    clearTimeout(this.searchTimer);
  }
}
