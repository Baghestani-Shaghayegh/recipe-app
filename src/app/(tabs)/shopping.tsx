import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AddBox } from '@/components/add-box';
import { useItemSuggestions } from '@/components/item-suggestions';
import { Toast, type ToastMessage } from '@/components/toast';
import { Button, confirm, SectionTitle } from '@/components/ui';
import { Features } from '@/constants/features';
import { MaxContentWidth, Spacing, useTheme } from '@/constants/theme';
import { guessSection, SECTION_LABELS, STORE_SECTIONS } from '@/lib/foods';
import { newPantryItems, pantryHas } from '@/lib/pantry';
import { dateKey } from '@/lib/plan';
import {
  buildShoppingList,
  shoppingKey,
  shoppingListText,
  shoppingRecipes,
  splitAmount,
  type ShoppingItem,
} from '@/lib/shopping';
import { useKitchen } from '@/store/kitchen';
import { usePlan } from '@/store/plan';
import { useRecipes } from '@/store/recipes';
import { extraKey, useShopping } from '@/store/shopping';

export default function ShoppingScreen() {
  const c = useTheme();
  const { recipes } = useRecipes();
  const { makeNext, pantry, addToPantry, removeFromPantry, toggleMakeNext } = useKitchen();
  const {
    extras,
    addExtras,
    removeExtra,
    clearChecked,
    isChecked,
    toggleChecked,
    planned,
    removePlanned,
    skipped,
    skipItem,
    clearSkipped,
  } = useShopping();
  const { unmarkShopped, batches } = usePlan();
  const [text, setText] = useState('');
  const [note, setNote] = useState<ToastMessage>();

  // Meals added from the plan and Make next recipes make one list: each ingredient once, with
  // the amounts added up, and nothing that's in the pantry.
  const sources = useMemo(
    () =>
      shoppingRecipes(
        makeNext,
        planned,
        new Map(recipes.map((r) => [r.id, r])),
        dateKey(new Date()),
        // A meal prep batch is bought for all its servings.
        (p) => batches.find((b) => b.cookDay === p.day && b.recipeId === p.recipeId)?.servings,
      ),
    [recipes, makeNext, planned, batches],
  );
  // Items taken off with ✕ stay off until shopping is done.
  const items = useMemo(
    () => buildShoppingList(sources, pantry).filter((i) => !skipped.includes(i.key)),
    [sources, pantry, skipped],
  );
  // Items taken off with ✕ stay off while their meals are on the list; once nothing is left to
  // shop for, they're forgotten so a later plan lists them again.
  useEffect(() => {
    if (!sources.length && skipped.length) clearSkipped();
  }, [sources.length, skipped.length, clearSkipped]);
  // Each recipe once, for the "Shopping for" chips.
  const queue = [...new Map(sources.map((r) => [r.id, r])).values()];
  const stopShopping = (recipeId: string) => {
    if (planned.some((p) => p.recipeId === recipeId)) {
      removePlanned(recipeId);
      unmarkShopped(recipeId);
    }
    if (makeNext.some((m) => m.recipeId === recipeId)) toggleMakeNext(recipeId);
  };

  // Lists from an earlier version may hold plan ingredients as separate rows; they're shown in
  // their store section unless the pantry has them or the list already does.
  const itemKeys = new Set(items.map((i) => i.key));
  // Everything shows in one list by store section; things you type are sorted by their name.
  const listExtras = extras
    .filter((e) => !e.section || (!pantryHas(pantry, e.name) && !itemKeys.has(shoppingKey(e.name))))
    .map((e) => ({ ...e, section: e.section ?? guessSection(e.name) }));
  type ListExtra = (typeof listExtras)[number];
  // Suggestions while typing leave out what's already on the list.
  const suggest = useItemSuggestions([
    ...items.map((i) => i.name),
    ...listExtras.map((e) => e.name),
  ]);

  /**
   * Puts bought things away: food goes into the pantry (which takes it off the list), anything
   * else just comes off. The message offers Undo.
   */
  const bought = (bought: ShoppingItem[], removed: ListExtra[]) => {
    const names = bought.map((i) => i.name);
    // With how much was bought ("2 cans canned kidney beans"), so the pantry knows the amount.
    const withAmount = bought.map((i) =>
      i.quantity && !i.quantity.includes('+') ? `${i.quantity} ${i.name}` : i.name,
    );
    const food = [
      ...withAmount,
      ...removed.filter((e) => e.section !== 'Other').map((e) => e.name),
    ];
    // New to the pantry, by name (for the message and Undo).
    const fresh = newPantryItems(
      pantry,
      [
        ...names,
        ...removed.filter((e) => e.section !== 'Other').map((e) => splitAmount(e.name).name),
      ]
        .map((n) => n.toLowerCase())
        .join('\n'),
    );
    // Everything bought goes through the pantry, so things you were running low on are restocked.
    if (food.length) addToPantry(food.join('\n'));
    removed.forEach((e) => removeExtra(e.id));
    clearChecked();
    const count = names.length + removed.length;
    const first = (names[0] ?? removed[0]?.name ?? '').replace(/^./, (ch) => ch.toUpperCase());
    const shown = fresh.length || count;
    setNote({
      title:
        count === 1
          ? fresh.length
            ? `${first} is in your pantry`
            : `${first} ticked off`
          : `${shown} item${shown === 1 ? '' : 's'} ${fresh.length ? 'added to your pantry' : 'ticked off'}`,
      done: true,
      action: {
        label: 'Undo',
        onPress: () => {
          fresh.forEach(removeFromPantry);
          if (removed.length) addExtras(removed.map((e) => e.name).join('\n'));
        },
      },
    });
  };

  // Ticking puts an item in your cart; the button at the bottom puts the cart (or, with nothing
  // ticked, everything) in the pantry.
  const inCart = (key: string) => isChecked(key);
  const cartItems = items.filter((i) => inCart(i.key));
  const cartExtras = listExtras.filter((e) => inCart(extraKey(e.id)));
  const cartCount = cartItems.length + cartExtras.length;
  const total = items.length + listExtras.length;
  const toBuy = total - cartCount;
  const putAway = () => (cartCount ? bought(cartItems, cartExtras) : bought(items, listExtras));
  const putAwayLabel =
    !cartCount || cartCount === total ? `Add all ${total} to pantry` : `Add ${cartCount} to pantry`;

  // Something already on the list isn't added a second time.
  const add = (value = text) => {
    if (!value.trim()) return;
    const onList = new Set([...itemKeys, ...extras.map((e) => shoppingKey(e.name))]);
    const names = value
      .split(/[,\n]/)
      .map((t) => t.trim())
      .filter(Boolean);
    const fresh = names.filter((n) => !onList.has(shoppingKey(n)));
    const already = names.filter((n) => onList.has(shoppingKey(n)));
    if (fresh.length) addExtras(fresh.join('\n'));
    if (already.length) setNote(`Already on your list: ${already.join(', ')}`);
    setText('');
  };

  const copyList = async () => {
    // What to buy, with how much.
    const left = [
      ...items
        .filter((i) => !isChecked(i.key))
        .map((i) => ({ name: i.name, quantity: i.quantity, section: i.section })),
      ...listExtras
        .filter((e) => !isChecked(extraKey(e.id)))
        .map((e) => ({ name: e.name, section: e.section })),
    ];
    if (!left.length) return setNote('Nothing left to buy.');
    try {
      await Clipboard.setStringAsync(shoppingListText(left, STORE_SECTIONS));
      setNote({
        title: 'Copied the list',
        detail: 'Paste it into a message or your notes',
        done: true,
      });
    } catch {
      setNote('Couldn’t copy the list.');
    }
  };

  const headerRight = () => (
    <Pressable onPress={copyList} hitSlop={8} accessibilityRole="button">
      <Text style={[styles.headerButton, { color: c.accent }]}>Copy</Text>
    </Pressable>
  );

  const nothingPlanned = !queue.length && !listExtras.length;

  // Empties the whole list: the recipes and plan meals it was made from, and typed items.
  const clearList = async () => {
    if (
      !(await confirm('Clear the shopping list?', 'Everything on it will be removed.', 'Clear'))
    ) {
      return;
    }
    queue.forEach((r) => stopShopping(r.id));
    extras.forEach((e) => removeExtra(e.id));
    clearChecked();
    clearSkipped();
  };

  return (
    <View style={[styles.screen, { backgroundColor: c.background }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Tabs.Screen options={{ headerRight }} />

        <AddBox
          value={text}
          onChangeText={setText}
          onSubmit={add}
          placeholder="Add an item, e.g. tomatoes"
          label="Add an item"
          suggest={suggest}
        />

        {items.length || listExtras.length ? (
          <View style={styles.summary}>
            <Text style={[styles.summaryText, { color: c.textSecondary }]}>
              {toBuy ? `${toBuy} item${toBuy === 1 ? '' : 's'} to buy` : 'Everything’s ticked'}
            </Text>
            <Pressable onPress={clearList} hitSlop={8} accessibilityRole="button">
              <Text style={[styles.summaryText, styles.clearText, { color: c.accent }]}>
                Clear list
              </Text>
            </Pressable>
          </View>
        ) : null}

        {nothingPlanned ? (
          <View style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: c.text }]}>Nothing to buy yet</Text>
            <Text style={[styles.emptyText, { color: c.textSecondary }]}>
              {Features.mealPlan
                ? 'Plan meals, or tap + on a recipe’s ingredients.'
                : 'Tap + on a recipe’s ingredients.'}
            </Text>
            <Button
              label={Features.mealPlan ? 'Plan meals' : 'Find something to cook'}
              variant="secondary"
              onPress={() =>
                router.navigate(Features.mealPlan ? '/plan' : Features.cookTab ? '/cook' : '/')
              }
            />
          </View>
        ) : null}

        {queue.length && !items.length ? (
          <Text style={[styles.emptyText, { color: c.textSecondary }]}>
            All bought. Everything’s in your pantry.
          </Text>
        ) : null}

        {STORE_SECTIONS.map((section) => {
          const sectionItems = items.filter((i) => i.section === section);
          const sectionExtras = listExtras.filter((e) => e.section === section);
          if (!sectionItems.length && !sectionExtras.length) return null;
          return (
            <View key={section} style={styles.section}>
              <SectionTitle>{SECTION_LABELS[section]}</SectionTitle>
              {sectionItems.map((item) => (
                <ItemRow
                  key={item.key}
                  label={item.name}
                  amount={item.quantity}
                  detail={`for ${item.recipes.join(', ')}`}
                  checked={inCart(item.key)}
                  onToggle={() => toggleChecked(item.key)}
                  onRemove={() => skipItem(item.key)}
                />
              ))}
              {sectionExtras.map((e) => (
                <ItemRow
                  key={e.id}
                  label={splitAmount(e.name).name}
                  amount={splitAmount(e.name).quantity}
                  detail={e.recipes?.length ? `for ${e.recipes.join(', ')}` : undefined}
                  checked={inCart(extraKey(e.id))}
                  onToggle={() => toggleChecked(extraKey(e.id))}
                  onRemove={() => removeExtra(e.id)}
                />
              ))}
            </View>
          );
        })}

        {total ? (
          <View style={styles.listActions}>
            <Button label={putAwayLabel} onPress={putAway} />
          </View>
        ) : null}
      </ScrollView>
      <Toast message={note} onHide={() => setNote(undefined)} />
    </View>
  );
}

function ItemRow({
  label,
  amount,
  detail,
  checked,
  onToggle,
  onRemove,
}: {
  label: string;
  /** How much to buy, e.g. "2 cans". */
  amount?: string;
  detail?: string;
  /** In your cart. */
  checked: boolean;
  onToggle: () => void;
  onRemove?: () => void;
}) {
  const c = useTheme();
  return (
    <View style={[styles.item, { borderBottomColor: c.border }]}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={label}
        style={styles.itemMain}>
        <Ionicons
          name={checked ? 'checkbox' : 'square-outline'}
          size={24}
          color={checked ? c.accent : c.textSecondary}
        />
        <View style={styles.itemText}>
          <Text
            style={[
              styles.itemLabel,
              { color: checked ? c.textSecondary : c.text },
              checked && styles.done,
            ]}>
            {label}
            {amount ? (
              <Text style={[styles.amount, { color: c.textSecondary }]}>{`  ·  ${amount}`}</Text>
            ) : null}
          </Text>
          {detail ? (
            <Text style={[styles.itemDetail, { color: c.textSecondary }]} numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {onRemove ? (
        <Pressable
          onPress={onRemove}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${label}`}>
          <Ionicons name="close-circle" size={22} color={c.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  listActions: { marginTop: Spacing.two },
  amount: { fontWeight: '600' },
  screen: { flex: 1 },
  forRecipes: { gap: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  headerButton: { fontSize: 17, fontWeight: '600', paddingHorizontal: Spacing.four },
  content: {
    padding: Spacing.four,
    gap: Spacing.four,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingBottom: Spacing.six,
  },
  summary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: -Spacing.two,
  },
  summaryText: { fontSize: 14 },
  clearText: { fontWeight: '600' },
  note: { fontSize: 14, lineHeight: 20 },
  section: { gap: Spacing.one },
  empty: { alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.five },
  emptyTitle: { fontSize: 20, fontWeight: '700' },
  emptyText: { fontSize: 15, textAlign: 'center', lineHeight: 21, maxWidth: 360 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  itemMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: 10,
  },
  itemText: { flex: 1, gap: 2 },
  itemLabel: { fontSize: 16 },
  itemDetail: { fontSize: 13 },
  done: { textDecorationLine: 'line-through' },
});
