/* Reads and writes the filter settings kept in a listing page's address, such as ?colour=Blue&sort=price-low. */

export const PAGE_SIZE = 12;

export const SORTS = [
  { value: "popular", label: "Popularity" },
  { value: "price-low", label: "Price: low to high" },
  { value: "price-high", label: "Price: high to low" },
  { value: "discount", label: "Discount: high to low" },
  { value: "new", label: "Newest first" },
] as const;

export type Sort = (typeof SORTS)[number]["value"];

export const DISCOUNTS = [20, 30, 40] as const;

export type ListingQuery = {
  /** Chosen values by filter: "brand", "category" and any attribute key. */
  picks: Record<string, string[]>;
  minRupees: number | null;
  maxRupees: number | null;
  discount: number | null;
  includeSoldOut: boolean;
  sort: Sort;
  page: number;
};

type RawParams = URLSearchParams | Record<string, string | string[] | undefined>;

function readAll(params: RawParams, key: string): string[] {
  if (params instanceof URLSearchParams) return params.getAll(key);
  const value = params[key];
  return value === undefined ? [] : Array.isArray(value) ? value : [value];
}

/** Databases refuse control characters such as a zero byte, so a value with one can never match. */
const isPlain = (text: string) => !/\p{Cc}/u.test(text);

function readWhole(params: RawParams, key: string, max: number): number | null {
  const text = readAll(params, key)[0]?.trim() ?? "";
  return /^\d{1,9}$/.test(text) ? Math.min(Number(text), max) : null;
}

/** Unknown or broken values are ignored, so an old or edited link still opens. */
export function parseListing(params: RawParams, filterKeys: readonly string[]): ListingQuery {
  const picks: Record<string, string[]> = {};
  for (const key of filterKeys) {
    const values = [...new Set(readAll(params, key).map((v) => v.trim()).filter((v) => v && v.length <= 60 && isPlain(v)))].slice(0, 20);
    if (values.length) picks[key] = values;
  }
  let min = readWhole(params, "min", 10_000_000);
  let max = readWhole(params, "max", 10_000_000);
  if (min !== null && max !== null && min > max) [min, max] = [max, min];
  const discount = readWhole(params, "discount", 99);
  const sort = readAll(params, "sort")[0];
  return {
    picks,
    minRupees: min,
    maxRupees: max,
    discount: DISCOUNTS.find((d) => d === discount) ?? null,
    includeSoldOut: readAll(params, "stock")[0] === "all",
    sort: SORTS.find((s) => s.value === sort)?.value ?? "popular",
    page: Math.max(1, readWhole(params, "page", 500) ?? 1),
  };
}

/** The reverse of parseListing. Default values are left out to keep links short. */
export function listingParams(query: ListingQuery): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of Object.keys(query.picks).sort()) for (const value of query.picks[key]!) params.append(key, value);
  if (query.minRupees !== null) params.set("min", String(query.minRupees));
  if (query.maxRupees !== null) params.set("max", String(query.maxRupees));
  if (query.discount !== null) params.set("discount", String(query.discount));
  if (query.includeSoldOut) params.set("stock", "all");
  if (query.sort !== "popular") params.set("sort", query.sort);
  if (query.page > 1) params.set("page", String(query.page));
  return params;
}

/** Adds or removes one value and goes back to the first page. */
export function togglePick(query: ListingQuery, key: string, value: string): ListingQuery {
  const current = query.picks[key] ?? [];
  const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
  const picks = { ...query.picks };
  if (next.length) picks[key] = next;
  else delete picks[key];
  return { ...query, picks, page: 1 };
}

export function countActive(query: ListingQuery) {
  return (
    Object.values(query.picks).reduce((sum, values) => sum + values.length, 0) +
    (query.minRupees !== null || query.maxRupees !== null ? 1 : 0) +
    (query.discount !== null ? 1 : 0) +
    (query.includeSoldOut ? 1 : 0)
  );
}
