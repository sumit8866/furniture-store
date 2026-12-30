import "server-only";
import { getDb, type Db, type Tx } from "@/server/db/client";
import { contains } from "@/server/db/store";
import { indianDay } from "@/lib/dates";
import { isOutside, pathOf } from "@/lib/links";
import { Problem } from "@/lib/problem";
import { isSlug } from "@/lib/slug";

/* Keeps links in menus and on the home page working: a link must lead somewhere, and a page that is linked cannot disappear. */

const FIXED: Record<string, string> = { "/": "Home page", "/blog": "Blog", "/help": "Help", "/stores": "Store finder", "/track": "Track an order", "/cart": "Cart", "/wishlist": "Wishlist", "/account": "Account", "/account/orders": "Orders", "/account/reviews": "Reviews by the customer", "/login": "Log in" };

const isOut = () => ({ isActive: true, day: { $lte: indianDay(new Date()) } });

/** Stops with a message when a page of the shop does not exist or is hidden. Other websites are not checked. */
export async function needPage(db: Db | Tx, href: string, field?: string) {
  if (isOutside(href)) return;
  const path = pathOf(href);
  if (Object.hasOwn(FIXED, path) || path === "/search") return;
  const [, area, slug = "", more] = path.split("/");
  if (more === undefined && isSlug(slug)) {
    if (area === "collection" && ((await db.categories.has({ slug })) || (await db.collections.has({ slug })))) return;
    if (area === "product" && (await db.products.has({ slug, isActive: true }))) return;
    if (area === "blog" && (await db.posts.has({ slug, ...isOut() }))) return;
    if (area === "pages" && (await db.pages.has({ slug, isActive: true }))) return;
    if (area === "stores" && (await db.locations.has({ slug, kind: "store", isActive: true }))) return;
  }
  throw new Problem(`The shop has no page ${path}, or it is hidden. Choose a page from the list.`, field);
}

/** Stops when a menu or the home page still links to this page. */
export async function needUnused(tx: Tx, path: string, what = "page") {
  const slug = path.split("/").at(-1)!;
  const leads = (text: string) => [`"`, "?", "#"].some((end) => text.includes(`"${path}${end}`));
  const isCollection = path.startsWith("/collection/");
  const blocks = await tx.pageBlocks.find({ isActive: true }, { pick: ["data"] });
  if (blocks.some(({ data }) => leads(JSON.stringify(data)) || (isCollection && ((Array.isArray(data.slugs) && data.slugs.includes(slug)) || data.collection === slug)))) throw new Problem(`The home page links to this ${what}. Change the home page first.`);
  const link = (await tx.menuLinks.find({ isActive: true, href: contains(path) }, { sort: { id: 1 } })).find(({ href }) => leads(`"${href}"`));
  if (link) throw new Problem(`The menu link "${link.label}" leads to this ${what}. Change the menu first.`);
}

/** Every page staff can link to, for the list under a link field. */
export async function listLinkChoices(): Promise<{ href: string; label: string }[]> {
  const db = getDb();
  const [categoryRows, collectionRows, pageRows, postRows, storeRows] = await Promise.all([
    db.categories.find({}, { sort: { sort: 1, id: 1 } }),
    db.collections.find({}, { sort: { id: 1 } }),
    db.pages.find({ isActive: true }, { sort: { title: 1 }, pick: ["slug", "title"] }),
    db.posts.find(isOut(), { sort: { day: -1 }, limit: 100, pick: ["slug", "title"] }),
    db.locations.find({ kind: "store", isActive: true }, { sort: { sort: 1, id: 1 } }),
  ]);
  const under = (area: string, rows: ({ slug: string } & ({ name: string } | { title: string }))[]) => rows.map((r) => ({ href: `/${area}/${r.slug}`, label: "name" in r ? r.name : r.title }));
  return [...under("collection", collectionRows), ...under("collection", categoryRows), ...under("pages", pageRows), ...under("blog", postRows), ...under("stores", storeRows), ...Object.entries(FIXED).map(([href, label]) => ({ href, label }))];
}
