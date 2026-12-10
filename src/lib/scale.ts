import type { Ingredient } from './ingredients';
import { formatAmount, withUnit } from './shopping';
import { convertAmount, kitchenRound, type UnitSystem } from './units';

export const MIN_SERVINGS = 1;
export const MAX_SERVINGS = 99;

/** How much to multiply amounts by to go from `from` servings to `to` servings. */
export function scaleFactor(from: number | undefined, to: number | undefined): number {
  if (!from || !to || from <= 0 || to <= 0) return 1;
  return to / from;
}

/**
 * The ingredient line to show at a different serving size and/or unit system,
 * e.g. "1 1/2 cups flour" x2 -> "3 cups flour", or "355 ml flour" in metric.
 * Lines without an amount ("salt to taste", "2-3 eggs") and nothing to change keep the original text.
 */
export function scaleIngredientText(
  ing: Ingredient,
  factor: number,
  system: UnitSystem = 'original',
): string {
  if (ing.amount === undefined || (factor === 1 && system === 'original')) return ing.text;
  const converted = convertAmount(ing.amount * factor, ing.unit, system);
  // Under half a tablespoon reads better in teaspoons: ⅛ tbsp -> ½ tsp.
  if (converted.unit === 'tbsp' && converted.amount < 0.5) {
    converted.amount *= 3;
    converted.unit = 'tsp';
  }
  // Under 1 kg or 1 l reads better in g or ml: ¼ l -> 250 ml.
  if ((converted.unit === 'kg' || converted.unit === 'l') && converted.amount < 1) {
    converted.amount *= 1000;
    converted.unit = converted.unit === 'kg' ? 'g' : 'ml';
  }
  const unit = converted.unit;
  const amount = kitchenRound(converted.amount, unit);
  if (formatAmount(amount) === '0') return ing.text;
  // Only when it crosses one: "1 onion" x2 -> "2 onions", "2 eggs" ÷2 -> "1 egg".
  const name = !unit && amount > 1 !== ing.amount > 1 ? countName(ing.name, amount) : ing.name;
  return `${withUnit(amount, unit)} ${name}`;
}

const NO_PLURAL = /(?:s|sh|ch|x|z)$/;
const SAME_PLURAL =
  /(?:fish|sheep|deer|garlic|rice|salt|sugar|flour|oil|water|milk|butter|cheese|yogurt|cream|juice|stock|broth|honey|meat|beef|pork|chicken|lettuce|spinach|parsley|cilantro|coriander|dill|basil|thyme|rosemary|oregano|cumin|paprika|ginger)$/i;

/**
 * The name with its first word group in the plural for more than one ("2 onion, chopped" ->
 * "2 onions, chopped"), or singular for one or less ("1 eggs" -> "1 egg"). Words like garlic or
 * rice don't change.
 */
export function countName(name: string, amount: number): string {
  const m = name.match(/^([^,(]*?[A-Za-z])(\s*(?:[,(].*)?)$/);
  if (!m) return name;
  const [, head, rest] = m;
  const last = head.match(/[A-Za-z]+$/)![0];
  const lower = last.toLowerCase();
  if (SAME_PLURAL.test(lower)) return name;
  const stem = head.slice(0, head.length - last.length);
  let word = last;
  if (amount > 1) {
    if (lower.endsWith('s') && !/(?:ss|us)$/.test(lower)) return name;
    if (/[^aeiou]y$/.test(lower)) word = last.slice(0, -1) + 'ies';
    else if (/(?:tomato|potato)$/.test(lower) || NO_PLURAL.test(lower)) word = last + 'es';
    else if (lower.endsWith('leaf')) word = last.slice(0, -1) + 'ves';
    else word = last + 's';
  } else {
    if (lower.endsWith('ies')) word = last.slice(0, -3) + 'y';
    else if (/(?:tomato|potato)es$/.test(lower)) word = last.slice(0, -2);
    else if (lower.endsWith('leaves')) word = last.slice(0, -3) + 'f';
    else if (/[^s]s$/.test(lower) && !/(?:us|is)$/.test(lower)) word = last.slice(0, -1);
  }
  return stem + word + rest;
}
