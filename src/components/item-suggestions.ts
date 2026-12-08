import { useCallback, useMemo } from 'react';

import { FOODS } from '@/lib/foods';
import { everydayName, suggestItems } from '@/lib/item-suggest';
import { shoppingName } from '@/lib/shopping';
import { useKitchen } from '@/store/kitchen';
import { useRecipes } from '@/store/recipes';

const FOOD_NAMES = FOODS.flatMap((f) => f.names.map(everydayName));

/**
 * Suggestions for an add box: things you've had in the pantry before, then your recipes'
 * ingredients, then the built-in food list. Names in `exclude` aren't offered.
 */
export function useItemSuggestions(exclude: readonly string[]) {
  const { pastItems } = useKitchen();
  const { recipes } = useRecipes();
  const recipeNames = useMemo(
    () => recipes.flatMap((r) => r.ingredients.map((ing) => shoppingName(ing.name))),
    [recipes],
  );
  return useCallback(
    (text: string) => suggestItems(text, [pastItems, recipeNames, FOOD_NAMES], exclude),
    [pastItems, recipeNames, exclude],
  );
}
