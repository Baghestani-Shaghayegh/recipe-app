import assert from 'node:assert/strict';
import { test } from 'node:test';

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
