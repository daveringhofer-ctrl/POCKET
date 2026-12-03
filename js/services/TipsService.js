import { startOfMonth, endOfMonth } from '../utils/helpers.js';

const TIPS = [
  { id: 'subscriptions', category: 'fixedCosts', icon: '📺' },
  { id: 'weeklyShopping', category: 'everyday', icon: '🛒' },
  { id: 'compareFixedCosts', category: 'fixedCosts', icon: '⚖️' },
  { id: 'impulseBuys', category: 'everyday', icon: '🧠' },
  { id: 'monthlyGoal', category: 'saving', icon: '🎯' },
  { id: 'reviewExpenses', category: 'saving', icon: '🔍' },
  { id: 'payYourselfFirst', category: 'saving', icon: '🏦' },
  { id: 'emergencyFund', category: 'saving', icon: '🛟' },
  { id: 'energy', category: 'fixedCosts', icon: '💡' },
  { id: 'cooking', category: 'everyday', icon: '🍳' },
];

const RESOURCES = [
  { id: 'ak', url: 'https://www.arbeiterkammer.at/', icon: '⚖️' },
  { id: 'oenb', url: 'https://www.oenb.at/', icon: '🏛️' },
  { id: 'schuldnerberatung', url: 'https://www.schuldnerberatung.at/', icon: '🤝' },
];

/**
 * Spartipps. Texte liegen in den Übersetzungsdateien unter tips.items.<id>.
 * Personalisierte Tipps werden aus den echten Ausgaben des aktuellen Monats berechnet.
 */
export class TipsService {
  constructor(statisticsService, budgetService, categoryService) {
    this.statistics = statisticsService;
    this.budget = budgetService;
    this.categories = categoryService;
  }

  getAllTips() {
    return TIPS.map((t) => ({ ...t, titleKey: `tips.items.${t.id}.title`, textKey: `tips.items.${t.id}.text` }));
  }

  getRandomTip() {
    const all = this.getAllTips();
    return all[Math.floor(Math.random() * all.length)];
  }

  getTipsByCategory(category) {
    return this.getAllTips().filter((t) => t.category === category);
  }

  getTipCategories() {
    return [...new Set(TIPS.map((t) => t.category))];
  }

  getExternalResources() {
    return RESOURCES.map((r) => ({ ...r, nameKey: `tips.resources.${r.id}.name`, textKey: `tips.resources.${r.id}.text` }));
  }

  /**
   * Gibt Tipps als { key, params } zurück – die View übersetzt und formatiert.
   * Beispiel: "Du hast diesen Monat 180 € für Freizeit ausgegeben. −20 % wären 36 € Ersparnis."
   */
  async getPersonalizedTips(now = new Date()) {
    const tips = [];
    const byCategory = await this.statistics.getExpensesByCategory(startOfMonth(now), endOfMonth(now));
    const variableCategories = byCategory.filter((c) => !['cat_housing', 'cat_insurance'].includes(c.categoryId));

    for (const entry of variableCategories.slice(0, 2)) {
      if (entry.amount < 2000) continue; // unter 20 € kein Tipp
      const category = await this.categories.getById(entry.categoryId);
      tips.push({
        key: 'tips.personal.reduceCategory',
        params: { amount: entry.amount, saving: Math.round(entry.amount * 0.2), category: this.categories.getDisplayName(category) },
        icon: category?.icon ?? '💡',
      });
    }

    const subs = byCategory.find((c) => c.categoryId === 'cat_subscriptions');
    if (subs && subs.count >= 3) {
      tips.push({ key: 'tips.personal.manySubscriptions', params: { count: subs.count, amount: subs.amount }, icon: '📺' });
    }

    const summary = await this.budget.getSummary(now);
    if (summary.status === 'EXCEEDED') tips.push({ key: 'tips.personal.budgetExceeded', params: { amount: -summary.remaining }, icon: '⚠️' });
    else if (summary.status === 'WARNING') tips.push({ key: 'tips.personal.budgetWarning', params: { amount: summary.remaining }, icon: '🟡' });
    if (summary.savingsRate === 0) tips.push({ key: 'tips.personal.noSavingsRate', params: {}, icon: '🎯' });

    return tips;
  }
}
