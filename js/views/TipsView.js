import { esc, h } from './ViewHelpers.js';

/** Spartipps, personalisierte Hinweise und externe Informationsseiten. */
export class TipsView {
  constructor(ctx) {
    this.ctx = ctx;
    this.category = 'all';
  }

  async render() {
    const { t, currency, services } = this.ctx;
    const personal = await services.tips.getPersonalizedTips();
    const formatParams = (params) => Object.fromEntries(Object.entries(params).map(([k, v]) => [k, ['amount', 'saving'].includes(k) ? currency.format(v) : v]));

    this.el = h(`
      <div class="view view--tips">
        <header class="page-header">
          <a class="icon-btn" href="#/more" aria-label="${esc(t('common.back'))}">‹</a>
          <h1 class="page-title page-title--sm">${esc(t('tips.title'))}</h1>
          <span></span>
        </header>

        <section class="card card--accent">
          <h2 class="card__title">${esc(t('tips.personalTitle'))}</h2>
          ${personal.length ? `<ul class="tip-list">${personal.map((p) => `<li><span class="tip-icon">${p.icon}</span><p>${esc(t(p.key, formatParams(p.params)))}</p></li>`).join('')}</ul>`
            : `<p class="hint">${esc(t('tips.personalEmpty'))}</p>`}
        </section>

        <div class="chips" data-ref="filters">
          <button type="button" class="chip is-active" data-cat="all">${esc(t('common.all'))}</button>
          ${services.tips.getTipCategories().map((c) => `<button type="button" class="chip" data-cat="${esc(c)}">${esc(t(`tips.categories.${c}`))}</button>`).join('')}
        </div>
        <div data-ref="tips" class="tip-cards"></div>

        <section class="card">
          <h2 class="card__title">${esc(t('tips.resourcesTitle'))}</h2>
          <ul class="resource-list">
            ${services.tips.getExternalResources().map((r) => `
              <li><a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer" class="resource">
                <span class="tip-icon">${r.icon}</span>
                <span><strong>${esc(t(r.nameKey))}</strong><small>${esc(t(r.textKey))}</small></span>
                <span class="resource__arrow">↗</span>
              </a></li>`).join('')}
          </ul>
        </section>
      </div>`);

    this.el.querySelector('[data-ref=filters]').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cat]');
      if (!btn) return;
      this.category = btn.dataset.cat;
      this.el.querySelectorAll('[data-cat]').forEach((b) => b.classList.toggle('is-active', b === btn));
      this.#renderTips();
    });
    this.#renderTips();
    return this.el;
  }

  #renderTips() {
    const { t, services } = this.ctx;
    const tips = this.category === 'all' ? services.tips.getAllTips() : services.tips.getTipsByCategory(this.category);
    this.el.querySelector('[data-ref=tips]').innerHTML = tips.map((tip) => `
      <article class="card tip-card">
        <span class="tip-icon">${tip.icon}</span>
        <div><h3>${esc(t(tip.titleKey))}</h3><p>${esc(t(tip.textKey))}</p></div>
      </article>`).join('');
  }
}
