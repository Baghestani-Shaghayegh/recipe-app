import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseIngredientLine } from '../src/lib/ingredients.ts';
import { scaleFactor, scaleIngredientText } from '../src/lib/scale.ts';

const scale = (line: string, factor: number) =>
  scaleIngredientText(parseIngredientLine(line), factor);

test('scaleFactor', () => {
  assert.equal(scaleFactor(2, 6), 3);
  assert.equal(scaleFactor(4, 2), 0.5);
  assert.equal(scaleFactor(undefined, 6), 1);
  assert.equal(scaleFactor(0, 6), 1);
});

test('scales amounts and keeps units', () => {
  assert.equal(scale('1 1/2 cups flour', 2), '3 cups flour');
  assert.equal(scale('2 eggs', 3), '6 eggs');
  assert.equal(scale('200 g rice', 0.5), '100 g rice');
});

test('formats fractions and pluralises units', () => {
  assert.equal(scale('1 cup milk', 1.5), '1½ cups milk');
  assert.equal(scale('1 cup milk', 0.25), '¼ cup milk');
  assert.equal(scale('1 tbsp oil', 4 / 3), '1¼ tbsp oil');
  assert.equal(scale('2 cloves garlic', 0.5), '1 clove garlic');
});

test('leaves lines without an amount, and factor 1, unchanged', () => {
  assert.equal(scale('salt to taste', 4), 'salt to taste');
  assert.equal(scale('2-3 eggs', 2), '2-3 eggs');
  assert.equal(scale('1 cup of flour', 1), '1 cup of flour');
});

test('scaled amounts round the way a cookbook writes them', () => {
  assert.equal(scale('2 cups rice', 1.2), '2⅓ cups rice');
  assert.equal(scale('2 tbsp olive oil', 1.2), '2½ tbsp olive oil');
  assert.equal(scale('1 tsp salt', 0.6), '½ tsp salt');
  assert.equal(scale('395 g chicken', 0.6), '235 g chicken');
  assert.equal(scale('1 kg chicken thighs', 1.2), '1.2 kg chicken thighs');
  assert.equal(scale('2 eggs', 1.2), '2½ eggs');
});

test('count names go plural or singular when the amount crosses one', () => {
  assert.equal(scale('1 onion', 2), '2 onions');
  assert.equal(scale('1 lemon', 2), '2 lemons');
  assert.equal(scale('1 red bell pepper, diced', 2), '2 red bell peppers, diced');
  assert.equal(scale('1 tomato', 3), '3 tomatoes');
  assert.equal(scale('2 eggs', 0.5), '1 egg');
  assert.equal(scale('1 head garlic', 2), '2 head garlic');
  assert.equal(scale('2 onions', 2), '4 onions');
});

test('less than 1 kg or 1 l shows in g or ml', () => {
  assert.equal(scale('1 l vegetable stock', 0.25), '250 ml vegetable stock');
  assert.equal(scale('1 kg chicken thighs', 0.2), '200 g chicken thighs');
});

test('a recipe for 6 at 1 serving reads cleanly', () => {
  assert.equal(scale('500 g ground beef', 1 / 6), '85 g ground beef');
  assert.equal(scale('1 tbsp olive oil', 1 / 6), '½ tsp olive oil');
});
