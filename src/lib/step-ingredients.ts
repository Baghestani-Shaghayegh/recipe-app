import type { Ingredient } from './ingredients';
import { normalizeWords, pantryHas } from './pantry';

/** Up to 3 words in a row from the step, so "olive oil" and "chicken breast" can match. */
function phrases(step: string): string[] {
  const words = step
    .toLowerCase()
    .split(/[^a-zÀ-ɏ]+/)
    .flatMap((w) => (w ? normalizeWords(w) : []));
  const out: string[] = [];
  for (let n = 1; n <= 3; n++) {
    for (let i = 0; i + n <= words.length; i++) out.push(words.slice(i, i + n).join(' '));
  }
  return out;
}

/**
 * The ingredient lines a step mentions, in recipe order: "Whisk the eggs with the milk" ->
 * "3 eggs", "50 ml milk". "oil" finds "2 tbsp olive oil"; "chicken" finds "2 chicken breasts".
 */
export function stepIngredients(step: string, ingredients: Ingredient[]): Ingredient[] {
  const said = phrases(step);
  if (!said.length) return [];
  return ingredients.filter((ing) =>
    // "parsley and chives", "butter or oil": either one counts.
    ing.name
      .split(/\s+(?:and|or)\s+|\s*&\s*/)
      .some((part) => normalizeWords(part).length > 0 && pantryHas(said, part)),
  );
}
