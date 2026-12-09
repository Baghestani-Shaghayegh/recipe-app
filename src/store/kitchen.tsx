import { createContext, useCallback, useContext, useMemo } from 'react';

import type { Expiry } from '@/lib/expiry';
import { guessStorage, type PantryStorage } from '@/lib/pantry-storage';
import { parseIngredientList } from '@/lib/ingredients';
import { newPantryItems } from '@/lib/pantry';
import { formatAmount } from '@/lib/shopping';

import { usePersistedState } from './persisted';

export type MakeNextItem = {
  recipeId: string;
  addedAt: number;
  /** "Cooking for" on the recipe page when it was added; the shopping list buys for this many. */
  servings?: number;
};
/** How much is left, roughly: no amounts to type, just a tap. */
export type StockLevel = 'plenty' | 'low';
export type PantryInfo = { added: number; amount?: string; level?: StockLevel };
export type CookedEntry = { recipeId: string; cookedAt: number };
/** What removing pantry items took away, so it can be put back (Undo). */
export type PantrySnapshot = {
  items: string[];
  info: Record<string, PantryInfo>;
  storage: Record<string, PantryStorage>;
};

type KitchenContextValue = {
  loaded: boolean;

  pantry: string[];
  /** Adds items from text like "eggs, milk". Returns how many were new. */
  addToPantry: (text: string) => number;
  removeFromPantry: (item: string) => void;
  /** Removes several at once and returns what they were, for Undo. */
  removePantryItems: (items: string[]) => PantrySnapshot;
  /** Puts removed items back as they were. */
  restorePantry: (snapshot: PantrySnapshot) => void;
  /** Everything ever added to the pantry, newest first: for suggestions while typing. */
  pastItems: string[];
  /** Best-before dates by pantry item. */
  expiry: Expiry;
  /** Sets the date ("2026-10-07") for a pantry item, or clears it with undefined. */
  setExpiry: (item: string, day: string | undefined) => void;
  /** Where an item is kept (fridge, freezer, dry pantry). */
  storageOf: (item: string) => PantryStorage;
  setStorage: (item: string, where: PantryStorage) => void;
  /** When each item was added (ms) and how much there is ("2 kg"), if known. */
  pantryInfo: Record<string, PantryInfo>;
  setPantryAmount: (item: string, amount: string) => void;
  setPantryLevel: (item: string, level: StockLevel) => void;

  makeNext: MakeNextItem[];
  isInMakeNext: (recipeId: string) => boolean;
  toggleMakeNext: (recipeId: string, servings?: number) => void;
  moveMakeNext: (recipeId: string, delta: -1 | 1) => void;

  cooked: CookedEntry[];
  /** Logs the recipe as cooked today and takes it off the make-next list. */
  markCooked: (recipeId: string) => void;
};

const KitchenContext = createContext<KitchenContextValue | null>(null);

/** Pantry, "make next" list and cooking history. */
export function KitchenProvider({ children }: { children: React.ReactNode }) {
  const [pantry, setPantry, pantryLoaded] = usePersistedState<string[]>('pantry.v1', () => []);
  const [expiry, setExpiryState, expiryLoaded] = usePersistedState<Expiry>('expiry.v1', () => ({}));
  const [storage, setStorageState, storageLoaded] = usePersistedState<
    Record<string, PantryStorage>
  >('pantryStorage.v1', () => ({}));
  const [pantryInfo, setInfo, infoLoaded] = usePersistedState<Record<string, PantryInfo>>(
    'pantryInfo.v1',
    () => ({}),
  );
  const [pastItems, setPastItems] = usePersistedState<string[]>('pastItems.v1', () => []);
  const [makeNext, setMakeNext, nextLoaded] = usePersistedState<MakeNextItem[]>(
    'makeNext.v1',
    () => [],
  );
  const [cooked, setCooked, cookedLoaded] = usePersistedState<CookedEntry[]>('cooked.v1', () => []);

  // "2 kg duck, eggs" adds duck (2 kg) and eggs, each noting when it was added.
  const addToPantry = useCallback(
    (text: string) => {
      const parts = text
        .split(/[,\n]/)
        .map((t) => t.trim().replace(/(\d)([a-zA-Z])/g, '$1 $2'))
        .filter(Boolean)
        .map((t) => {
          const [ing] = parseIngredientList(t);
          const amount =
            ing?.amount !== undefined
              ? [formatAmount(ing.amount), ing.unit].filter(Boolean).join(' ')
              : undefined;
          return { name: (ing?.name || t).toLowerCase(), amount };
        });
      // Buying something you were running low on puts it back to plenty.
      const restocked = parts.map((p) => p.name).filter((n) => pantry.includes(n));
      if (restocked.length) {
        setInfo((prev) => {
          const next = { ...prev };
          for (const n of restocked) if (next[n]?.level) next[n] = { ...next[n], level: undefined };
          return next;
        });
      }
      const added = newPantryItems(pantry, parts.map((p) => p.name).join('\n'));
      setPastItems((prev) => {
        const names = parts.map((p) => p.name);
        return [...names, ...prev.filter((n) => !names.includes(n))].slice(0, 300);
      });
      if (!added.length) return 0;
      setPantry((prev) => [...added, ...prev]);
      const now = Date.now();
      setInfo((prev) => ({
        ...prev,
        ...Object.fromEntries(
          added.map((item) => [
            item,
            { added: now, amount: parts.find((p) => p.name === item)?.amount },
          ]),
        ),
      }));
      return added.length;
    },
    [pantry, setPantry, setInfo, setPastItems],
  );

  const setPantryLevel = useCallback(
    (item: string, level: StockLevel) =>
      setInfo((prev) => ({
        ...prev,
        [item]: { ...prev[item], added: prev[item]?.added ?? Date.now(), level },
      })),
    [setInfo],
  );

  const setPantryAmount = useCallback(
    (item: string, amount: string) =>
      setInfo((prev) => ({
        ...prev,
        [item]: { added: prev[item]?.added ?? Date.now(), amount: amount.trim() || undefined },
      })),
    [setInfo],
  );

  // Where each item is kept: your own choice, or a guess from its name.
  const storageOf = useCallback((item: string) => storage[item] ?? guessStorage(item), [storage]);
  const setStorage = useCallback(
    (item: string, where: PantryStorage) => setStorageState((prev) => ({ ...prev, [item]: where })),
    [setStorageState],
  );

  const setExpiry = useCallback(
    (item: string, day: string | undefined) =>
      setExpiryState((prev) => {
        const { [item]: _old, ...rest } = prev;
        return day ? { ...rest, [item]: day } : rest;
      }),
    [setExpiryState],
  );

  const removeFromPantry = useCallback(
    (item: string) => {
      setPantry((prev) => prev.filter((p) => p !== item));
      setExpiry(item, undefined);
      // Where it was kept is remembered, so it goes back there next time it's bought.
      setInfo(({ [item]: _gone, ...rest }) => rest);
    },
    [setPantry, setExpiry, setInfo],
  );

  const removePantryItems = useCallback(
    (items: string[]): PantrySnapshot => {
      const gone = new Set(items);
      const pick = <T,>(rec: Record<string, T>) =>
        Object.fromEntries(Object.entries(rec).filter(([k]) => gone.has(k)));
      const snapshot = {
        items: pantry.filter((p) => gone.has(p)),
        info: pick(pantryInfo),
        storage: pick(storage),
      };
      const keep = <T,>(rec: Record<string, T>) =>
        Object.fromEntries(Object.entries(rec).filter(([k]) => !gone.has(k)));
      setPantry((prev) => prev.filter((p) => !gone.has(p)));
      setInfo(keep);
      setExpiryState(keep);
      return snapshot;
    },
    [pantry, pantryInfo, storage, setPantry, setInfo, setExpiryState],
  );

  const restorePantry = useCallback(
    (snap: PantrySnapshot) => {
      setPantry((prev) => [...snap.items.filter((i) => !prev.includes(i)), ...prev]);
      setInfo((prev) => ({ ...prev, ...snap.info }));
      setStorageState((prev) => ({ ...prev, ...snap.storage }));
    },
    [setPantry, setInfo, setStorageState],
  );

  const isInMakeNext = useCallback(
    (recipeId: string) => makeNext.some((m) => m.recipeId === recipeId),
    [makeNext],
  );

  const toggleMakeNext = useCallback(
    (recipeId: string, servings?: number) =>
      setMakeNext((prev) =>
        prev.some((m) => m.recipeId === recipeId)
          ? prev.filter((m) => m.recipeId !== recipeId)
          : [...prev, { recipeId, addedAt: Date.now(), servings }],
      ),
    [setMakeNext],
  );

  const moveMakeNext = useCallback(
    (recipeId: string, delta: -1 | 1) =>
      setMakeNext((prev) => {
        const from = prev.findIndex((m) => m.recipeId === recipeId);
        const to = from + delta;
        if (from < 0 || to < 0 || to >= prev.length) return prev;
        const next = [...prev];
        [next[from], next[to]] = [next[to], next[from]];
        return next;
      }),
    [setMakeNext],
  );

  const markCooked = useCallback(
    (recipeId: string) => {
      setCooked((prev) => [{ recipeId, cookedAt: Date.now() }, ...prev]);
      setMakeNext((prev) => prev.filter((m) => m.recipeId !== recipeId));
    },
    [setCooked, setMakeNext],
  );

  const value = useMemo(
    () => ({
      loaded:
        pantryLoaded && nextLoaded && cookedLoaded && expiryLoaded && storageLoaded && infoLoaded,
      pantry,
      addToPantry,
      removeFromPantry,
      removePantryItems,
      restorePantry,
      pastItems,
      expiry,
      setExpiry,
      storageOf,
      setStorage,
      pantryInfo,
      setPantryAmount,
      setPantryLevel,
      makeNext,
      isInMakeNext,
      toggleMakeNext,
      moveMakeNext,
      cooked,
      markCooked,
    }),
    [
      pantryLoaded,
      nextLoaded,
      cookedLoaded,
      expiryLoaded,
      storageLoaded,
      storageOf,
      setStorage,
      infoLoaded,
      pantryInfo,
      setPantryAmount,
      setPantryLevel,
      pantry,
      addToPantry,
      removeFromPantry,
      removePantryItems,
      restorePantry,
      pastItems,
      expiry,
      setExpiry,
      makeNext,
      isInMakeNext,
      toggleMakeNext,
      moveMakeNext,
      cooked,
      markCooked,
    ],
  );

  return <KitchenContext.Provider value={value}>{children}</KitchenContext.Provider>;
}

export function useKitchen(): KitchenContextValue {
  const ctx = useContext(KitchenContext);
  if (!ctx) throw new Error('useKitchen must be used inside <KitchenProvider>');
  return ctx;
}
