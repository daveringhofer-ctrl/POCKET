import { TransactionType } from '../models/Transaction.js';
import { TransactionService } from './TransactionService.js';
import {
  startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth, addDays,
} from '../utils/helpers.js';

/**
 * Tages-, Wochen- und Monatsrückblicke.
 * Werden immer aus vorhandenen Transaktionen berechnet und nicht gespeichert.
 */
export class ReviewService {
  constructor(transactionService, balanceService, statisticsService, savingsService) {
    this.transactions = transactionService;
    this.balance = balanceService;
    this.statistics = statisticsService;
    this.savings = savingsService;
  }

  static #largestExpense(list) {
    return list.filter((t) => t.type === TransactionType.EXPENSE).sort((a, b) => b.amount - a.amount)[0] ?? null;
  }

  static #topCategory(list, by = 'amount') {
    const map = new Map();
    for (const t of list.filter((x) => x.type === TransactionType.EXPENSE)) {
      const entry = map.get(t.categoryId) ?? { categoryId: t.categoryId, amount: 0, count: 0 };
      entry.amount += t.amount;
      entry.count += 1;
      map.set(t.categoryId, entry);
    }
    return [...map.values()].sort((a, b) => b[by] - a[by] || b.amount - a.amount)[0] ?? null;
  }

  async getDailyReview(date = new Date()) {
    const from = startOfDay(date);
    const to = endOfDay(date);
    const list = await this.transactions.getAll({ from, to });
    const totals = TransactionService.sum(list);
    return {
      from,
      to,
      ...totals,
      count: list.length,
      largestExpense: ReviewService.#largestExpense(list),
      categoryIds: [...new Set(list.map((t) => t.categoryId))],
      transactions: list,
    };
  }

  async getWeeklyReview(date = new Date()) {
    const from = startOfWeek(date);
    const to = endOfWeek(date);
    const prevFrom = startOfWeek(addDays(from, -1));
    const prevTo = endOfWeek(addDays(from, -1));
    const [list, prevList] = await Promise.all([
      this.transactions.getAll({ from, to }),
      this.transactions.getAll({ from: prevFrom, to: prevTo }),
    ]);
    const totals = TransactionService.sum(list);
    const prev = TransactionService.sum(prevList);
    return {
      from,
      to,
      ...totals,
      count: list.length,
      topCategory: ReviewService.#topCategory(list),
      previous: prev,
      expenseChange: totals.expense - prev.expense,
      incomeChange: totals.income - prev.income,
    };
  }

  async getMonthlyReview(month = new Date().getMonth(), year = new Date().getFullYear()) {
    const from = new Date(year, month, 1);
    const to = endOfMonth(from);
    const prevFrom = new Date(year, month - 1, 1);
    const prevTo = endOfMonth(prevFrom);
    const [list, prevList, startBalance, endBalance] = await Promise.all([
      this.transactions.getAll({ from, to }),
      this.transactions.getAll({ from: prevFrom, to: prevTo }),
      this.balance.getBalanceAtDate(new Date(from.getTime() - 1)),
      this.balance.getBalanceAtDate(to),
    ]);
    const totals = TransactionService.sum(list);
    const prev = TransactionService.sum(prevList);

    // Sparziele: gespart in diesem Monat
    const contributions = (await this.savings.getContributions()).filter((c) => {
      const d = new Date(c.date);
      return d >= from && d <= to;
    });
    const savedThisMonth = contributions.reduce((s, c) => s + c.amount, 0);
    const goals = await this.savings.getAllOverviews();
    const goalProgress = goals.map((o) => ({
      goal: o.goal,
      progress: o.progress,
      savedThisMonth: contributions.filter((c) => c.savingsGoalId === o.goal.id).reduce((s, c) => s + c.amount, 0),
    }));

    // Sparquote: Überschuss bzw. Sparbeiträge im Verhältnis zu den Einnahmen
    const savingsRate = totals.income > 0 ? Math.max(0, Math.max(totals.net, savedThisMonth)) / totals.income : null;

    // Kontostandsentwicklung des Monats (für den Aktiengraphen)
    const history = await this.#monthHistory(from, to, startBalance);

    return {
      from,
      to,
      ...totals,
      count: list.length,
      startBalance,
      endBalance,
      savingsRate,
      savedThisMonth,
      largestExpense: ReviewService.#largestExpense(list),
      mostFrequentCategory: ReviewService.#topCategory(list, 'count'),
      topCategory: ReviewService.#topCategory(list),
      previous: prev,
      expenseChange: totals.expense - prev.expense,
      incomeChange: totals.income - prev.income,
      netChange: totals.net - prev.net,
      goalProgress,
      history,
    };
  }

  async #monthHistory(from, to, startBalance) {
    const end = to > new Date() ? new Date() : to;
    const list = await this.transactions.getAll({ from, to: end, order: 'asc' });
    const points = [{ date: from, value: startBalance, change: 0 }];
    let running = startBalance;
    let i = 0;
    for (let d = startOfDay(from); d <= end; d = addDays(d, 1)) {
      const dayEnd = endOfDay(d);
      while (i < list.length && new Date(list[i].date) <= dayEnd) running += list[i++].signedAmount;
      points.push({ date: dayEnd > end ? end : dayEnd, value: running, change: running - points[points.length - 1].value });
    }
    return { points, startValue: startBalance, endValue: running, change: running - startBalance };
  }
}
