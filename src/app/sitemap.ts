import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { siteUrl } from "@/config/brand";
import { getCollections, getNavigation } from "@/server/services/catalogue";
import { getContentPaths } from "@/server/services/content";
import { getAllSlugs } from "@/server/services/product";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const [rooms, collections, products, content] = await Promise.all([getNavigation(), getCollections(), getAllSlugs(), getContentPaths()]);
  const lists = [...rooms.flatMap((r) => [r.slug, ...r.children.map((c) => c.slug)]), ...collections.map((c) => c.slug)];
  return ["", ...lists.map((s) => `/collection/${s}`), ...products.map((s) => `/product/${s}`), ...content].map((path) => ({ url: siteUrl + path }));
}
