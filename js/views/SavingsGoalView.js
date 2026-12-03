import { esc, h, qs, Sheet, toast, confirmDialog, showErrors, emptyState } from './ViewHelpers.js';
import { SavingsOrbView } from './SavingsOrbView.js';
import { parseAmountToCents, centsToInputValue, toLocalDateTimeString, parseLocalDate } from '../utils/helpers.js';

const GOAL_COLORS = ['#22c55e', '#10b981', '#0ea5e9', '#6366f1', '#a855f7', '#ec4899', '#f97316', '#eab308'];

/** Formular zum Anlegen/Bearbeiten eines Sparziels (Bottom-Sheet). */
export async function openGoalForm(ctx, goal = null) {
  const { t, services } = ctx;
  const imageUrl = goal ? await services.images.getImageUrl(goal.imageId) : null;
  let imageFile = null;
  let removeImage = false;
  const color = goal?.color ?? GOAL_COLORS[0];

  const form = h(`
    <form class="form" novalidate>
      <label class="image-picker" data-ref="picker">
        <input type="file" accept="image/*" name="image" hidden>
        <span class="image-picker__preview" data-ref="preview" ${imageUrl ? `style="background-image:url('${esc(imageUrl)}')"` : ''}>${imageUrl ? '' : '📷'}</span>
        <span class="image-picker__label">${esc(t(imageUrl ? 'savings.changeImage' : 'savings.chooseImage'))}</span>
      </label>
      <button type="button" class="link" data-action="remove-image" ${imageUrl ? '' : 'hidden'}>${esc(t('savings.removeImage'))}</button>
      <label class="field"><span>${esc(t('common.name'))}</span><input class="input" name="goalName" maxlength="40" value="${esc(goal?.name ?? '')}" placeholder="${esc(t('savings.namePlaceholder'))}" required></label>
      <div class="grid-2">
        <label class="field"><span>${esc(t('savings.targetAmount'))}</span><input class="input" name="targetAmount" inputmode="decimal" value="${goal ? esc(centsToInputValue(goal.targetAmount).replace('.', ',')) : ''}" required></label>
        <label class="field"><span>${esc(t('savings.targetDate'))}</span><input class="input" type="date" name="targetDate" value="${esc(goal?.targetDate ?? '')}"></label>
      </div>
      <label class="field"><span>${esc(t('common.description'))}</span><textarea class="input" name="description" rows="2" maxlength="200" placeholder="${esc(t('common.optional'))}">${esc(goal?.description ?? '')}</textarea></label>
      <fieldset class="field"><legend>${esc(t('savings.color'))}</legend>
        <div class="swatches">${GOAL_COLORS.map((c) => `<label class="swatch" style="--swatch:${c}"><input type="radio" name="color" value="${c}" ${c === color ? 'checked' : ''}><span></span></label>`).join('')}</div>
      </fieldset>
      <button type="submit" class="btn btn--primary btn--block">${esc(t('common.save'))}</button>
    </form>`);

  const fileInput = qs(form, '[name=image]');
  const preview = qs(form, '[data-ref=preview]');
  fileInput.addEventListener('change', () => {
    imageFile = fileInput.files?.[0] ?? null;
    if (!imageFile) return;
    removeImage = false;
    preview.style.backgroundImage = `url('${URL.createObjectURL(imageFile)}')`;
    preview.textContent = '';
    qs(form, '[data-action=remove-image]').hidden = false;
  });
  qs(form, '[data-action=remove-image]').addEventListener('click', () => {
    imageFile = null;
    removeImage = true;
    fileInput.value = '';
    preview.style.backgroundImage = '';
    preview.textContent = '📷';
    qs(form, '[data-action=remove-image]').hidden = true;
  });

  const sheet = new Sheet({ title: t(goal ? 'savings.editGoal' : 'savings.newGoal'), content: form });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = form.elements;
    const data = {
      name: f.goalName.value,
      targetAmount: parseAmountToCents(f.targetAmount.value),
      targetDate: f.targetDate.value || null,
      description: f.description.value,
      color: f.color.value,
    };
    if (removeImage && !imageFile) data.imageId = null;
    try {
      if (goal) await services.savings.updateGoal(goal.id, data, imageFile);
      else {
        const created = await services.savings.createGoal(data, imageFile);
        ctx.router.navigate(`#/savings/goal/${created.id}`);
      }
      toast(t('common.saved'), 'success');
      sheet.close();
    } catch (err) { showErrors(err, t); }
  });
  sheet.open();
}

/** Detailansicht eines Sparziels mit großer Spar-Kugel und Sparbeiträgen. */
export class SavingsGoalView {
  constructor(ctx, params) {
    this.ctx = ctx;
    this.goalId = params.id;
  }

  async render() {
    const { t, currency, language, services, state } = this.ctx;
    const o = await services.savings.getGoalOverview(this.goalId);
    if (!o) {
      return h(`<div class="view">${emptyState('🔍', t('savings.notFound'))}<a class="btn btn--ghost" href="#/savings">${esc(t('common.back'))}</a></div>`);
    }
    const { goal } = o;
    const contributions = await services.savings.getContributions(goal.id);
    const settings = await services.settings.getSettings();
    const fmt = (v, opt) => currency.format(v, opt);

    this.el = h(`
      <div class="view view--goal" style="--goal:${esc(goal.color)}">
        <header class="page-header">
          <a class="icon-btn" href="#/savings" aria-label="${esc(t('common.back'))}">‹</a>
          <h1 class="page-title page-title--sm">${esc(goal.name)}</h1>
          <button class="icon-btn" data-action="menu" aria-label="${esc(t('common.more'))}">⋯</button>
        </header>
        ${o.imageUrl ? `<div class="goal-hero" style="background-image:url('${esc(o.imageUrl)}')"></div>` : ''}
        <section class="card card--orb">
          <div data-ref="orb"></div>
          <div class="goal-amounts">
            <p class="balance">${esc(fmt(o.saved))}</p>
            <p class="hint">${esc(t('savings.ofTarget', { amount: fmt(goal.targetAmount) }))}</p>
          </div>
          ${goal.status !== 'ACTIVE' ? `<p class="badge badge--${goal.status.toLowerCase()}">${esc(t(`savings.status.${goal.status}`))}</p>` : ''}
          <div class="stat-row">
            <div class="stat"><span class="stat__label">${esc(t('savings.remaining'))}</span><span class="stat__value">${esc(fmt(o.remaining))}</span></div>
            <div class="stat"><span class="stat__label">${esc(t('savings.targetDate'))}</span><span class="stat__value">${goal.targetDate ? esc(language.formatDate(goal.targetDate, { day: 'numeric', month: 'short', year: 'numeric' })) : '–'}</span></div>
            <div class="stat"><span class="stat__label">${esc(t('savings.monthlyRate'))}</span><span class="stat__value">${o.monthlyRateNeeded != null ? esc(fmt(o.monthlyRateNeeded)) : '–'}</span></div>
          </div>
          ${goal.description ? `<p class="goal-description">${esc(goal.description)}</p>` : ''}
          <div class="action-row">
            <button class="btn btn--ghost" data-action="withdraw" ${o.saved > 0 ? '' : 'disabled'}>− ${esc(t('savings.withdraw'))}</button>
            <button class="btn btn--primary" data-action="deposit">＋ ${esc(t('savings.deposit'))}</button>
          </div>
        </section>
        <section class="card">
          <h2 class="card__title">${esc(t('savings.contributions'))}</h2>
          <ul class="simple-list">
            ${contributions.length ? contributions.map((c) => `
              <li class="simple-list__item" data-contribution="${esc(c.id)}" role="button" tabindex="0">
                <span class="simple-list__main"><strong>${esc(c.description || t(c.amount > 0 ? 'savings.deposit' : 'savings.withdraw'))}</strong><small>${esc(language.formatDateTime(parseLocalDate(c.date)))}</small></span>
                <span class="simple-list__value ${c.amount > 0 ? 'is-income' : 'is-expense'}">${esc(fmt(c.amount, { sign: true }))}</span>
              </li>`).join('') : `<li class="hint">${esc(t('savings.noContributions'))}</li>`}
          </ul>
        </section>
      </div>`);

    const from = state.orbProgress?.[goal.id] ?? 0;
    this.orbView = new SavingsOrbView(this.ctx, { progress: o.progress, color: goal.color, caption: goal.name, tiltEnabled: settings.tiltEnabled });
    this.orbView.orb.controller.setLevel(from, { immediate: true });
    this.orbView.setProgress(o.progress);
    state.orbProgress = { ...(state.orbProgress ?? {}), [goal.id]: o.progress };
    qs(this.el, '[data-ref=orb]').appendChild(this.orbView.el);

    if (state.celebrateGoalId === goal.id) {
      state.celebrateGoalId = null;
      setTimeout(() => this.orbView?.celebrate(), 1100);
    }

    this.el.addEventListener('click', (e) => {
      const action = e.target.closest('[data-action]')?.dataset.action;
      if (action === 'deposit') this.#openContributionForm(goal, 1, o.saved);
      if (action === 'withdraw') this.#openContributionForm(goal, -1, o.saved);
      if (action === 'menu') this.#openMenu(goal);
      const c = e.target.closest('[data-contribution]');
      if (c) this.#deleteContribution(c.dataset.contribution);
    });
    return this.el;
  }

  #openContributionForm(goal, sign, saved) {
    const { t, services, currency, state } = this.ctx;
    const form = h(`
      <form class="form" novalidate>
        <label class="amount-field"><input name="amount" class="amount-input" inputmode="decimal" placeholder="0,00" required><span class="amount-currency">${esc(currency.getSymbol())}</span></label>
        ${sign < 0 ? `<p class="hint">${esc(t('savings.available', { amount: currency.format(saved) }))}</p>` : ''}
        <label class="field"><span>${esc(t('common.date'))}</span><input type="datetime-local" class="input" name="date" value="${esc(toLocalDateTimeString())}"></label>
        <label class="field"><span>${esc(t('common.note'))}</span><input class="input" name="description" maxlength="80" placeholder="${esc(t('common.optional'))}"></label>
        <button class="btn btn--primary btn--block" type="submit">${esc(t(sign > 0 ? 'savings.deposit' : 'savings.withdraw'))}</button>
      </form>`);
    const sheet = new Sheet({ title: `${goal.name} · ${t(sign > 0 ? 'savings.deposit' : 'savings.withdraw')}`, content: form });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = form.elements;
      const amount = parseAmountToCents(f.amount.value);
      if (!Number.isFinite(amount) || amount <= 0) return toast(t('validation.amountPositive'), 'error');
      try {
        sheet.close();
        const { justReached } = await services.savings.addContribution({
          savingsGoalId: goal.id,
          amount: sign * amount,
          date: f.date.value,
          description: f.description.value,
        });
        if (justReached) {
          state.celebrateGoalId = goal.id;
          toast(t('savings.reachedToast', { name: goal.name }), 'success');
        }
      } catch (err) { showErrors(err, t); }
    });
    sheet.open();
  }

  async #deleteContribution(id) {
    const { t, services } = this.ctx;
    const ok = await confirmDialog({ title: t('savings.deleteContributionTitle'), message: t('savings.deleteContributionMessage'), confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), danger: true });
    if (ok) await services.savings.deleteContribution(id);
  }

  #openMenu(goal) {
    const { t, services, router } = this.ctx;
    const items = [
      ['edit', '✏️', t('savings.editGoal')],
      goal.status === 'PAUSED' ? ['resume', '▶️', t('savings.resume')] : goal.status === 'ACTIVE' ? ['pause', '⏸️', t('savings.pause')] : null,
      goal.status !== 'REACHED' ? ['reached', '🏁', t('savings.markReached')] : null,
      ['delete', '🗑️', t('savings.deleteGoal')],
    ].filter(Boolean);
    const content = h(`<div class="menu-list">${items.map(([a, i, l]) => `<button type="button" class="menu-list__item ${a === 'delete' ? 'is-danger' : ''}" data-menu="${a}"><span>${i}</span>${esc(l)}</button>`).join('')}</div>`);
    const sheet = new Sheet({ title: goal.name, content, className: 'sheet--compact' });
    content.addEventListener('click', async (e) => {
      const action = e.target.closest('[data-menu]')?.dataset.menu;
      if (!action) return;
      sheet.close();
      if (action === 'edit') openGoalForm(this.ctx, goal);
      if (action === 'pause') await services.savings.pauseGoal(goal.id);
      if (action === 'resume') await services.savings.resumeGoal(goal.id);
      if (action === 'reached') {
        this.ctx.state.celebrateGoalId = goal.id;
        await services.savings.markReached(goal.id);
      }
      if (action === 'delete') {
        const ok = await confirmDialog({ title: t('savings.deleteGoal'), message: t('savings.deleteGoalMessage', { name: goal.name }), confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), danger: true });
        if (ok) {
          await services.savings.deleteGoal(goal.id);
          router.navigate('#/savings');
        }
      }
    });
    sheet.open();
  }

  destroy() {
    this.orbView?.destroy();
    this.orbView = null;
  }
}
