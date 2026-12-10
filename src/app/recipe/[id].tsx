import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionSheet, type SheetAction } from '@/components/action-sheet';
import { AddToPlanSheet } from '@/components/add-to-plan-sheet';
import { Toast, type ToastMessage } from '@/components/toast';
import { NutritionPanel } from '@/components/nutrition-panel';
import { Chip, confirm } from '@/components/ui';
import { Features } from '@/constants/features';
import { MaxContentWidth, SerifFont, Spacing, useTheme } from '@/constants/theme';
import { alwaysOnHand, isOptional, pantryHas } from '@/lib/pantry';
import { splitIngredients } from '@/lib/shopping';
import { dateKey, dayName, MEAL_LABELS } from '@/lib/plan';
import { usePlan } from '@/store/plan';
import { recipeToText, sharedPayload } from '@/lib/share';
import { findSubstitutions } from '@/lib/substitutions';
import { deleteRecipePhoto } from '@/lib/photos';
import { servingNutrition } from '@/lib/nutrition';
import { difficultyOf, formatMinutes, MAX_RATING, nextRating, totalMinutes } from '@/lib/recipe';
import { MAX_SERVINGS, MIN_SERVINGS, scaleFactor, scaleIngredientText } from '@/lib/scale';
import { convertTemperatures, UNIT_SYSTEMS, type UnitSystem } from '@/lib/units';
import { usePersistedState } from '@/store/persisted';
import { useAccount } from '@/store/account';
import { useKitchen } from '@/store/kitchen';
import { useRecipes } from '@/store/recipes';
import { useShopping } from '@/store/shopping';

export default function RecipeDetailScreen() {
  const c = useTheme();
  // `servings` comes from a meal prep batch on the Plan, so the amounts match what's cooked.
  const { id, servings: servingsParam } = useLocalSearchParams<{ id: string; servings?: string }>();
  const { recipes, loaded, deleteRecipe, patchRecipe } = useRecipes();
  const { plan, removeRecipe: removeFromPlan } = usePlan();
  const { pantry, isInMakeNext, toggleMakeNext, markCooked, cooked } = useKitchen();
  const { extras, addExtras, removeExtra } = useShopping();
  const recipe = recipes.find((r) => r.id === id);
  // Serving size picked on this screen only; the saved recipe is never changed.
  const [chosenServings, setChosenServings] = useState<number | undefined>(() => {
    const n = Number(servingsParam);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  });
  // Remembered for every recipe: pick Metric or US cups once.
  const [units, setUnits] = usePersistedState<UnitSystem>('units.v1', () => 'original');
  const [shareNote, setShareNote] = useState<ToastMessage>();
  const [menuOpen, setMenuOpen] = useState(false);
  const [planning, setPlanning] = useState(false);
  const account = useAccount();
  const insets = useSafeAreaInsets();

  if (!recipe) {
    return (
      <View style={[styles.center, { backgroundColor: c.background }]}>
        <Stack.Screen options={{ title: '' }} />
        {loaded ? (
          <Text style={{ color: c.textSecondary }}>This recipe doesn’t exist anymore.</Text>
        ) : null}
      </View>
    );
  }

  // One line per thing: "parsley and chives" is two, each with its own ✓ or +.
  const lines = splitIngredients(recipe.ingredients);
  const baseServings = recipe.servings;
  // Recipes show for 1 person; raise Cooking for when making more. The recipe keeps how many
  // it was written for, so the amounts for 1 are worked out from that.
  const servings = chosenServings ?? (baseServings !== undefined ? 1 : undefined);
  const factor = scaleFactor(baseServings, servings);
  const total = totalMinutes(recipe);
  const nutrition = servingNutrition(recipe);
  // The four numbers under the title: skill level, time, ingredients and calories.
  const stats: [string, string][] = [
    ['Skill level', difficultyOf(recipe)],
    ['Cook time', total !== undefined ? formatMinutes(total) : '—'],
    ['Ingredients', String(lines.length)],
    [
      'Est. calories',
      nutrition
        ? `${nutrition.source === 'estimate' ? '~' : ''}${Math.round(nutrition.values.kcal)}`
        : '—',
    ],
  ];

  const inMakeNext = isInMakeNext(recipe.id);
  const timesCooked = cooked.filter((e) => e.recipeId === recipe.id);
  const lastCooked = timesCooked[0]
    ? new Date(timesCooked[0].cookedAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      })
    : undefined;
  // In the pantry (water counts once there's a pantry), or missing.
  const ingredientStatus = (name: string) =>
    pantry.length && (alwaysOnHand(name) || pantryHas(pantry, name)) ? 'have' : 'missing';
  // Optional ones ("to garnish") don't count towards having what you need.
  const needed = lines.filter((i) => !isOptional(i));
  const haveCount = needed.filter((i) => ingredientStatus(i.name) === 'have').length;

  const onShare = async () => {
    const message = recipeToText(recipe, { factor, servings, units });
    try {
      await Share.share({ message, title: recipe.title });
    } catch {
      // No share sheet (e.g. some browsers): copy the text instead.
      await Clipboard.setStringAsync(message).catch(() => undefined);
      setShareNote({ title: 'Copied the recipe', detail: 'Paste it into a message', done: true });
    }
  };

  const onShareLink = async () => {
    setShareNote('Making a link…');
    const { link, error } = await account.shareRecipe(sharedPayload(recipe));
    if (!link) return setShareNote(error ?? 'Couldn’t make a link.');
    setShareNote(undefined);
    const message = `${recipe.title}: open it in Recipe Box\n${link}\n\nNo app yet? Here it is as text:\n\n${recipeToText(recipe, { factor, servings, units })}`;
    try {
      await Share.share({ message, title: recipe.title });
    } catch {
      await Clipboard.setStringAsync(message).catch(() => undefined);
      setShareNote({ title: 'Copied the link', detail: 'Paste it into a message', done: true });
    }
  };

  const onDelete = async () => {
    // Meals from today on that use it; past days are just history.
    const today = dateKey(new Date());
    const planned = Object.entries(plan)
      .filter(([day]) => day >= today)
      .flatMap(([, meals]) => Object.values(meals))
      .filter((id) => id === recipe.id).length;
    const message = planned
      ? `“${recipe.title}” will be removed. It’s in your meal plan for ${planned} meal${planned === 1 ? '' : 's'}. ${planned === 1 ? 'It' : 'They'}’ll be removed too.`
      : `“${recipe.title}” will be removed.`;
    if (await confirm('Delete recipe?', message, 'Delete')) {
      deleteRecipePhoto(recipe.photoUri);
      removeFromPlan(recipe.id);
      deleteRecipe(recipe.id);
      router.back();
    }
  };

  const headerButtons = () => (
    <View style={styles.headerRow}>
      <Pressable
        onPress={() => router.push({ pathname: '/recipe/edit', params: { id: recipe.id } })}
        hitSlop={8}
        accessibilityRole="button">
        <Text style={[styles.headerButton, { color: c.accent }]}>Edit</Text>
      </Pressable>
      <Pressable
        onPress={() => setMenuOpen(true)}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="More">
        <Ionicons name="ellipsis-horizontal-circle-outline" size={26} color={c.accent} />
      </Pressable>
    </View>
  );

  // Everything that isn't cooking or shopping lives in the ⋯ menu.
  const fromMenu = (action: () => void) => () => {
    setMenuOpen(false);
    action();
  };
  const menuActions: SheetAction[] = [
    ...(Features.mealPlan
      ? [
          {
            label: 'Add to meal plan',
            // iOS can't open the next sheet until the menu has closed.
            onPress: fromMenu(() =>
              setTimeout(() => setPlanning(true), Platform.OS === 'ios' ? 350 : 0),
            ),
          },
        ]
      : []),
    { label: 'Share recipe', onPress: fromMenu(() => void onShare()) },
    {
      label: 'I cooked this',
      onPress: () => {
        setMenuOpen(false);
        markCooked(recipe.id);
        setShareNote({ title: 'Marked as cooked today', done: true });
      },
    },
    ...(Features.accounts && account.session
      ? [{ label: 'Share as link', onPress: fromMenu(() => void onShareLink()) }]
      : []),
    ...(Features.discover && account.configured
      ? [
          {
            label: 'Post a video to Discover',
            onPress: () => {
              setMenuOpen(false);
              router.push({ pathname: '/post/new', params: { recipeId: recipe.id } });
            },
          },
        ]
      : []),
    {
      label: 'Delete recipe',
      danger: true,
      onPress: fromMenu(() => void onDelete()),
    },
  ];

  const canCook = Features.cookingMode && recipe.steps.length > 0;
  const canScale = Features.scaleServings && baseServings !== undefined && servings !== undefined;

  return (
    <View style={[styles.screen, { backgroundColor: c.background }]}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Stack.Screen options={{ title: recipe.title, headerRight: headerButtons }} />
        <ActionSheet visible={menuOpen} actions={menuActions} onClose={() => setMenuOpen(false)} />
        {Features.mealPlan ? (
          <AddToPlanSheet
            recipe={recipe}
            visible={planning}
            onClose={() => setPlanning(false)}
            onPlanned={(day, meal) =>
              setShareNote({
                title: 'Added to your plan',
                detail: `${MEAL_LABELS[meal]} · ${dayName(day)}`,
                done: true,
                action: {
                  label: 'View',
                  onPress: () =>
                    router.navigate({ pathname: '/plan', params: { day, at: String(Date.now()) } }),
                },
              })
            }
          />
        ) : null}

        {recipe.photoUri ? (
          <Image source={{ uri: recipe.photoUri }} style={styles.photo} contentFit="cover" />
        ) : (
          <View style={[styles.photo, styles.photoPlaceholder, { backgroundColor: c.chip }]}>
            <Text style={styles.photoEmoji}>🍽️</Text>
          </View>
        )}

        <View style={styles.block}>
          <Text style={[styles.title, { color: c.text }]}>{recipe.title}</Text>
          {recipe.category || recipe.tags.length ? (
            <Text style={[styles.meta, { color: c.textSecondary }]}>
              {[recipe.category, ...recipe.tags.map((t) => `#${t}`)].filter(Boolean).join('  ·  ')}
            </Text>
          ) : null}
          {recipe.description ? (
            <Text style={[styles.description, { color: c.textSecondary }]}>
              {recipe.description}
            </Text>
          ) : null}
        </View>

        {Features.favoritesAndRatings ? (
          <View style={styles.ratingRow}>
            <Pressable
              onPress={() => patchRecipe(recipe.id, { favorite: !recipe.favorite })}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityState={{ selected: !!recipe.favorite }}
              accessibilityLabel={recipe.favorite ? 'Remove from favorites' : 'Add to favorites'}>
              <Text style={[styles.heart, { color: recipe.favorite ? c.accent : c.textSecondary }]}>
                {recipe.favorite ? '♥' : '♡'}
              </Text>
            </Pressable>
            <View style={styles.stars}>
              {Array.from({ length: MAX_RATING }, (_, i) => i + 1).map((n) => (
                <Pressable
                  key={n}
                  onPress={() => patchRecipe(recipe.id, { rating: nextRating(recipe.rating, n) })}
                  hitSlop={4}
                  accessibilityRole="button"
                  accessibilityLabel={`Rate ${n} of ${MAX_RATING}`}>
                  <Text
                    style={[
                      styles.star,
                      { color: n <= (recipe.rating ?? 0) ? c.accent : c.textSecondary },
                    ]}>
                    {n <= (recipe.rating ?? 0) ? '★' : '☆'}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        <View style={styles.stats}>
          {stats.map(([label, value]) => (
            <View key={label} style={styles.stat}>
              <Text style={[styles.statLabel, { color: c.textSecondary }]} numberOfLines={1}>
                {label}
              </Text>
              <Text style={[styles.statValue, { color: c.text }]} numberOfLines={1}>
                {value}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.block}>
          {timesCooked.length ? (
            <Text style={[styles.meta, { color: c.textSecondary }]}>
              Cooked {timesCooked.length === 1 ? 'once' : `${timesCooked.length} times`} · last on{' '}
              {lastCooked}
            </Text>
          ) : null}
        </View>

        {recipe.ingredients.length ? (
          <View style={styles.block}>
            <View style={styles.sectionHead}>
              <Text style={[styles.heading, { color: c.text }]}>Ingredients</Text>
              <Pressable
                onPress={() => toggleMakeNext(recipe.id, servings)}
                accessibilityRole="button"
                accessibilityLabel={
                  inMakeNext ? 'Remove all from shopping list' : 'Add all to shopping list'
                }
                style={({ pressed }) => [
                  styles.addAll,
                  { borderColor: c.border, backgroundColor: c.card, opacity: pressed ? 0.7 : 1 },
                ]}>
                <Text style={[styles.addAllText, { color: inMakeNext ? c.accent : c.text }]}>
                  {inMakeNext ? 'Added' : 'Add all'}
                </Text>
                <Ionicons
                  name={inMakeNext ? 'checkmark' : 'add'}
                  size={16}
                  color={inMakeNext ? c.accent : c.text}
                />
              </Pressable>
            </View>
            <Text style={[styles.meta, { color: c.textSecondary }]}>
              You have {haveCount} of {needed.length} main ingredient
              {needed.length === 1 ? '' : 's'}
            </Text>
            {Features.unitSwitch ? (
              <View style={styles.unitRow}>
                {UNIT_SYSTEMS.map((u) => (
                  <Chip
                    key={u.id}
                    label={u.label}
                    selected={units === u.id}
                    onPress={() => setUnits(u.id)}
                  />
                ))}
              </View>
            ) : null}
            <View style={[styles.ingList, { backgroundColor: c.card, borderColor: c.border }]}>
              {lines.map((ing, i) => {
                // "(optional)" shows as its own label under the line.
                const text = scaleIngredientText(ing, factor, units).replace(
                  /\s*(?:\(\s*optional\s*\)|,\s*optional\b)/i,
                  '',
                );
                // Matched by name, so it stays ticked when the servings change.
                const name = (ing.name || text).toLowerCase();
                const extra = extras.find((e) => {
                  const n = e.name.toLowerCase();
                  return n === text.toLowerCase() || n === name || n.endsWith(` ${name}`);
                });
                const have = ingredientStatus(ing.name) === 'have';
                // Missing items go to the shopping list one by one, or all at once with Add all.
                const listed = !have && (inMakeNext || !!extra);
                return (
                  <View
                    key={i}
                    style={[
                      styles.ingRow,
                      i > 0 && {
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderTopColor: c.border,
                      },
                    ]}>
                    <View style={styles.flex}>
                      <Text style={[styles.body, { color: c.text }]}>{text}</Text>
                      {isOptional(ing) ? (
                        <Text style={[styles.ingNote, { color: c.textSecondary }]}>Optional</Text>
                      ) : null}
                      {listed ? (
                        <Text style={[styles.ingNote, { color: c.accent }]}>On shopping list</Text>
                      ) : null}
                      {Features.substitutions && !have && findSubstitutions(ing.name) ? (
                        <Text style={[styles.swap, { color: c.textSecondary }]}>
                          No {ing.name.split(',')[0]}? Try:{' '}
                          {findSubstitutions(ing.name)!.join('; ')}
                        </Text>
                      ) : null}
                    </View>
                    <Pressable
                      onPress={() => (extra ? removeExtra(extra.id) : addExtras(text))}
                      disabled={have || inMakeNext}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel={
                        have
                          ? `${text}: in your pantry`
                          : listed
                            ? `${text}: on the shopping list`
                            : `Add ${text} to the shopping list`
                      }
                      style={[
                        styles.ingButton,
                        { backgroundColor: c.background, borderColor: c.border },
                      ]}>
                      <Ionicons
                        name={have ? 'checkmark' : listed ? 'cart-outline' : 'add'}
                        size={17}
                        color={have || listed ? c.accent : c.text}
                      />
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {Features.nutrition ? <NutritionPanel recipe={recipe} /> : null}

        {recipe.steps.length ? (
          <View style={styles.block}>
            <Text style={[styles.heading, { color: c.text }]}>Steps</Text>
            {recipe.steps.map((step, i) => (
              <View key={i} style={styles.row}>
                <Text style={[styles.stepNumber, { color: c.accent }]}>{i + 1}</Text>
                <Text style={[styles.body, { color: c.text }]}>
                  {convertTemperatures(step, units)}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {recipe.notes ? (
          <View style={styles.block}>
            <Text style={[styles.heading, { color: c.text }]}>Notes</Text>
            <Text style={[styles.body, { color: c.text }]}>{recipe.notes}</Text>
          </View>
        ) : null}

        {recipe.sourceUrl ? (
          <Pressable onPress={() => Linking.openURL(recipe.sourceUrl!)} accessibilityRole="link">
            <Text style={[styles.link, { color: c.accent }]} numberOfLines={1}>
              Source: {recipe.sourceUrl}
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
      {canScale || canCook ? (
        <View
          style={[
            styles.bottomBar,
            {
              backgroundColor: c.background,
              borderTopColor: c.border,
              paddingBottom: Spacing.three + insets.bottom,
            },
          ]}>
          {canScale ? (
            <View style={styles.cookingFor}>
              <Pressable
                onPress={() => setChosenServings(Math.max(MIN_SERVINGS, servings - 1))}
                disabled={servings <= MIN_SERVINGS}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Fewer servings"
                style={[styles.stepButton, { borderColor: c.border, backgroundColor: c.card }]}>
                <Ionicons name="remove" size={18} color={c.text} />
              </Pressable>
              <Text
                style={[styles.cookingForText, { color: c.textSecondary }]}
                numberOfLines={1}
                accessibilityLiveRegion="polite"
                accessibilityLabel={`Cooking for ${servings}`}>
                Cooking for:
              </Text>
              <Text style={[styles.servings, { color: c.text }]}>{servings}</Text>
              <Pressable
                onPress={() => setChosenServings(Math.min(MAX_SERVINGS, servings + 1))}
                disabled={servings >= MAX_SERVINGS}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="More servings"
                style={[styles.stepButton, { borderColor: c.border, backgroundColor: c.card }]}>
                <Ionicons name="add" size={18} color={c.text} />
              </Pressable>
            </View>
          ) : null}
          {canCook ? (
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/recipe/cook',
                  params: {
                    id: recipe.id,
                    ...(servings !== undefined && { servings: String(servings) }),
                    units,
                  },
                })
              }
              accessibilityRole="button"
              accessibilityLabel="Start cooking"
              style={({ pressed }) => [
                styles.startButton,
                !canScale && styles.flex,
                { backgroundColor: c.accent, opacity: pressed ? 0.85 : 1 },
              ]}>
              <Text style={[styles.startText, { color: c.accentText }]}>Start Cooking</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <Toast message={shareNote} onHide={() => setShareNote(undefined)} />
    </View>
  );
}

const styles = StyleSheet.create({
  ingList: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    paddingHorizontal: Spacing.three,
  },
  ingRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: 12 },
  ingNote: { fontSize: 13, marginTop: 2 },
  ingButton: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  screen: { flex: 1 },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  cookingFor: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  cookingForText: { fontSize: 14, flexShrink: 1 },
  startButton: {
    minHeight: 52,
    borderRadius: 16,
    paddingHorizontal: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startText: { fontSize: 17, fontWeight: '700' },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingRight: Spacing.two,
  },
  headerButton: { fontSize: 17, fontWeight: '600' },
  content: {
    padding: Spacing.four,
    gap: Spacing.five,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingBottom: Spacing.six * 2,
  },
  photo: { width: '100%', aspectRatio: 3 / 2, borderRadius: 20, overflow: 'hidden' },
  photoPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  photoEmoji: { fontSize: 64 },
  description: { fontSize: 16, lineHeight: 23 },
  heading: { fontFamily: SerifFont, fontSize: 24, fontWeight: '500' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  addAll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  addAllText: { fontSize: 15, fontWeight: '500' },
  stats: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two },
  stat: { flexShrink: 1, gap: 4 },
  statLabel: { fontSize: 13 },
  statValue: { fontSize: 17, fontWeight: '600' },
  block: { gap: Spacing.two },
  title: { fontFamily: SerifFont, fontSize: 30, fontWeight: '500', lineHeight: 38 },
  meta: { fontSize: 15 },
  swap: { fontSize: 14, lineHeight: 20, fontStyle: 'italic' },
  unitRow: { flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.four },
  heart: { fontSize: 30, lineHeight: 34 },
  stars: { flexDirection: 'row', gap: Spacing.one },
  star: { fontSize: 28, lineHeight: 34 },
  facts: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: Spacing.four,
  },
  fact: { alignItems: 'center', gap: 2 },
  factLabel: { fontSize: 13 },
  factValue: { fontSize: 16, fontWeight: '700' },
  row: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  bullet: { fontSize: 16, lineHeight: 24, minWidth: 18, textAlign: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  stepButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepButtonText: { fontSize: 20, fontWeight: '600', lineHeight: 24 },
  servings: { fontSize: 18, fontWeight: '700', minWidth: 24, textAlign: 'center' },
  buttons: { flexDirection: 'row', gap: Spacing.two },
  flex: { flex: 1 },
  stepNumber: { fontSize: 16, fontWeight: '800', lineHeight: 24, minWidth: 18 },
  body: { flex: 1, fontSize: 16, lineHeight: 24 },
  link: { fontSize: 15 },
});
