import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Spacing, useTheme } from '@/constants/theme';
import { newRowId } from '@/lib/ingredient-rows';

export type StepRow = { id: string; text: string };

export const stepRows = (steps: readonly string[]): StepRow[] =>
  steps.map((text) => ({ id: newRowId(), text }));

/** The recipe form's steps: a numbered box per step, remove, and + for the next one. */
export function StepRows({
  rows,
  onChange,
}: {
  rows: StepRow[];
  onChange: (rows: StepRow[]) => void;
}) {
  const c = useTheme();
  const [justAdded, setJustAdded] = useState<string>();

  const add = () => {
    const row = { id: newRowId(), text: '' };
    setJustAdded(row.id);
    onChange([...rows, row]);
  };

  const input = [styles.input, { color: c.text, backgroundColor: c.card, borderColor: c.border }];
  const placeholder = c.textSecondary + '99';

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: c.text }]}>Steps</Text>
      {rows.map((r, i) => (
        <View key={r.id} style={styles.row}>
          <View style={[styles.num, { backgroundColor: c.chip }]}>
            <Text style={[styles.numText, { color: c.accent }]}>{i + 1}</Text>
          </View>
          <TextInput
            value={r.text}
            onChangeText={(t) => onChange(rows.map((x) => (x.id === r.id ? { ...x, text: t } : x)))}
            placeholder={i === 0 ? 'e.g. Preheat the oven to 180°C.' : 'Next step'}
            placeholderTextColor={placeholder}
            multiline
            autoFocus={r.id === justAdded}
            style={[input, styles.text]}
            accessibilityLabel={`Step ${i + 1}`}
          />
          <Pressable
            onPress={() => onChange(rows.filter((x) => x.id !== r.id))}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Remove step ${i + 1}`}
            style={styles.remove}>
            <Ionicons name="close" size={18} color={c.textSecondary} />
          </Pressable>
        </View>
      ))}

      <Pressable
        onPress={add}
        accessibilityRole="button"
        style={({ pressed }) => [styles.add, { opacity: pressed ? 0.7 : 1 }]}>
        <View style={[styles.plus, { backgroundColor: c.accent }]}>
          <Ionicons name="add" size={18} color={c.accentText} />
        </View>
        <Text style={[styles.addText, { color: c.accent }]}>Add step</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  label: { fontSize: 15, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  num: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  numText: { fontSize: 13, fontWeight: '800' },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 15,
  },
  text: { flex: 1, minWidth: 0, minHeight: 42, textAlignVertical: 'top' },
  remove: { marginTop: 11 },
  add: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: 4 },
  plus: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  addText: { fontSize: 15, fontWeight: '700' },
});
