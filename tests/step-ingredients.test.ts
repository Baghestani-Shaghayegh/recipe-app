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
