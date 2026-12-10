import { parseIngredientLine } from './ingredients';
import { isOptional } from './pantry';

/** One ingredient in the recipe form: what you type in the Amount and Ingredient boxes. */
export type IngredientRow = { id: string; amount: string; name: string; optional: boolean };

// "(optional)" or ", optional" at the end of a line.
const OPTIONAL_MARK = /\s*(?:\(\s*optional\s*\)|,\s*optional)\s*$/i;

let nextId = 0;
export const newRowId = () => `row-${Date.now().toString(36)}-${nextId++}`;

/** "2 cups flour (optional)" -> amount "2 cups", name "flour", optional. Lines without an amount keep it all as the name. */
export function lineToRow(line: string): IngredientRow {
  const text = line.trim().replace(/^[-•*]\s*/, '');
  const optional = isOptional({ text });
  const clean = text.replace(OPTIONAL_MARK, '').trim();
  const parsed = parseIngredientLine(clean);
  const amount =
    parsed.amount !== undefined && parsed.name !== clean && clean.endsWith(parsed.name)
      ? clean.slice(0, clean.length - parsed.name.length).trim()
      : '';
  return { id: newRowId(), amount, name: amount ? parsed.name : clean, optional };
}

/** The rows as ingredient lines, one per line, with "(optional)" added where it's toggled on. */
export function rowsToText(rows: readonly IngredientRow[]): string {
  return rows
    .map((r) => {
      const base = [r.amount.trim(), r.name.trim()].filter(Boolean).join(' ');
      if (!base) return '';
      // "Sour cream to serve" already reads as optional; the mark is only added when it doesn't.
      return r.optional && !isOptional({ text: base }) ? `${base} (optional)` : base;
    })
    .filter(Boolean)
    .join('\n');
}

const PLURAL: Record<string, string> = { cup: 'cups', can: 'cans', pinch: 'pinches' };

/** Tapping a unit chip: "2" or "2 tbsp" -> "2 cups". */
export function withUnitChip(amount: string, unit: string): string {
  const number = amount.match(/^\s*[\d\s./¼½¾⅓⅔⅛-]*\d[¼½¾⅓⅔⅛]?|^\s*[¼½¾⅓⅔⅛]/)?.[0].trim();
  const n = number ? parseIngredientLine(`${number} x`).amount : undefined;
  const u = n !== undefined && n > 1 ? (PLURAL[unit] ?? unit) : unit;
  return number ? `${number} ${u}` : amount.trim() ? `${amount.trim()} ${u}` : `1 ${unit}`;
}
