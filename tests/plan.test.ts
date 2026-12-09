import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addDays,
  afterMealChange,
  batchesFor,
  batchUse,
  cookingBatch,
  eatFromBatch,
  finishBatch,
  leftoverBatch,
  saveBatch,
  dateKey,
  dayName,
  fromDateKey,
  goodUntil,
  hasCookedRice,
  keepDaysFor,
  mealKey,
  normalizePlan,
  pastGood,
  plannedMeals,
  repeatWeek,
  setMeal,
  shopRangeDays,
  startOfWeek,
  weekDays,
} from '../src/lib/plan.ts';
import type { Batch, MealPlan } from '../src/lib/plan.ts';

test('dateKey uses the local date with zero padding', () => {
  assert.equal(dateKey(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});

test('weeks run Monday to Sunday', () => {
  // 2026-10-07 is a Wednesday, 2026-10-11 a Sunday.
  assert.equal(dateKey(startOfWeek(new Date(2026, 9, 7))), '2026-10-05');
  assert.equal(dateKey(startOfWeek(new Date(2026, 9, 11))), '2026-10-05');
  assert.equal(dateKey(startOfWeek(new Date(2026, 9, 5))), '2026-10-05');
  assert.deepEqual(weekDays(new Date(2026, 9, 7)).map(dateKey), [
    '2026-10-05',
    '2026-10-06',
    '2026-10-07',
    '2026-10-08',
    '2026-10-09',
    '2026-10-10',
    '2026-10-11',
  ]);
});

test('addDays crosses month and year ends', () => {
  assert.equal(dateKey(addDays(new Date(2026, 11, 31), 1)), '2027-01-01');
  assert.equal(dateKey(addDays(new Date(2026, 2, 1), -1)), '2026-02-28');
});

test('fromDateKey reads a date key back', () => {
  assert.equal(dateKey(fromDateKey('2026-03-29')), '2026-03-29');
  assert.equal(fromDateKey('2026-10-07').getDay(), 3);
});

test('setMeal plans, replaces and clears one meal', () => {
  let plan = setMeal({}, '2026-10-07', 'lunch', 'a');
  plan = setMeal(plan, '2026-10-07', 'dinner', 'b');
  assert.deepEqual(plan, { '2026-10-07': { lunch: 'a', dinner: 'b' } });
  plan = setMeal(plan, '2026-10-07', 'lunch', 'c');
  assert.deepEqual(plan, { '2026-10-07': { lunch: 'c', dinner: 'b' } });
  plan = setMeal(plan, '2026-10-07', 'lunch', undefined);
  assert.deepEqual(plan, { '2026-10-07': { dinner: 'b' } });
  assert.deepEqual(setMeal(plan, '2026-10-07', 'dinner', undefined), {});
});

test('plannedMeals lists meals in day and meal order, the same recipe as often as planned', () => {
  const plan = {
    '2026-10-08': { dinner: 'soup', breakfast: 'eggs' },
    '2026-10-07': { dinner: 'soup' },
    '2026-10-01': { lunch: 'old' },
  };
  assert.deepEqual(
    plannedMeals(plan, ['2026-10-07', '2026-10-08']).map((m) => `${m.day} ${m.meal} ${m.recipeId}`),
    ['2026-10-07 dinner soup', '2026-10-08 breakfast eggs', '2026-10-08 dinner soup'],
  );
  assert.equal(
    mealKey({ day: '2026-10-07', meal: 'dinner', recipeId: 'soup' }),
    '2026-10-07:dinner:soup',
  );
});

test('normalizePlan turns old lists into meals and drops junk', () => {
  assert.deepEqual(
    normalizePlan({
      '2026-10-07': ['a', 'b', 'c', 'd'],
      '2026-10-08': ['x'],
      '2026-10-09': { lunch: 'y', snack: 'z', dinner: 3 },
      '2026-10-10': [],
    }),
    {
      '2026-10-07': { breakfast: 'a', lunch: 'b', dinner: 'c' },
      '2026-10-08': { breakfast: 'x' },
      '2026-10-09': { lunch: 'y', snack: 'z' },
    },
  );
  assert.deepEqual(normalizePlan(null), {});
});

test('shopping ranges start today and stay inside the week', () => {
  const week = weekDays(new Date(2026, 9, 7)).map(dateKey); // Mon 5 .. Sun 11
  assert.deepEqual(shopRangeDays(week, '2026-10-07', 'today'), ['2026-10-07']);
  assert.deepEqual(shopRangeDays(week, '2026-10-07', 'next3'), [
    '2026-10-07',
    '2026-10-08',
    '2026-10-09',
  ]);
  assert.deepEqual(shopRangeDays(week, '2026-10-10', 'next3'), ['2026-10-10', '2026-10-11']);
  assert.equal(shopRangeDays(week, '2026-10-07', 'week').length, 5);
  // A week that hasn't started, and one that's over.
  assert.equal(shopRangeDays(week, '2026-10-01', 'week').length, 7);
  assert.deepEqual(shopRangeDays(week, '2026-10-01', 'today'), []);
  assert.deepEqual(shopRangeDays(week, '2026-10-20', 'week'), []);
});

const soupBatch = {
  id: 'b1',
  recipeId: 'soup',
  cookDay: '2026-10-19',
  cookMeal: 'dinner' as const,
  servings: 8,
  people: 2,
  eats: [
    { day: '2026-10-20', meal: 'lunch' as const },
    { day: '2026-10-22', meal: 'lunch' as const },
  ],
};

test('a batch counts one serving per person per meal, the cooking meal too', () => {
  assert.deepEqual(batchUse(soupBatch), { used: 6, left: 2 });
  assert.deepEqual(batchUse({ ...soupBatch, servings: 4 }), { used: 6, left: -2 });
});

test('saving a batch plans its leftovers, and skips meals that hold something else', () => {
  const plan = { '2026-10-22': { lunch: 'pasta' } };
  const saved = saveBatch(plan, [], soupBatch);
  assert.deepEqual(saved.plan, {
    '2026-10-19': { dinner: 'soup' },
    '2026-10-20': { lunch: 'soup' },
    '2026-10-22': { lunch: 'pasta' },
  });
  assert.deepEqual(saved.batches[0].eats, [{ day: '2026-10-20', meal: 'lunch' }]);
  assert.equal(cookingBatch(saved.batches, saved.plan, '2026-10-19', 'dinner')?.id, 'b1');
  assert.equal(leftoverBatch(saved.batches, saved.plan, '2026-10-20', 'lunch')?.id, 'b1');
  assert.equal(leftoverBatch(saved.batches, saved.plan, '2026-10-22', 'lunch'), undefined);
});

test('editing a batch clears the leftover meals it no longer has', () => {
  const first = saveBatch({}, [], soupBatch);
  const edited = saveBatch(first.plan, first.batches, {
    ...soupBatch,
    eats: [{ day: '2026-10-21', meal: 'breakfast' }],
  });
  assert.deepEqual(edited.plan, {
    '2026-10-19': { dinner: 'soup' },
    '2026-10-21': { breakfast: 'soup' },
  });
  assert.equal(edited.batches.length, 1);
});

test('finishing a batch frees its leftover meals from today on', () => {
  const { plan, batches } = saveBatch({}, [], soupBatch);
  const done = finishBatch(plan, batches, 'b1', '2026-10-21');
  assert.deepEqual(done.plan, {
    '2026-10-19': { dinner: 'soup' },
    '2026-10-20': { lunch: 'soup' },
  });
  assert.deepEqual(done.batches, []);
});

test('changing a meal by hand updates the batches', () => {
  const saved = saveBatch({}, [], soupBatch);
  // A leftover meal swapped for something else stops being leftovers.
  const swapped = setMeal(saved.plan, '2026-10-20', 'lunch', 'salad');
  const a = afterMealChange(swapped, saved.batches, '2026-10-20', 'lunch');
  assert.deepEqual(a.batches[0].eats, [{ day: '2026-10-22', meal: 'lunch' }]);
  // Removing the cooking meal removes the batch and its leftovers.
  const cleared = setMeal(saved.plan, '2026-10-19', 'dinner', undefined);
  const b = afterMealChange(cleared, saved.batches, '2026-10-19', 'dinner');
  assert.deepEqual(b.plan, {});
  assert.deepEqual(b.batches, []);
});

test('a later meal can be eaten from a batch that still has servings left', () => {
  const { plan, batches } = saveBatch({}, [], soupBatch); // 8 servings, 2 people, 3 meals: 2 left
  assert.deepEqual(
    batchesFor(batches, plan, '2026-10-21', 'dinner').map((b) => b.id),
    ['b1'],
  );
  // Not before it's cooked, not on a meal it's already planned for, not over a week later.
  assert.deepEqual(batchesFor(batches, plan, '2026-10-19', 'lunch'), []);
  assert.deepEqual(batchesFor(batches, plan, '2026-10-20', 'lunch'), []);
  assert.deepEqual(batchesFor(batches, plan, '2026-10-26', 'lunch'), []);
  // Past its good-until day it's still offered (the screen asks first).
  assert.equal(batchesFor(batches, plan, '2026-10-24', 'lunch').length, 1);
  assert.equal(pastGood(soupBatch, '2026-10-24'), true);
  assert.equal(pastGood(soupBatch, '2026-10-22'), false);
  // Once it's all planned, it's not offered.
  const more = saveBatch(plan, batches, eatFromBatch(batches[0], '2026-10-21', 'dinner'));
  assert.deepEqual(batchesFor(more.batches, more.plan, '2026-10-22', 'dinner'), []);
  assert.equal(more.plan['2026-10-21'].dinner, 'soup');
});

test('how long a batch keeps follows food safety advice', () => {
  const dish = (title: string, ...names: string[]) => ({
    title,
    ingredients: names.map((name) => ({ name })),
  });
  // 3 days, rice included (USDA); rice dishes get a cooling tip.
  assert.equal(keepDaysFor(dish('Lentil Soup', 'red lentils', 'onion')), 3);
  assert.equal(keepDaysFor(dish('Chicken Curry', 'chicken', 'basmati rice')), 3);
  assert.equal(hasCookedRice(dish('Chicken Curry', 'chicken', 'basmati rice')), true);
  assert.equal(hasCookedRice(dish('Zereshk Polo')), true);
  for (const title of [
    'Chicken Biryani',
    'Mushroom Risotto',
    'Seafood Paella',
    'Salmon Sushi',
    'Jollof',
    'Kedgeree',
  ]) {
    assert.equal(hasCookedRice(dish(title)), true, title);
  }
  assert.equal(hasCookedRice(dish('Stuffed Peppers', 'arborio', 'peppers')), true);
  assert.equal(hasCookedRice(dish('Egg Fried Rice', 'eggs', 'cooked rice')), true);
  // Rice products that aren't cooked rice.
  assert.equal(hasCookedRice(dish('Pad Thai', 'rice noodles', 'tofu', 'tamarind')), false);
  assert.equal(hasCookedRice(dish('Cucumber Salad', 'rice vinegar', 'cucumber')), false);
  assert.equal(hasCookedRice(dish('Summer Rolls', 'rice paper', 'prawns')), false);
  assert.equal(hasCookedRice(dish('Mochi', 'glutinous rice flour', 'sugar')), false);
  assert.equal(hasCookedRice(dish('Beef Stew', 'beef', 'carrots', 'red wine')), false);
  assert.equal(goodUntil({ cookDay: '2026-10-23', keepDays: 1 }), '2026-10-24');
});

test('two batches of the same dish: the one to eat first comes first', () => {
  const older = { ...soupBatch, id: 'old', cookDay: '2026-10-19', eats: [] };
  const newer = {
    ...soupBatch,
    id: 'new',
    cookDay: '2026-10-21',
    cookMeal: 'lunch' as const,
    eats: [],
  };
  let state = saveBatch({}, [], newer);
  state = saveBatch(state.plan, state.batches, older);
  assert.deepEqual(
    batchesFor(state.batches, state.plan, '2026-10-21', 'dinner').map((b) => b.id),
    ['old', 'new'],
  );
});

test('day names: today, tomorrow, then the weekday', () => {
  const now = new Date(2026, 9, 24); // Saturday
  assert.equal(dayName('2026-10-24', now), 'Today');
  assert.equal(dayName('2026-10-25', now), 'Tomorrow');
  assert.equal(
    dayName('2026-10-28', now),
    new Date(2026, 9, 28).toLocaleDateString(undefined, { weekday: 'long' }),
  );
});

test('repeat last week copies meals and meal prep, keeping what is already planned', () => {
  const last = [
    '2026-10-12',
    '2026-10-13',
    '2026-10-14',
    '2026-10-15',
    '2026-10-16',
    '2026-10-17',
    '2026-10-18',
  ];
  const week = [
    '2026-10-19',
    '2026-10-20',
    '2026-10-21',
    '2026-10-22',
    '2026-10-23',
    '2026-10-24',
    '2026-10-25',
  ];
  let plan: MealPlan = {};
  plan = setMeal(plan, '2026-10-12', 'breakfast', 'oats');
  plan = setMeal(plan, '2026-10-12', 'dinner', 'chili');
  plan = setMeal(plan, '2026-10-13', 'dinner', 'chili');
  plan = setMeal(plan, '2026-10-20', 'dinner', 'pasta'); // already planned this week
  const batch: Batch = {
    id: 'b1',
    recipeId: 'chili',
    cookDay: '2026-10-12',
    cookMeal: 'dinner',
    servings: 4,
    people: 2,
    eats: [{ day: '2026-10-13', meal: 'dinner' }],
  };
  let n = 0;
  const out = repeatWeek(plan, [batch], last, week, () => `copy${++n}`);
  assert.equal(out.plan['2026-10-19'].breakfast, 'oats');
  assert.equal(out.plan['2026-10-19'].dinner, 'chili');
  assert.equal(out.plan['2026-10-20'].dinner, 'pasta');
  const copy = out.batches.find((b) => b.id === 'copy1')!;
  assert.equal(copy.cookDay, '2026-10-19');
  assert.deepEqual(copy.eats, []); // Tuesday dinner is taken by pasta
  assert.equal(out.count, 2);
});
