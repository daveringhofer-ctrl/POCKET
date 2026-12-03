import { Budget } from '../models/Budget.js';
import { RecurringExpense } from '../models/RecurringExpense.js';
import { TransactionType } from '../models/Transaction.js';
import { Stores } from '../storage/StorageManager.js';
import { ValidationError, startOfMonth, endOfMonth, startOfDay, daysInMonth } from '../utils/helpers.js';

export const BudgetStatus = Object.freeze({ OK: 'OK', WARNING: 'WARNING', EXCEEDED: 'EXCEEDED' });

/**
 * Budget = Einnahmen − Fixkosten − Sparrate
 *
 * Damit nichts doppelt abgezogen wird, wird sauber unterschieden zwischen:
 *  - Fixkosten (geplant, aus RecurringExpense)          → stecken bereits in "Fixkosten"
 *  - gebuchten Ausgaben, die einer Fixkostenposition     → werden NICHT noch einmal vom
 *    zugeordnet sind (transaction.recurringExpenseId)       verfügbaren Budget abgezogen
 *  - allen übrigen gebuchten Ausgaben (variabel)         → verringern das Restbudget
 */
export class BudgetService {
  constructor(storage, transactionService) {
    this.storage = storage;
    this.transactions = transactionService;
  }

  /* ---------- Budget-Einstellungen ---------- */

  async getBudget() {
    return new Budget((await this.storage.get(Stores.BUDGET, 'budget')) ?? {});
  }

  async updateBudget(changes) {
    const budget = new Budget({ ...(await this.getBudget()).toJSON(), ...changes, id: 'budget' });
    await this.storage.put(Stores.BUDGET, budget);
    return budget;
  }

  /* ---------- Fixkosten ---------- */

  async getRecurringExpenses({ activeOnly = false } = {}) {
    const list = (await this.storage.getAll(Stores.RECURRING)).map((r) => new RecurringExpense(r));
    return list.filter((r) => (activeOnly ? r.active : true)).sort((a, b) => a.dayOfMonth - b.dayOfMonth || a.createdAt - b.createdAt);
  }

  async saveRecurringExpense(data) {
    const existing = data.id ? await this.storage.get(Stores.RECURRING, data.id) : null;
    const item = new RecurringExpense({ ...(existing ?? {}), ...data });
    const errors = item.validate();
    if (errors.length) throw new ValidationError(errors);
    await this.storage.put(Stores.RECURRING, item);
    return item;
  }

  async deleteRecurringExpense(id) {
    await this.storage.batch(async () => {
      // Verknüpfte Buchungen bleiben erhalten, zählen danach aber als variable Ausgaben.
      const txs = await this.storage.getAll(Stores.TRANSACTIONS);
      for (const t of txs.filter((x) => x.recurringExpenseId === id)) {
        await this.storage.put(Stores.TRANSACTIONS, { ...t, recurringExpenseId: null });
      }
      await this.storage.delete(Stores.RECURRING, id);
    });
  }

  async getMonthlyFixedCosts() {
    return (await this.getRecurringExpenses({ activeOnly: true })).reduce((s, r) => s + r.monthlyAmount, 0);
  }

  /* ---------- Berechnungen ---------- */

  async #monthData(date = new Date()) {
    const from = startOfMonth(date);
    const to = endOfMonth(date);
    const [budget, fixedCosts, list] = await Promise.all([
      this.getBudget(),
      this.getMonthlyFixedCosts(),
      this.transactions.getAll({ from, to }),
    ]);
    const actualIncome = list.filter((t) => t.type === TransactionType.INCOME).reduce((s, t) => s + t.amount, 0);
    const expenses = list.filter((t) => t.type === TransactionType.EXPENSE);
    const fixedBooked = expenses.filter((t) => t.recurringExpenseId).reduce((s, t) => s + t.amount, 0);
    const variableSpent = expenses.filter((t) => !t.recurringExpenseId).reduce((s, t) => s + t.amount, 0);
    const income = budget.plannedIncome > 0 ? budget.plannedIncome : actualIncome;
    return { budget, fixedCosts, income, actualIncome, fixedBooked, variableSpent };
  }

  /** Frei verfügbares Monatsbudget (vor variablen Ausgaben). */
  async calculateAvailableBudget(date = new Date()) {
    const { budget, fixedCosts, income } = await this.#monthData(date);
    return income - fixedCosts - budget.savingsRate;
  }

  /** Restbudget = verfügbares Budget − bereits gebuchte variable Ausgaben. */
  async getRemainingBudget(date = new Date()) {
    const { budget, fixedCosts, income, variableSpent } = await this.#monthData(date);
    return income - fixedCosts - budget.savingsRate - variableSpent;
  }

  static #daysLeft(date) {
    const d = startOfDay(date);
    return daysInMonth(d) - d.getDate() + 1; // inklusive heute
  }

  async calculateDailyBudget(date = new Date()) {
    const remaining = await this.getRemainingBudget(date);
    return remaining > 0 ? Math.floor(remaining / BudgetService.#daysLeft(date)) : 0;
  }

  async calculateWeeklyBudget(date = new Date()) {
    const daily = await this.calculateDailyBudget(date);
    return daily * Math.min(7, BudgetService.#daysLeft(date));
  }

  async getBudgetStatus(date = new Date()) {
    const { budget, fixedCosts, income, variableSpent } = await this.#monthData(date);
    const available = income - fixedCosts - budget.savingsRate;
    if (available <= 0) {
      return { status: variableSpent > 0 || available < 0 ? BudgetStatus.EXCEEDED : BudgetStatus.OK, ratio: available < 0 ? 1 : 0 };
    }
    const ratio = variableSpent / available;
    const status = ratio > 1 ? BudgetStatus.EXCEEDED : ratio >= budget.warningThreshold ? BudgetStatus.WARNING : BudgetStatus.OK;
    return { status, ratio };
  }

  /** Alle Kennzahlen auf einmal – für Dashboard und Budget-Rechner. */
  async getSummary(date = new Date()) {
    const data = await this.#monthData(date);
    const available = data.income - data.fixedCosts - data.budget.savingsRate;
    const remaining = available - data.variableSpent;
    const daysLeft = BudgetService.#daysLeft(date);
    const daily = remaining > 0 ? Math.floor(remaining / daysLeft) : 0;
    const { status, ratio } = await this.getBudgetStatus(date);
    return {
      ...data,
      savingsRate: data.budget.savingsRate,
      available,
      remaining,
      daily,
      weekly: daily * Math.min(7, daysLeft),
      daysLeft,
      status,
      ratio,
      usesPlannedIncome: data.budget.plannedIncome > 0,
    };
  }

  /** Reiner Rechner ohne gespeicherte Daten (Was-wäre-wenn). */
  static simulate({ income = 0, fixedCosts = 0, savingsRate = 0, alreadySpent = 0, daysLeft = 30 }) {
    const available = income - fixedCosts - savingsRate;
    const remaining = available - alreadySpent;
    const daily = remaining > 0 ? Math.floor(remaining / Math.max(1, daysLeft)) : 0;
    return { available, remaining, daily, weekly: daily * Math.min(7, daysLeft) };
  }
}
