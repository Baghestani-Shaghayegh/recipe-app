import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { AddBox } from '@/components/add-box';
import { useItemSuggestions } from '@/components/item-suggestions';
import { Toast, type ToastMessage } from '@/components/toast';
import { Button, confirm } from '@/components/ui';
import { MaxContentWidth, Spacing, useTheme } from '@/constants/theme';
import { STORAGE_LABELS, STORAGES, type PantryStorage } from '@/lib/pantry-storage';
import { useKitchen } from '@/store/kitchen';

type Filter = 'all' | PantryStorage;

/**
 * The pantry: what you have at home, by where it's kept (fridge, freezer, dry pantry), with
 * how much there is. Tapping an item opens it.
 * `onSeeRecipes` shows a "What can I make" button at the top.
 */
export function PantryList({ onSeeRecipes }: { onSeeRecipes?: () => void }) {
  const c = useTheme();
  const { pantry, addToPantry, storageOf, pantryInfo, removePantryItems, restorePantry } =
    useKitchen();
  const [note, setNote] = useState<ToastMessage>();
  const [filter, setFilter] = useState<Filter>('all');
  const [text, setText] = useState('');
  const [message, setMessage] = useState<string>();
  const suggest = useItemSuggestions(pantry);

  const sorted = useMemo(() => [...pantry].sort((a, b) => a.localeCompare(b)), [pantry]);
  const counts = useMemo(() => {
    const n: Record<Filter, number> = { all: pantry.length, fridge: 0, freezer: 0, dry: 0 };
    for (const item of pantry) n[storageOf(item)]++;
    return n;
  }, [pantry, storageOf]);
  const shown = filter === 'all' ? sorted : sorted.filter((item) => storageOf(item) === filter);

  const add = (value = text) => {
    if (!value.trim()) return;
    const added = addToPantry(value);
    setMessage(added ? undefined : 'Already in your pantry.');
    setText('');
  };

  // Swipe a row left to remove it; the message offers Undo.
  const removeOne = (item: string) => {
    const snap = removePantryItems([item]);
    setNote({
      title: `Removed ${item}`,
      action: { label: 'Undo', onPress: () => restorePantry(snap) },
    });
  };

  const removeAll = async () => {
    const ok = await confirm(
      'Remove everything?',
      `All ${pantry.length} item${pantry.length === 1 ? '' : 's'} will be taken out of your pantry.`,
      'Remove all',
    );
    if (!ok) return;
    const snap = removePantryItems(pantry);
    setNote({
      title: 'Pantry emptied',
      action: { label: 'Undo', onPress: () => restorePantry(snap) },
    });
  };

  const headerRight = () =>
    pantry.length ? (
      <Pressable onPress={removeAll} hitSlop={8} accessibilityRole="button">
        <Text style={[styles.headerButton, { color: c.accent }]}>Remove all</Text>
      </Pressable>
    ) : null;

  const tabs: { id: Filter; label: string }[] = [{ id: 'all', label: 'All' }, ...STORAGES];

  const header = (
    <View style={styles.header}>
      {onSeeRecipes ? (
        <Button label="What can I make" onPress={onSeeRecipes} disabled={!pantry.length} />
      ) : null}
      <AddBox
        value={text}
        onChangeText={(t) => {
          setText(t);
          setMessage(undefined);
        }}
        onSubmit={add}
        placeholder="Add to pantry, e.g. 2 kg rice"
        label="Add to pantry"
        suggest={suggest}
      />
      {message ? <Text style={[styles.message, { color: c.textSecondary }]}>{message}</Text> : null}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={[styles.tabsScroller, { borderBottomColor: c.border }]}
        contentContainerStyle={styles.tabs}>
        {tabs.map((t) => {
          const active = filter === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => setFilter(t.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${t.label}, ${counts[t.id]}`}
              style={[styles.tab, active && { borderBottomColor: c.accent }]}>
              <Text style={[styles.tabText, { color: active ? c.accent : c.textSecondary }]}>
                {t.label}
              </Text>
              <View style={[styles.count, { backgroundColor: active ? c.accent : c.chip }]}>
                <Text
                  style={[styles.countText, { color: active ? c.accentText : c.textSecondary }]}>
                  {counts[t.id]}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: c.background }]}>
      <Tabs.Screen options={{ headerRight }} />
      <FlatList
        data={shown}
        keyExtractor={(item) => item}
        ListHeaderComponent={header}
        renderItem={({ item }) => {
          const info = pantryInfo[item];
          const where = storageOf(item);
          return (
            <ReanimatedSwipeable
              key={item}
              friction={1.5}
              rightThreshold={60}
              overshootRight={false}
              containerStyle={styles.swipe}
              onSwipeableOpen={() => removeOne(item)}
              renderRightActions={(_progress, translation) => (
                <RemoveAction translation={translation} />
              )}>
              <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
                <Pressable
                  onPress={() =>
                    router.push({ pathname: '/ingredient/[name]', params: { name: item } })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`${item}${info?.amount ? `, ${info.amount}` : ''}, ${STORAGE_LABELS[where]}`}
                  accessibilityHint="Opens it, with recipes that use it"
                  style={styles.row}>
                  <View style={styles.flex}>
                    <Text style={[styles.name, { color: c.text }]} numberOfLines={1}>
                      {item}
                    </Text>
                    {info?.level === 'low' ? (
                      <Text style={[styles.small, styles.low, { color: c.accent }]}>
                        Running low
                      </Text>
                    ) : null}
                  </View>
                  <View style={styles.right}>
                    {info?.amount ? (
                      <Text style={[styles.amount, { color: c.text }]}>{info.amount}</Text>
                    ) : null}
                    <Text style={[styles.small, { color: c.textSecondary }]}>
                      {STORAGE_LABELS[where]}
                    </Text>
                  </View>
                </Pressable>
              </View>
            </ReanimatedSwipeable>
          );
        }}
        ListEmptyComponent={
          <Text style={[styles.empty, { color: c.textSecondary }]}>
            {pantry.length
              ? 'Nothing here yet.'
              : 'Your pantry is empty.\nAdd what you have at home, e.g. eggs, rice, 2 kg chicken.'}
          </Text>
        }
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
      />
      <Toast message={note} onHide={() => setNote(undefined)} />
    </View>
  );
}

/** The red Remove behind a row, shown only while it's being swiped (not at its round corners). */
function RemoveAction({ translation }: { translation: SharedValue<number> }) {
  const c = useTheme();
  const style = useAnimatedStyle(() => ({ opacity: translation.value < -2 ? 1 : 0 }));
  return (
    <Animated.View style={[styles.removeAction, { backgroundColor: c.danger }, style]}>
      <Ionicons name="trash-outline" size={20} color="#fff" />
      <Text style={styles.removeActionText}>Remove</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: {
    padding: Spacing.four,
    gap: Spacing.two,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  header: { gap: Spacing.three, marginBottom: Spacing.two },
  message: { fontSize: 14 },
  // Tabs run to the screen edges so they scroll under them.
  tabsScroller: { marginHorizontal: -Spacing.four, borderBottomWidth: StyleSheet.hairlineWidth },
  tabs: { paddingHorizontal: Spacing.four, gap: Spacing.four },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: Spacing.two + 2,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabText: { fontSize: 15, fontWeight: '600' },
  count: { minWidth: 24, paddingHorizontal: 7, paddingVertical: 1, borderRadius: 999 },
  countText: { fontSize: 12, fontWeight: '700', textAlign: 'center' },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16 },
  headerButton: { fontSize: 16, fontWeight: '600', paddingHorizontal: Spacing.three },
  swipe: { borderRadius: 16 },
  removeAction: {
    width: 96,
    marginLeft: Spacing.two,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  removeActionText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  flex: { flex: 1, gap: 2 },
  name: { fontSize: 16, fontWeight: '600', textTransform: 'capitalize' },
  small: { fontSize: 13 },
  low: { fontWeight: '600' },
  right: { alignItems: 'flex-end', gap: 2 },
  amount: { fontSize: 16, fontWeight: '600' },
  editor: {
    borderTopWidth: StyleSheet.hairlineWidth,
    padding: Spacing.three,
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  amountInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
    fontSize: 16,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  remove: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  removeText: { fontSize: 14, fontWeight: '600' },
  empty: { fontSize: 15, textAlign: 'center', paddingVertical: Spacing.five },
});
