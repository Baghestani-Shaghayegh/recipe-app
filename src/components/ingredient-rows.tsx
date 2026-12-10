import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useItemSuggestions } from '@/components/item-suggestions';
import { Spacing, useTheme } from '@/constants/theme';
import { newRowId, withUnitChip, type IngredientRow } from '@/lib/ingredient-rows';

const UNITS = ['g', 'kg', 'ml', 'cup', 'tbsp', 'tsp', 'can', 'pinch'];
const NO_EXCLUDE: string[] = [];

/**
 * The recipe form's ingredients: a row per ingredient with an Amount box, an Ingredient box
 * (with name chips as you type), an Optional toggle and remove. + adds the next row.
 */
export function IngredientRows({
  rows,
  onChange,
}: {
  rows: IngredientRow[];
  onChange: (rows: IngredientRow[]) => void;
}) {
  const c = useTheme();
  const suggest = useItemSuggestions(NO_EXCLUDE);
  const [focus, setFocus] = useState<{ id: string; field: 'amount' | 'name' }>();
  const [justAdded, setJustAdded] = useState<string>();

  const update = (id: string, patch: Partial<IngredientRow>) =>
    onChange(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const add = () => {
    const row = { id: newRowId(), amount: '', name: '', optional: false };
    setJustAdded(row.id);
    onChange([...rows, row]);
  };
  const remove = (id: string) => onChange(rows.filter((r) => r.id !== id));

  const input = [styles.input, { color: c.text, backgroundColor: c.card, borderColor: c.border }];
  const focused = { borderColor: c.accent };
  const placeholder = c.textSecondary + '99';

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: c.text }]}>Ingredients</Text>
      <Text style={[styles.hint, { color: c.textSecondary }]}>
        Tap Optional on anything you can leave out, like a garnish.
      </Text>

      {rows.map((r) => {
        const names =
          focus?.id === r.id && focus.field === 'name' ? suggest(r.name).slice(0, 4) : [];
        const showUnits = focus?.id === r.id && focus.field === 'amount';
        return (
          <View key={r.id} style={styles.item}>
            <View style={styles.row}>
              <TextInput
                value={r.amount}
                onChangeText={(t) => update(r.id, { amount: t })}
                onFocus={() => setFocus({ id: r.id, field: 'amount' })}
                placeholder="Amount"
                placeholderTextColor={placeholder}
                autoFocus={r.id === justAdded}
                style={[input, styles.amount, showUnits && focused]}
                accessibilityLabel="Amount"
              />
              <TextInput
                value={r.name}
                onChangeText={(t) => update(r.id, { name: t })}
                onFocus={() => setFocus({ id: r.id, field: 'name' })}
                placeholder="Ingredient"
                placeholderTextColor={placeholder}
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => r.name.trim() && add()}
                style={[input, styles.name, names.length > 0 && focused]}
                accessibilityLabel="Ingredient"
              />
              <Pressable
                onPress={() => update(r.id, { optional: !r.optional })}
                accessibilityRole="switch"
                accessibilityState={{ checked: r.optional }}
                accessibilityLabel={`${r.name || 'Ingredient'}: optional`}
                hitSlop={4}
                style={[
                  styles.optional,
                  {
                    backgroundColor: r.optional ? c.accent : c.card,
                    borderColor: r.optional ? c.accent : c.border,
                  },
                ]}>
                <Text
                  style={[
                    styles.optionalText,
                    { color: r.optional ? c.accentText : c.textSecondary },
                  ]}>
                  Optional
                </Text>
              </Pressable>
              <Pressable
                onPress={() => remove(r.id)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${r.name || 'ingredient'}`}>
                <Ionicons name="close" size={18} color={c.textSecondary} />
              </Pressable>
            </View>
            {/* A row of chips under the box, not a drop-down. */}
            {names.length ? (
              <View style={[styles.chips, styles.nameChips]}>
                {names.map((n) => (
                  <SmallChip key={n} label={n} onPress={() => update(r.id, { name: n })} />
                ))}
              </View>
            ) : null}
            {showUnits ? (
              <View style={styles.chips}>
                {UNITS.map((u) => (
                  <SmallChip
                    key={u}
                    label={u}
                    onPress={() => update(r.id, { amount: withUnitChip(r.amount, u) })}
                  />
                ))}
              </View>
            ) : null}
          </View>
        );
      })}

      <Pressable
        onPress={add}
        accessibilityRole="button"
        style={({ pressed }) => [styles.add, { opacity: pressed ? 0.7 : 1 }]}>
        <View style={[styles.plus, { backgroundColor: c.accent }]}>
          <Ionicons name="add" size={18} color={c.accentText} />
        </View>
        <Text style={[styles.addText, { color: c.accent }]}>Add ingredient</Text>
      </Pressable>
    </View>
  );
}

function SmallChip({ label, onPress }: { label: string; onPress: () => void }) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.7 : 1 },
      ]}>
      <Text style={[styles.chipText, { color: c.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  label: { fontSize: 15, fontWeight: '600' },
  hint: { fontSize: 13 },
  item: { gap: Spacing.one },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 15,
  },
  amount: { width: 84 },
  name: { flex: 1, minWidth: 0 },
  optional: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 6 },
  optionalText: { fontSize: 12, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  nameChips: { marginLeft: 84 + Spacing.two },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { fontSize: 13, fontWeight: '600' },
  add: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: 4 },
  plus: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  addText: { fontSize: 15, fontWeight: '700' },
});
