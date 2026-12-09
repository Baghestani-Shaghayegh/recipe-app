import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseIngredientList } from '../src/lib/ingredients.ts';
import {
  alwaysOnHand,
  isOptional,
  isStaple,
  newPantryItems,
  normalizeWords,
  pantryHas,
} from '../src/lib/pantry.ts';
import { matchRecipe, recommend } from '../src/lib/recipe-match.ts';
import type { Recipe } from '../src/lib/recipe.ts';

function recipe(title: string, ingredients: string): Recipe {
  return {
    id: title,
    title,
    tags: [],
    ingredients: parseIngredientList(ingredients),
    steps: [],
    createdAt: 0,
    updatedAt: 0,
  };
}

test('normalize drops descriptors, notes and plurals', () => {
  assert.deepEqual(normalizeWords('Ripe Tomatoes, chopped (about 300 g)'), ['tomato']);
  assert.deepEqual(normalizeWords('red lentils'), ['red', 'lentil']);
  assert.deepEqual(normalizeWords('fresh berries'), ['berry']);
  assert.deepEqual(normalizeWords('peaches'), ['peach']);
  assert.deepEqual(normalizeWords('potatoes'), ['potato']);
  assert.deepEqual(normalizeWords('hummus'), ['hummus']);
  assert.deepEqual(normalizeWords('molasses'), ['molasses']);
  assert.deepEqual(normalizeWords('glasses'), ['glass']);
});

test('staples', () => {
  for (const s of [
    'salt',
    'Salt and pepper',
    'olive oil',
    'black pepper',
    'water',
    'salt to taste',
  ]) {
    assert.ok(isStaple(s), s);
  }
  for (const s of ['olives', 'red pepper', 'black beans', 'sesame oil dressing', 'peppers']) {
    assert.ok(!isStaple(s), s);
  }
});

test('pantry matching works both ways and on whole words', () => {
  assert.ok(pantryHas(['egg'], 'eggs'));
  assert.ok(pantryHas(['Eggs'], 'egg'));
  assert.ok(pantryHas(['lentils'], 'red lentils'));
  assert.ok(pantryHas(['cheddar cheese'], 'cheese'));
  assert.ok(pantryHas(['onion'], 'red onion'));
  assert.ok(!pantryHas(['red onion'], 'onion powder'));
  assert.ok(!pantryHas(['pea'], 'peanut butter'));
  assert.ok(!pantryHas([], 'eggs'));
});

test('pantry matching: a food is not the dish or product named after it', () => {
  assert.ok(!pantryHas(['chicken stock'], 'chicken'));
  assert.ok(!pantryHas(['chicken'], 'chicken stock'));
  assert.ok(!pantryHas(['eggs'], 'egg noodles'));
  assert.ok(!pantryHas(['onion'], 'onion powder'));
  assert.ok(!pantryHas(['tomato'], 'tomato paste'));
  assert.ok(!pantryHas(['garlic powder'], 'garlic'));
});

test('pantry matching: parts of a food count as the food', () => {
  assert.ok(pantryHas(['chicken'], 'chicken breasts'));
  assert.ok(pantryHas(['chicken breast'], 'chicken'));
  assert.ok(pantryHas(['eggs'], 'egg yolks'));
  assert.ok(pantryHas(['lemons'], 'lemon juice'));
  assert.ok(pantryHas(['garlic'], 'garlic cloves, minced'));
  assert.ok(pantryHas(['basil'], 'fresh basil leaves'));
});

test('match counts salt and pepper, splits lines with "and", skips water', () => {
  const m = matchRecipe(
    recipe(
      'Omelette',
      '3 eggs\n1 tbsp butter\n2 tbsp parsley and chives\nSalt and pepper\n1 cup water',
    ),
    ['eggs', 'chives', 'salt'],
  );
  assert.deepEqual(
    m.have.map((i) => i.name),
    ['eggs', 'chives', 'salt'],
  );
  assert.deepEqual(
    m.missing.map((i) => i.name),
    ['butter', 'parsley', 'pepper'],
  );
});

test('only water and ice are always on hand', () => {
  for (const n of ['water', 'cold water', 'ice cubes', 'boiling water'])
    assert.ok(alwaysOnHand(n), n);
  for (const n of ['salt', 'black pepper', 'olive oil', 'coconut water'])
    assert.ok(!alwaysOnHand(n), n);
});

test('recommend: ready, almost, and too far', () => {
  const omelette = recipe('Omelette', '3 eggs\n1 tbsp butter\nsalt');
  const pancakes = recipe(
    'Pancakes',
    '2 eggs\n1 cup flour\n1 cup milk\n1 tbsp sugar\n1 tsp baking powder',
  );
  const toast = recipe('Toast', '2 slices bread\nbutter');
  const soup = recipe('Soup', '1 cup lentils\n1 onion\n1 carrot\n1 lemon');
  const empty = recipe('Empty', '');
  const r = recommend(
    [pancakes, omelette, toast, soup, empty],
    ['eggs', 'butter', 'flour', 'milk', 'salt'],
  );
  assert.deepEqual(
    r.ready.map((m) => m.recipe.title),
    ['Omelette'],
  );
  // Toast misses 1 (bread) so it ranks before Pancakes, which misses 2.
  assert.deepEqual(
    r.almost.map((m) => m.recipe.title),
    ['Toast', 'Pancakes'],
  );
});

test('recommend does not suggest recipes you have nothing for', () => {
  const r = recommend([recipe('Salad', '1 cucumber\n1 tomato')], ['eggs']);
  assert.deepEqual(r.almost, []);
});

test('new pantry items: split, trim, lowercase, no duplicates', () => {
  assert.deepEqual(newPantryItems(['eggs'], 'Egg, Milk ,\n rice, milk, ,'), ['milk', 'rice']);
});

test('optional ingredients never block a recipe', () => {
  const omelette = recipe(
    'Omelette',
    '3 eggs\n2 tbsp parsley and chives (optional)\nbasil, to garnish\nlemon wedges, for serving',
  );
  const m = matchRecipe(omelette, ['eggs']);
  assert.deepEqual(m.missing, []);
  assert.deepEqual(
    recommend([omelette], ['eggs']).ready.map((r) => r.recipe.title),
    ['Omelette'],
  );
  assert.ok(isOptional({ text: 'chives', optional: true }));
  assert.ok(!isOptional({ text: 'salt, to taste' }));
});

test('black pepper and bell peppers are different foods', () => {
  assert.equal(pantryHas(['pepper'], 'red bell pepper'), false);
  assert.equal(pantryHas(['red bell pepper'], 'pepper'), false);
  assert.equal(pantryHas(['black pepper'], 'freshly ground black pepper'), true);
  assert.equal(pantryHas(['peppers'], 'bell peppers'), false);
  assert.equal(pantryHas(['bell peppers'], 'red bell pepper'), true);
});

test('a word in front can make it another food', () => {
  assert.equal(pantryHas(['sour cream'], 'heavy cream'), false);
  assert.equal(pantryHas(['cream'], 'sour cream'), false);
  assert.equal(pantryHas(['coconut milk'], 'milk'), false);
  assert.equal(pantryHas(['peanut butter'], 'butter'), false);
  assert.equal(pantryHas(['butter'], 'unsalted butter'), true);
});
