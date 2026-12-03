import { escapeHtml } from '../utils/helpers.js';

/**
 * Gemeinsame UI-Bausteine für Views: HTML-Erzeugung, Bottom-Sheets, Toasts, Bestätigungsdialoge.
 * Reine Darstellung – keine Geschäftslogik.
 */

export const esc = escapeHtml;

export function h(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html.trim();
  return tpl.content.firstElementChild;
}

export function qs(root, selector) {
  return root.querySelector(selector);
}

export function qsa(root, selector) {
  return [...root.querySelectorAll(selector)];
}

/* ---------- Bottom-Sheet ---------- */

export class Sheet {
  constructor({ title = '', content = null, onClose = null, className = '' } = {}) {
    this.onClose = onClose;
    this.el = h(`
      <div class="sheet-backdrop ${className}" role="dialog" aria-modal="true">
        <div class="sheet">
          <div class="sheet__grip" aria-hidden="true"></div>
          <header class="sheet__header">
            <h2 class="sheet__title">${esc(title)}</h2>
            <button class="icon-btn sheet__close" type="button" aria-label="Close">✕</button>
          </header>
          <div class="sheet__body"></div>
        </div>
      </div>`);
    this.body = qs(this.el, '.sheet__body');
    if (content) this.setContent(content);
    qs(this.el, '.sheet__close').addEventListener('click', () => this.close());
    this.el.addEventListener('click', (e) => { if (e.target === this.el) this.close(); });
    this.#onKey = (e) => { if (e.key === 'Escape') this.close(); };
  }

  #onKey;

  setContent(content) {
    this.body.replaceChildren(typeof content === 'string' ? h(`<div>${content}</div>`) : content);
  }

  open() {
    document.body.appendChild(this.el);
    document.addEventListener('keydown', this.#onKey);
    requestAnimationFrame(() => this.el.classList.add('is-open'));
    const focusable = this.el.querySelector('input:not([type=hidden]), select, textarea');
    if (focusable && matchMedia('(pointer: fine)').matches) setTimeout(() => focusable.focus(), 250);
    return this;
  }

  close() {
    if (!this.el.isConnected) return;
    document.removeEventListener('keydown', this.#onKey);
    this.el.classList.remove('is-open');
    setTimeout(() => this.el.remove(), 260);
    this.onClose?.();
  }
}

/* ---------- Toast ---------- */

export function toast(message, type = 'info') {
  let host = document.getElementById('toast-host');
  if (!host) {
    host = h('<div id="toast-host" class="toast-host" aria-live="polite"></div>');
    document.body.appendChild(host);
  }
  const el = h(`<div class="toast toast--${type}">${esc(message)}</div>`);
  host.appendChild(el);
  requestAnimationFrame(() => el.classList.add('is-visible'));
  setTimeout(() => {
    el.classList.remove('is-visible');
    setTimeout(() => el.remove(), 300);
  }, 2600);
}

/* ---------- Bestätigungsdialog ---------- */

export function confirmDialog({ title, message, confirmLabel, cancelLabel, danger = false }) {
  return new Promise((resolve) => {
    let resolved = false;
    const content = h(`
      <div class="confirm">
        <p class="confirm__message">${esc(message)}</p>
        <div class="form-actions">
          <button type="button" class="btn btn--ghost" data-action="cancel">${esc(cancelLabel)}</button>
          <button type="button" class="btn ${danger ? 'btn--danger' : 'btn--primary'}" data-action="confirm">${esc(confirmLabel)}</button>
        </div>
      </div>`);
    const sheet = new Sheet({ title, content, className: 'sheet--compact', onClose: () => { if (!resolved) resolve(false); } });
    content.addEventListener('click', (e) => {
      const action = e.target.closest('[data-action]')?.dataset.action;
      if (!action) return;
      resolved = true;
      resolve(action === 'confirm');
      sheet.close();
    });
    sheet.open();
  });
}

/** Zeigt Validierungsfehler (ValidationError.keys) übersetzt an. */
export function showErrors(error, t) {
  if (error?.keys) toast(error.keys.map((k) => t(k)).join(' · '), 'error');
  else {
    console.error(error);
    toast(t('errors.generic'), 'error');
  }
}

/** Kleines Kategorie-Badge. */
export function categoryBadge(category, name) {
  const color = category?.color ?? '#64748b';
  return `<span class="cat-icon" style="--cat:${esc(color)}">${esc(category?.icon ?? '🏷️')}</span><span class="sr-only">${esc(name)}</span>`;
}

/** Leerer Zustand. */
export function emptyState(icon, text, actionLabel = '', action = '') {
  return `<div class="empty"><div class="empty__icon">${icon}</div><p>${esc(text)}</p>${actionLabel ? `<button class="btn btn--primary" data-action="${esc(action)}">${esc(actionLabel)}</button>` : ''}</div>`;
}

/* ---------- Datei teilen / herunterladen ---------- */

/**
 * Gibt eine Datei an den Benutzer: am Handy über das Teilen-Menü (z. B. „In Dateien sichern“),
 * sonst als Download. Liefert false, wenn der Benutzer abgebrochen hat.
 */
export async function shareOrDownloadFile(file) {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: file.name });
      return true;
    } catch (err) {
      if (err?.name === 'AbortError') return false;
      // z. B. NotAllowedError → auf Download ausweichen
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}
