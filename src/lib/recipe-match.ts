import type { Ingredient } from './ingredients';
import { alwaysOnHand, isOptional, pantryHas } from './pantry';
import type { Recipe } from './recipe';
import { splitIngredients } from './shopping';

export type RecipeMatch = {
  recipe: Recipe;
  have: Ingredient[];
  missing: Ingredient[];
};

export function matchRecipe(recipe: Recipe, pantry: string[]): RecipeMatch {
  const have: Ingredient[] = [];
  const missing: Ingredient[] = [];
  for (const ing of splitIngredients(recipe.ingredients)) {
    // Water, and things you can leave out, don't stop you cooking it.
    if (alwaysOnHand(ing.name) || isOptional(ing)) continue;
    (pantryHas(pantry, ing.name) ? have : missing).push(ing);
  }
  return { recipe, have, missing };
}

export const MAX_MISSING_TO_SUGGEST = 2;

/**
 * Splits recipes into ones you can make now and ones missing only 1–2 things.
 * Recipes with no (non-staple) ingredients are skipped since there's nothing to match.
 */
export function recommend(
  recipes: Recipe[],
  pantry: string[],
): { ready: RecipeMatch[]; almost: RecipeMatch[] } {
  const matches = recipes
    .map((r) => matchRecipe(r, pantry))
    .filter((m) => m.have.length + m.missing.length > 0);
  const byBest = (a: RecipeMatch, b: RecipeMatch) =>
    a.missing.length - b.missing.length || b.have.length - a.have.length;
  return {
    ready: matches.filter((m) => m.missing.length === 0).sort(byBest),
    almost: matches
      .filter(
        (m) =>
          m.missing.length > 0 && m.missing.length <= MAX_MISSING_TO_SUGGEST && m.have.length > 0,
      )
      .sort(byBest),
  };
}
