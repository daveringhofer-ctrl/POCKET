import { esc, h } from './ViewHelpers.js';

/** "Mehr": Einstieg zu Rückblicken, Spartipps und Einstellungen. */
export class MoreView {
  constructor(ctx) {
    this.ctx = ctx;
  }

  async render() {
    const { t, services } = this.ctx;
    const tip = services.tips.getRandomTip();
    const items = [
      ['#/more/review?mode=day', '📅', t('review.daily'), t('more.dailyText')],
      ['#/more/review?mode=week', '🗓️', t('review.weekly'), t('more.weeklyText')],
      ['#/more/review?mode=month', '📈', t('review.monthly'), t('more.monthlyText')],
      ['#/more/tips', '💡', t('tips.title'), t('more.tipsText')],
      ['#/more/settings', '⚙️', t('settings.title'), t('more.settingsText')],
    ];
    return h(`
      <div class="view view--more">
        <header class="page-header"><h1 class="page-title">${esc(t('nav.more'))}</h1></header>
        <nav class="card menu-list">
          ${items.map(([href, icon, title, text]) => `
            <a class="menu-list__item" href="${href}"><span>${icon}</span><span class="menu-list__text"><strong>${esc(title)}</strong><small>${esc(text)}</small></span><span class="menu-list__chevron">›</span></a>`).join('')}
        </nav>
        <section class="card card--tip">
          <span class="tip-icon">${tip.icon}</span>
          <div><h3>${esc(t(tip.titleKey))}</h3><p>${esc(t(tip.textKey))}</p></div>
        </section>
      </div>`);
  }
}
