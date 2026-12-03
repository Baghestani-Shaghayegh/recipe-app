import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, SectionList, StyleSheet, Text, View } from 'react-native';

import { AddBox } from '@/components/add-box';
import { Button, Chip } from '@/components/ui';
import { Features } from '@/constants/features';
import { MaxContentWidth, SerifFont, Spacing, useTheme } from '@/constants/theme';
import { daysLeft, describeUseBy, EXPIRY_OPTIONS, expiryIn, USE_SOON_DAYS } from '@/lib/expiry';
import { guessSection, SECTION_LABELS, STORE_SECTIONS } from '@/lib/foods';
import { useKitchen } from '@/store/kitchen';

/**
 * The pantry: what you have at home. Used on its own screen and inside the Cook tab.
 * `onSeeRecipes` shows a "What can I make" button at the top.
 */
export function PantryList({ onSeeRecipes }: { onSeeRecipes?: () => void }) {
  const c = useTheme();
  const { pantry, addToPantry, removeFromPantry, expiry, setExpiry } = useKitchen();
  const [editing, setEditing] = useState<string>();
  const [text, setText] = useState('');
  const [message, setMessage] = useState<string>();

  // Things close to their date first (Use soon), then everything else by store section.
  const sections = useMemo(() => {
    const soon = pantry
      .filter((item) => expiry[item] && daysLeft(expiry[item]) <= USE_SOON_DAYS)
      .sort((a, b) => daysLeft(expiry[a]) - daysLeft(expiry[b]) || a.localeCompare(b));
    const rest = pantry.filter((item) => !soon.includes(item));
    return [
      ...(soon.length ? [{ key: 'soon', title: 'Use soon', soon: true, data: soon }] : []),
      ...STORE_SECTIONS.map((section) => ({
        key: section,
        title: SECTION_LABELS[section],
        soon: false,
        data: rest
          .filter((item) => guessSection(item) === section)
          .sort((a, b) => a.localeCompare(b)),
      })).filter((s) => s.data.length),
    ];
  }, [pantry, expiry]);

  const add = () => {
    if (!text.trim()) return;
    const added = addToPantry(text);
    setMessage(added ? undefined : 'Already in your pantry.');
    setText('');
  };

  const header = (
    <View style={styles.header}>
      {onSeeRecipes ? (
        <Button label="What can I make" onPress={onSeeRecipes} disabled={!pantry.length} />
      ) : null}
      <Text style={[styles.intro, { color: c.textSecondary }]}>
        Add what you have at home. Tap an item to change how long it keeps.
      </Text>
      <AddBox
        value={text}
        onChangeText={(t) => {
          setText(t);
          setMessage(undefined);
        }}
        onSubmit={add}
        placeholder="Add to pantry, e.g. eggs, rice"
        label="Add to pantry"
      />
      {message ? <Text style={[styles.message, { color: c.textSecondary }]}>{message}</Text> : null}
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: c.background }]}>
      <SectionList
        sections={sections}
        keyExtractor={(item) => item}
        ListHeaderComponent={header}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <Text style={[styles.sectionTitle, { color: section.soon ? c.danger : c.text }]}>
            {section.title}
          </Text>
        )}
        renderItem={({ item, section }) => (
          <View style={[styles.itemBlock, { borderBottomColor: c.border }]}>
            <View style={styles.item}>
              <Pressable
                style={styles.itemMain}
                disabled={!Features.expiryDates}
                onPress={() => setEditing(editing === item ? undefined : item)}
                accessibilityRole={Features.expiryDates ? 'button' : 'text'}
                accessibilityLabel={Features.expiryDates ? `Best-before date for ${item}` : item}>
                <Text style={[styles.itemText, { color: c.text }]}>{item}</Text>
                {/* Only worth a line once it's within a week. */}
                {Features.expiryDates && expiry[item] && daysLeft(expiry[item]) <= 7 ? (
                  <Text
                    style={[
                      styles.expiry,
                      {
                        color: daysLeft(expiry[item]) <= USE_SOON_DAYS ? c.danger : c.textSecondary,
                      },
                    ]}>
                    {describeUseBy(daysLeft(expiry[item]))}
                  </Text>
                ) : null}
              </Pressable>
              {section.soon ? (
                <Pressable
                  onPress={() => router.navigate({ pathname: '/', params: { q: item } })}
                  hitSlop={8}
                  accessibilityRole="link"
                  accessibilityLabel={`Recipes with ${item}`}
                  style={styles.recipesLink}>
                  <Text style={[styles.recipesLinkText, { color: c.accent }]}>Recipes</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => removeFromPantry(item)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${item}`}>
                <Ionicons name="close-circle" size={22} color={c.textSecondary} />
              </Pressable>
            </View>
            {editing === item ? (
              <View style={styles.expiryRow}>
                <Text style={[styles.expiry, { color: c.textSecondary }]}>Use within</Text>
                {EXPIRY_OPTIONS.map((o) => (
                  <Chip
                    key={o.days}
                    label={o.label}
                    selected={expiry[item] === expiryIn(o.days)}
                    onPress={() => {
                      setExpiry(item, expiryIn(o.days));
                      setEditing(undefined);
                    }}
                  />
                ))}
                {expiry[item] ? (
                  <Chip
                    label="No date"
                    onPress={() => {
                      setExpiry(item, undefined);
                      setEditing(undefined);
                    }}
                  />
                ) : null}
              </View>
            ) : null}
          </View>
        )}
        ListEmptyComponent={
          <Text style={[styles.empty, { color: c.textSecondary }]}>Your pantry is empty.</Text>
        }
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { padding: Spacing.four, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  header: { gap: Spacing.three, marginBottom: Spacing.three },
  intro: { fontSize: 15, lineHeight: 21 },
  addRow: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center' },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    fontSize: 16,
  },
  message: { fontSize: 14 },
  link: { fontSize: 15, fontWeight: '600' },
  itemBlock: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 12, gap: Spacing.two },
  item: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  itemMain: { flex: 1, gap: 2 },
  expiry: { fontSize: 13 },
  expiryRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two },
  itemText: { fontSize: 16, textTransform: 'capitalize' },
  sectionTitle: {
    fontFamily: SerifFont,
    fontSize: 20,
    marginTop: Spacing.four,
    marginBottom: Spacing.one,
  },
  recipesLink: { paddingHorizontal: Spacing.three },
  recipesLinkText: { fontSize: 14, fontWeight: '600' },
  empty: { fontSize: 15, textAlign: 'center', paddingVertical: Spacing.five },
});
