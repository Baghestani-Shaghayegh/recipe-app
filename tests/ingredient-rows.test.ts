import assert from 'node:assert/strict';
import test from 'node:test';

import { lineToRow, rowsToText, withUnitChip } from '../src/lib/ingredient-rows.ts';

const row = (line: string) => {
  const { id: _id, ...rest } = lineToRow(line);
  return rest;
};

test('a line splits into amount and ingredient', () => {
  assert.deepEqual(row('2 cups flour'), { amount: '2 cups', name: 'flour', optional: false });
  assert.deepEqual(row('1 1/2 tsp salt'), { amount: '1 1/2 tsp', name: 'salt', optional: false });
  assert.deepEqual(row('3 eggs'), { amount: '3', name: 'eggs', optional: false });
  assert.deepEqual(row('Salt'), { amount: '', name: 'Salt', optional: false });
});

test('optional lines are toggled on, without the mark in the name', () => {
  assert.deepEqual(row('1 tbsp chives (optional)'), {
    amount: '1 tbsp',
    name: 'chives',
    optional: true,
  });
  assert.deepEqual(row('Sour cream to serve'), {
    amount: '',
    name: 'Sour cream to serve',
    optional: true,
  });
});

test('rows turn back into lines', () => {
  const rows = [
    { id: 'a', amount: '2 cups', name: 'flour', optional: false },
    { id: 'b', amount: '', name: 'parsley', optional: true },
    { id: 'c', amount: '', name: 'Sour cream to serve', optional: true },
    { id: 'd', amount: '', name: '  ', optional: false },
  ];
  assert.equal(rowsToText(rows), '2 cups flour\nparsley (optional)\nSour cream to serve');
});

test('unit chips replace the unit', () => {
  assert.equal(withUnitChip('2', 'cup'), '2 cups');
  assert.equal(withUnitChip('1', 'cup'), '1 cup');
  assert.equal(withUnitChip('2 tbsp', 'tsp'), '2 tsp');
  assert.equal(withUnitChip('1 1/2', 'cup'), '1 1/2 cups');
  assert.equal(withUnitChip('', 'pinch'), '1 pinch');
});
