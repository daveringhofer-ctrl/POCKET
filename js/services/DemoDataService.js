import { addDays, addMonths, startOfMonth, toLocalDateTimeString, toLocalDateString } from '../utils/helpers.js';

/**
 * Beispieldaten zum Ausprobieren (ersetzen die lokal gespeicherten Daten).
 * Erzeugt ~4 Monate an Buchungen, Fixkosten, Sparziele und Sparbeiträge.
 */
export class DemoDataService {
  constructor({ storage, transactionService, categoryService, budgetService, savingsService, settingsService }) {
    this.storage = storage;
    this.transactions = transactionService;
    this.categories = categoryService;
    this.budget = budgetService;
    this.savings = savingsService;
    this.settings = settingsService;
  }

  async reset() {
    const settings = await this.settings.getSettings();
    await this.storage.clearAll();
    // Sprache/Theme/Währung beibehalten, Profil & Anfangsbestand zurücksetzen
    await this.settings.updateSettings({ theme: settings.theme, language: settings.language, currency: settings.currency });
    await this.categories.ensureDefaults();
  }

  async load(now = new Date()) {
    await this.reset();
    let seed = 42;
    const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    const at = (date, h = 12, m = 0) => { const d = new Date(date); d.setHours(h, m, 0, 0); return toLocalDateTimeString(d); };

    await this.storage.batch(async () => {
      await this.settings.updateSettings({ name: 'Alex', initialBalance: 1_250_00 });
      await this.budget.updateBudget({ plannedIncome: 0, savingsRate: 400_00, warningThreshold: 0.8 });

      const rent = await this.budget.saveRecurringExpense({ title: 'Miete', amount: 720_00, categoryId: 'cat_housing', dayOfMonth: 1 });
      const insurance = await this.budget.saveRecurringExpense({ title: 'Haushaltsversicherung', amount: 24_00, categoryId: 'cat_insurance', dayOfMonth: 5 });
      const phone = await this.budget.saveRecurringExpense({ title: 'Handyvertrag', amount: 19_90, categoryId: 'cat_subscriptions', dayOfMonth: 10 });
      const streaming = await this.budget.saveRecurringExpense({ title: 'Streaming', amount: 13_99, categoryId: 'cat_subscriptions', dayOfMonth: 15 });

      const start = startOfMonth(addMonths(now, -3));
      for (let month = start; month <= now; month = addMonths(month, 1)) {
        const add = async (dayOffset, data, h, m) => {
          const date = at(addDays(month, dayOffset), h, m);
          if (new Date(date) > now) return; // keine Buchungen in der Zukunft
          await this.transactions.create({ ...data, date });
        };
        await add(0, { title: 'Gehalt', amount: 2_500_00, type: 'INCOME', categoryId: 'cat_salary' }, 8, 0);
        await add(0, { title: 'Miete', amount: rent.amount, type: 'EXPENSE', categoryId: 'cat_housing', recurringExpenseId: rent.id }, 9, 0);
        await add(4, { title: 'Haushaltsversicherung', amount: insurance.amount, type: 'EXPENSE', categoryId: 'cat_insurance', recurringExpenseId: insurance.id }, 9, 30);
        await add(9, { title: 'Handyvertrag', amount: phone.amount, type: 'EXPENSE', categoryId: 'cat_subscriptions', recurringExpenseId: phone.id }, 10, 0);
        await add(14, { title: 'Streaming', amount: streaming.amount, type: 'EXPENSE', categoryId: 'cat_subscriptions', recurringExpenseId: streaming.id }, 10, 0);
        if (rand() > 0.4) await add(19, { title: 'Nachhilfe', amount: Math.round(80_00 + rand() * 120_00), type: 'INCOME', categoryId: 'cat_sidejob' }, 17, 0);

        for (let day = 0; day < 31; day++) {
          if (rand() < 0.42) await add(day, { title: ['Billa', 'Spar', 'Hofer', 'Lidl'][Math.floor(rand() * 4)], amount: Math.round(12_00 + rand() * 55_00), type: 'EXPENSE', categoryId: 'cat_groceries' }, 18, Math.floor(rand() * 59));
          if (rand() < 0.1) await add(day, { title: 'Tanken', amount: Math.round(55_00 + rand() * 25_00), type: 'EXPENSE', categoryId: 'cat_car' }, 7, 45);
          if (rand() < 0.12) await add(day, { title: ['Kino', 'Restaurant', 'Bar', 'Konzert'][Math.floor(rand() * 4)], amount: Math.round(15_00 + rand() * 45_00), type: 'EXPENSE', categoryId: 'cat_leisure' }, 20, 15);
          if (rand() < 0.06) await add(day, { title: ['Kleidung', 'Schuhe', 'Elektronik'][Math.floor(rand() * 3)], amount: Math.round(25_00 + rand() * 90_00), type: 'EXPENSE', categoryId: 'cat_shopping' }, 15, 30);
          if (rand() < 0.03) await add(day, { title: 'Apotheke', amount: Math.round(8_00 + rand() * 30_00), type: 'EXPENSE', categoryId: 'cat_health' }, 11, 10);
        }
      }
      await this.transactions.create({ title: 'Geburtstagsgeld', amount: 50_00, type: 'INCOME', categoryId: 'cat_gifts_in', date: at(addDays(now, -12), 14) });

      const car = await this.savings.createGoal({ name: 'Neues Auto', targetAmount: 8_000_00, targetDate: toLocalDateString(addMonths(now, 14)), color: '#22c55e', description: 'Gebrauchtwagen mit wenig Kilometern' });
      const trip = await this.savings.createGoal({ name: 'Urlaub Kroatien', targetAmount: 1_200_00, targetDate: toLocalDateString(addMonths(now, 5)), color: '#0ea5e9' });
      const pc = await this.savings.createGoal({ name: 'Gaming-PC', targetAmount: 1_500_00, color: '#a855f7' });

      for (let k = 3; k >= 0; k--) {
        const d = addDays(startOfMonth(addMonths(now, -k)), 2);
        if (d > now) continue;
        await this.savings.addContribution({ savingsGoalId: car.id, amount: 450_00, date: at(d, 12), description: 'Monatliche Sparrate' });
        await this.savings.addContribution({ savingsGoalId: trip.id, amount: 150_00, date: at(d, 12, 5) });
      }
      await this.savings.addContribution({ savingsGoalId: pc.id, amount: 1_150_00, date: at(addDays(now, -20), 19), description: 'Bonus' });
    });
  }
}
