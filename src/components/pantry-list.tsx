import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { AddBox } from '@/components/add-box';
import { Button, Chip } from '@/components/ui';
import { MaxContentWidth, Spacing, useTheme } from '@/constants/theme';
import { STORAGE_LABELS, STORAGES, type PantryStorage } from '@/lib/pantry-storage';
import { useKitchen } from '@/store/kitchen';

type Filter = 'all' | PantryStorage;

/** "Added today", "1 day in", "11 days in". */
function daysIn(added: number | undefined, now = Date.now()): string | undefined {
  if (added === undefined) return undefined;
  const days = Math.floor((now - added) / 86_400_000);
  return days <= 0 ? 'Added today' : `${days} day${days === 1 ? '' : 's'} in`;
}

/**
 * The pantry: what you have at home, by where it's kept (fridge, freezer, dry pantry), with
 * how much there is and how long it's been there. Tap an item to change its amount or place.
 * `onSeeRecipes` shows a "What can I make" button at the top.
 */
export function PantryList({ onSeeRecipes }: { onSeeRecipes?: () => void }) {
  const c = useTheme();
  const {
    pantry,
    addToPantry,
    removeFromPantry,
    storageOf,
    setStorage,
    pantryInfo,
    setPantryAmount,
  } = useKitchen();
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<string>();
  const [text, setText] = useState('');
  const [message, setMessage] = useState<string>();

  const sorted = useMemo(() => [...pantry].sort((a, b) => a.localeCompare(b)), [pantry]);
  const counts = useMemo(() => {
    const n: Record<Filter, number> = { all: pantry.length, fridge: 0, freezer: 0, dry: 0 };
    for (const item of pantry) n[storageOf(item)]++;
    return n;
  }, [pantry, storageOf]);
  const shown = filter === 'all' ? sorted : sorted.filter((item) => storageOf(item) === filter);

  const add = () => {
    if (!text.trim()) return;
    const added = addToPantry(text);
    setMessage(added ? undefined : 'Already in your pantry.');
    setText('');
  };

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
      <FlatList
        data={shown}
        keyExtractor={(item) => item}
        ListHeaderComponent={header}
        renderItem={({ item }) => {
          const info = pantryInfo[item];
          const since = daysIn(info?.added);
          const where = storageOf(item);
          return (
            <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
              <Pressable
                onPress={() => setEditing(editing === item ? undefined : item)}
                accessibilityRole="button"
                accessibilityLabel={`${item}${info?.amount ? `, ${info.amount}` : ''}, ${STORAGE_LABELS[where]}`}
                accessibilityHint="Change the amount or where it's kept"
                style={styles.row}>
                <View style={styles.flex}>
                  <Text style={[styles.name, { color: c.text }]} numberOfLines={1}>
                    {item}
                  </Text>
                  {since ? (
                    <Text style={[styles.small, { color: c.textSecondary }]}>{since}</Text>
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
              {editing === item ? (
                <View style={[styles.editor, { borderTopColor: c.border }]}>
                  <TextInput
                    defaultValue={info?.amount ?? ''}
                    onEndEditing={(e) => setPantryAmount(item, e.nativeEvent.text)}
                    onSubmitEditing={(e) => setPantryAmount(item, e.nativeEvent.text)}
                    placeholder="Amount, e.g. 2 kg"
                    placeholderTextColor={c.textSecondary}
                    accessibilityLabel={`Amount of ${item}`}
                    style={[
                      styles.amountInput,
                      { color: c.text, borderColor: c.border, backgroundColor: c.background },
                    ]}
                  />
                  <View style={styles.chips}>
                    {STORAGES.map((s) => (
                      <Chip
                        key={s.id}
                        label={s.label}
                        selected={where === s.id}
                        onPress={() => setStorage(item, s.id)}
                      />
                    ))}
                  </View>
                  <Pressable
                    onPress={() => {
                      setEditing(undefined);
                      removeFromPantry(item);
                    }}
                    accessibilityRole="button"
                    style={styles.remove}>
                    <Ionicons name="trash-outline" size={16} color={c.danger} />
                    <Text style={[styles.removeText, { color: c.danger }]}>Remove from pantry</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          );
        }}
        ListEmptyComponent={
          <Text style={[styles.empty, { color: c.textSecondary }]}>
            {pantry.length ? 'Nothing here yet.' : 'Your pantry is empty.'}
          </Text>
        }
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
      />
    </View>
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
