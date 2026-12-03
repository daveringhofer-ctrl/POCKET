import { SavingsGoal, SavingsGoalStatus } from '../models/SavingsGoal.js';
import { SavingsContribution } from '../models/SavingsContribution.js';
import { Stores } from '../storage/StorageManager.js';
import { ValidationError, parseLocalDate } from '../utils/helpers.js';

/**
 * Sparziele und Sparbeiträge.
 * Der Sparstand eines Ziels ist IMMER die Summe seiner Beiträge.
 */
export class SavingsService {
  constructor(storage, imageService) {
    this.storage = storage;
    this.images = imageService;
  }

  /* ---------- Sparziele ---------- */

  async getGoals({ status = null } = {}) {
    const goals = (await this.storage.getAll(Stores.SAVINGS_GOALS)).map((g) => new SavingsGoal(g));
    const order = { ACTIVE: 0, PAUSED: 1, REACHED: 2 };
    return goals
      .filter((g) => (status ? g.status === status : true))
      .sort((a, b) => order[a.status] - order[b.status] || a.createdAt - b.createdAt);
  }

  async getGoal(id) {
    const data = await this.storage.get(Stores.SAVINGS_GOALS, id);
    return data ? new SavingsGoal(data) : null;
  }

  async createGoal(data, imageFile = null) {
    const goal = new SavingsGoal(data);
    const errors = goal.validate();
    if (errors.length) throw new ValidationError(errors);
    if (imageFile) goal.imageId = await this.images.saveImage(imageFile, 'goal');
    await this.storage.put(Stores.SAVINGS_GOALS, goal);
    return goal;
  }

  async updateGoal(id, changes, imageFile = null) {
    const current = await this.getGoal(id);
    if (!current) throw new ValidationError('validation.notFound');
    const goal = new SavingsGoal({ ...current.toJSON(), ...changes, id, createdAt: current.createdAt });
    const errors = goal.validate();
    if (errors.length) throw new ValidationError(errors);
    if (imageFile) goal.imageId = await this.images.replaceImage(current.imageId, imageFile, 'goal');
    if (changes.imageId === null && current.imageId) await this.images.deleteImage(current.imageId);
    await this.storage.put(Stores.SAVINGS_GOALS, goal);
    // Zielbetrag geändert → Status ggf. neu bewerten
    await this.#evaluateStatus(goal.id);
    return this.getGoal(id);
  }

  async deleteGoal(id) {
    const goal = await this.getGoal(id);
    if (!goal) return;
    await this.storage.batch(async () => {
      const contributions = await this.getContributions(id);
      for (const c of contributions) await this.storage.delete(Stores.CONTRIBUTIONS, c.id);
      if (goal.imageId) await this.images.deleteImage(goal.imageId);
      await this.storage.delete(Stores.SAVINGS_GOALS, id);
    });
  }

  async pauseGoal(id) {
    return this.#setStatus(id, SavingsGoalStatus.PAUSED);
  }

  async resumeGoal(id) {
    await this.#setStatus(id, SavingsGoalStatus.ACTIVE);
    return this.#evaluateStatus(id);
  }

  async markReached(id) {
    return this.#setStatus(id, SavingsGoalStatus.REACHED);
  }

  async #setStatus(id, status) {
    const goal = await this.getGoal(id);
    if (!goal) throw new ValidationError('validation.notFound');
    goal.status = status;
    await this.storage.put(Stores.SAVINGS_GOALS, goal);
    return goal;
  }

  /** Markiert ein aktives Ziel automatisch als erreicht. Gibt true zurück, wenn es gerade erreicht wurde. */
  async #evaluateStatus(id) {
    const goal = await this.getGoal(id);
    if (!goal) return false;
    const saved = await this.getSavedAmount(id);
    if (goal.status === SavingsGoalStatus.ACTIVE && saved >= goal.targetAmount) {
      await this.#setStatus(id, SavingsGoalStatus.REACHED);
      return true;
    }
    if (goal.status === SavingsGoalStatus.REACHED && saved < goal.targetAmount) {
      await this.#setStatus(id, SavingsGoalStatus.ACTIVE);
    }
    return false;
  }

  /* ---------- Sparbeiträge ---------- */

  async getContributions(goalId = null) {
    const list = (await this.storage.getAll(Stores.CONTRIBUTIONS)).map((c) => new SavingsContribution(c));
    return list
      .filter((c) => (goalId ? c.savingsGoalId === goalId : true))
      .sort((a, b) => parseLocalDate(b.date) - parseLocalDate(a.date) || b.createdAt - a.createdAt);
  }

  /** @returns {{contribution, justReached: boolean}} */
  async addContribution(data) {
    const contribution = new SavingsContribution(data);
    const errors = contribution.validate();
    if (errors.length) throw new ValidationError(errors);
    const saved = await this.getSavedAmount(contribution.savingsGoalId);
    if (saved + contribution.amount < 0) throw new ValidationError('validation.withdrawTooHigh');
    await this.storage.put(Stores.CONTRIBUTIONS, contribution);
    const justReached = await this.#evaluateStatus(contribution.savingsGoalId);
    return { contribution, justReached };
  }

  async deleteContribution(id) {
    const data = await this.storage.get(Stores.CONTRIBUTIONS, id);
    if (!data) return;
    await this.storage.delete(Stores.CONTRIBUTIONS, id);
    await this.#evaluateStatus(data.savingsGoalId);
  }

  /* ---------- Berechnungen ---------- */

  async getSavedAmount(goalId, untilDate = null) {
    const list = await this.getContributions(goalId);
    return list
      .filter((c) => (untilDate ? parseLocalDate(c.date) <= untilDate : true))
      .reduce((sum, c) => sum + c.amount, 0);
  }

  /** Fortschritt 0…1 */
  async getProgress(goalId) {
    const goal = await this.getGoal(goalId);
    if (!goal || goal.targetAmount <= 0) return 0;
    return Math.min(1, Math.max(0, (await this.getSavedAmount(goalId)) / goal.targetAmount));
  }

  /** Benötigte monatliche Sparrate bis zum Zieldatum (Cent) oder null. */
  static calculateMonthlyRateNeeded(goal, saved, now = new Date()) {
    if (!goal.targetDate) return null;
    const remaining = Math.max(0, goal.targetAmount - saved);
    if (remaining === 0) return 0;
    const target = parseLocalDate(goal.targetDate);
    const months = (target.getFullYear() - now.getFullYear()) * 12 + (target.getMonth() - now.getMonth()) + (target.getDate() >= now.getDate() ? 0 : -1);
    return Math.ceil(remaining / Math.max(1, months + 1));
  }

  /** Ziel inklusive berechneter Werte für die Anzeige. */
  async getGoalOverview(goalId) {
    const goal = await this.getGoal(goalId);
    if (!goal) return null;
    const saved = await this.getSavedAmount(goalId);
    return {
      goal,
      saved,
      remaining: Math.max(0, goal.targetAmount - saved),
      progress: goal.targetAmount > 0 ? Math.min(1, saved / goal.targetAmount) : 0,
      monthlyRateNeeded: SavingsService.calculateMonthlyRateNeeded(goal, saved),
      imageUrl: await this.images.getImageUrl(goal.imageId),
    };
  }

  async getAllOverviews() {
    const goals = await this.getGoals();
    return Promise.all(goals.map((g) => this.getGoalOverview(g.id)));
  }

  async getTotalSaved(untilDate = null) {
    const list = await this.getContributions();
    return list
      .filter((c) => (untilDate ? parseLocalDate(c.date) <= untilDate : true))
      .reduce((sum, c) => sum + c.amount, 0);
  }
}
