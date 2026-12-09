import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ActionSheet, type SheetAction } from '@/components/action-sheet';
import { DayNutrition } from '@/components/day-nutrition';
import { FinishedSheet, MealPrepSheet } from '@/components/meal-prep';
import { PlanShoppingBar } from '@/components/plan-shopping';
import { Toast, type ToastMessage } from '@/components/toast';
import { Features } from '@/constants/features';
import { MaxContentWidth, Spacing, useTheme } from '@/constants/theme';
import {
  addDays,
  batchUse,
  cookingBatch,
  dateKey,
  fromDateKey,
  leftoverBatch,
  MEAL_LABELS,
  shownMeals,
  plannedMeals,
  startOfWeek,
  weekDays,
  type Batch,
  type Meal,
} from '@/lib/plan';
import { planNutrition } from '@/lib/plan-nutrition';
import { formatMinutes, totalMinutes, type Recipe } from '@/lib/recipe';
import { usePlan } from '@/store/plan';
import { useRecipes } from '@/store/recipes';

const BAR_SPACE = 96;

// iOS can't open the next sheet until the menu has closed.
const afterMenu = (run: () => void) => setTimeout(run, Platform.OS === 'ios' ? 350 : 0);

/** The Meal prep strip on a meal card: recipes that make 2+ servings, or a batch already planned. */
const hasPrepStrip = (recipe: Recipe, batch: unknown) => !!batch || (recipe.servings ?? 1) >= 2;

const short = (d: Date) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** Pick a day at the top, then plan its breakfast, lunch and dinner. */
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export default function PlanScreen() {
  const c = useTheme();
  const { recipes } = useRecipes();
  const { plan, setMeal, batches, repeatWeek, goals } = usePlan();
  const [weekMenu, setWeekMenu] = useState(false);
  const [note, setNote] = useState<ToastMessage>();
  const [weekOffset, setWeekOffset] = useState(0);
  const [selected, setSelected] = useState(() => dateKey(new Date()));
  const [menu, setMenu] = useState<{ meal: Meal; recipe: Recipe }>();
  const [prep, setPrep] = useState<{ day: string; meal: Meal; recipe: Recipe; batch?: Batch }>();
  const [finishing, setFinishing] = useState<Batch>();

  const today = new Date();
  // Opened for a day (View on "Added to your plan"): go to its week and select it. `at` makes
  // each such visit count, even for the same day as last time.
  const params = useLocalSearchParams<{ day?: string; at?: string }>();
  const asked = params.day && /^\d{4}-\d{2}-\d{2}$/.test(params.day) ? params.day : undefined;
  const [opened, setOpened] = useState<string>();
  if (asked && `${asked}|${params.at}` !== opened) {
    setOpened(`${asked}|${params.at}`);
    setSelected(asked);
    const weeks =
      (startOfWeek(fromDateKey(asked)).getTime() - startOfWeek(today).getTime()) / WEEK_MS;
    setWeekOffset(Math.round(weeks));
  }
  const todayKey = dateKey(today);
  const days = weekDays(addDays(today, weekOffset * 7));
  const week = days.map(dateKey);
  const byId = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);
  // The chosen day stays in the week on screen.
  const day = week.includes(selected) ? selected : week.includes(todayKey) ? todayKey : week[0];
  const dayDate = days[week.indexOf(day)];

  const goToWeek = (offset: number) => {
    setWeekOffset(offset);
    const newWeek = weekDays(addDays(today, offset * 7)).map(dateKey);
    setSelected(newWeek.includes(todayKey) ? todayKey : newWeek[0]);
  };

  // Repeat last week: its meals and meal prep, onto the week on screen (planned meals stay).
  const lastWeek = weekDays(addDays(today, (weekOffset - 1) * 7)).map(dateKey);
  const lastWeekCount = plannedMeals(plan, lastWeek).filter((m) => byId.has(m.recipeId)).length;
  const repeatLastWeek = () => {
    const { count, undo } = repeatWeek(lastWeek, week);
    setNote(
      count
        ? {
            title: `Added ${count} meal${count === 1 ? '' : 's'} from last week`,
            done: true,
            action: { label: 'Undo', onPress: undo },
          }
        : 'Those meals are already planned.',
    );
  };
  const headerRight = () => (
    <Pressable
      onPress={() => setWeekMenu(true)}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel="More for this week"
      style={styles.headerMore}>
      <Ionicons name="ellipsis-horizontal-circle-outline" size={24} color={c.accent} />
    </Pressable>
  );

  const meals = plannedMeals(plan, [day]).filter((m) => byId.has(m.recipeId));
  // The day's calories, protein and fat, from one serving of each planned meal.
  const dayTotal = planNutrition(plan, [day], byId).total;
  const showNutrition = Features.nutrition && meals.length > 0 && dayTotal.kcal > 0;

  const pick = (meal: Meal) => router.push({ pathname: '/plan/pick', params: { day, meal } });
  // A meal-prep recipe opens at the batch's size, so cooking mode has the right amounts.
  const openRecipe = (recipe: Recipe, meal: Meal) => {
    const batch = cookingBatch(batches, plan, day, meal);
    router.push({
      pathname: '/recipe/[id]',
      params: batch ? { id: recipe.id, servings: String(batch.servings) } : { id: recipe.id },
    });
  };
  // The same for every meal, leftovers included. A batch is finished from its meal prep sheet.
  const menuActions = (meal: Meal, recipe: Recipe): SheetAction[] => {
    const close = (run: () => void) => () => {
      setMenu(undefined);
      run();
    };
    // Opening the recipe is a tap on the card. Meal prep is the strip on bigger recipes,
    // and here for the rest (unless it's leftovers).
    const prepHere =
      !hasPrepStrip(recipe, cookingBatch(batches, plan, day, meal)) &&
      !leftoverBatch(batches, plan, day, meal);
    return [
      { label: 'Choose another recipe', onPress: close(() => pick(meal)) },
      ...(prepHere
        ? [
            {
              label: 'Meal prep',
              onPress: close(() => afterMenu(() => setPrep({ day, meal, recipe }))),
            },
          ]
        : []),
      {
        label: `Remove from ${MEAL_LABELS[meal].toLowerCase()}`,
        danger: true,
        onPress: close(() => setMeal(day, meal, undefined)),
      },
    ];
  };

  return (
    <View style={[styles.screen, { backgroundColor: c.background }]}>
      {/* "handled": with the Daily goals keyboard up, a tap on its ✕ or Save reaches them,
          instead of only closing the keyboard (sheets are inside this list in React). */}
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.weekBar}>
          <Pressable
            onPress={() => goToWeek(weekOffset - 1)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Previous week">
            <Ionicons name="chevron-back" size={26} color={c.accent} />
          </Pressable>
          <View style={styles.weekTitle}>
            <Text style={[styles.range, { color: c.text }]}>
              {short(days[0])} – {short(days[6])}
            </Text>
            <Pressable
              onPress={() => goToWeek(0)}
              disabled={weekOffset === 0}
              hitSlop={8}
              accessibilityRole="button">
              <Text style={[styles.thisWeek, { color: c.accent }]}>
                {weekOffset === 0 ? 'This week' : 'Back to this week'}
              </Text>
            </Pressable>
          </View>
          <Pressable
            onPress={() => goToWeek(weekOffset + 1)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Next week">
            <Ionicons name="chevron-forward" size={26} color={c.accent} />
          </Pressable>
        </View>

        <View style={styles.strip}>
          {days.map((d, i) => {
            const key = week[i];
            const on = key === day;
            const dayMeals = plannedMeals(plan, [key]).filter((m) => byId.has(m.recipeId));
            const count = dayMeals.length;
            return (
              <Pressable
                key={key}
                onPress={() => setSelected(key)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric' })}, ${count} meals`}
                style={[
                  styles.day,
                  {
                    backgroundColor: on ? c.accent : c.card,
                    borderColor: on || key === todayKey ? c.accent : c.border,
                  },
                ]}>
                <Text style={[styles.weekday, { color: on ? c.accentText : c.textSecondary }]}>
                  {d.toLocaleDateString(undefined, { weekday: 'short' })}
                </Text>
                <Text style={[styles.date, { color: on ? c.accentText : c.text }]}>
                  {d.getDate()}
                </Text>
                <View style={styles.dots}>
                  {dayMeals.map((m) => (
                    <View
                      key={m.meal}
                      style={[
                        styles.dot,
                        {
                          backgroundColor: on
                            ? c.accentText
                            : leftoverBatch(batches, plan, key, m.meal)
                              ? c.prep
                              : c.accent,
                        },
                      ]}
                    />
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.dayTitle, { color: c.text }]}>
          {day === todayKey
            ? 'Today'
            : day === dateKey(addDays(today, 1))
              ? 'Tomorrow'
              : dayDate.toLocaleDateString(undefined, { weekday: 'long' })}
        </Text>

        {showNutrition ? <DayNutrition total={dayTotal} /> : null}

        {shownMeals(goals.snacks, plan, [day]).map((meal) => {
          const recipe = byId.get(plan[day]?.[meal] ?? '');
          const cook = cookingBatch(batches, plan, day, meal);
          const leftover = leftoverBatch(batches, plan, day, meal);
          return recipe ? (
            <MealCard
              key={meal}
              meal={meal}
              recipe={recipe}
              prep={
                cook
                  ? { kind: 'cook', servings: cook.servings, left: batchUse(cook).left }
                  : leftover
                    ? {
                        kind: 'leftover',
                        from: fromDateKey(leftover.cookDay).toLocaleDateString(undefined, {
                          weekday: 'long',
                        }),
                      }
                    : undefined
              }
              onPress={() => openRecipe(recipe, meal)}
              onMenu={() => setMenu({ meal, recipe })}
              onPrep={
                leftover || !hasPrepStrip(recipe, cook)
                  ? undefined
                  : () => setPrep({ day, meal, recipe, batch: cook })
              }
            />
          ) : (
            <MealCard key={meal} meal={meal} onPress={() => pick(meal)} />
          );
        })}
      </ScrollView>

      <Tabs.Screen options={{ headerRight }} />
      <PlanShoppingBar week={week} today={todayKey} />
      <ActionSheet
        visible={weekMenu}
        onClose={() => setWeekMenu(false)}
        actions={[
          lastWeekCount
            ? {
                label: `Repeat last week (${lastWeekCount} meal${lastWeekCount === 1 ? '' : 's'})`,
                onPress: () => {
                  setWeekMenu(false);
                  repeatLastWeek();
                },
              }
            : {
                label: 'Repeat last week (nothing planned)',
                onPress: () => setWeekMenu(false),
              },
        ]}
      />
      <Toast message={note} onHide={() => setNote(undefined)} />

      <ActionSheet
        visible={!!menu}
        onClose={() => setMenu(undefined)}
        actions={menu ? menuActions(menu.meal, menu.recipe) : []}
      />
      {prep ? (
        <MealPrepSheet
          recipe={prep.recipe}
          day={prep.day}
          meal={prep.meal}
          batch={prep.batch}
          onClose={() => setPrep(undefined)}
          onFinish={(batch) => afterMenu(() => setFinishing(batch))}
        />
      ) : null}
      {finishing && byId.has(finishing.recipeId) ? (
        <FinishedSheet
          batch={finishing}
          recipe={byId.get(finishing.recipeId)!}
          today={todayKey}
          onClose={() => setFinishing(undefined)}
        />
      ) : null}
    </View>
  );
}

/** One meal of the day: the planned recipe, or an "Add meal" card of the same size. */
function MealCard({
  meal,
  recipe,
  prep,
  onPress,
  onMenu,
  onPrep,
}: {
  meal: Meal;
  recipe?: Recipe;
  /** Meal prep: the meal the batch is cooked for, or leftovers from it. */
  prep?: { kind: 'cook'; servings: number; left: number } | { kind: 'leftover'; from: string };
  onPress: () => void;
  /** The ⋯ button (and holding the card): change or remove. */
  onMenu?: () => void;
  /** The meal prep strip along the bottom of the card: set up (or change) meal prep. */
  onPrep?: () => void;
}) {
  const c = useTheme();
  const minutes = recipe ? totalMinutes(recipe) : undefined;
  const facts =
    prep?.kind === 'leftover' ? `From ${prep.from}` : minutes ? formatMinutes(minutes) : '';
  const cooking = prep?.kind === 'cook';
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: c.card,
          borderColor: cooking ? c.prep : c.border,
          borderWidth: cooking ? 1.5 : 1,
        },
      ]}>
      <Pressable
        onPress={onPress}
        onLongPress={onMenu}
        accessibilityRole="button"
        accessibilityLabel={
          recipe
            ? `${MEAL_LABELS[meal]}: ${recipe.title}`
            : `Add ${MEAL_LABELS[meal].toLowerCase()}`
        }
        style={({ pressed }) => [styles.cardMain, { opacity: pressed ? 0.85 : 1 }]}>
        {recipe ? (
          recipe.photoUri ? (
            <Image source={{ uri: recipe.photoUri }} style={styles.thumb} contentFit="cover" />
          ) : (
            <View style={[styles.thumb, styles.center, { backgroundColor: c.chip }]}>
              <Text style={styles.emoji}>🍽️</Text>
            </View>
          )
        ) : (
          <View style={[styles.thumb, styles.center, styles.addThumb, { borderColor: c.border }]}>
            <Ionicons name="add" size={28} color={c.accent} />
          </View>
        )}
        <View style={styles.cardText}>
          <Text style={[styles.meal, { color: c.accent }]}>{MEAL_LABELS[meal]}</Text>
          <Text
            style={[
              styles.title,
              { color: recipe ? c.text : c.textSecondary },
              !recipe && styles.add,
              onMenu && styles.besideMore,
            ]}
            numberOfLines={2}>
            {recipe ? recipe.title : 'Add meal'}
          </Text>
          {facts ? (
            // Leftovers: the badge on the same line as the day they're from.
            <View style={styles.factsRow}>
              <Text style={[styles.facts, { color: c.textSecondary }]} numberOfLines={1}>
                {facts}
              </Text>
              {prep?.kind === 'leftover' ? (
                <View style={[styles.tag, { backgroundColor: c.prepSoft }]}>
                  <Text style={[styles.tagText, { color: c.prep }]}>Leftovers</Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
        {onMenu ? null : <Ionicons name="chevron-forward" size={20} color={c.textSecondary} />}
      </Pressable>
      {onMenu ? (
        // Beside the card's button, not inside it: a button can't hold another button.
        <Pressable
          onPress={onMenu}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={`More for ${MEAL_LABELS[meal].toLowerCase()}`}
          // Top right of the card.
          style={styles.more}>
          <Ionicons name="ellipsis-horizontal" size={22} color={c.textSecondary} />
        </Pressable>
      ) : null}
      {onPrep ? (
        <Pressable
          onPress={onPrep}
          accessibilityRole="button"
          accessibilityLabel={cooking ? 'Edit meal prep' : 'Meal prep'}
          style={({ pressed }) => [
            styles.prepStrip,
            { borderTopColor: cooking ? c.prep : c.border, opacity: pressed ? 0.7 : 1 },
            cooking && { backgroundColor: c.prepSoft },
          ]}>
          <Text style={[styles.prepMain, { color: c.prep }]}>
            🥡 {cooking ? `Cook ${prep.servings} servings` : 'Meal prep'}
          </Text>
          <Text style={[styles.prepSide, { color: c.textSecondary }]}>
            {cooking
              ? prep.left < 0
                ? `${-prep.left} short ›`
                : prep.left === 0
                  ? 'No leftovers ›'
                  : `${prep.left} left ›`
              : 'Cook once, eat again ›'}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const THUMB = 64;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  headerMore: { paddingHorizontal: Spacing.four },
  content: {
    padding: Spacing.four,
    gap: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingBottom: BAR_SPACE + Spacing.four,
  },
  weekBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  weekTitle: { alignItems: 'center', gap: 2 },
  range: { fontSize: 17, fontWeight: '700' },
  thisWeek: { fontSize: 13, fontWeight: '600' },
  strip: { flexDirection: 'row', gap: 6 },
  day: {
    flex: 1,
    borderWidth: 1.5,
    borderRadius: 14,
    paddingTop: 8,
    paddingBottom: 6,
    alignItems: 'center',
  },
  weekday: { fontSize: 12 },
  date: { fontSize: 18, fontWeight: '700', marginTop: 2 },
  dots: { flexDirection: 'row', gap: 3, height: 8, alignItems: 'center', marginTop: 3 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  dayTitle: { fontSize: 24, fontWeight: '700', marginTop: Spacing.two },
  card: { borderWidth: 1, borderRadius: 18, overflow: 'hidden' },
  cardMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
  },
  prepStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
    paddingHorizontal: Spacing.four,
  },
  prepMain: { fontSize: 14, fontWeight: '700' },
  prepSide: { fontSize: 13, fontWeight: '600' },
  thumb: { width: THUMB, height: THUMB, borderRadius: 14 },
  center: { alignItems: 'center', justifyContent: 'center' },
  addThumb: { borderWidth: 1.5, borderStyle: 'dashed' },
  emoji: { fontSize: 28 },
  cardText: { flex: 1, minWidth: 0, gap: 2 },
  meal: { fontSize: 12, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase' },
  // The Leftovers badge at the right end, under the ⋯.
  factsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  // Pinned to the card's top-right corner, so the Leftovers badge lines up under it.
  more: { position: 'absolute', top: Spacing.three, right: Spacing.three },
  // Keeps a long name clear of the ⋯.
  besideMore: { paddingRight: Spacing.five },
  tag: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  tagText: { fontSize: 11, fontWeight: '700' },
  title: { fontSize: 16, fontWeight: '600' },
  add: { fontWeight: '500' },
  facts: { fontSize: 13, flexShrink: 1 },
});
