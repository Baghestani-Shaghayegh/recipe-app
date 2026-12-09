import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FOODS } from '../src/lib/foods.ts';
import { guessStorage } from '../src/lib/pantry-storage.ts';

test('guesses where pantry items are kept', () => {
  for (const name of ['milk', 'eggs', 'butter', 'chicken', 'salmon', 'parsley', 'spinach'])
    assert.equal(guessStorage(name), 'fridge', name);
  for (const name of ['frozen peas', 'ice cream'])
    assert.equal(guessStorage(name), 'freezer', name);
  for (const name of [
    'rice',
    'flour',
    'olive oil',
    'cumin',
    'onions',
    'garlic',
    'potatoes',
    'canned tomatoes',
    'red lentils',
  ])
    assert.equal(guessStorage(name), 'dry', name);
});

test('common things land where people keep them', () => {
  const expect: Record<string, string> = {
    blueberries: 'fridge',
    strawberries: 'fridge',
    pepper: 'dry',
    'black pepper': 'dry',
    'red bell pepper': 'fridge',
    'canned chopped tomatoes': 'dry',
    tomatoes: 'fridge',
    'chili powder': 'dry',
    cumin: 'dry',
    'ground beef': 'fridge',
    'chicken thighs': 'fridge',
    'greek yogurt': 'fridge',
    'sour cream': 'fridge',
    'canned kidney beans': 'dry',
    'black beans': 'dry',
    rice: 'dry',
    'rolled oats': 'dry',
    onions: 'dry',
    garlic: 'dry',
    lime: 'fridge',
    broccoli: 'fridge',
    'frozen peas': 'freezer',
    honey: 'dry',
    'olive oil': 'dry',
  };
  for (const [name, where] of Object.entries(expect)) {
    assert.equal(guessStorage(name), where, name);
  }
});

test('every food in the food table gets a place that fits its section', () => {
  for (const food of FOODS) {
    for (const name of food.names) {
      const where = guessStorage(name);
      if (food.section === 'Meat & fish' || food.section === 'Dairy & eggs') {
        assert.equal(where, /powder|dried|canned/.test(name) ? 'dry' : 'fridge', name);
      }
      if (food.section === 'Spices' || food.section === 'Pantry') {
        assert.notEqual(where, 'fridge', name);
      }
    }
  }
});
