import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Toast, type ToastMessage } from '@/components/toast';
import { Chip, confirm, Segmented } from '@/components/ui';
import { MaxContentWidth, SerifFont, Spacing, useTheme } from '@/constants/theme';
import { guessSection, SECTION_LABELS } from '@/lib/foods';
import { alwaysOnHand, isOptional, pantryHas } from '@/lib/pantry';
import { splitIngredients } from '@/lib/shopping';
import { STORAGE_LABELS, STORAGES } from '@/lib/pantry-storage';
import { useKitchen } from '@/store/kitchen';
import { useRecipes } from '@/store/recipes';
import { useShopping } from '@/store/shopping';

const capitalize = (s: string) => s.replace(/^./, (ch) => ch.toUpperCase());

/** One pantry item: where it's kept, how much there is, and recipes that use it. */
export default function IngredientScreen() {
  const c = useTheme();
  const { name: item = '' } = useLocalSearchParams<{ name: string }>();
  const {
    pantry,
    storageOf,
    setStorage,
    pantryInfo,
    setPantryAmount,
    setPantryLevel,
    removeFromPantry,
  } = useKitchen();
  const { recipes } = useRecipes();
  const { addExtras } = useShopping();
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState<ToastMessage>();
  const [draft, setDraft] = useState('');

  const info = pantryInfo[item];

  // Recipes that use it, the ones you have the most for first.
  const matches = useMemo(() => {
    const have = (n: string) => alwaysOnHand(n) || pantryHas(pantry, n);
    return recipes
      .map((recipe) => ({ recipe, lines: splitIngredients(recipe.ingredients) }))
      .filter(({ lines }) => lines.some((ing) => pantryHas([item], ing.name)))
      .map(({ recipe, lines }) => {
        const needed = lines.filter((ing) => !isOptional(ing));
        return {
          recipe,
          have: needed.filter((ing) => have(ing.name)).length,
          total: needed.length,
        };
      })
      .sort(
        (a, b) =>
          b.have / b.total - a.have / a.total || a.recipe.title.localeCompare(b.recipe.title),
      );
  }, [recipes, pantry, item]);

  const saveAmount = () => setPantryAmount(item, draft);

  // Plenty / Running low / Out: running low offers the shopping list, out moves it there.
  const onLevel = async (level: 'plenty' | 'low' | 'out') => {
    if (level === 'out') {
      const ok = await confirm(
        `Out of ${item}?`,
        'It will be taken out of your pantry and put on your shopping list.',
        'Yes, it’s out',
      );
      if (!ok) return;
      addExtras(item);
      removeFromPantry(item);
      router.back();
      return;
    }
    setPantryLevel(item, level);
    if (level === 'low') {
      setNote({
        title: `Running low on ${item}`,
        action: {
          label: 'Add to list',
          onPress: () => {
            addExtras(item);
            // The message closes itself after its button; show the confirmation after that.
            setTimeout(
              () => setNote({ title: `${capitalize(item)} is on your shopping list`, done: true }),
              0,
            );
          },
        },
      });
    }
  };

  const onDelete = async () => {
    if (await confirm(`Remove ${item}?`, 'It will be taken out of your pantry.', 'Remove')) {
      removeFromPantry(item);
      router.back();
    }
  };

  const headerRight = () => (
    <View style={styles.headerButtons}>
      <Pressable
        onPress={() => {
          addExtras(item);
          setNote({ title: `${capitalize(item)} is on your shopping list`, done: true });
        }}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Add to shopping list">
        <Ionicons name="cart-outline" size={23} color={c.text} />
      </Pressable>
      <Pressable
        onPress={onDelete}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Remove from pantry">
        <Ionicons name="trash-outline" size={22} color={c.text} />
      </Pressable>
      <Pressable
        onPress={() => {
          if (editing) saveAmount();
          else setDraft(info?.amount ?? '');
          setEditing(!editing);
        }}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Edit amount and place">
        <Ionicons name={editing ? 'checkmark' : 'pencil-outline'} size={22} color={c.text} />
      </Pressable>
    </View>
  );

  if (!pantry.includes(item)) {
    return (
      <View style={[styles.center, { backgroundColor: c.background }]}>
        <Stack.Screen options={{ title: '' }} />
        <Text style={{ color: c.textSecondary }}>This isn’t in your pantry anymore.</Text>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: c.background }]}>
      <Stack.Screen options={{ title: '', headerRight }} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.top, { backgroundColor: c.card, borderColor: c.border }]}>
          <Text style={[styles.title, { color: c.text }]}>{capitalize(item)}</Text>
          <Text style={[styles.where, { color: c.textSecondary }]}>
            {SECTION_LABELS[guessSection(item)]} in{' '}
            <Text style={{ color: c.text, fontWeight: '600' }}>
              {STORAGE_LABELS[storageOf(item)]}
            </Text>
          </Text>
          <View style={styles.stats}>
            <View style={[styles.stat, { borderLeftColor: c.border }]}>
              <Text style={[styles.statLabel, { color: c.textSecondary }]}>Amount</Text>
              {info?.amount ? (
                <Text style={[styles.statValue, { color: c.text }]}>{info.amount}</Text>
              ) : (
                <Pressable
                  onPress={() => {
                    setDraft('');
                    setEditing(true);
                  }}
                  accessibilityRole="button"
                  hitSlop={8}>
                  <Text style={[styles.statValue, { color: c.accent }]}>Add amount</Text>
                </Pressable>
              )}
            </View>
          </View>

          <View style={styles.level}>
            <Segmented
              value={info?.level ?? 'plenty'}
              onChange={(v) => void onLevel(v)}
              options={[
                { value: 'plenty', label: 'Plenty' },
                { value: 'low', label: 'Running low' },
                { value: 'out', label: 'Out' },
              ]}
            />
          </View>

          {editing ? (
            <View style={styles.editor}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                onBlur={saveAmount}
                onSubmitEditing={saveAmount}
                returnKeyType="done"
                placeholder="Amount, e.g. 300 g"
                placeholderTextColor={c.textSecondary}
                accessibilityLabel={`Amount of ${item}`}
                style={[
                  styles.input,
                  { color: c.text, borderColor: c.border, backgroundColor: c.background },
                ]}
              />
              <View style={styles.chips}>
                {STORAGES.map((s) => (
                  <Chip
                    key={s.id}
                    label={s.label}
                    selected={storageOf(item) === s.id}
                    onPress={() => setStorage(item, s.id)}
                  />
                ))}
              </View>
            </View>
          ) : null}
        </View>

        <Text style={[styles.heading, { color: c.text }]}>Let’s cook it!</Text>
        {matches.length ? (
          matches.map(({ recipe, have, total }) => (
            <Pressable
              key={recipe.id}
              onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: recipe.id } })}
              accessibilityRole="button"
              accessibilityLabel={`${recipe.title}, you have ${have} of ${total} ingredients`}
              style={({ pressed }) => [styles.match, { opacity: pressed ? 0.8 : 1 }]}>
              {recipe.photoUri ? (
                <Image source={{ uri: recipe.photoUri }} style={styles.thumb} contentFit="cover" />
              ) : (
                <View style={[styles.thumb, styles.placeholder, { backgroundColor: c.chip }]}>
                  <Text style={styles.placeholderEmoji}>🍽️</Text>
                </View>
              )}
              <View style={styles.matchText}>
                <Text style={[styles.matchTitle, { color: c.text }]} numberOfLines={2}>
                  {recipe.title}
                </Text>
                <View style={styles.badgeRow}>
                  <View
                    style={[styles.badge, { backgroundColor: have === total ? c.accent : c.chip }]}>
                    <Text
                      style={[styles.badgeText, { color: have === total ? c.accentText : c.text }]}>
                      {have}/{total}
                    </Text>
                  </View>
                  <Text style={[styles.small, { color: c.textSecondary }]}>Pantry match</Text>
                </View>
              </View>
            </Pressable>
          ))
        ) : (
          <Text style={[styles.small, { color: c.textSecondary }]}>
            None of your recipes use {item} yet.
          </Text>
        )}
      </ScrollView>
      <Toast message={note} onHide={() => setNote(undefined)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  headerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.four,
    paddingRight: Spacing.three,
  },
  content: {
    padding: Spacing.four,
    gap: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingBottom: Spacing.six * 2,
  },
  top: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 20,
    padding: Spacing.four,
    gap: Spacing.two,
  },
  title: { fontFamily: SerifFont, fontSize: 28, lineHeight: 34 },
  where: { fontSize: 15 },
  stats: { flexDirection: 'row', marginTop: Spacing.two, gap: Spacing.four },
  stat: { borderLeftWidth: 1, paddingLeft: Spacing.three, gap: 2, minWidth: 110 },
  statLabel: { fontSize: 13 },
  statValue: { fontSize: 18, fontWeight: '700' },
  level: { marginTop: Spacing.three },
  editor: { gap: Spacing.three, marginTop: Spacing.three },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
    fontSize: 16,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  heading: { fontFamily: SerifFont, fontSize: 24, marginTop: Spacing.three },
  match: { flexDirection: 'row', gap: Spacing.three, alignItems: 'center' },
  thumb: { width: 130, height: 96, borderRadius: 14, overflow: 'hidden' },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  placeholderEmoji: { fontSize: 36 },
  matchText: { flex: 1, gap: Spacing.two },
  matchTitle: { fontSize: 17, fontWeight: '600', lineHeight: 22 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  badge: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2 },
  badgeText: { fontSize: 13, fontWeight: '700' },
  small: { fontSize: 14 },
});
