import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/ui';
import { Spacing, useTheme } from '@/constants/theme';
import { useKitchen } from '@/store/kitchen';
import { useShopping } from '@/store/shopping';

type Mark = 'low' | 'out';

/**
 * After cooking: "Used anything up?" lists the pantry items the recipe used. Tap Running low or
 * Out on any of them; Out takes it out of the pantry and puts it on the shopping list.
 */
export function UsedUpSheet({
  visible,
  items,
  onDone,
}: {
  visible: boolean;
  /** Pantry items the recipe used. */
  items: string[];
  onDone: () => void;
}) {
  const c = useTheme();
  const { setPantryLevel, removeFromPantry } = useKitchen();
  const { addExtras } = useShopping();
  const [marks, setMarks] = useState<Record<string, Mark>>({});

  const toggle = (item: string, mark: Mark) =>
    setMarks((prev) => {
      const next = { ...prev };
      if (next[item] === mark) delete next[item];
      else next[item] = mark;
      return next;
    });

  const save = () => {
    const out = Object.keys(marks).filter((i) => marks[i] === 'out');
    for (const [item, mark] of Object.entries(marks)) {
      if (mark === 'low') setPantryLevel(item, 'low');
      else removeFromPantry(item);
    }
    if (out.length) addExtras(out.join('\n'));
  };

  const count = Object.keys(marks).length;
  const allOut = items.length > 0 && items.every((i) => marks[i] === 'out');

  return (
    <BottomSheet
      visible={visible}
      title="Used anything up?"
      onClose={onDone}
      titleAction={
        items.length > 1 ? (
          // Everything was used up (a recipe you bought for): one tap instead of one per row.
          <Pressable
            onPress={() =>
              setMarks(allOut ? {} : Object.fromEntries(items.map((i) => [i, 'out' as const])))
            }
            hitSlop={10}
            accessibilityRole="button">
            <Text style={[styles.allOut, { color: c.accent }]}>
              {allOut ? 'Clear all' : 'All out'}
            </Text>
          </Pressable>
        ) : undefined
      }>
      {(close) => (
        <View style={styles.body}>
          <Text style={[styles.hint, { color: c.textSecondary }]}>
            Tap what’s running low or finished. Finished things go on your shopping list.
          </Text>
          <ScrollView style={styles.list}>
            {items.map((item) => (
              <View key={item} style={[styles.row, { borderBottomColor: c.border }]}>
                <Text style={[styles.name, { color: c.text }]} numberOfLines={1}>
                  {item}
                </Text>
                {(['low', 'out'] as const).map((mark) => {
                  const on = marks[item] === mark;
                  return (
                    <Pressable
                      key={mark}
                      onPress={() => toggle(item, mark)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={`${item}: ${mark === 'low' ? 'running low' : 'out'}`}
                      style={[
                        styles.pill,
                        on
                          ? { backgroundColor: c.accent, borderColor: c.accent }
                          : { backgroundColor: c.card, borderColor: c.border },
                      ]}>
                      <Text style={[styles.pillText, { color: on ? c.accentText : c.text }]}>
                        {mark === 'low' ? 'Running low' : 'Out'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </ScrollView>
          <Button
            label={count ? `Save ${count}` : 'Nothing used up'}
            variant={count ? 'primary' : 'secondary'}
            onPress={() => {
              if (count) save();
              close();
            }}
          />
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.three, paddingTop: Spacing.one },
  hint: { fontSize: 14, lineHeight: 20 },
  allOut: { fontSize: 15, fontWeight: '700' },
  list: { maxHeight: 360 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  name: { flex: 1, fontSize: 16, textTransform: 'capitalize' },
  pill: { borderWidth: 1, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12 },
  pillText: { fontSize: 13, fontWeight: '600' },
});
