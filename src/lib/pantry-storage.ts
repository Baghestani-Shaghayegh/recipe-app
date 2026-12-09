import { guessSection, type StoreSection } from './foods';
import { findFood } from './nutrition';

/** Where something is kept at home. */
export type PantryStorage = 'fridge' | 'freezer' | 'dry';

export const STORAGES: { id: PantryStorage; label: string }[] = [
  { id: 'fridge', label: 'Fridge' },
  { id: 'freezer', label: 'Freezer' },
  { id: 'dry', label: 'Dry pantry' },
];

export const STORAGE_LABELS: Record<PantryStorage, string> = {
  fridge: 'Fridge',
  freezer: 'Freezer',
  dry: 'Dry pantry',
};

// Fresh produce that's usually kept out of the fridge.
const ROOM_PRODUCE =
  /\b(onions?|shallots?|garlic|potato(es)?|sweet potato(es)?|bananas?|squash|pumpkin|ginger|avocados?)\b/;

/**
 * A first guess at where an item is kept, from its name. The food table is tried first, then
 * words in the name. You can change it in the pantry, and the pantry remembers your choice.
 */
export function guessStorage(name: string): PantryStorage {
  const n = name.toLowerCase();
  if (/\b(frozen|ice cream|ice cubes?|sorbet)\b/.test(n)) return 'freezer';
  if (/\b(canned|tinned|cans?|tins?|jars?|dried|powder(ed)?|uht)\b/.test(n)) return 'dry';
  const section: StoreSection = findFood(n)?.section ?? guessSection(n);
  switch (section) {
    case 'Dairy & eggs':
    case 'Meat & fish':
      return 'fridge';
    case 'Produce':
      return ROOM_PRODUCE.test(n) ? 'dry' : 'fridge';
    default:
      return 'dry';
  }
}
