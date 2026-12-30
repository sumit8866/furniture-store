import "server-only";
import { cache } from "react";
import { getDb } from "@/server/db/client";
import { scopes, type Scope } from "./listing";

export type NavCategory = { id: number; slug: string; name: string; singular: string; blurb: string; imageUrl: string | null };
export type NavRoom = NavCategory & { children: NavCategory[] };

/** Rooms and the categories inside them, for menus. Read once per page view. */
export const getNavigation = cache(async (): Promise<NavRoom[]> => {
  const rows = await getDb().categories.find({}, { sort: { sort: 1, id: 1 } });
  const clean = ({ id, slug, name, singular, blurb, imageUrl }: (typeof rows)[number]): NavCategory => ({ id, slug, name, singular, blurb, imageUrl });
  return rows.filter((r) => r.parentId === null).map((room) => ({ ...clean(room), children: rows.filter((r) => r.parentId === room.id).map(clean) }));
});

export const getCollections = cache(() => getDb().collections.find({}, { sort: { id: 1 } }));

/** Filters used where products of many kinds are mixed. */
export const GENERAL_FILTERS = ["material", "colour"];

export type ListingPage = {
  slug: string;
  name: string;
  blurb: string;
  imageUrl: string | null;
  scope: Scope;
  attributeKeys: string[];
  showCategories: boolean;
  parent: NavRoom | null;
  /** Links to more specific pages. */
  children: NavCategory[];
};

/** Finds the room, category or hand-picked collection behind /collection/[slug]. */
export const getListingPage = cache(async (slug: string): Promise<ListingPage | null> => {
  const rooms = await getNavigation();
  const room = rooms.find((r) => r.slug === slug) ?? null;
  const parent = rooms.find((r) => r.children.some((c) => c.slug === slug)) ?? null;
  const category = room ?? parent?.children.find((c) => c.slug === slug);

  if (category) {
    const filters = await getDb().categoryFilters.find({ categoryId: category.id }, { sort: { sort: 1 } });
    return {
      slug,
      name: category.name,
      blurb: category.blurb,
      imageUrl: category.imageUrl,
      scope: scopes.categories(room ? [room.id, ...room.children.map((c) => c.id)] : [category.id]),
      attributeKeys: filters.map((f) => f.attributeKey),
      showCategories: room !== null,
      parent,
      children: room?.children ?? [],
    };
  }

  const collection = (await getCollections()).find((c) => c.slug === slug);
  if (!collection) return null;
  return {
    slug,
    name: collection.name,
    blurb: collection.blurb,
    imageUrl: collection.imageUrl,
    scope: await scopes.collection(collection.id),
    attributeKeys: GENERAL_FILTERS,
    showCategories: true,
    parent: null,
    children: [],
  };
});

/** Every filter name a listing page understands. */
export const filterKeys = (attributeKeys: string[]) => ["brand", "category", ...attributeKeys];
