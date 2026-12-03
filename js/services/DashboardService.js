import { startOfMonth, endOfMonth } from '../utils/helpers.js';

/** Stellt alle Daten für den Home-Bildschirm zusammen. */
export class DashboardService {
  constructor({ balanceService, transactionService, budgetService, savingsService, profileService, categoryService, statisticsService }) {
    this.balance = balanceService;
    this.transactions = transactionService;
    this.budget = budgetService;
    this.savings = savingsService;
    this.profile = profileService;
    this.categories = categoryService;
    this.statistics = statisticsService;
  }

  async getDashboardData(now = new Date()) {
    const [balance, monthTotals, budget, goals, recent, profile, categoryMap, trend] = await Promise.all([
      this.balance.getBalance(),
      this.balance.getTotals(startOfMonth(now), endOfMonth(now)),
      this.budget.getSummary(now),
      this.savings.getAllOverviews(),
      this.transactions.getAll({ limit: 5 }),
      this.profile.getProfile(),
      this.categories.getMap(),
      this.statistics.getBalanceHistory('1M', now),
    ]);
    return {
      balance,
      monthTotals,
      budget,
      goals: goals.filter((g) => g.goal.status !== 'REACHED').slice(0, 3),
      reachedGoals: goals.filter((g) => g.goal.status === 'REACHED').length,
      recent,
      profile,
      categoryMap,
      trend,
    };
  }
}
