import { servingNutrition, ZERO, type Nutrients } from './nutrition';
import { plannedMeals, type MealPlan } from './plan';
import type { Recipe } from './recipe';

/** Daily targets. Any can be left out. */
export type Goals = {
  kcal?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  /** Show a Snack meal on each day of the plan. */
  snacks?: boolean;
};
type Amounts = Required<Omit<Goals, 'snacks'>>;

/**
 * Used for any goal that isn't set: the US FDA Daily Values on nutrition labels (adults and
 * children 4+, based on 2,000 calories a day): fat 78 g, carbs 275 g, protein 50 g. They're reference
 * amounts, not personal advice; needs depend on age, size and activity (protein's RDA is
 * 0.8 g per kg of body weight), which is why each can be changed.
 */
export const TYPICAL_GOALS: Amounts = { kcal: 2000, protein: 50, carbs: 275, fat: 78 };

/** The goals with typical amounts filled in where none is set. */
export function dailyGoals(goals: Goals): Amounts {
  return {
    kcal: goals.kcal || TYPICAL_GOALS.kcal,
    protein: goals.protein || TYPICAL_GOALS.protein,
    carbs: goals.carbs || TYPICAL_GOALS.carbs,
    fat: goals.fat || TYPICAL_GOALS.fat,
  };
}

export type DayNutrition = {
  /** Adds up one serving of each planned recipe. */
  total: Nutrients;
  /** Planned recipes with no nutrition data (no ingredient amounts and nothing typed in). */
  unknown: number;
};

/** One serving of every recipe planned on the given days. Days without plans add nothing. */
export function planNutrition(
  plan: MealPlan,
  days: string[],
  recipes: Map<string, Recipe>,
): DayNutrition {
  const total = { ...ZERO };
  let unknown = 0;
  for (const { recipeId } of plannedMeals(plan, days)) {
    const recipe = recipes.get(recipeId);
    if (!recipe) continue;
    const n = servingNutrition(recipe);
    if (!n) {
      unknown++;
      continue;
    }
    total.kcal += n.values.kcal;
    total.protein += n.values.protein;
    total.carbs += n.values.carbs;
    total.fat += n.values.fat;
  }
  return { total, unknown };
}

/** "1,500" or "1500 kcal" -> 1500. Empty text clears the goal; junk and zero are undefined too. */
export function parseGoal(text: string): number | undefined {
  const n = Number(text.replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : undefined;
}

/** How far along a goal a total is, 0 to more than 1. Undefined without a goal. */
export function goalProgress(total: number, goal: number | undefined): number | undefined {
  return goal ? total / goal : undefined;
}
