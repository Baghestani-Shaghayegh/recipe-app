import { useLocalSearchParams } from 'expo-router';

import { RecipeBrowser } from '@/components/recipe-browser';

export default function RecipesTab() {
  // `q` searches for an ingredient, e.g. from Use soon on the Pantry tab.
  const { q } = useLocalSearchParams<{ q?: string }>();
  return <RecipeBrowser key={q ?? ''} initialQuery={q} />;
}
