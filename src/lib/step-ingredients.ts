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

// Steps often say the group, not the names: "most of the herbs", "the spices", "the veg".
const GROUPS: [RegExp, RegExp][] = [
  [
    /\bherbs?\b/i,
    /\b(?:parsley|chives?|basil|cilantro|coriander leaves|mint|dill|thyme|rosemary|oregano|sage|tarragon|bay leaf|bay leaves|herbs?)\b/i,
  ],
  [
    /\bspices?\b/i,
    /\b(?:cumin|paprika|turmeric|coriander|cinnamon|chili powder|chilli powder|cayenne|garam masala|curry powder|nutmeg|cardamom|cloves|allspice|chili flakes|chilli flakes|spices?)\b/i,
  ],
  [
    /\b(?:veg|veggies|vegetables?)\b/i,
    /\b(?:carrots?|onions?|celery|peppers?|zucchinis?|courgettes?|broccoli|peas|spinach|potato(?:es)?|tomato(?:es)?|mushrooms?|cabbage|cauliflower|green beans|eggplants?|aubergines?|leeks?|vegetables?)\b/i,
  ],
];

const CANNED = /\b(?:cans?|tins?|jars?|canned|tinned)\b/i;

/**
 * The ingredient lines a step mentions, in recipe order: "Whisk the eggs with the milk" ->
 * "3 eggs", "50 ml milk". "oil" finds "2 tbsp olive oil"; "chicken" finds "2 chicken breasts".
 */
export function stepIngredients(step: string, ingredients: Ingredient[]): Ingredient[] {
  const said = phrases(step);
  if (!said.length) return [];
  const groups = GROUPS.filter(([word]) => word.test(step)).map(([, members]) => members);
  return ingredients.filter(
    (ing) =>
      // Canned and jarred things aren't "the vegetables" you chop and fry.
      (!CANNED.test(ing.text) && groups.some((members) => members.test(ing.name))) ||
      // "parsley and chives", "butter or oil": either one counts.
      ing.name
        .split(/\s+(?:and|or)\s+|\s*&\s*/)
        .some((part) => normalizeWords(part).length > 0 && pantryHas(said, part)),
  );
}
