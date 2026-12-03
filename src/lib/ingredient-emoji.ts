/**
 * A picture for an ingredient tile. Recipes don't come with ingredient photos, so a matching
 * food emoji stands in; anything unknown gets a neutral bowl.
 */

// Checked in order: more specific words first ("sweet potato" before "potato").
const PICTURES: [RegExp, string][] = [
  [/\b(egg|eggs)\b/, '🥚'],
  [/\bbutter\b/, '🧈'],
  [/\b(cheese|feta|parmesan|mozzarella|cheddar)\b/, '🧀'],
  [/\b(milk|cream|yogurt|yoghurt|buttermilk)\b/, '🥛'],
  [/\bsweet potato/, '🍠'],
  [/\b(potato|potatoes)\b/, '🥔'],
  [/\b(tomato|tomatoes)\b/, '🍅'],
  [/\b(onion|onions|shallot|shallots)\b/, '🧅'],
  [/\b(garlic)\b/, '🧄'],
  [/\b(carrot|carrots)\b/, '🥕'],
  [/\b(bell peppers?|capsicum|(red|green|yellow|orange) peppers?)\b/, '🫑'],
  [/\b(chili|chilli|chile|jalapeno)\b/, '🌶️'],
  [/\b(cucumber|cucumbers)\b/, '🥒'],
  [
    /\b(lettuce|spinach|kale|cabbage|greens|herb|herbs|parsley|cilantro|coriander|basil|mint|dill|chives)\b/,
    '🌿',
  ],
  [/\b(broccoli)\b/, '🥦'],
  [/\b(mushroom|mushrooms)\b/, '🍄'],
  [/\b(corn)\b/, '🌽'],
  [/\b(eggplant|aubergine)\b/, '🍆'],
  [/\b(avocado)\b/, '🥑'],
  [/\b(lemon|lemons|lime|limes)\b/, '🍋'],
  [/\b(orange|oranges)\b/, '🍊'],
  [/\b(apple|apples)\b/, '🍎'],
  [/\b(banana|bananas)\b/, '🍌'],
  [/\b(strawberr|berries|blueberr|raspberr)/, '🍓'],
  [/\b(cherry|cherries)\b/, '🍒'],
  [/\b(grape|grapes|raisin|raisins)\b/, '🍇'],
  [/\b(pomegranate)\b/, '🍎'],
  [/\b(coconut)\b/, '🥥'],
  [/\b(chicken|turkey)\b/, '🍗'],
  [/\b(beef|steak|lamb|mince|meat|veal)\b/, '🥩'],
  [/\b(bacon|ham|pork)\b/, '🥓'],
  [/\b(fish|salmon|tuna|cod)\b/, '🐟'],
  [/\b(shrimp|prawn|prawns)\b/, '🦐'],
  [/\b(rice)\b/, '🍚'],
  [/\b(pasta|spaghetti|noodle|noodles|penne|macaroni)\b/, '🍝'],
  [/\b(bread|toast|bun|baguette|tortilla|pita)\b/, '🍞'],
  [/\b(flour)\b/, '🌾'],
  [/\b(sugar|honey|syrup)\b/, '🍯'],
  [/\b(chocolate|cocoa)\b/, '🍫'],
  [/\b(oil|olive oil)\b/, '🫒'],
  [/\b(salt|pepper)\b/, '🧂'],
  [/\b(lentil|lentils|bean|beans|chickpea|chickpeas)\b/, '🫘'],
  [/\b(nut|nuts|almond|almonds|walnut|walnuts|pistachio|pistachios|peanut|peanuts)\b/, '🥜'],
  [/\b(water|stock|broth)\b/, '💧'],
  [/\b(saffron|cumin|turmeric|cinnamon|paprika|spice|spices)\b/, '🧂'],
];

export function ingredientEmoji(name: string): string {
  const n = name.toLowerCase();
  for (const [re, emoji] of PICTURES) if (re.test(n)) return emoji;
  return '🥣';
}
