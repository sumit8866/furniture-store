export type Sibling = { slug: string; stock: number; swatch: string; values: Record<string, string> };
export type OptionValue = { value: string; slug: string; selected: boolean; inStock: boolean; swatch: string | null };
export type OptionGroup = { key: string; values: OptionValue[] };

const TONES = new Set(["finish", "fabric-colour"]);

/**
 * Builds the colour and size buttons on a product page. Each button leads to the product that
 * changes only that one choice. If that exact product does not exist, it leads to the closest one.
 */
export function buildOptions(siblings: Sibling[], current: Sibling, keys: string[]): OptionGroup[] {
  return keys
    .map((key) => {
      const values = [...new Set(siblings.map((s) => s.values[key]).filter((v): v is string => !!v))];
      return {
        key,
        values: values.map((value) => {
          const score = (s: Sibling) => keys.filter((k) => k !== key && s.values[k] === current.values[k]).length * 2 + (s.stock > 0 ? 1 : 0);
          const best = siblings.filter((s) => s.values[key] === value).sort((a, b) => score(b) - score(a))[0]!;
          const selected = current.values[key] === value;
          const target = selected ? current : best;
          return { value, slug: target.slug, selected, inStock: target.stock > 0, swatch: TONES.has(key) ? target.swatch : null };
        }),
      };
    })
    .filter((group) => group.values.length > 0);
}
