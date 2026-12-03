import Ionicons from '@expo/vector-icons/Ionicons';
import { Platform, Pressable, StyleSheet, TextInput, type TextStyle, View } from 'react-native';

import { Spacing, useTheme } from '@/constants/theme';

// The box's border shows focus; the browser's own outline is turned off.
const NO_WEB_OUTLINE = (
  Platform.OS === 'web' ? { outlineStyle: 'none' } : null
) as TextStyle | null;

/**
 * One rounded box for adding things to a list (Shopping, Pantry): a + icon, the text, and a
 * round send button that shows up while typing.
 */
export function AddBox({
  value,
  onChangeText,
  onSubmit,
  placeholder,
  label,
}: {
  value: string;
  onChangeText: (text: string) => void;
  onSubmit: () => void;
  placeholder: string;
  /** Read out by screen readers, e.g. "Add to pantry". */
  label: string;
}) {
  const c = useTheme();
  return (
    <View style={[styles.box, { backgroundColor: c.card, borderColor: c.border }]}>
      <Ionicons name="add-circle-outline" size={22} color={c.textSecondary} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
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
          onPress={onSubmit}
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
  );
}

const styles = StyleSheet.create({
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
