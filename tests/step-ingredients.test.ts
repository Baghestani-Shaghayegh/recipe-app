import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseIngredientLine } from '../src/lib/ingredients.ts';
import { stepIngredients } from '../src/lib/step-ingredients.ts';

const ings = [
  '3 eggs',
  '50 ml milk',
  '2 tbsp olive oil',
  '2 chicken breasts',
  '2 tbsp chopped parsley and chives (optional)',
  'Salt and pepper',
].map(parseIngredientLine);
const names = (step: string) => stepIngredients(step, ings).map((i) => i.text);

test('a step lists the ingredients it mentions, with amounts', () => {
  assert.deepEqual(names('Whisk the eggs with the milk.'), ['3 eggs', '50 ml milk']);
});

test('a step matches the main word of a longer name', () => {
  assert.deepEqual(names('Heat the oil and add the chicken.'), [
    '2 tbsp olive oil',
    '2 chicken breasts',
  ]);
});

test('a step matches one part of "x and y"', () => {
  assert.deepEqual(names('Sprinkle with chives and season with salt.'), [
    '2 tbsp chopped parsley and chives (optional)',
    'Salt and pepper',
  ]);
});

test('a step without ingredients lists none', () => {
  assert.deepEqual(names('Serve right away.'), []);
});

test('"the herbs" lists the herb ingredients', () => {
  assert.deepEqual(names('Whisk the eggs with salt, pepper and most of the herbs.'), [
    '3 eggs',
    '2 tbsp chopped parsley and chives (optional)',
    'Salt and pepper',
  ]);
});

test('"the spices" lists the spices', () => {
  const spiced = ['1 tsp ground cumin', '1 tsp smoked paprika', '1 onion'].map(parseIngredientLine);
  assert.deepEqual(
    stepIngredients('Add the spices and fry for a minute.', spiced).map((i) => i.text),
    ['1 tsp ground cumin', '1 tsp smoked paprika'],
  );
});

test('"the vegetables" skips canned things', () => {
  const chili = ['1 onion', '1 red bell pepper', '2 cans chopped tomatoes'].map(
    parseIngredientLine,
  );
  assert.deepEqual(
    stepIngredients('Add the vegetables and cook for 5 minutes.', chili).map((i) => i.text),
    ['1 onion', '1 red bell pepper'],
  );
});
