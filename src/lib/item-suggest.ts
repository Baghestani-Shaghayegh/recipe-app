/**
 * Suggestions while typing an item (pantry or shopping list): "2 kg chi" offers "chicken thigh"
 * and keeps the amount. Only the part after the last comma is completed.
 */

const UNITS =
  'kg|g|gr|grams?|lbs?|pounds?|oz|ounces?|l|ml|liters?|litres?|cups?|tbsp|tsp|cans?|tins?|jars?|packs?|packets?|bags?|boxes|box|bottles?|bunch(?:es)?|dozen|pieces?|x';
const AMOUNT = new RegExp(`^(\\d[\\d.,/½¼¾]*\\s*(?:(?:${UNITS})\\b\\.?)?\\s+)`, 'i');

/** "eggs, 2 kg chi" -> before "eggs, ", amount "2 kg ", query "chi". */
export function splitTyping(text: string): { before: string; amount: string; query: string } {
  const cut = Math.max(text.lastIndexOf(','), text.lastIndexOf('\n')) + 1;
  const before = text.slice(0, cut);
  const part = text.slice(cut);
  const lead = part.match(/^\s*/)?.[0] ?? '';
  const rest = part.slice(lead.length);
  const amount = rest.match(AMOUNT)?.[1] ?? '';
  return {
    before: before + (before && !lead ? ' ' : lead),
    amount,
    query: rest.slice(amount.length).trim(),
  };
}

/** The text with the item being typed replaced by `name`, amount kept. */
export function completeTyping(text: string, name: string): string {
  const { before, amount } = splitTyping(text);
  return `${before}${amount}${name}`;
}

// Foods you'd usually say in the plural: "chickpeas", not "chickpea".
const SAID_PLURAL =
  /(?:^|\s)(?:egg|yolk|tomato|potato|onion|shallot|scallion|carrot|chive|chickpea|bean|lentil|pea|olive|caper|mushroom|apple|banana|grape|cherry|\w*berry|almond|walnut|cashew|peanut|pistachio|hazelnut|pecan|raisin|date|oat|noodle|sprout|chili|chilli|pepper flake|crouton|tortilla|cracker)$/;

/** A food list name as you'd write it on a list: "chickpea" -> "chickpeas", "rice" stays. */
export function everydayName(name: string): string {
  if (!SAID_PLURAL.test(name)) return name;
  if (name.endsWith('berry') || name.endsWith('cherry')) return name.slice(0, -1) + 'ies';
  if (/(?:tomato|potato)$/.test(name)) return name + 'es';
  return name + 's';
}

/** "Tomatoes" and "tomato" are the same suggestion. */
const sameKey = (name: string) =>
  name
    .replace(/ies$/, 'y')
    .replace(/(?:tomato|potato)es$/, (m) => m.slice(0, -2))
    .replace(/s$/, '');

const clean = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Up to `limit` names for what's being typed. `sources` go in order of trust: the first (things
 * you've had before) always comes first; the rest are ranked together, names starting with the
 * query before ones with a word that does, shorter first. Names in `exclude` (already in the
 * pantry or on the list) and the query itself are left out. Nothing under 2 letters.
 */
export function suggestItems(
  text: string,
  sources: readonly (readonly string[])[],
  exclude: readonly string[] = [],
  limit = 4,
): string[] {
  const query = clean(splitTyping(text).query);
  if (query.length < 2) return [];
  const skip = new Set(exclude.map(clean));
  skip.add(query);
  for (const s of [...skip]) skip.add(sameKey(s));
  const seen = new Set<string>();
  const found: { name: string; rank: number[] }[] = [];
  sources.forEach((source, i) => {
    for (const raw of source) {
      const name = clean(raw);
      if (!name || seen.has(sameKey(name)) || skip.has(name) || skip.has(sameKey(name))) continue;
      const starts = name.startsWith(query);
      if (!starts && !name.split(/[\s-]/).some((w) => w.startsWith(query))) continue;
      seen.add(sameKey(name));
      found.push({ name, rank: [i === 0 ? 0 : 1, starts ? 0 : 1, name.length] });
    }
  });
  const order = (a: number[], b: number[]) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
  return found
    .sort((a, b) => order(a.rank, b.rank))
    .slice(0, limit)
    .map((f) => f.name);
}
