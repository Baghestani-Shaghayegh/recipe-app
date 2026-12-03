import { router } from 'expo-router';

import { PantryList } from '@/components/pantry-list';

/** The Pantry tab: what you have at home, and the way to see what you can make with it. */
export default function PantryTab() {
  return <PantryList onSeeRecipes={() => router.push('/what-can-i-make')} />;
}
