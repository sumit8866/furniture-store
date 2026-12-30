import "server-only";
import { cache } from "react";
import { getDb } from "@/server/db/client";
import type { Row } from "@/server/db/schema";
import { PINCODE } from "@/lib/delivery";
import { indianDay } from "@/lib/dates";
import { plainText } from "@/lib/rich";
import { isSlug } from "@/lib/slug";
import { getStores } from "./product";

/* Pages with text, the blog, help and the store finder. */

export const getPage = cache(async (slug: string) => (isSlug(slug) ? getDb().pages.one({ slug, isActive: true }) : null));

/* ---------- Blog ---------- */

const isOut = (now = new Date()) => ({ isActive: true, day: { $lte: indianDay(now) } });
const CARD = ["id", "slug", "title", "summary", "imageUrl", "imageAlt", "day"] as const;
export type PostCard = { id: number; slug: string; title: string; summary: string; imageUrl: string | null; imageAlt: string; day: string };
const NEWEST = { day: -1, id: -1 } as const;
export const POSTS_PER_PAGE = 12;

export async function listPosts(page: number, now = new Date()) {
  const { posts } = getDb();
  const [rows, total] = await Promise.all([posts.find(isOut(now), { pick: CARD, sort: NEWEST, limit: POSTS_PER_PAGE, skip: (page - 1) * POSTS_PER_PAGE }), posts.count(isOut(now))]);
  return { rows, pages: Math.max(1, Math.ceil(total / POSTS_PER_PAGE)) };
}
export const getNewestPosts = (limit: number, except = 0, now = new Date()): Promise<PostCard[]> => getDb().posts.find({ ...isOut(now), id: { $ne: except } }, { pick: CARD, sort: NEWEST, limit });

export type Post = PostCard & { body: string; updatedAt: Date; collection: { slug: string; name: string } | null };
async function withCollection(post: Row<"posts"> | null): Promise<Post | null> {
  if (!post) return null;
  const { id, slug, title, summary, imageUrl, imageAlt, day, body, updatedAt } = post;
  return { id, slug, title, summary, imageUrl, imageAlt, day, body, updatedAt, collection: post.collectionId ? await getDb().collections.one({ id: post.collectionId }, { pick: ["slug", "name"] }) : null };
}
export const getPost = cache(async (slug: string) => (isSlug(slug) ? withCollection(await getDb().posts.one({ slug, ...isOut() })) : null));
/** Also finds a post that is not in the shop yet, for the admin preview. */
export const getPostById = async (id: number) => withCollection(await getDb().posts.one({ id }));

/* ---------- Help ---------- */

export type HelpTopic = { id: number; slug: string; title: string; questions: { id: number; question: string; answer: string }[] };

/** Topics with their questions. A search keeps the questions that have every word. */
export async function getHelp(search = ""): Promise<HelpTopic[]> {
  const db = getDb();
  const [topics, questions] = await Promise.all([
    db.helpTopics.find({}, { sort: { sort: 1, id: 1 } }),
    db.helpQuestions.find({ isActive: true }, { sort: { sort: 1, id: 1 } }),
  ]);
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const fits = (q: (typeof questions)[number], topic: string) => {
    const text = `${topic} ${q.question} ${plainText(q.answer)}`.toLowerCase();
    return words.every((w) => text.includes(w));
  };
  return topics
    .map((t) => ({ id: t.id, slug: t.slug, title: t.title, questions: questions.filter((q) => q.topicId === t.id && fits(q, t.title)).map(({ id, question, answer }) => ({ id, question, answer })) }))
    .filter((t) => t.questions.length > 0);
}

/* ---------- Stores ---------- */

export type Store = Awaited<ReturnType<typeof getStores>>[number];
export const getStore = cache(async (slug: string) => (isSlug(slug) ? getDb().locations.one({ slug, kind: "store", isActive: true }) : null));

/**
 * Finds stores by city, state, area or pincode. The first numbers of an Indian pincode name the region:
 * 2 equal numbers are the same part of the country, 3 are the same district. That is close enough to sort stores without a map service.
 */
export function findStores(stores: Store[], near: string): { stores: Store[]; found: boolean } {
  const wanted = near.trim().toLowerCase();
  if (!wanted) return { stores, found: true };
  const pincode = wanted.replace(/\s/g, "");
  if (PINCODE.test(pincode)) {
    const same = (s: Store) => [...pincode].findIndex((n, i) => n !== s.pincode[i]);
    const score = (s: Store) => (pincode === s.pincode ? 6 : same(s));
    const close = stores.filter((s) => score(s) >= 2).sort((a, b) => score(b) - score(a));
    return close.length ? { stores: close, found: true } : { stores, found: false };
  }
  const words = wanted.split(/[\s,]+/).filter(Boolean);
  const match = stores.filter((s) => words.every((w) => `${s.name} ${s.city} ${s.state} ${s.address} ${s.pincode}`.toLowerCase().includes(w)));
  return match.length ? { stores: match, found: true } : { stores, found: false };
}

/** Opens the place in Google Maps. Only the address of the store is in the link. */
export const mapLink = (s: Pick<Store, "mapUrl" | "name" | "address" | "city" | "pincode">) => s.mapUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.address}, ${s.city} ${s.pincode}`)}`;

/** Addresses for the site map. */
export async function getContentPaths() {
  const db = getDb();
  const [pageRows, postRows, storeRows] = await Promise.all([db.pages.find({ isActive: true }, { pick: ["slug"], sort: { id: 1 } }), db.posts.find(isOut(), { pick: ["slug"], sort: { id: 1 } }), getStores()]);
  return ["/blog", "/help", "/stores", ...pageRows.map((p) => `/pages/${p.slug}`), ...postRows.map((p) => `/blog/${p.slug}`), ...storeRows.map((s) => `/stores/${s.slug}`)];
}
