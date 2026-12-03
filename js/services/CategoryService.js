import { Category } from '../models/Category.js';
import { TransactionType } from '../models/Transaction.js';
import { Stores } from '../storage/StorageManager.js';
import { ValidationError } from '../utils/helpers.js';

const DEFAULT_CATEGORIES = [
  // Einnahmen
  { id: 'cat_salary', nameKey: 'categories.salary', type: TransactionType.INCOME, icon: '💼', color: '#16a34a' },
  { id: 'cat_sidejob', nameKey: 'categories.sideJob', type: TransactionType.INCOME, icon: '🛠️', color: '#0d9488' },
  { id: 'cat_gifts_in', nameKey: 'categories.gifts', type: TransactionType.INCOME, icon: '🎁', color: '#d946ef' },
  { id: 'cat_other_in', nameKey: 'categories.otherIncome', type: TransactionType.INCOME, icon: '➕', color: '#64748b', isFallback: true },
  // Ausgaben
  { id: 'cat_groceries', nameKey: 'categories.groceries', type: TransactionType.EXPENSE, icon: '🛒', color: '#f59e0b' },
  { id: 'cat_housing', nameKey: 'categories.housing', type: TransactionType.EXPENSE, icon: '🏠', color: '#6366f1' },
  { id: 'cat_car', nameKey: 'categories.car', type: TransactionType.EXPENSE, icon: '🚗', color: '#ef4444' },
  { id: 'cat_leisure', nameKey: 'categories.leisure', type: TransactionType.EXPENSE, icon: '🎉', color: '#ec4899' },
  { id: 'cat_shopping', nameKey: 'categories.shopping', type: TransactionType.EXPENSE, icon: '🛍️', color: '#8b5cf6' },
  { id: 'cat_health', nameKey: 'categories.health', type: TransactionType.EXPENSE, icon: '💊', color: '#14b8a6' },
  { id: 'cat_insurance', nameKey: 'categories.insurance', type: TransactionType.EXPENSE, icon: '🛡️', color: '#0ea5e9' },
  { id: 'cat_subscriptions', nameKey: 'categories.subscriptions', type: TransactionType.EXPENSE, icon: '📺', color: '#f97316' },
  { id: 'cat_vacation', nameKey: 'categories.vacation', type: TransactionType.EXPENSE, icon: '✈️', color: '#06b6d4' },
  { id: 'cat_other_ex', nameKey: 'categories.otherExpense', type: TransactionType.EXPENSE, icon: '📦', color: '#64748b', isFallback: true },
];

export class CategoryService {
  constructor(storage, languageService) {
    this.storage = storage;
    this.language = languageService;
  }

  async ensureDefaults() {
    const existing = await this.storage.getAll(Stores.CATEGORIES);
    if (existing.length) return;
    await this.storage.batch(async () => {
      for (const c of DEFAULT_CATEGORIES) {
        await this.storage.put(Stores.CATEGORIES, new Category({ ...c, isDefault: true }));
      }
    });
  }

  async getAll({ type = null, includeArchived = false } = {}) {
    const all = (await this.storage.getAll(Stores.CATEGORIES)).map((c) => new Category(c));
    return all
      .filter((c) => (type ? c.type === type : true))
      .filter((c) => (includeArchived ? true : !c.archived))
      .sort((a, b) => Number(a.isFallback) - Number(b.isFallback) || a.createdAt - b.createdAt);
  }

  async getById(id) {
    const data = await this.storage.get(Stores.CATEGORIES, id);
    return data ? new Category(data) : null;
  }

  /** Map id → Category (inkl. archivierter), praktisch für Listen. */
  async getMap() {
    const all = await this.getAll({ includeArchived: true });
    return new Map(all.map((c) => [c.id, c]));
  }

  getDisplayName(category) {
    if (!category) return this.language.t('categories.unknown');
    return category.nameKey ? this.language.t(category.nameKey) : category.name;
  }

  async create(data) {
    const category = new Category({ ...data, isDefault: false, isFallback: false });
    const errors = category.validate();
    if (errors.length) throw new ValidationError(errors);
    await this.storage.put(Stores.CATEGORIES, category);
    return category;
  }

  async update(id, changes) {
    const current = await this.getById(id);
    if (!current) throw new ValidationError('validation.notFound');
    const next = new Category({ ...current.toJSON(), ...changes, id, type: current.type });
    // Wird eine vorgegebene Kategorie umbenannt, gilt ab dann der eigene Name.
    if (changes.name !== undefined && changes.name.trim()) next.nameKey = null;
    const errors = next.validate();
    if (errors.length) throw new ValidationError(errors);
    await this.storage.put(Stores.CATEGORIES, next);
    return next;
  }

  async archive(id, archived = true) {
    return this.update(id, { archived });
  }

  async isInUse(id) {
    const [txs, recurring] = await Promise.all([
      this.storage.getAll(Stores.TRANSACTIONS),
      this.storage.getAll(Stores.RECURRING),
    ]);
    return txs.some((t) => t.categoryId === id) || recurring.some((r) => r.categoryId === id);
  }

  async getFallback(type) {
    const all = await this.getAll({ type, includeArchived: true });
    return all.find((c) => c.isFallback) ?? null;
  }

  /**
   * Löscht eine Kategorie. Transaktionen verschwinden dabei NIE:
   * Sie werden auf replacementId bzw. die Ersatzkategorie ("Sonstiges") umgehängt.
   */
  async delete(id, replacementId = null) {
    const category = await this.getById(id);
    if (!category) return;
    if (category.isFallback) throw new ValidationError('validation.fallbackNotDeletable');

    const replacement = replacementId ? await this.getById(replacementId) : await this.getFallback(category.type);
    if (!replacement || replacement.id === id || replacement.type !== category.type) {
      throw new ValidationError('validation.replacementInvalid');
    }

    await this.storage.batch(async () => {
      const txs = await this.storage.getAll(Stores.TRANSACTIONS);
      for (const tx of txs.filter((t) => t.categoryId === id)) {
        await this.storage.put(Stores.TRANSACTIONS, { ...tx, categoryId: replacement.id });
      }
      const recurring = await this.storage.getAll(Stores.RECURRING);
      for (const r of recurring.filter((x) => x.categoryId === id)) {
        await this.storage.put(Stores.RECURRING, { ...r, categoryId: replacement.id });
      }
      await this.storage.delete(Stores.CATEGORIES, id);
    });
  }
}
