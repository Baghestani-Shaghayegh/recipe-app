import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  completeTyping,
  everydayName,
  splitTyping,
  suggestItems,
} from '../src/lib/item-suggest.ts';

test('splits off the amount and earlier items', () => {
  assert.deepEqual(splitTyping('chi'), { before: '', amount: '', query: 'chi' });
  assert.deepEqual(splitTyping('2 kg chi'), { before: '', amount: '2 kg ', query: 'chi' });
  assert.deepEqual(splitTyping('eggs, 3 tom'), { before: 'eggs, ', amount: '3 ', query: 'tom' });
  assert.deepEqual(splitTyping('eggs,500g ri'), { before: 'eggs, ', amount: '500g ', query: 'ri' });
  // A number on its own isn't an amount yet; "2 eggs" keeps eggs as the name.
  assert.equal(splitTyping('2 eggs').query, 'eggs');
});

test('completes the item being typed, keeping the amount', () => {
  assert.equal(completeTyping('2 kg chi', 'chicken thigh'), '2 kg chicken thigh');
  assert.equal(completeTyping('eggs, tom', 'tomatoes'), 'eggs, tomatoes');
  assert.equal(completeTyping('mil', 'milk'), 'milk');
});

test('suggests names, past ones first, skipping what you have', () => {
  const past = ['chicken thigh'];
  const foods = ['chickpeas', 'chicken breast', 'chicken thigh', 'roast chicken', 'rice'];
  assert.deepEqual(suggestItems('2 kg chi', [past, foods]), [
    'chicken thigh',
    'chickpeas',
    'chicken breast',
    'roast chicken',
  ]);
  assert.deepEqual(suggestItems('chi', [[], ['chicken breast', 'chicken']]), [
    'chicken',
    'chicken breast',
  ]);
  assert.deepEqual(suggestItems('chi', [past, foods], ['Chickpeas'], 2), [
    'chicken thigh',
    'chicken breast',
  ]);
  assert.deepEqual(suggestItems('c', [foods]), []);
  assert.deepEqual(suggestItems('rice', [foods]), []);
  assert.deepEqual(suggestItems('xyz', [foods]), []);
});

test('food list names read like a shopping list', () => {
  assert.equal(everydayName('chickpea'), 'chickpeas');
  assert.equal(everydayName('chive'), 'chives');
  assert.equal(everydayName('cherry tomato'), 'cherry tomatoes');
  assert.equal(everydayName('blueberry'), 'blueberries');
  assert.equal(everydayName('rice'), 'rice');
  assert.equal(everydayName('egg white'), 'egg white');
});

test('singular and plural are one suggestion', () => {
  assert.deepEqual(suggestItems('chi', [['chickpeas'], ['chickpea', 'chicken']]), [
    'chickpeas',
    'chicken',
  ]);
  assert.deepEqual(suggestItems('tom', [[], ['tomato']], ['tomatoes']), []);
});
