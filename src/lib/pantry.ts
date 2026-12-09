// Words that describe how an ingredient is prepared, not what it is.
export const DESCRIPTORS = new Set([
  'fresh',
  'freshly',
  'chopped',
  'finely',
  'roughly',
  'diced',
  'minced',
  'sliced',
  'thinly',
  'grated',
  'shredded',
  'crushed',
  'ground',
  'dried',
  'large',
  'small',
  'medium',
  'ripe',
  'whole',
  'peeled',
  'softened',
  'melted',
  'cooked',
  'raw',
  'boneless',
  'skinless',
  'organic',
  'optional',
  'about',
  'a',
  'an',
  'some',
  'few',
  'handful',
  'of',
]);

// Things almost everyone has, so they never count as "missing".
const STAPLE_CORE = new Set(['salt', 'pepper', 'water', 'oil', 'ice']);
const STAPLE_EXTRA = new Set([
  'black',
  'sea',
  'kosher',
  'olive',
  'vegetable',
  'cooking',
  'neutral',
  'spray',
  'and',
  'or',
  'to',
  'taste',
  'for',
  'frying',
  'serving',
  'cold',
  'warm',
  'hot',
  'boiling',
]);

const SAME_PLURAL = new Set(['molasses', 'swiss', 'chips', 'grits', 'oats']);

function singular(word: string): string {
  if (SAME_PLURAL.has(word)) return word;
  if (word.endsWith('sses')) return word.slice(0, -2);
  if (word.length <= 3 || /(ss|us|is)$/.test(word)) return word;
  if (word.endsWith('ies')) return word.slice(0, -3) + 'y';
  if (word.endsWith('oes')) return word.slice(0, -2);
  if (/(ches|shes|xes)$/.test(word)) return word.slice(0, -2);
  if (word.endsWith('s')) return word.slice(0, -1);
  return word;
}

/** "2 Ripe Tomatoes, chopped (about 300 g)" name part -> ["tomato"]. */
export function normalizeWords(name: string, { keepPlurals = false } = {}): string[] {
  const main = name
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .split(',')[0];
  return main
    .replace(/[^a-zÀ-ɏ\s-]/g, ' ')
    .split(/[\s-]+/)
    .filter((w) => w && !DESCRIPTORS.has(w))
    .map((w) => (keepPlurals ? w : singular(w)));
}

const OPTIONAL =
  /\b(?:optional|to garnish|for garnish|garnish|to serve|for serving|if you like|if desired)\b/i;

/**
 * Nice to have, but you can cook without it: "(optional)", "to garnish", "for serving". It still
 * goes on the shopping list; it just doesn't count against cooking the recipe.
 */
export function isOptional(ing: { text: string; optional?: boolean }): boolean {
  return !!ing.optional || OPTIONAL.test(ing.text);
}

// Never needs buying or keeping in the pantry.
const ON_HAND = new Set(['water', 'ice']);
const ON_HAND_EXTRA = new Set([
  'tap',
  'cold',
  'hot',
  'warm',
  'boiling',
  'lukewarm',
  'cube',
  'cubes',
]);

/**
 * Water and ice: counted as had without being in the pantry. Salt, pepper and oil aren't: you
 * can run out of them, so they show as missing until they're in the pantry.
 */
export function alwaysOnHand(name: string): boolean {
  const words = normalizeWords(name, { keepPlurals: true });
  return (
    words.some((w) => ON_HAND.has(w)) && words.every((w) => ON_HAND.has(w) || ON_HAND_EXTRA.has(w))
  );
}

/** Basics like salt, pepper, oil and water (no calories worth counting, a choice of one). */
export function isStaple(name: string): boolean {
  // Plurals are kept so "peppers" (bell peppers) isn't mistaken for "pepper".
  const words = normalizeWords(name, { keepPlurals: true });
  return (
    words.some((w) => STAPLE_CORE.has(w)) &&
    words.every((w) => STAPLE_CORE.has(w) || STAPLE_EXTRA.has(w))
  );
}

/** True if all of `needle` appears in `hay` as whole words in the same order. */
export function containsPhrase(hay: string[], needle: string[]): boolean {
  if (!needle.length || needle.length > hay.length) return false;
  for (let i = 0; i + needle.length <= hay.length; i++) {
    if (needle.every((w, j) => hay[i + j] === w)) return true;
  }
  return false;
}

// Words for a part of a food: "chicken breast" is still chicken, "egg yolk" is still egg.
const FOOD_PARTS = new Set([
  'breast',
  'thigh',
  'leg',
  'drumstick',
  'wing',
  'fillet',
  'yolk',
  'white',
  'juice',
  'zest',
  'leaf',
  'leave',
  'clove',
  'stalk',
  'sprig',
  'floret',
]);

// A word in front that makes it a different food: "bell pepper" is a vegetable, "pepper" the
// spice; "peanut butter" isn't butter; "coconut milk" isn't milk.
const OTHER_FOOD: Record<string, Set<string>> = {
  pepper: new Set([
    'bell',
    'red',
    'green',
    'yellow',
    'orange',
    'sweet',
    'chili',
    'chilli',
    'jalapeno',
    'jalapeño',
    'cayenne',
    'poblano',
    'padron',
    'banana',
    'romano',
  ]),
  cream: new Set(['sour', 'ice', 'coconut']),
  milk: new Set(['coconut', 'almond', 'oat', 'soy', 'rice', 'condensed', 'evaporated']),
  butter: new Set(['peanut', 'almond', 'cashew', 'apple', 'nut', 'cocoa']),
  water: new Set(['coconut', 'rose', 'sparkling', 'soda']),
};

/**
 * True if `short` names the same food as `long`: it's the last words ("red lentils" is lentils),
 * or only a part word follows ("chicken breast" is chicken). "chicken stock" isn't chicken and
 * "egg noodles" aren't eggs.
 */
function namesSameFood(long: string[], short: string[]): boolean {
  if (!short.length || short.length > long.length) return false;
  for (let i = 0; i + short.length <= long.length; i++) {
    if (!short.every((w, j) => long[i + j] === w)) continue;
    // "red bell pepper" isn't black pepper, "sour cream" isn't cream.
    if (i > 0 && OTHER_FOOD[short[0]]?.has(long[i - 1])) continue;
    const after = long.slice(i + short.length);
    if (after.every((w) => FOOD_PARTS.has(w))) return true;
  }
  return false;
}

/**
 * Pantry "egg" covers "3 eggs"; pantry "lentils" covers "red lentils";
 * pantry "cheddar cheese" covers "cheese"; pantry "chicken" covers "chicken breast".
 */
export function pantryHas(pantry: string[], ingredientName: string): boolean {
  const ing = normalizeWords(ingredientName);
  return pantry.some((item) => {
    const p = normalizeWords(item);
    return namesSameFood(ing, p) || namesSameFood(p, ing);
  });
}

/** "Eggs, milk , eggs" -> ["eggs", "milk"], skipping ones already in the pantry. */
export function newPantryItems(pantry: string[], text: string): string[] {
  const seen = new Set(pantry.map((p) => normalizeWords(p).join(' ')));
  const added: string[] = [];
  for (const raw of text.split(/[,\n]/)) {
    const item = raw.trim().toLowerCase();
    const key = normalizeWords(item).join(' ');
    if (!item || !key || seen.has(key)) continue;
    seen.add(key);
    added.push(item);
  }
  return added;
}
