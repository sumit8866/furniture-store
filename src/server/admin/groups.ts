import "server-only";
import { getDb, type Tx } from "@/server/db/client";
import { refreshSearch } from "@/server/db/search-text";
import { deletePicture, savePicture } from "@/server/storage";
import { Problem } from "@/lib/problem";
import { slugify } from "@/lib/slug";
import type { Staff } from "@/lib/staff";
import { diff, record } from "./activity";
import { needUnused } from "./links";

/* Categories, collections, brands and specs. */

const HOME = "/admin/categories";

/** Categories and collections share one kind of address in the shop, so a name must be free in both. */
async function freeGroupSlug(tx: Tx, name: string) {
  await tx.hold("group addresses");
  const base = slugify(name).slice(0, 80) || "group";
  for (let n = 1; ; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (!(await tx.categories.has({ slug })) && !(await tx.collections.has({ slug }))) return slug;
  }
}

export async function listGroups() {
  const db = getDb();
  const [categories, filters, collections, members, brands, attributes, inCategory, ofBrand, withSpec] = await Promise.all([
    db.categories.find({}, { sort: { sort: 1, id: 1 } }),
    db.categoryFilters.find({}, { sort: { sort: 1 } }),
    db.collections.find({}, { sort: { id: 1 } }),
    db.collectionProducts.tally("collectionId"),
    db.brands.find({}, { sort: { name: 1 }, pick: ["id", "name", "isOwn"] }),
    db.attributes.find({}, { sort: { sort: 1, key: 1 }, pick: ["key", "label", "unit", "isHighlight", "sort"] }),
    db.products.tally("categoryId"),
    db.products.tally("brandId"),
    db.products.aggregate<{ _id: string; n: number }>([{ $project: { spec: { $objectToArray: "$specs" } } }, { $unwind: "$spec" }, { $group: { _id: "$spec.k", n: { $sum: 1 } } }]),
  ]);
  return {
    categories: categories.map((c) => ({ ...c, products: inCategory[`${c.id}`] ?? 0, filters: filters.filter((f) => f.categoryId === c.id).map((f) => f.attributeKey) })),
    collections: collections.map((c) => ({ ...c, products: members[`${c.id}`] ?? 0 })),
    brands: brands.map((b) => ({ ...b, products: ofBrand[`${b.id}`] ?? 0 })),
    specs: attributes.map((a) => ({ ...a, products: withSpec.find((s) => s._id === a.key)?.n ?? 0 })),
  };
}
export type Groups = Awaited<ReturnType<typeof listGroups>>;

export async function saveCategory(by: Staff, input: { id: number | null; name: string; singular: string; parentId: number | null; blurb: string; sort: number; filters: string[] }): Promise<number> {
  const { id, filters, ...data } = input;
  return getDb().transaction(async (tx) => {
    if (data.parentId !== null) {
      const parent = await tx.categories.lockOne({ id: data.parentId });
      if (!parent || parent.parentId !== null || parent.id === id) throw new Problem("Choose a room.", "parentId");
      if (id && (await tx.categories.has({ parentId: id }))) throw new Problem("This room has categories inside it, so it cannot move into another room.");
    }
    const known = await tx.attributes.distinct("key", { key: { $in: filters } });
    let saved = id;
    if (id) {
      const before = await tx.categories.lockOne({ id });
      if (!before) throw new Problem("This category was not found.");
      await tx.categories.update({ id }, data);
      await refreshSearch(tx, { categoryId: { $in: [id, ...(await tx.categories.distinct("id", { parentId: id }))] } });
      await record(tx, by, { area: "products", text: `changed the category ${data.name}`, href: HOME, changes: diff({ name: before.name, singular: before.singular, parentId: before.parentId, blurb: before.blurb, sort: before.sort }, data) });
    } else {
      saved = (await tx.categories.insert({ ...data, slug: await freeGroupSlug(tx, data.name) })).id;
      await record(tx, by, { area: "products", text: `added the category ${data.name}`, href: HOME });
    }
    await tx.categoryFilters.remove({ categoryId: saved! });
    const keys = filters.filter((k) => known.includes(k));
    await tx.categoryFilters.insertMany(keys.map((attributeKey, sort) => ({ categoryId: saved!, attributeKey, sort })));
    return saved!;
  });
}

export async function deleteGroup(by: Staff, input: { kind: "category" | "collection" | "brand" | "spec"; id: string }) {
  const id = Number(input.id) || 0;
  const picture = await getDb().transaction(async (tx) => {
    const done = (name: string) => record(tx, by, { area: "products", text: `deleted the ${input.kind} ${name}`, href: HOME });
    if (input.kind === "spec") {
      const spec = await tx.attributes.lockOne({ key: input.id });
      if (!spec) throw new Problem("This was already deleted.");
      if (await tx.products.has({ [`specs.${spec.key}`]: { $exists: true } })) throw new Problem("Products use this spec. Empty it on those products first.");
      await tx.categoryFilters.remove({ attributeKey: spec.key });
      await tx.attributes.remove({ key: spec.key });
      return void (await done(spec.label));
    }
    if (input.kind === "brand") {
      const brand = await tx.brands.lockOne({ id });
      if (!brand) throw new Problem("This was already deleted.");
      if (await tx.products.has({ brandId: id })) throw new Problem("Products use this brand. Change those products first.");
      await tx.brands.remove({ id });
      return void (await done(brand.name));
    }
    const row = input.kind === "category" ? await tx.categories.lockOne({ id }) : await tx.collections.lockOne({ id });
    if (!row) throw new Problem("This was already deleted.");
    await needUnused(tx, `/collection/${row.slug}`, input.kind);
    if (input.kind === "category" && ((await tx.products.has({ categoryId: id })) || (await tx.categories.has({ parentId: id })))) throw new Problem("Move its products and categories somewhere else first.");
    if (input.kind === "category") await tx.categories.remove({ id });
    else await tx.collections.remove({ id });
    await done(row.name);
    return row.imageUrl;
  });
  if (picture) await deletePicture(picture);
}

export async function getCollectionSkus(id: number) {
  const db = getDb();
  const members = await db.collectionProducts.find({ collectionId: id }, { sort: { sort: 1, productId: 1 } });
  const skus = new Map((await db.products.find({ id: { $in: members.map((m) => m.productId) } }, { pick: ["id", "sku"] })).map((p) => [p.id, p.sku]));
  return members.flatMap((m) => skus.get(m.productId) ?? []);
}

/** Saves a hand-picked group. The products show in the order of the list. */
export async function saveCollection(by: Staff, input: { id: number | null; name: string; blurb: string; skus: string[] }): Promise<number> {
  return getDb().transaction(async (tx) => {
    const found = await tx.products.find({ sku: { $in: input.skus } }, { pick: ["id", "sku"] });
    const missing = input.skus.filter((sku) => !found.some((p) => p.sku === sku));
    if (missing.length) throw new Problem(`These SKUs do not exist: ${missing.slice(0, 5).join(", ")}${missing.length > 5 ? ` and ${missing.length - 5} more` : ""}.`, "skus");
    const data = { name: input.name, blurb: input.blurb };
    let id = input.id;
    if (id) {
      if ((await tx.collections.update({ id }, data)) === 0) throw new Problem("This collection was not found.");
    } else id = (await tx.collections.insert({ ...data, slug: await freeGroupSlug(tx, input.name) })).id;
    const collectionId = id;
    await tx.collectionProducts.remove({ collectionId });
    await tx.collectionProducts.insertMany(input.skus.map((sku, sort) => ({ collectionId, productId: found.find((p) => p.sku === sku)!.id, sort })));
    await record(tx, by, { area: "products", text: `${input.id ? "changed" : "added"} the collection ${input.name} with ${input.skus.length} products`, href: HOME });
    return id;
  });
}

export async function saveBrand(by: Staff, input: { id: number | null; name: string }) {
  await getDb().transaction(async (tx) => {
    await tx.hold("brands");
    if ((await tx.brands.find({ id: { $ne: input.id ?? 0 } })).some((b) => b.name.toLowerCase() === input.name.toLowerCase())) throw new Problem("This brand already exists.", "name");
    if (input.id) {
      await tx.brands.update({ id: input.id }, { name: input.name });
      await refreshSearch(tx, { brandId: input.id });
    } else {
      const base = slugify(input.name) || "brand";
      const slug = (await tx.brands.has({ slug: base })) ? `${base}-${Date.now().toString(36)}` : base;
      await tx.brands.insert({ name: input.name, slug });
    }
    await record(tx, by, { area: "products", text: `${input.id ? "renamed a brand to" : "added the brand"} ${input.name}`, href: HOME });
  });
}

export async function saveSpec(by: Staff, input: { key: string; label: string; unit: string; isHighlight: boolean; sort: number }) {
  const { key, ...data } = { ...input, unit: input.unit || null };
  await getDb().transaction(async (tx) => {
    await tx.hold("specs");
    if ((await tx.attributes.find({ key: { $ne: key } })).some((a) => a.label.toLowerCase() === data.label.toLowerCase())) throw new Problem("A spec with this name already exists.", "label");
    if (key) {
      if ((await tx.attributes.update({ key }, data)) === 0) throw new Problem("This spec was not found.");
    } else {
      const made = slugify(data.label).slice(0, 40);
      // These words already mean something else in the address of a filtered page.
      if (!made || ["brand", "category", "price", "min", "max", "discount", "stock", "sort", "page", "q"].includes(made) || (await tx.attributes.has({ key: made }))) throw new Problem("Choose another name for this spec.", "label");
      await tx.attributes.insert({ key: made, ...data });
    }
    await record(tx, by, { area: "products", text: `${key ? "changed" : "added"} the spec ${data.label}`, href: HOME });
  });
}

/** Sets the picture of a category or a collection. */
export async function setGroupPicture(by: Staff, kind: "category" | "collection", id: number, bytes: Uint8Array) {
  const url = await savePicture(bytes);
  try {
    const old = await getDb().transaction(async (tx) => {
      const before = kind === "category" ? await tx.categories.lockOne({ id }) : await tx.collections.lockOne({ id });
      if (!before) throw new Problem("This group was not found.");
      if (kind === "category") await tx.categories.update({ id }, { imageUrl: url });
      else await tx.collections.update({ id }, { imageUrl: url });
      await record(tx, by, { area: "products", text: `changed the picture of the ${kind} ${before.name}`, href: HOME });
      return before.imageUrl;
    });
    if (old) await deletePicture(old);
  } catch (error) {
    await deletePicture(url);
    throw error;
  }
}
