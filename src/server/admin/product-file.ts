import "server-only";
import { getDb, type Tx } from "@/server/db/client";
import type { New, Row } from "@/server/db/schema";
import { isPriceRight, PRICE_MESSAGE, productFields } from "@/lib/admin-forms";
import { decodeCsv, parseCsv } from "@/lib/csv";
import { Problem } from "@/lib/problem";
import type { Staff } from "@/lib/staff";
import { record } from "./activity";
import { refreshSearch } from "@/server/db/search-text";
import { applyChange, holdGroups, nextSlug, onlyFilled, type ProductChange } from "./products";
import { emptyReport, type FileReport } from "./stock";

/* Products as a CSV file, for Excel. The file you download and the file you upload have the same columns. */

/** Column name in the file, and the field it fills. */
const COLUMNS = {
  name: "Name", pricePaise: "Price", mrpPaise: "MRP", gstPercent: "GST %", hsn: "Tax code (HSN)", packDays: "Packing days", badge: "Badge", swatch: "Colour code", description: "Description", highlights: "Highlights", care: "Care",
} as const;
type Column = keyof typeof COLUMNS;
const DEFAULTS: Partial<Record<Column, string>> = { gstPercent: "18", packDays: "1", swatch: "#cccccc" };

type Spec = { key: string; label: string; unit: string | null };
const specColumn = (s: Spec) => (s.unit ? `${s.label} (${s.unit})` : s.label);

export async function exportProducts() {
  const db = getDb();
  const [products, specs, designs, categories, brands] = await Promise.all([
    db.products.find({}, { sort: { id: 1 } }),
    db.attributes.find({}, { sort: { sort: 1, key: 1 }, pick: ["key", "label", "unit"] }),
    db.productModels.find({}, { pick: ["id", "name"] }),
    db.categories.find({}, { pick: ["id", "name"] }),
    db.brands.find({}, { pick: ["id", "name"] }),
  ]);
  const names = (rows: { id: number; name: string }[]) => new Map(rows.map((r) => [r.id, r.name]));
  const [designOf, categoryOf, brandOf] = [names(designs), names(categories), names(brands)];
  return [
    ["SKU", "Design", "Category", "Brand", "In the shop", ...Object.values(COLUMNS), ...specs.map(specColumn)],
    ...products.map((p) => [
      p.sku, designOf.get(p.modelId)!, categoryOf.get(p.categoryId)!, brandOf.get(p.brandId)!, p.isActive ? "yes" : "no",
      p.name, p.pricePaise / 100, p.mrpPaise / 100, p.gstPercent, p.hsn, p.packDays, p.badge ?? "", p.swatch, p.description, p.highlights.join(" | "), p.care,
      ...specs.map((s) => p.specs[s.key] ?? ""),
    ]),
  ];
}

/** Two products with the same design name, category and brand are one design. */
const groupOf = (design: string, of: { categoryId: number; brandId: number }) => `${design.toLowerCase()}|${of.categoryId}|${of.brandId}`;

class DryRun extends Error {}

/**
 * Adds and changes products from a file. A row with a known SKU changes that product, and only in the columns the file has.
 * Any other row adds a new product. Nothing is saved when any row is wrong, or when it is only a check.
 */
export async function importProducts(by: Staff, bytes: Uint8Array, save: boolean): Promise<FileReport> {
  const [head, ...rows] = parseCsv(decodeCsv(bytes));
  let report = emptyReport();
  if (!head || rows.length === 0) throw new Problem("This file has no rows.");
  if (rows.length > 5000) throw new Problem("Use a file with up to 5,000 rows.");
  const names = head.map((h) => h.toLowerCase());
  const doubles = names.filter((n, i) => n !== "" && names.indexOf(n) !== i);
  if (doubles.length) throw new Problem(`The column "${doubles[0]}" is in the file twice.`);
  if (!names.includes("sku")) throw new Problem("The first row needs a column named SKU. Download the product file to see the right columns.");

  try {
    await getDb().transaction(async (tx) => {
      report = emptyReport(); // The work can start again when somebody else changes a product at this moment.
      const [specs, categoryRows, brandRows] = await Promise.all([
        tx.attributes.find({}, { pick: ["key", "label", "unit"] }),
        tx.categories.find({}, { pick: ["id", "name"] }),
        tx.brands.find({}, { pick: ["id", "name"] }),
      ]);
      const specAt = specs.map((s) => ({ key: s.key, label: s.label, at: names.indexOf(specColumn(s).toLowerCase()) })).filter((s) => s.at >= 0);
      const known = new Set(["sku", "design", "category", "brand", "in the shop", ...Object.values(COLUMNS).map((c) => c.toLowerCase()), ...specs.map((s) => specColumn(s).toLowerCase())]);
      const unknown = head.filter((h) => h !== "" && !known.has(h.toLowerCase()));
      if (unknown.length) report.notes.push(`Not used, because the store does not know these columns: ${unknown.slice(0, 8).join(", ")}.`);

      const skus = [...new Set(rows.map((r) => (r[names.indexOf("sku")] ?? "").toUpperCase()))];
      const locked = await tx.products.lock({ modelId: { $in: await tx.products.distinct("modelId", { sku: { $in: skus } }) } }, { sort: { id: 1 } });
      const bySku = new Map(locked.map((p) => [p.sku, p]));
      const pictured = new Set(await tx.productImages.distinct("productId"));
      const seen = new Set<string>();
      // Everything is collected first and saved together at the end, so a long file is also quick on an online database.
      const later: { where: { id: number }; set: Partial<Row<"products">> }[] = [];
      const touched = new Set<number>();
      const models = new Map((await tx.productModels.find()).map((m) => [groupOf(m.name, m), m.id]));
      const slugs = { models: new Set(await tx.productModels.distinct("slug")), products: new Set(await tx.products.distinct("slug")) };
      const newModels = new Map<string, New<"productModels">>();
      const newProducts: { group: string; row: Omit<New<"products">, "modelId"> }[] = [];

      for (const [i, row] of rows.entries()) {
        const cell = (name: string) => (names.includes(name.toLowerCase()) ? (row[names.indexOf(name.toLowerCase())] ?? "") : null);
        const problems: string[] = [];
        const sku = (cell("SKU") ?? "").toUpperCase();
        const skuCheck = productFields.sku.safeParse(sku);
        if (!skuCheck.success) problems.push(`SKU: ${skuCheck.error.issues[0]!.message}`);
        if (seen.has(sku)) problems.push(`The SKU ${sku} is in the file twice.`);
        seen.add(sku);
        const old = bySku.get(sku);

        const change: Record<string, unknown> = {};
        for (const key of Object.keys(COLUMNS) as Column[]) {
          let text = cell(COLUMNS[key]);
          if (!old && (text === null || text === "")) text = DEFAULTS[key] ?? "";
          if (text === null) continue;
          if (key === "highlights") text = text.split("|").join("\n");
          const read = productFields[key].safeParse(text);
          if (read.success) change[key] = key === "badge" ? read.data || null : read.data;
          else problems.push(`${COLUMNS[key]}: ${read.error.issues[0]!.message}`);
        }
        for (const [column, field, list] of [["Category", "categoryId", categoryRows], ["Brand", "brandId", brandRows]] as const) {
          const text = cell(column);
          if (text === null && old) continue;
          const match = list.find((c) => c.name.toLowerCase() === (text ?? "").toLowerCase());
          if (match) change[field] = match.id;
          else problems.push(text ? `${column}: "${text}" does not exist. Add it under Categories first.` : `${column} is missing.`);
        }
        const show = cell("In the shop");
        if (show !== null && !/^(yes|no|)$/i.test(show)) problems.push('In the shop: write "yes" or "no".');
        const price = { pricePaise: (change.pricePaise ?? old?.pricePaise ?? 0) as number, mrpPaise: (change.mrpPaise ?? old?.mrpPaise ?? 0) as number };
        if (problems.length === 0 && !isPriceRight(price)) problems.push(`MRP: ${PRICE_MESSAGE}`);
        const values = Object.fromEntries(specAt.map((s) => [s.key, (row[s.at] ?? "").slice(0, 80)]));
        if (problems.length) {
          report.errors.push(...problems.map((p) => `Row ${i + 2}: ${p}`));
          continue;
        }

        const wantsLive = show === null || show === "" ? (old?.isActive ?? false) : /^yes$/i.test(show);
        const live = wantsLive && (old ? pictured.has(old.id) || old.isActive : false);
        if (wantsLive && !live) report.notes.push(`Row ${i + 2}: ${sku} stays hidden until it has a picture.`);

        if (old) {
          const changes = await applyChange(tx, old, { ...(change as ProductChange), isActive: live }, values, later);
          if (Object.keys(changes).length) {
            touched.add(old.modelId);
            report.changed++;
          } else report.same++;
          continue;
        }
        const data = change as Required<Pick<New<"products">, "name" | "pricePaise" | "mrpPaise" | "categoryId" | "brandId">>;
        const design = (cell("Design") || data.name).slice(0, 60);
        const group = groupOf(design, data);
        if (!models.has(group) && !newModels.has(group)) newModels.set(group, { slug: nextSlug(slugs.models, `${design} ${categoryRows.find((c) => c.id === data.categoryId)!.name}`), name: design, brandId: data.brandId, categoryId: data.categoryId });
        newProducts.push({ group, row: { ...data, sku, slug: nextSlug(slugs.products, data.name), isActive: false, popularity: 500, specs: onlyFilled(values) } });
        report.added++;
      }

      if (report.errors.length || !save) throw new DryRun();
      await tx.products.updateEach(later);
      if (newProducts.length) await holdGroups(tx, [...new Set(newProducts.map((p) => p.row.brandId))], [...new Set(newProducts.map((p) => p.row.categoryId))]);
      const made = await tx.productModels.insertMany([...newModels.values()]);
      for (const m of made) models.set(groupOf(m.name, m), m.id);
      const added = await tx.products.insertMany(newProducts.map(({ group, row }) => ({ ...row, modelId: models.get(group)! })));
      for (const p of added) touched.add(p.modelId);
      await guessOptions(tx, [...new Set(added.map((p) => p.modelId))]);
      await refreshSearch(tx, { modelId: { $in: [...touched] } });
      await record(tx, by, { area: "products", text: `added ${report.added} and changed ${report.changed} products from a file`, href: "/admin/products" });
    });
  } catch (error) {
    if (!(error instanceof DryRun)) throw error;
  }
  return report;
}

/** For a new design with more than one product: the specs that differ become the choices on the product page. */
async function guessOptions(tx: Tx, modelIds: number[]) {
  const [models, products] = [await tx.productModels.find({ id: { $in: modelIds } }), await tx.products.find({ modelId: { $in: modelIds } }, { pick: ["modelId", "specs"] })];
  const siblings = Map.groupBy(products, (p) => p.modelId);
  await tx.productModels.updateEach(
    models.filter((m) => m.optionKeys.length === 0).flatMap(({ id }) => {
      const varies = (key: string) => new Set((siblings.get(id) ?? []).flatMap((p) => p.specs[key] ?? [])).size > 1;
      const optionKeys = [["fabric-colour", "finish"].find(varies), ["seats", "bed-size", "capacity", "tv-size", "shelves", "doors", "drawers"].find(varies)].filter((k): k is string => k !== undefined);
      return optionKeys.length ? [{ where: { id }, set: { optionKeys } }] : [];
    }),
  );
}
