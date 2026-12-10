import { guessSection, SECTION_LABELS, type StoreSection } from './foods';
import { parseIngredientList, type Ingredient } from './ingredients';
import { kitchenRound } from './units';
import { findFood } from './nutrition';
import {
  alwaysOnHand,
  DESCRIPTORS,
  isOptional,
  isStaple,
  normalizeWords,
  pantryHas,
} from './pantry';
import type { Recipe } from './recipe';

export type ShoppingItem = {
  /** Stable id for the item (its normalized name), used to remember ticks. */
  key: string;
  name: string;
  /** e.g. "5", "300 g", "1½ cups + 2 tbsp". Missing when no recipe gave an amount. */
  quantity?: string;
  section: StoreSection;
  /** Titles of the recipes that need it. */
  recipes: string[];
};

const MASS_G: Record<string, number> = { g: 1, kg: 1000, oz: 28.35, lb: 453.6 };
const VOLUME_ML: Record<string, number> = { tsp: 4.93, tbsp: 14.79, cup: 236.6, ml: 1, l: 1000 };
const PLURAL_UNITS: Record<string, string> = {
  cup: 'cups',
  clove: 'cloves',
  can: 'cans',
  slice: 'slices',
  bunch: 'bunches',
  pinch: 'pinches',
};

const FRACTIONS: [number, string][] = [
  [0.125, '⅛'],
  [0.25, '¼'],
  [1 / 3, '⅓'],
  [0.5, '½'],
  [2 / 3, '⅔'],
  [0.75, '¾'],
];

/** 1.5 -> "1½", 0.25 -> "¼", 2.4 -> "2.4". */
export function formatAmount(n: number): string {
  const whole = Math.floor(n);
  const frac = n - whole;
  if (frac < 0.01) return String(whole);
  for (const [value, glyph] of FRACTIONS) {
    if (Math.abs(frac - value) < 0.01) return `${whole || ''}${glyph}`;
  }
  return String(Math.round(n * 10) / 10);
}

export function withUnit(amount: number, unit: string | undefined): string {
  if (!unit) return formatAmount(amount);
  const u = amount > 1 && PLURAL_UNITS[unit] ? PLURAL_UNITS[unit] : unit;
  return `${formatAmount(amount)} ${u}`;
}

/** "chopped parsley, washed (1 bunch) to garnish" -> "parsley". */
export function shoppingName(name: string): string {
  // "broth (chicken)" or "stock (chicken or vegetable)": the kind goes in front.
  const base = name.match(/\b(broth|stock|bouillon)\b/i);
  const kind =
    base &&
    name.match(/\(\s*(chicken|beef|vegetable|veggie|fish|bone|mushroom|turkey|lamb)\b[^)]*\)/i);
  const named =
    base && kind && !name.toLowerCase().includes(`${kind[1]} ${base[1]}`.toLowerCase())
      ? name.replace(kind[0], ' ').replace(base[0], `${kind[1]} ${base[1]}`)
      : name;
  const words = named
    .split(',')[0]
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(to taste|to garnish|for garnish|for serving|to serve|optional)\b.*$/i, '')
    // "chicken broth per serving", "broth depending on thickness": how much, not what.
    .replace(
      /\s*\b(?:per (?:serving|servings|person|portion)|each|depending|as needed|if needed|as required|or more|for thinning)\b.*$/i,
      '',
    )
    // Amounts written after the name: "spring onions x 3", "eggs: 2", "chicken broth – 2 cups".
    .replace(/\s*(?:[x×:–-]\s*)?\d[\d\s.,/½¼¾⅓⅔-]*(?:[a-z]+)?$/i, '')
    .trim()
    .split(/\s+/);
  // Amounts, measures and how it's cooked in front: "2-3", "three", "3 stalks", "steamed".
  while (
    words.length > 1 &&
    !(GROUND_MEAT.test(words[0]) && MEAT.test(words[1])) &&
    (DESCRIPTORS.has(words[0].toLowerCase()) || LEADING.test(words[0]) || PREPARED.test(words[0]))
  ) {
    words.shift();
  }
  return words.join(' ').toLowerCase();
}

// How a food is cooked or a label on the pack, which isn't what you look for in the shop.
const PREPARED =
  /^(?:steamed|cooked|boiled|roasted|toasted|grilled|fried|baked|mashed|poached|saut[eé]ed|blanched|leftover|low-sodium|reduced-sodium|low-fat|homemade|store-bought|warm|cold|hot)$/i;

// Words in front of an ingredient that are an amount or a measure, not the food.
const LEADING = new RegExp(
  '^(?:[\\d½¼¾⅓⅔⅛.,/–-]+|x|×|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|' +
    'dozen|half|couple|several|' +
    'stalks?|sprigs?|bunch(?:es)?|heads?|cloves?|pieces?|slices?|cans?|tins?|jars?|packs?|' +
    'packets?|bags?|pinch(?:es)?|dash(?:es)?|cups?|tbsps?|tsps?|tablespoons?|teaspoons?|g|kg|' +
    'grams?|ml|l|litres?|liters?|oz|lbs?|pounds?|handfuls?|' +
    'more|extra|additional|up|to|splash|drizzle|squeeze|knob|sprinkle|of)$',
  'i',
);

// Ingredients that say "and" but are one thing.
const ONE_THING = /\b(?:sweet and sour|mac(?:aroni)? and cheese|half and half|salt and vinegar)\b/i;

/**
 * The things to buy in one ingredient line: "parsley and chives" is two, "sweet and sour sauce"
 * is one.
 */
export function shoppingParts(name: string): string[] {
  // "water or broth", "butter or oil": one of them is needed; the first you'd have to buy.
  const choices = shoppingName(name).split(/\s+or\s+/);
  const whole =
    choices.length > 1
      ? shoppingName(choices.find((c) => !isStaple(c)) ?? choices[0])
      : shoppingName(name);
  if (ONE_THING.test(whole)) return [whole];
  const parts = whole
    .split(/\s+(?:and|&)\s+|\s*&\s*/)
    .map((p) => shoppingName(p))
    .filter(Boolean);
  return parts.length > 1 ? parts : [whole];
}

/** An ingredient line per thing to buy ("parsley and chives" becomes parsley, chives). */
export function perThing(ingredients: Ingredient[]): Ingredient[] {
  return splitIngredients(ingredients)
    .map(markCanned)
    .flatMap((ing) => {
      const parts = shoppingParts(ing.name);
      if (parts.length > 1) {
        return parts.map((name) => ({ ...ing, name, amount: undefined, unit: undefined }));
      }
      // One of a choice ("water or broth" → broth).
      return parts[0] === shoppingName(ing.name) ? [ing] : [{ ...ing, name: parts[0] }];
    });
}

const CAN_UNIT = /^(?:cans?|tins?)$/i;
const CANNED_WORD = /\b(?:canned|tinned|cans?|tins?)\b/i;

/** "2 cans chopped tomatoes" is bought as "canned chopped tomatoes", not fresh tomatoes. */
function markCanned(ing: Ingredient): Ingredient {
  if (/^canned\b/i.test(ing.name)) return ing;
  if (!CAN_UNIT.test(ing.unit ?? '') && !CANNED_WORD.test(ing.name)) return ing;
  const name = ing.name
    .replace(/\([^)]*\)/g, ' ')
    .replace(CANNED_WORD, ' ')
    .replace(/\s+/g, ' ');
  // "1 tin coconut milk": the tin is the unit.
  const unit = ing.unit ?? (/\b(?:cans?|tins?)\b/i.test(ing.name) ? 'can' : undefined);
  return { ...ing, unit, name: `canned ${name.trim()}` };
}

// "ground beef" is what you buy; "ground cumin" is just cumin.
const GROUND_MEAT = /^ground$/i;
const MEAT = /^(?:beef|pork|turkey|lamb|chicken|veal|meat|bison|mince)$/i;

// Bits of a line that aren't a food: "salt and pepper, to taste", "garlic, minced and fried".
const NOT_FOOD =
  /^(?:plus\b|more\b|divided|optional|to taste|as needed|for\b|about\b|at room|room temperature|softened|melted|minced|chopped|diced|sliced|grated|fried|sautéed|crushed|beaten|peeled)/i;

/**
 * One line per thing for the recipe page and pantry matching: "2 tbsp parsley and chives" becomes
 * "1 tbsp parsley" and "1 tbsp chives"; "salt, pepper and paprika" is three; "2 cloves garlic
 * and 1 onion" keeps each amount. A choice ("water or broth") and one dish ("sweet and sour
 * sauce") stay one line.
 */
export function splitIngredients(ingredients: Ingredient[]): Ingredient[] {
  return ingredients.flatMap((ing) => {
    if (/\bor\b/i.test(ing.text) || ONE_THING.test(ing.text)) return [ing];
    if (!/\s(?:and|&)\s|&/i.test(ing.text)) return [ing];
    const pieces = ing.text
      .replace(/\([^)]*\)/g, ' ')
      .split(/\s*,\s*|\s+(?:and|&)\s+|\s*&\s*/i)
      .map((p) => p.trim())
      .filter((p) => p && !NOT_FOOD.test(p));
    if (pieces.length < 2) return [ing];
    const parsed = pieces
      .map((p) => parseIngredientList(p)[0])
      .filter((p) => p?.name && shoppingName(p.name));
    if (parsed.length < 2) return [ing];
    // "2 tbsp parsley and chives": one amount for all of them, shared out.
    const shared =
      parsed[0].amount !== undefined && parsed.slice(1).every((p) => p.amount === undefined);
    const optional = isOptional(ing) || undefined;
    return parsed.map((p) => {
      const name = shoppingName(p.name) || p.name;
      if (!shared) return { ...p, name, text: p.amount === undefined ? name : p.text, optional };
      const amount = parsed[0].amount! / parsed.length;
      const unit = parsed[0].unit;
      return { text: `${withUnit(amount, unit)} ${name}`, amount, unit, name, optional };
    });
  });
}

/** One key per ingredient on the list: "2 Ripe Tomatoes, chopped" and "tomato" share "tomato". */
export function shoppingKey(name: string): string {
  const short = shoppingName(name);
  const key = normalizeWords(short).join(' ') || short;
  // Ground beef and a beef steak are different things to buy.
  return /^ground\s/.test(short) && !key.startsWith('ground') ? `ground ${key}` : key;
}

/** A meal from the plan whose ingredients are on the shopping list, minus the ones unticked. */
export type PlannedShop = { day: string; recipeId: string; skip: string[] };

/** A recipe to shop for, and how much of it: 2 makes double (a meal prep batch). */
export type ShopRecipe = Recipe & { scale?: number };

/** The recipe made for `servings` (a meal prep batch), or as written. */
export function forServings(recipe: Recipe, servings: number | undefined): ShopRecipe {
  if (!servings || !recipe.servings || servings === recipe.servings) return recipe;
  return { ...recipe, scale: servings / recipe.servings };
}

/**
 * The recipes the shopping list is made from: every meal added from the plan that's today or
 * later (a recipe planned twice counts twice, without the ingredients unticked in the review),
 * then the Make next recipes that aren't already there from the plan.
 */
export function shoppingRecipes(
  /** Make next recipes: ids, or ids with the servings chosen on the recipe page. */
  makeNext: (string | { recipeId: string; servings?: number })[],
  planned: PlannedShop[],
  recipes: Map<string, Recipe>,
  today: string,
  /** Servings to buy for a planned meal (its meal prep batch), if not the recipe's own. */
  servingsFor?: (p: PlannedShop) => number | undefined,
): ShopRecipe[] {
  const fromPlan = planned
    .filter((p) => p.day >= today && recipes.has(p.recipeId))
    .map((p) => {
      const r = forServings(recipes.get(p.recipeId)!, servingsFor?.(p));
      return p.skip.length
        ? {
            ...r,
            ingredients: perThing(r.ingredients).filter(
              (i) => !p.skip.includes(shoppingKey(i.name)),
            ),
          }
        : r;
    });
  const planIds = new Set(fromPlan.map((r) => r.id));
  const seen = new Set<string>();
  const fromNext = makeNext
    .map((m) => (typeof m === 'string' ? { recipeId: m } : m))
    .filter((m) => !planIds.has(m.recipeId) && !seen.has(m.recipeId) && seen.add(m.recipeId))
    .flatMap((m) => {
      const r = recipes.get(m.recipeId);
      return r ? [forServings(r, m.servings)] : [];
    });
  return [...fromPlan, ...fromNext];
}

type Unit = 'mass' | 'volume' | 'count' | string;

function unitClass(unit: string | undefined): Unit {
  if (!unit || unit === 'piece') return 'count';
  if (MASS_G[unit]) return 'mass';
  if (VOLUME_ML[unit]) return 'volume';
  return unit; // clove, can, slice, bunch, pinch: only add up with the same unit
}

type Part = { units: Set<string | undefined>; amount: number; base: number };

function formatPart(cls: Unit, part: Part): string {
  if (part.units.size === 1) {
    const unit = [...part.units][0];
    // "1500 g" reads better as "1.5 kg" (a meal prep batch adds up fast).
    if (unit === 'g' && part.amount >= 1000) return `${formatAmount(part.amount / 1000)} kg`;
    if (unit === 'ml' && part.amount >= 1000) return `${formatAmount(part.amount / 1000)} l`;
    return withUnit(kitchenRound(part.amount, unit || undefined), unit);
  }
  // Mixed units of the same kind: add up in grams or millilitres.
  if (cls === 'mass')
    return part.base >= 1000
      ? `${formatAmount(part.base / 1000)} kg`
      : `${Math.round(part.base)} g`;
  if (cls === 'volume')
    return part.base >= 1000
      ? `${formatAmount(part.base / 1000)} l`
      : `${Math.round(part.base)} ml`;
  return withUnit(part.amount, undefined);
}

type Group = {
  key: string;
  names: string[];
  parts: Map<Unit, Part>;
  recipes: string[];
  section: StoreSection;
  count: number;
};

/**
 * Everything the recipes need that isn't in the pantry, one line per ingredient,
 * with amounts added up. Staples (salt, pepper, oil, water) are left out.
 */
export function buildShoppingList(recipes: ShopRecipe[], pantry: string[]): ShoppingItem[] {
  const groups = new Map<string, Group>();

  const add = (raw: Ingredient, recipeTitle: string, scale = 1) => {
    const ing = raw.amount === undefined ? raw : { ...raw, amount: raw.amount * scale };
    if (alwaysOnHand(ing.name) || pantryHas(pantry, ing.name)) return;
    const name = shoppingName(ing.name);
    const key = shoppingKey(ing.name);
    let g = groups.get(key);
    if (!g) {
      g = {
        key,
        names: [],
        parts: new Map(),
        recipes: [],
        section: findFood(name)?.section ?? guessSection(name),
        count: 0,
      };
      groups.set(key, g);
    }
    if (!g.names.includes(name)) g.names.push(name);
    if (!g.recipes.includes(recipeTitle)) g.recipes.push(recipeTitle);
    if (ing.amount === undefined) return;

    const cls = unitClass(ing.unit);
    const part = g.parts.get(cls) ?? { units: new Set(), amount: 0, base: 0 };
    // Only use `amount` as-is while every entry has the same unit; `base` always adds up.
    part.units.add(ing.unit === 'piece' ? undefined : ing.unit);
    part.amount += ing.amount;
    part.base += ing.amount * (MASS_G[ing.unit ?? ''] ?? VOLUME_ML[ing.unit ?? ''] ?? 1);
    if (cls === 'count') g.count += ing.amount;
    g.parts.set(cls, part);
  };

  for (const r of recipes) for (const ing of perThing(r.ingredients)) add(ing, r.title, r.scale);

  return [...groups.values()].map((g) => {
    // "1 onion" + "2 onions": prefer the plural spelling when buying more than one.
    const plural = g.names.find((n) => /s$/.test(n));
    const name = g.count > 1 && plural ? plural : g.names[0];
    const quantity = [...g.parts.entries()].map(([cls, part]) => formatPart(cls, part)).join(' + ');
    return {
      key: g.key,
      name,
      quantity: quantity || undefined,
      section: g.section,
      recipes: g.recipes,
    };
  });
}

/**
 * What some planned meals need: the shopping list (a recipe planned twice counts twice), and the
 * names of things they use that are already in the pantry.
 */
export function mealsShopping(
  recipes: ShopRecipe[],
  pantry: string[],
): { items: ShoppingItem[]; have: string[] } {
  const have = new Map<string, string>();
  for (const r of recipes) {
    for (const ing of perThing(r.ingredients)) {
      if (alwaysOnHand(ing.name) || !pantryHas(pantry, ing.name)) continue;
      const key = shoppingKey(ing.name);
      if (!have.has(key)) have.set(key, shoppingName(ing.name));
    }
  }
  return { items: buildShoppingList(recipes, pantry), have: [...have.values()] };
}

/** "2 kg chicken thighs" -> name "chicken thighs", quantity "2 kg"; "milk" stays as it is. */
export function splitAmount(text: string): { name: string; quantity?: string } {
  const ing = parseIngredientList(text)[0];
  if (!ing || ing.amount === undefined || !ing.name) return { name: text };
  return { name: ing.name, quantity: withUnit(ing.amount, ing.unit) };
}

/** Plain text for sharing or copying, grouped by section. */
export function shoppingListText(
  items: { name: string; quantity?: string; section: StoreSection }[],
  sections: readonly StoreSection[],
): string {
  return sections
    .map((section) => {
      const lines = items
        .filter((i) => i.section === section)
        .map((i) => `- ${i.quantity ? `${i.quantity} ` : ''}${i.name}`);
      return lines.length ? `${SECTION_LABELS[section]}\n${lines.join('\n')}` : '';
    })
    .filter(Boolean)
    .join('\n\n');
}
