import { esc, h, qs, Sheet, toast, confirmDialog, showErrors, shareOrDownloadFile } from './ViewHelpers.js';
import { SUPPORTED_CURRENCIES } from '../models/UserSettings.js';
import { parseAmountToCents, centsToInputValue } from '../utils/helpers.js';

const ICONS = ['🏷️', '🛒', '🏠', '🚗', '🎉', '🛍️', '💊', '🛡️', '📺', '✈️', '🍽️', '☕', '🎮', '📚', '🐶', '👶', '💡', '📱', '🏋️', '🎁', '💼', '🛠️', '💰', '📦'];
const COLORS = ['#22c55e', '#16a34a', '#0d9488', '#0ea5e9', '#6366f1', '#8b5cf6', '#d946ef', '#ec4899', '#ef4444', '#f97316', '#f59e0b', '#64748b'];

/** Einstellungen: Profil, Darstellung, Sprache, Währung, Kategorien, Daten. */
export class SettingsView {
  constructor(ctx) {
    this.ctx = ctx;
  }

  async render() {
    const { t, services, currency } = this.ctx;
    const settings = await services.settings.getSettings();
    const profile = await services.profile.getProfile();

    this.el = h(`
      <div class="view view--settings">
        <header class="page-header">
          <a class="icon-btn" href="#/more" aria-label="${esc(t('common.back'))}">‹</a>
          <h1 class="page-title page-title--sm">${esc(t('settings.title'))}</h1>
          <span></span>
        </header>

        <div class="notice">${this.ctx.storage?.isPersistent ? `🔒 ${esc(t('settings.localStorage'))}` : `⚠️ ${esc(t('settings.noPersistence'))}`}</div>

        <section class="card">
          <h2 class="card__title">${esc(t('settings.profile'))}</h2>
          <div class="profile-edit">
            <label class="avatar-picker">
              <input type="file" accept="image/*" data-ref="avatar" hidden>
              ${profile.imageUrl ? `<img class="avatar avatar--lg" src="${esc(profile.imageUrl)}" alt="">` : `<span class="avatar avatar--lg avatar--placeholder">${esc((profile.name || 'P').slice(0, 1).toUpperCase())}</span>`}
              <span class="avatar-picker__badge">📷</span>
            </label>
            <div class="profile-edit__fields">
              <label class="field"><span>${esc(t('common.name'))}</span><input class="input" data-ref="name" maxlength="40" value="${esc(profile.name)}" placeholder="${esc(t('settings.namePlaceholder'))}"></label>
              ${profile.hasImage ? `<button type="button" class="link" data-action="remove-avatar">${esc(t('settings.removeImage'))}</button>` : ''}
            </div>
          </div>
        </section>

        <section class="card">
          <h2 class="card__title">${esc(t('settings.appearance'))}</h2>
          <div class="segmented" data-ref="theme">
            ${['light', 'dark', 'system'].map((m) => `<button type="button" data-theme="${m}" class="${settings.theme === m ? 'is-active' : ''}">${esc(t(`settings.theme.${m}`))}</button>`).join('')}
          </div>
        </section>

        <section class="card">
          <h2 class="card__title">${esc(t('settings.language'))}</h2>
          <div class="segmented" data-ref="language">
            <button type="button" data-lang="de" class="${settings.language === 'de' ? 'is-active' : ''}">Deutsch</button>
            <button type="button" data-lang="en" class="${settings.language === 'en' ? 'is-active' : ''}">English</button>
          </div>
        </section>

        <section class="card">
          <h2 class="card__title">${esc(t('settings.currency'))}</h2>
          <select class="input" data-ref="currency">
            ${SUPPORTED_CURRENCIES.map((c) => `<option value="${c}" ${settings.currency === c ? 'selected' : ''}>${esc(currency.getDisplayName(c))} (${c})</option>`).join('')}
          </select>
          <p class="hint">${esc(t('settings.currencyHint'))}</p>
        </section>

        <section class="card">
          <h2 class="card__title">${esc(t('settings.initialBalance'))}</h2>
          <form class="inline-form" data-ref="initial">
            <input class="input" name="initialBalance" inputmode="decimal" value="${esc(centsToInputValue(settings.initialBalance).replace('.', ','))}">
            <button class="btn btn--primary btn--sm" type="submit">${esc(t('common.save'))}</button>
          </form>
          <p class="hint">${esc(t('settings.initialBalanceHint'))}</p>
        </section>

        <section class="card">
          <h2 class="card__title">${esc(t('settings.categories'))}</h2>
          <button class="menu-list__item" data-action="categories"><span>🏷️</span>${esc(t('settings.manageCategories'))}<span class="menu-list__chevron">›</span></button>
        </section>

        <section class="card">
          <h2 class="card__title">${esc(t('settings.orb'))}</h2>
          <label class="switch"><input type="checkbox" data-ref="tilt" ${settings.tiltEnabled ? 'checked' : ''}><span>${esc(t('settings.tilt'))}</span></label>
          <p class="hint">${esc(t('settings.tiltHint'))}</p>
        </section>

        <section class="card">
          <h2 class="card__title">${esc(t('settings.data'))}</h2>
          <div class="menu-list">
            <button class="menu-list__item" data-action="export"><span>💾</span>${esc(t('backup.export'))}</button>
            <label class="menu-list__item"><span>📂</span>${esc(t('backup.import'))}<input type="file" accept=".json,application/json" data-ref="import" hidden></label>
            <button class="menu-list__item" data-action="demo"><span>🧪</span>${esc(t('settings.loadDemo'))}</button>
            <button class="menu-list__item is-danger" data-action="reset"><span>🗑️</span>${esc(t('settings.resetAll'))}</button>
          </div>
          <p class="hint" data-ref="last-backup">${esc(this.#lastBackupText())}</p>
        </section>

        <p class="about">Pocket · ${esc(t('settings.version', { version: '1.0' }))}</p>
      </div>`);

    this.#bind();
    return this.el;
  }

  #bind() {
    const { t, services } = this.ctx;
    const el = this.el;

    qs(el, '[data-ref=name]').addEventListener('change', async (e) => {
      await services.profile.setName(e.target.value);
      toast(t('common.saved'), 'success');
    });
    qs(el, '[data-ref=avatar]').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try { await services.profile.setProfileImage(file); } catch (err) { showErrors(err, t); }
    });
    qs(el, '[data-action=remove-avatar]')?.addEventListener('click', () => services.profile.removeProfileImage());

    qs(el, '[data-ref=theme]').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-theme]');
      if (btn) services.settings.updateSettings({ theme: btn.dataset.theme });
    });
    qs(el, '[data-ref=language]').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-lang]');
      if (btn) services.settings.updateSettings({ language: btn.dataset.lang });
    });
    qs(el, '[data-ref=currency]').addEventListener('change', (e) => services.settings.updateSettings({ currency: e.target.value }));
    qs(el, '[data-ref=tilt]').addEventListener('change', (e) => services.settings.updateSettings({ tiltEnabled: e.target.checked }));

    qs(el, '[data-ref=initial]').addEventListener('submit', async (e) => {
      e.preventDefault();
      const cents = parseAmountToCents(e.target.elements.initialBalance.value || '0');
      if (Number.isNaN(cents)) return toast(t('validation.amountInvalid'), 'error');
      await services.settings.updateSettings({ initialBalance: cents });
      toast(t('common.saved'), 'success');
    });

    qs(el, '[data-ref=import]').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = ''; // dieselbe Datei erneut wählbar machen
      if (file) await this.#importBackup(file);
    });

    el.addEventListener('click', async (e) => {
      const action = e.target.closest('[data-action]')?.dataset.action;
      if (action === 'categories') this.#openCategories();
      if (action === 'export') await this.#exportBackup();
      if (action === 'demo') {
        const ok = await confirmDialog({ title: t('settings.loadDemo'), message: t('settings.loadDemoMessage'), confirmLabel: t('common.ok'), cancelLabel: t('common.cancel') });
        if (ok) { await services.demo.load(); toast(t('settings.demoLoaded'), 'success'); }
      }
      if (action === 'reset') {
        const ok = await confirmDialog({ title: t('settings.resetAll'), message: t('settings.resetMessage'), confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), danger: true });
        if (ok) { await services.demo.reset(); toast(t('settings.resetDone'), 'success'); }
      }
    });
  }

  /* ---------- Sicherung ---------- */

  #lastBackupText() {
    const { t, language, services } = this.ctx;
    const last = services.backup.lastBackupAt;
    return last ? t('backup.lastBackup', { date: language.formatDate(last) }) : t('backup.never');
  }

  async #exportBackup() {
    const { t, services } = this.ctx;
    try {
      const { file } = await services.backup.createBackup();
      const delivered = await shareOrDownloadFile(file);
      if (!delivered) return;
      services.backup.markBackupDone();
      qs(this.el, '[data-ref=last-backup]').textContent = this.#lastBackupText();
      toast(t('backup.exported'), 'success');
    } catch (err) {
      showErrors(err, t);
    }
  }

  async #importBackup(file) {
    const { t, language, services } = this.ctx;
    let backup;
    try {
      backup = await services.backup.readBackup(file);
    } catch (err) {
      return showErrors(err, t);
    }
    const s = backup.summary;
    const message = [
      backup.exportedAt && !Number.isNaN(backup.exportedAt.getTime()) ? t('backup.fromDate', { date: language.formatDateTime(backup.exportedAt) }) : '',
      t('backup.contents', { transactions: s.transactions, goals: s.savingsGoals, recurring: s.recurring }),
      t('backup.replaceWarning'),
    ].filter(Boolean).join('\n\n');
    const ok = await confirmDialog({ title: t('backup.import'), message, confirmLabel: t('backup.restore'), cancelLabel: t('common.cancel'), danger: true });
    if (!ok) return;
    try {
      await services.backup.restore(backup);
      toast(t('backup.restored'), 'success');
      // Neu laden, damit alle Bilder und Einstellungen frisch aus dem Speicher kommen.
      setTimeout(() => location.reload(), 900);
    } catch (err) {
      showErrors(err, t);
    }
  }

  /* ---------- Kategorien verwalten ---------- */

  async #openCategories() {
    const { t } = this.ctx;
    const content = h('<div class="category-manager"></div>');
    const sheet = new Sheet({ title: t('settings.manageCategories'), content });
    const render = async () => {
      const cats = await this.ctx.services.categories.getAll({ includeArchived: true });
      const section = (type) => `
        <h3 class="sheet-subtitle">${esc(t(type === 'INCOME' ? 'common.income' : 'common.expenses'))}</h3>
        <ul class="simple-list">${cats.filter((c) => c.type === type).map((c) => `
          <li class="simple-list__item ${c.archived ? 'is-muted' : ''}" data-cat="${esc(c.id)}" role="button" tabindex="0">
            <span class="cat-icon" style="--cat:${esc(c.color)}">${esc(c.icon)}</span>
            <span class="simple-list__main"><strong>${esc(this.ctx.services.categories.getDisplayName(c))}</strong>${c.archived ? `<small>${esc(t('categories.archived'))}</small>` : ''}</span>
            <span class="menu-list__chevron">›</span>
          </li>`).join('')}</ul>
        <button type="button" class="btn btn--ghost btn--sm" data-new="${type}">＋ ${esc(t('categories.new'))}</button>`;
      content.innerHTML = section('EXPENSE') + section('INCOME');
    };
    content.addEventListener('click', async (e) => {
      const item = e.target.closest('[data-cat]');
      const create = e.target.closest('[data-new]');
      if (item) this.#openCategoryForm(await this.ctx.services.categories.getById(item.dataset.cat), null, render);
      if (create) this.#openCategoryForm(null, create.dataset.new, render);
    });
    await render();
    sheet.open();
  }

  async #openCategoryForm(category, type, onDone) {
    const { t, services } = this.ctx;
    const catType = category?.type ?? type;
    const others = (await services.categories.getAll({ type: catType, includeArchived: true })).filter((c) => c.id !== category?.id);
    const inUse = category ? await services.categories.isInUse(category.id) : false;
    const icon = category?.icon ?? ICONS[0];
    const color = category?.color ?? COLORS[0];

    const form = h(`
      <form class="form" novalidate>
        <label class="field"><span>${esc(t('common.name'))}</span><input class="input" name="catName" maxlength="30" value="${esc(category ? services.categories.getDisplayName(category) : '')}" required></label>
        <fieldset class="field"><legend>${esc(t('categories.icon'))}</legend>
          <div class="icon-grid">${ICONS.map((i) => `<label class="icon-option"><input type="radio" name="icon" value="${i}" ${i === icon ? 'checked' : ''}><span>${i}</span></label>`).join('')}</div>
        </fieldset>
        <fieldset class="field"><legend>${esc(t('categories.color'))}</legend>
          <div class="swatches">${COLORS.map((c) => `<label class="swatch" style="--swatch:${c}"><input type="radio" name="color" value="${c}" ${c === color ? 'checked' : ''}><span></span></label>`).join('')}</div>
        </fieldset>
        <button type="submit" class="btn btn--primary btn--block">${esc(t('common.save'))}</button>
        ${category && !category.isFallback ? `
          <div class="form-actions">
            <button type="button" class="btn btn--ghost" data-action="archive">${esc(t(category.archived ? 'categories.unarchive' : 'categories.archive'))}</button>
            <button type="button" class="btn btn--danger-ghost" data-action="delete">${esc(t('common.delete'))}</button>
          </div>
          <div class="delete-box" data-ref="delete-box" hidden>
            <p class="hint">${esc(t(inUse ? 'categories.deleteInUse' : 'categories.deleteConfirm'))}</p>
            ${inUse ? `<select class="input" name="replacement">${others.map((c) => `<option value="${esc(c.id)}" ${c.isFallback ? 'selected' : ''}>${esc(c.icon)} ${esc(services.categories.getDisplayName(c))}</option>`).join('')}</select>` : ''}
            <button type="button" class="btn btn--danger btn--block" data-action="confirm-delete">${esc(t('categories.deleteNow'))}</button>
          </div>` : ''}
      </form>`);

    const sheet = new Sheet({ title: t(category ? 'categories.edit' : 'categories.new'), content: form });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = form.elements;
      const data = { name: f.catName.value, icon: f.icon.value, color: f.color.value };
      try {
        if (category) {
          // Name nur übernehmen, wenn er sich wirklich geändert hat (Übersetzung bleibt sonst erhalten)
          if (category.nameKey && data.name === services.categories.getDisplayName(category)) delete data.name;
          await services.categories.update(category.id, data);
        } else {
          await services.categories.create({ ...data, type: catType });
        }
        sheet.close();
        onDone();
      } catch (err) { showErrors(err, t); }
    });
    form.addEventListener('click', async (e) => {
      const action = e.target.closest('[data-action]')?.dataset.action;
      if (action === 'archive') {
        await services.categories.archive(category.id, !category.archived);
        sheet.close();
        onDone();
      }
      if (action === 'delete') qs(form, '[data-ref=delete-box]').hidden = false;
      if (action === 'confirm-delete') {
        try {
          await services.categories.delete(category.id, form.elements.replacement?.value || null);
          toast(t('categories.deleted'), 'success');
          sheet.close();
          onDone();
        } catch (err) { showErrors(err, t); }
      }
    });
    sheet.open();
  }
}
