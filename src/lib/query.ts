/* Helpers for the part of an address after the question mark. */

export type Params = Promise<Record<string, string | string[] | undefined>>;

/** The first value, without spaces around it and never too long. */
export const one = (value: string | string[] | undefined, max = 80) => ((Array.isArray(value) ? value[0] : value) ?? "").trim().slice(0, max);
export const pick = <T extends string>(value: string | string[] | undefined, allowed: readonly T[], fallback: T): T => allowed.find((a) => a === one(value)) ?? fallback;
export const pageOf = (value: string | string[] | undefined) => (/^[1-9]\d{0,4}$/.test(one(value)) ? Number(one(value)) : 1);
export const dayOf = (value: string | string[] | undefined) => (/^\d{4}-\d{2}-\d{2}$/.test(one(value)) && !Number.isNaN(Date.parse(`${one(value)}T00:00:00Z`)) ? one(value) : null);
export const idOf = (value: string | string[] | undefined) => (/^[1-9]\d{0,8}$/.test(one(value)) ? Number(one(value)) : null);

/** Makes an address and leaves out empty values. */
export function link(path: string, params: Record<string, string | number | null | undefined>) {
  const query = new URLSearchParams(Object.entries(params).flatMap(([key, value]) => (value === null || value === undefined || value === "" ? [] : [[key, String(value)]])));
  return query.size ? `${path}?${query}` : path;
}
