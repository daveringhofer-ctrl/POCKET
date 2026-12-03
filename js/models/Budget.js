/**
 * Budgetplanung (ein Datensatz mit id "budget").
 * plannedIncome: geplante monatliche Einnahmen in Cent. 0 = tatsächliche Einnahmen des Monats verwenden.
 * savingsRate: gewünschte monatliche Sparrate in Cent.
 * warningThreshold: Anteil des Budgets (0–1), ab dem gewarnt wird.
 */
export class Budget {
  constructor({
    id = 'budget',
    plannedIncome = 0,
    savingsRate = 0,
    warningThreshold = 0.8,
  } = {}) {
    this.id = id;
    this.plannedIncome = Math.max(0, Math.round(Number(plannedIncome) || 0));
    this.savingsRate = Math.max(0, Math.round(Number(savingsRate) || 0));
    this.warningThreshold = Math.min(1, Math.max(0.1, Number(warningThreshold) || 0.8));
  }

  toJSON() {
    return { ...this };
  }
}
