import "server-only";
import { getDb } from "@/server/db/client";
import { stems } from "@/server/db/search-text";
import type { Suggestions } from "@/lib/types";
import { findCards, soldOutLast, type Scope } from "./listing";

const MAX_WORDS = 8;
/** The most products a search for similar words can show. */
const MAX_SIMILAR = 600;
/** Always on. refreshSearch in search-text.ts writes the same word into the products. */
const SAME_WORDS = [{ term: "wooden", replacement: "wood" }];

export function cleanQuery(raw: string) {
  return raw.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().slice(0, 80).trim();
}

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Replaces shopper words with the store's words, for example "couch" with "sofa". Longer terms go first. */
export function applySynonyms(query: string, synonyms: { term: string; replacement: string }[]) {
  const sorted = [...synonyms].sort((a, b) => b.term.length - a.term.length);
  if (sorted.length === 0) return query;
  // One pass over the text, so a replacement is never replaced again.
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(${sorted.map((s) => escapeRegex(s.term)).join("|")})(e?s)?(?![\\p{L}\\p{N}])`, "gu");
  const lookup = new Map(sorted.map((s) => [s.term, s.replacement]));
  return query.replace(pattern, (_, term: string) => lookup.get(term) ?? term).replace(/\s+/g, " ").trim();
}

/** Words that say nothing about a product. */
const SMALL = new Set("a an and are at by for from i in is it me my of on or the to with".split(" "));

/** Products that have every word. With prefix, the last word may be unfinished. */
async function exact(words: string[], prefix: boolean): Promise<Scope | null> {
  const wanted = words.filter((w, i) => !SMALL.has(w) || (prefix && i === words.length - 1));
  if (wanted.length === 0) return null;
  const whole = stems((prefix ? wanted.slice(0, -1) : wanted).join(" "));
  const start = prefix ? wanted.at(-1)! : null;
  const rows = await getDb().products.find(
    { $and: [{ isActive: true }, ...whole.map((w) => ({ searchWords: w as never })), ...(start ? [{ searchText: { $regex: new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegex(start)}`) } }] : [])] },
    { pick: ["id", "name", "popularity"] },
  );
  if (rows.length === 0) return null;
  // A word in the name counts more than one in the category or the material.
  const score = (name: string) => {
    const mine = stems(name);
    return whole.filter((w) => mine.includes(w)).length + (start && name.toLowerCase().split(/[^\p{L}\p{N}]+/u).some((w) => w.startsWith(start)) ? 1 : 0);
  };
  return ranked(rows.map((r) => ({ ...r, score: score(r.name) })));
}

type Scored = { id: number; popularity: number; score: number };
function ranked(rows: Scored[]): Scope {
  const order = rows.sort((a, b) => b.score - a.score || b.popularity - a.popularity || a.id - b.id).map((r) => r.id);
  return { where: { id: { $in: order } }, order };
}

/** Every group of three letters, in order. Two spaces before a word make its first letters count more. */
const threes = (text: string) => text.split(/[^\p{L}\p{N}]+/u).filter(Boolean).flatMap((word) => Array.from({ length: word.length + 1 }, (_, i) => `  ${word} `.slice(i, i + 3)));

/** From 0 to 1: how well the word fits the most similar part of the text. Spelling mistakes still give a high number. */
export function wordSimilarity(word: Set<string>, text: string[]) {
  let best = 0;
  for (let from = 0; from < text.length; from++) {
    if (!word.has(text[from]!)) continue;
    const seen = new Set<string>();
    let common = 0;
    // A part with many more letters than the word can never be the best one.
    for (let to = from; to < text.length && to < from + word.size * 3; to++) {
      if (seen.has(text[to]!)) continue;
      seen.add(text[to]!);
      if (!word.has(text[to]!)) continue;
      common++;
      best = Math.max(best, common / (word.size + seen.size - common));
    }
  }
  return best;
}

/** Finds products with similar words: all of them, or at least one of them. */
async function similar(words: string[]): Promise<Scope | null> {
  const parts = words.filter((w) => w.length > 2 || words.length === 1).map((w) => new Set(threes(w)));
  if (parts.length === 0) return null;
  const rows = (await getDb().products.find({ isActive: true }, { pick: ["id", "popularity", "searchText"] })).map((r) => {
    const text = threes(r.searchText);
    const scores = parts.map((p) => wordSimilarity(p, text));
    return { id: r.id, popularity: r.popularity, scores, score: Math.round(scores.reduce((n, s) => n + s, 0) * 100) / 100 };
  });
  for (const fits of [(s: number[]) => s.every((n) => n >= 0.5), (s: number[]) => s.some((n) => n >= 0.5)]) {
    const found = rows.filter((r) => fits(r.scores));
    if (found.length === 0) continue;
    const scope = ranked(found);
    const order = scope.order!.slice(0, MAX_SIMILAR);
    return { where: { id: { $in: order } }, order };
  }
  return null;
}

async function words(raw: string) {
  const synonyms = await getDb().searchSynonyms.find();
  return applySynonyms(cleanQuery(raw), [...synonyms, ...SAME_WORDS.filter((w) => !synonyms.some((s) => s.term === w.term))]).split(" ").filter(Boolean).slice(0, MAX_WORDS);
}

/** Tries exact words, then an unfinished last word, then similar spellings, then any one of the words. */
export async function resolveSearch(raw: string): Promise<{ scope: Scope; match: "exact" | "similar" | "none" } | null> {
  const list = await words(raw);
  if (list.length === 0) return null;
  for (const prefix of [false, true]) {
    const scope = await exact(list, prefix);
    if (scope) return { scope, match: "exact" };
  }
  const scope = await similar(list.some((w) => w.length > 2) ? list : [list.join(" ")]);
  return scope ? { scope, match: "similar" } : { scope: { where: { id: { $in: [] } } }, match: "none" };
}

export async function suggest(raw: string): Promise<Suggestions> {
  const empty: Suggestions = { categories: [], designs: [], products: [] };
  if (cleanQuery(raw).length < 2) return empty;
  const found = await resolveSearch(raw);
  if (!found || found.match === "none") return empty;
  const db = getDb();
  const [rows, categories, cards] = await Promise.all([
    db.products.find({ $and: [{ isActive: true }, found.scope.where] }, { pick: ["categoryId", "modelId", "popularity"] }),
    db.categories.find({}, { pick: ["id", "name", "slug", "singular", "imageUrl"] }),
    findCards(found.scope.where, soldOutLast(found.scope), 4),
  ]);
  const inCategory = new Map<number, number>();
  const best = new Map<number, { popularity: number; categoryId: number }>();
  for (const r of rows) {
    inCategory.set(r.categoryId, (inCategory.get(r.categoryId) ?? 0) + 1);
    if (r.popularity > (best.get(r.modelId)?.popularity ?? -Infinity)) best.set(r.modelId, r);
  }
  const top = [...best].sort(([a, x], [b, y]) => y.popularity - x.popularity || a - b).slice(0, 4);
  const models = await db.productModels.find({ id: { $in: top.map(([id]) => id) } }, { pick: ["id", "name"] });
  const categoryOf = (id: number) => categories.find((c) => c.id === id)!;
  return {
    categories: [...inCategory].sort(([a, x], [b, y]) => y - x || a - b).slice(0, 4).map(([id]) => categoryOf(id)).map((c) => ({ name: c.name, href: `/collection/${c.slug}`, image: c.imageUrl })),
    designs: top.map(([id, { categoryId }]) => ({ name: models.find((m) => m.id === id)!.name, category: categoryOf(categoryId).singular })).map((d) => ({ name: `${d.name} ${d.category.toLowerCase()}`, href: `/search?q=${encodeURIComponent(`${d.name} ${d.category}`.toLowerCase())}` })),
    products: cards.map((p) => ({ name: p.name, href: `/product/${p.slug}`, image: p.imagePlain, pricePaise: p.pricePaise })),
  };
}
