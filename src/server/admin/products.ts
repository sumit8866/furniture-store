import "server-only";
import { getDb, type Tx } from "@/server/db/client";
import type { Row as RowOf } from "@/server/db/schema";
import { contains, type Where } from "@/server/db/store";
import { deletePicture, savePicture } from "@/server/storage";
import { formatPaise } from "@/lib/money";
import { Problem } from "@/lib/problem";
import { slugify } from "@/lib/slug";
import type { Staff } from "@/lib/staff";
import { refreshSearch } from "@/server/db/search-text";
import { getSettings } from "@/server/services/settings";
import { diff, record } from "./activity";
import { needUnused } from "./links";

const PAGE = 30;
const MAX_PICTURES = 12;
const page = (id: number) => `/admin/products/${id}`;
type Row = RowOf<"products">;

/* ---------- Helpers shared with the file import ---------- */

/** The first free address for a name: "mira-sofa", then "mira-sofa-2". It is added to the taken ones. */
export function nextSlug(taken: Set<string>, name: string) {
  const base = slugify(name).slice(0, 150) || "product";
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  taken.add(slug);
  return slug;
}
const freeSlug = async (tx: Tx, table: "products" | "productModels", name: string) => nextSlug(new Set(await (tx[table] as Tx["products"]).distinct("slug", { slug: { $regex: new RegExp(`^${slugify(name).slice(0, 150) || "product"}`) } })), name);

/** Holds the brand and the category, so nobody can delete them while a product moves into them. */
export async function holdGroups(tx: Tx, brandIds: number[], categoryIds: number[]) {
  const [brands, categories] = [await tx.brands.lock({ id: { $in: brandIds } }), await tx.categories.lock({ id: { $in: categoryIds } })];
  if (brands.length < new Set(brandIds).size) throw new Problem("Choose a brand.", "brandId");
  if (categories.length < new Set(categoryIds).size) throw new Problem("Choose a category.", "categoryId");
}

/** Locks a product and all other colours and sizes of its design, in the same order as a checkout does. */
async function lockProduct(tx: Tx, id: number): Promise<Row> {
  const found = await tx.products.one({ id }, { pick: ["modelId"] });
  const rows = found ? await tx.products.lock({ modelId: found.modelId }, { sort: { id: 1 } }) : [];
  const row = rows.find((r) => r.id === id);
  if (!row) throw new Problem("This product was not found.");
  return row;
}

async function checkSku(tx: Tx, sku: string, except = 0) {
  if (await tx.products.has({ sku, id: { $ne: except } })) throw new Problem(`Another product already uses the SKU ${sku}.`, "sku");
}

/* ---------- Lists ---------- */

export const PRODUCT_VIEWS = ["all", "live", "hidden", "low", "out"] as const;
export type ProductFilter = { view: (typeof PRODUCT_VIEWS)[number]; search: string; categoryId: number | null; page: number };

export async function findProducts(f: ProductFilter) {
  const db = getDb();
  const { lowStock } = await getSettings();
  const view: Where<Row> = { all: {}, live: { isActive: true }, hidden: { isActive: false }, low: { stock: { $gte: 1, $lte: lowStock } }, out: { stock: 0 } }[f.view];
  const inside = f.categoryId ? [f.categoryId, ...(await db.categories.distinct("id", { parentId: f.categoryId }))] : null;
  const words = f.search.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6).map(contains);
  const where: Where<Row> = { $and: [view, inside ? { categoryId: { $in: inside } } : {}, ...words.map((w) => ({ $or: [{ sku: w }, { name: w }, { searchText: w }] }))] };
  const [found, total, categories] = await Promise.all([
    db.products.find(where, { sort: { id: -1 }, limit: PAGE, skip: (f.page - 1) * PAGE, pick: ["id", "sku", "slug", "name", "categoryId", "pricePaise", "mrpPaise", "stock", "isActive"] }),
    db.products.count(where),
    db.categories.find({}, { pick: ["id", "name"] }),
  ]);
  const images = await db.productImages.find({ productId: { $in: found.map((r) => r.id) } }, { sort: { sort: 1 }, pick: ["productId", "url"] });
  const rows = found.map(({ categoryId, ...r }) => ({ ...r, category: categories.find((c) => c.id === categoryId)!.name, image: images.find((i) => i.productId === r.id)?.url ?? null, isLow: r.stock > 0 && r.stock <= lowStock }));
  return { rows, total, pages: Math.max(1, Math.ceil(total / PAGE)) };
}

export async function getProductForStaff(id: number) {
  const db = getDb();
  const product = await db.products.one({ id });
  if (!product) return null;
  const [model, images, inCollections, siblings, wasSold] = await Promise.all([
    db.productModels.one({ id: product.modelId }),
    db.productImages.find({ productId: id }, { sort: { sort: 1 } }),
    db.collectionProducts.distinct("collectionId", { productId: id }),
    db.products.find({ modelId: product.modelId }, { sort: { id: 1 }, pick: ["id", "name", "sku", "swatch", "stock", "isActive"] }),
    db.orderItems.has({ productId: id }),
  ]);
  return { ...product, model: model!, images, collections: inCollections, siblings, wasSold };
}
export type StaffProduct = NonNullable<Awaited<ReturnType<typeof getProductForStaff>>>;

/** Everything the choices in the product form need. */
export async function getChoices() {
  const db = getDb();
  const [categoryRows, brandRows, collectionRows, specRows] = await Promise.all([
    db.categories.find({}, { sort: { sort: 1, id: 1 }, pick: ["id", "name", "parentId"] }),
    db.brands.find({}, { sort: { name: 1 }, pick: ["id", "name"] }),
    db.collections.find({}, { sort: { id: 1 }, pick: ["id", "name"] }),
    db.attributes.find({}, { sort: { sort: 1, key: 1 } }),
  ]);
  const rooms = categoryRows.filter((c) => c.parentId === null).map((room) => ({ ...room, children: categoryRows.filter((c) => c.parentId === room.id) }));
  return { rooms, brands: brandRows, collections: collectionRows, specs: specRows };
}

/* ---------- Changing products ---------- */

const PLAIN = ["name", "sku", "pricePaise", "mrpPaise", "gstPercent", "hsn", "packDays", "badge", "swatch", "description", "highlights", "care", "isActive", "brandId", "categoryId"] as const;
export type ProductChange = Partial<Pick<Row, (typeof PLAIN)[number]>>;

/**
 * Changes one product inside a transaction. The brand and category belong to the design, so they change for all its colours and sizes.
 * The caller refreshes the search. With "later", the change of the product itself is only added to that list, so a file can save many at once.
 */
export async function applyChange(tx: Tx, before: Row, change: ProductChange, specs: Record<string, string>, later?: { where: { id: number }; set: Partial<Row> }[]) {
  const changedSpecs = Object.fromEntries(Object.entries(specs).filter(([key, value]) => (before.specs[key] ?? "") !== value));
  const changes = { ...diff(before as unknown as Record<string, unknown>, change), ...Object.fromEntries(Object.entries(changedSpecs).map(([key, value]) => [`spec: ${key}`, [before.specs[key] ?? "", value] as [unknown, unknown]])) };
  if (Object.keys(changes).length === 0) return changes;
  if (change.isActive && !before.isActive && !(await tx.productImages.has({ productId: before.id }))) throw new Problem("Add a picture before you show this product in the shop.");
  if (before.isActive && change.isActive === false) await needUnused(tx, `/product/${before.slug}`, "product");
  if (change.sku && change.sku !== before.sku) await checkSku(tx, change.sku, before.id);
  if (changes.brandId || changes.categoryId) {
    const group = { brandId: change.brandId ?? before.brandId, categoryId: change.categoryId ?? before.categoryId };
    await holdGroups(tx, [group.brandId], [group.categoryId]);
    await tx.products.update({ modelId: before.modelId }, group);
    await tx.productModels.update({ id: before.modelId }, group);
  }
  // An empty spec is removed.
  const one = { where: { id: before.id }, set: { ...change, specs: onlyFilled({ ...before.specs, ...changedSpecs }) } };
  if (later) later.push(one);
  else await tx.products.update(one.where, one.set);
  return changes;
}
export const onlyFilled = (specs: Record<string, string>) => Object.fromEntries(Object.entries(specs).filter(([, value]) => value !== ""));

export type SaveProduct = Required<ProductChange> & { id: number; specs: Record<string, string>; collections: number[]; options: string[] };

export async function saveProduct(by: Staff, input: SaveProduct) {
  const { id, specs, collections: wanted, options, ...change } = input;
  await getDb().transaction(async (tx) => {
    const before = await lockProduct(tx, id);
    const known = new Set(await tx.attributes.distinct("key"));
    const changes = await applyChange(tx, before, { ...change, badge: change.badge || null }, Object.fromEntries(Object.entries(specs).filter(([key]) => known.has(key))));
    if (Object.keys(changes).length) await refreshSearch(tx, { modelId: before.modelId });

    const model = await tx.productModels.one({ id: before.modelId });
    // Choices that were there keep their order on the product page. New ones come after them.
    const optionKeys = [...model!.optionKeys.filter((key) => options.includes(key)), ...options.filter((key) => known.has(key) && !model!.optionKeys.includes(key))];
    if (JSON.stringify(model!.optionKeys) !== JSON.stringify(optionKeys)) {
      await tx.productModels.update({ id: before.modelId }, { optionKeys });
      changes.options = [model!.optionKeys, optionKeys];
    }

    const now = await tx.collectionProducts.distinct("collectionId", { productId: id });
    const [added, removed] = [wanted.filter((c) => !now.includes(c)), now.filter((c) => !wanted.includes(c))];
    if (removed.length) await tx.collectionProducts.remove({ productId: id, collectionId: { $in: removed } });
    for (const { id: collectionId } of await tx.collections.lock({ id: { $in: added } })) {
      const last = await tx.collectionProducts.one({ collectionId }, { sort: { sort: -1 } });
      await tx.collectionProducts.insert({ collectionId, productId: id, sort: (last?.sort ?? -1) + 1 });
    }
    if (added.length || removed.length) changes.collections = [now, wanted];

    if (Object.keys(changes).length === 0) return;
    const price = changes.pricePaise ? ` The price went from ${formatPaise(before.pricePaise)} to ${formatPaise(change.pricePaise)}.` : "";
    await record(tx, by, { area: "products", text: `changed ${change.name}.${price}`, href: page(id), changes });
  });
}

export type NewProduct = { design: string; name: string; sku: string; brandId: number; categoryId: number; pricePaise: number; mrpPaise: number };

/** Makes a new design with its first product. It stays hidden until someone shows it. */
export async function addProduct(by: Staff, input: NewProduct): Promise<number> {
  return getDb().transaction(async (tx) => {
    await checkSku(tx, input.sku);
    const { design, ...rest } = input;
    await holdGroups(tx, [input.brandId], [input.categoryId]);
    const model = await tx.productModels.insert({ slug: await freeSlug(tx, "productModels", input.name), name: design, brandId: input.brandId, categoryId: input.categoryId });
    const product = await tx.products.insert({ ...rest, modelId: model.id, slug: await freeSlug(tx, "products", input.name), isActive: false, popularity: 500 });
    await refreshSearch(tx, { id: product.id });
    await record(tx, by, { area: "products", text: `added ${input.name}`, href: page(product.id) });
    return product.id;
  });
}

/** Copies a product to make another colour or size of the same design. Pictures and stock are not copied. */
export async function copyProduct(by: Staff, input: { id: number; name: string; sku: string }): Promise<number> {
  return getDb().transaction(async (tx) => {
    const from = await lockProduct(tx, input.id);
    await checkSku(tx, input.sku);
    const { id: _id, createdAt: _created, stock: _stock, ...rest } = from;
    const product = await tx.products.insert({ ...rest, name: input.name, sku: input.sku, slug: await freeSlug(tx, "products", input.name), isActive: false, badge: null });
    await refreshSearch(tx, { id: product.id });
    await record(tx, by, { area: "products", text: `added ${input.name} as a copy of ${from.name}`, href: page(product.id) });
    return product.id;
  });
}

/** Deletes a product that nobody ever ordered. Sold products stay, because old orders point to them. */
export async function deleteProduct(by: Staff, id: number) {
  const pictures = await getDb().transaction(async (tx) => {
    const product = await lockProduct(tx, id);
    if (await tx.orderItems.has({ productId: id })) throw new Problem("Customers ordered this product, so it cannot be deleted. Hide it instead.");
    if (product.isActive) await needUnused(tx, `/product/${product.slug}`, "product");
    const images = await tx.productImages.find({ productId: id }, { pick: ["url"] });
    await tx.products.remove({ id });
    if (!(await tx.products.has({ modelId: product.modelId }))) await tx.productModels.remove({ id: product.modelId });
    await record(tx, by, { area: "products", text: `deleted ${product.name} (${product.sku})` });
    return images;
  });
  for (const { url } of pictures) await deletePicture(url);
}

/* ---------- Pictures ---------- */

const picturesOf = (tx: Tx, productId: number) => tx.productImages.find({ productId }, { sort: { sort: 1 } });

/** Gives pictures the positions 0, 1, 2 and so on. The first step moves them out of the way, because two pictures may never share a position. */
async function renumber(tx: Tx, ids: number[]) {
  for (const [i, id] of ids.entries()) await tx.productImages.update({ id }, { sort: 1000 + i });
  for (const [i, id] of ids.entries()) await tx.productImages.update({ id }, { sort: i });
}

export async function addPicture(by: Staff, productId: number, bytes: Uint8Array) {
  const url = await savePicture(bytes);
  try {
    await getDb().transaction(async (tx) => {
      const product = await lockProduct(tx, productId);
      const now = await picturesOf(tx, productId);
      if (now.length >= MAX_PICTURES) throw new Problem(`A product can have up to ${MAX_PICTURES} pictures. Remove one first.`);
      await tx.productImages.insert({ productId, url, alt: product.name, sort: now.length });
      await record(tx, by, { area: "products", text: `added a picture to ${product.name}`, href: page(productId) });
    });
  } catch (error) {
    await deletePicture(url);
    throw error;
  }
}

export async function changePicture(by: Staff, input: { id: number; to: "first" | "earlier" | "later" | "remove" | "text"; alt?: string }) {
  const gone = await getDb().transaction(async (tx) => {
    const found = await tx.productImages.one({ id: input.id });
    if (!found) throw new Problem("This picture is already gone.");
    const product = await lockProduct(tx, found.productId);
    const now = await picturesOf(tx, product.id);
    const at = now.findIndex((p) => p.id === input.id);
    const picture = now[at];
    if (!picture) throw new Problem("This picture is already gone.");
    const rest = now.filter((p) => p.id !== input.id).map((p) => p.id);
    if (input.to === "text") await tx.productImages.update({ id: input.id }, { alt: input.alt || product.name });
    else if (input.to === "remove") {
      if (product.isActive && rest.length === 0) throw new Problem("A product in the shop needs a picture. Add another one first, or hide the product.");
      await tx.productImages.remove({ id: input.id });
      await renumber(tx, rest);
    } else {
      const place = input.to === "first" ? 0 : Math.min(rest.length, Math.max(0, at + (input.to === "earlier" ? -1 : 1)));
      await renumber(tx, [...rest.slice(0, place), input.id, ...rest.slice(place)]);
    }
    await record(tx, by, { area: "products", text: `${{ text: "described", remove: "removed", first: "moved", earlier: "moved", later: "moved" }[input.to]} a picture of ${product.name}`, href: page(product.id) });
    return input.to === "remove" ? picture.url : null;
  });
  // An old order may still show this picture, so the file stays while any order uses it.
  if (gone && !(await getDb().orderItems.has({ image: gone }))) await deletePicture(gone);
}
