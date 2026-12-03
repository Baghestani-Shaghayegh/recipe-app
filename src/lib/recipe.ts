import { fitsDiet, type DietId } from './diet';
import type { Ingredient } from './ingredients';
import type { Nutrients } from './nutrition';

export const CATEGORIES = ['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Baking'] as const;

export const DIFFICULTIES = ['Easy', 'Medium', 'Hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export type Category = (typeof CATEGORIES)[number];

// Categories from earlier versions of the app, and what they became.
const OLD_CATEGORIES: Record<string, Category> = { Dessert: 'Baking', Drinks: 'Snack' };

/** A saved or imported category in today's list ("Dessert" -> "Baking"); unknown ones are dropped. */
export function normalizeCategory(value: unknown): Category | undefined {
  if (typeof value !== 'string') return undefined;
  if ((CATEGORIES as readonly string[]).includes(value)) return value as Category;
  return OLD_CATEGORIES[value];
}

export type Recipe = {
  id: string;
  title: string;
  /** A sentence or two about the dish, shown under the name. */
  description?: string;
  photoUri?: string;
  category?: Category;
  tags: string[];
  servings?: number;
  /** How hard it is to make; estimated from the steps and time when not set. */
  difficulty?: Difficulty;
  prepMinutes?: number;
  cookMinutes?: number;
  ingredients: Ingredient[];
  steps: string[];
  notes?: string;
  sourceUrl?: string;
  /** Per-serving values typed in by the user; when missing, nutrition is estimated. */
  nutrition?: Nutrients;
  favorite?: boolean;
  /** Your own rating, 1 to 5 stars. */
  rating?: number;
  createdAt: number;
  updatedAt: number;
};

export const TIME_FILTERS = [
  { label: '≤ 15 min', maxMinutes: 15 },
  { label: '≤ 30 min', maxMinutes: 30 },
  { label: '≤ 1 hour', maxMinutes: 60 },
] as const;

export function totalMinutes(r: Pick<Recipe, 'prepMinutes' | 'cookMinutes'>): number | undefined {
  if (r.prepMinutes === undefined && r.cookMinutes === undefined) return undefined;
  return (r.prepMinutes ?? 0) + (r.cookMinutes ?? 0);
}

export const MAX_RATING = 5;

/** Tapping the star you already gave clears the rating; any other star sets it. */
export function nextRating(current: number | undefined, tapped: number): number | undefined {
  return current === tapped ? undefined : tapped;
}

export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** "Spicy, quick ,vegetarian" -> ["spicy", "quick", "vegetarian"] (lowercase, no duplicates). */
export function parseTags(text: string): string[] {
  const tags = text
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(tags)];
}

export type RecipeFilters = {
  query: string;
  category?: Category;
  maxMinutes?: number;
  tags: string[];
  favoritesOnly?: boolean;
  /** Every diet listed must fit. */
  diets?: DietId[];
};

/** Lowercase without accents, so "creme" finds "Crème". */
const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** A search word and its singular, so "tomatoes" finds "tomato" and "cherries" finds "cherry". */
function searchForms(word: string): string[] {
  if (word.length <= 3) return [word];
  if (word.endsWith('ies')) return [word, word.slice(0, -3) + 'y'];
  if (/(oes|ches|shes|xes)$/.test(word)) return [word, word.slice(0, -2)];
  if (word.endsWith('s') && !word.endsWith('ss')) return [word, word.slice(0, -1)];
  return [word];
}

/**
 * Search matches the title, ingredient names, and tags, ignoring accents and plurals.
 * Recipes with no time set are hidden when a time filter is on.
 * All selected tags must be present.
 */
export function filterRecipes(recipes: Recipe[], f: RecipeFilters): Recipe[] {
  const words = fold(f.query).split(/\s+/).filter(Boolean).map(searchForms);
  return recipes.filter((r) => {
    if (f.favoritesOnly && !r.favorite) return false;
    if (f.diets?.some((d) => !fitsDiet(r, d))) return false;
    if (f.category && r.category !== f.category) return false;
    if (f.maxMinutes !== undefined) {
      const t = totalMinutes(r);
      if (t === undefined || t > f.maxMinutes) return false;
    }
    if (f.tags.some((t) => !r.tags.includes(t))) return false;
    if (words.length) {
      const haystack = fold([r.title, ...r.ingredients.map((i) => i.name), ...r.tags].join(' '));
      if (!words.every((forms) => forms.some((w) => haystack.includes(w)))) return false;
    }
    return true;
  });
}

/** Every tag used by any recipe, most used first. */
export function allTags(recipes: Recipe[]): string[] {
  const counts = new Map<string, number>();
  for (const r of recipes) for (const t of r.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([t]) => t);
}

/** The recipe's skill level: the one set on it, or a guess from its steps, ingredients and time. */
export function difficultyOf(
  recipe: Pick<Recipe, 'difficulty' | 'steps' | 'ingredients' | 'prepMinutes' | 'cookMinutes'>,
): Difficulty {
  if (recipe.difficulty) return recipe.difficulty;
  const minutes = totalMinutes(recipe) ?? 0;
  const steps = recipe.steps.length;
  const items = recipe.ingredients.length;
  if (minutes > 90 || steps > 10 || items > 14) return 'Hard';
  if (minutes > 40 || steps > 6 || items > 9) return 'Medium';
  return 'Easy';
}
