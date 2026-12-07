import Ionicons from '@expo/vector-icons/Ionicons';
import { Platform, Pressable, StyleSheet, TextInput, type TextStyle, View } from 'react-native';

import { Chip } from '@/components/ui';

import { Spacing, useTheme } from '@/constants/theme';
import { completeTyping } from '@/lib/item-suggest';

// The box's border shows focus; the browser's own outline is turned off.
const NO_WEB_OUTLINE = (
  Platform.OS === 'web' ? { outlineStyle: 'none' } : null
) as TextStyle | null;

/**
 * One rounded box for adding things to a list (Shopping, Pantry): a + icon, the text, and a
 * round send button that shows up while typing. With `suggest`, matching names show under it
 * as chips; tapping one completes what's being typed (keeping the amount) and adds it.
 */
export function AddBox({
  value,
  onChangeText,
  onSubmit,
  placeholder,
  label,
  suggest,
}: {
  value: string;
  onChangeText: (text: string) => void;
  /** Called with the completed text when a suggestion is tapped. */
  onSubmit: (text?: string) => void;
  placeholder: string;
  /** Read out by screen readers, e.g. "Add to pantry". */
  label: string;
  suggest?: (text: string) => string[];
}) {
  const c = useTheme();
  const suggestions = suggest?.(value) ?? [];
  return (
    <View style={styles.wrap}>
      <View style={[styles.box, { backgroundColor: c.card, borderColor: c.border }]}>
        <Ionicons name="add-circle-outline" size={22} color={c.textSecondary} />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          onSubmitEditing={() => onSubmit()}
          submitBehavior="submit"
          returnKeyType="done"
          placeholder={placeholder}
          placeholderTextColor={c.textSecondary}
          autoCapitalize="none"
          accessibilityLabel={label}
          style={[styles.input, { color: c.text }, NO_WEB_OUTLINE]}
        />
        {value.trim() ? (
          <Pressable
            onPress={() => onSubmit()}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Add"
            style={({ pressed }) => [
              styles.send,
              { backgroundColor: c.accent, opacity: pressed ? 0.8 : 1 },
            ]}>
            <Ionicons name="arrow-up" size={18} color={c.accentText} />
          </Pressable>
        ) : null}
      </View>
      {suggestions.length ? (
        <View style={styles.suggestions}>
          {suggestions.map((name) => (
            <Chip
              key={name}
              label={name}
              accessibilityLabel={`Add ${name}`}
              onPress={() => onSubmit(completeTyping(value, name))}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: 16,
    paddingLeft: Spacing.three,
    paddingRight: 6,
    minHeight: 52,
  },
  input: { flex: 1, fontSize: 16, paddingVertical: 12 },
  send: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
