import sharp from "sharp";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { toCsv } from "@/lib/csv";
import type { Staff } from "@/lib/staff";
import * as groups from "@/server/admin/groups";
import { exportProducts, importProducts } from "@/server/admin/product-file";
import * as admin from "@/server/admin/products";
import * as stock from "@/server/admin/stock";
import { readPicture } from "@/server/storage";
import { newStaff } from "./staff";
import { parseListing } from "@/lib/listing";
import { listProducts } from "@/server/services/listing";
import { resolveSearch } from "@/server/services/search";
import { list, useTestStore } from "./setup";
import { buy, expectStockAgrees, fill, newCustomer, product } from "./shop";

process.env.STORE_TEST_MODE = "1";
const store = useTestStore();
let by: Staff;
let sofa: Awaited<ReturnType<typeof product>>;
beforeAll(async () => {
  by = await newStaff("catalogue");
  sofa = await product(store.db, "mira-3-seater-fabric-sofa-in-moss-green");
});
afterEach(() => expectStockAgrees(store.db));

const photo = (width = 900, height = 600) => sharp({ create: { width, height, channels: 3, background: "#6f7f52" } }).withExif({ IFD0: { Copyright: "secret place" } }).jpeg().toBuffer().then((b) => new Uint8Array(b));
const see = async (id: number) => (await admin.getProductForStaff(id))!;
/** Everything the product form sends, as it is now. */
async function form(id: number, change: Partial<admin.SaveProduct> = {}): Promise<admin.SaveProduct> {
  const p = await see(id);
  const { name, sku, pricePaise, mrpPaise, gstPercent, hsn, packDays, badge, swatch, description, highlights, care, isActive, brandId, categoryId } = p;
  return { id, name, sku, pricePaise, mrpPaise, gstPercent, hsn, packDays, badge, swatch, description, highlights, care, isActive, brandId, categoryId, specs: p.specs, collections: p.collections, options: p.model.optionKeys, ...change };
}
/** What a shopper finds with the search box. */
async function search(words: string) {
  const found = await resolveSearch(words);
  return found ? (await listProducts(found.scope, parseListing({}, []))).items : [];
}
let made = 0;
const basics = async (change = {}) => ({ design: "Nova", name: `Nova Test Sofa ${++made}`, sku: `T-${made}`, brandId: sofa.brandId, categoryId: sofa.categoryId, pricePaise: 1_000_000, mrpPaise: 1_200_000, ...change });

describe("products", () => {
  it("changes the price in the shop at once, and writes it down", async () => {
    await admin.saveProduct(by, await form(sofa.id, { pricePaise: 4_000_000, mrpPaise: 9_000_000 }));
    const shown = (await search("mira moss green")).find((p) => p.slug === sofa.slug);
    expect(shown?.pricePaise).toBe(4_000_000);
    const log = await store.db.activity.one({ href: `/admin/products/${sofa.id}` }, { sort: { id: -1 } });
    expect(log).toMatchObject({ staffName: by.name, changes: { pricePaise: [sofa.pricePaise, 4_000_000] } });
    expect(log!.text).toContain("₹40,000");
  });
  it("writes nothing down when nothing changed", async () => {
    const before = await store.db.activity.count();
    // The form sends the choices in the order of the tick boxes.
    const now = await form(sofa.id);
    expect(now.options.length).toBe(2);
    await admin.saveProduct(by, { ...now, options: now.options.toReversed() });
    expect(await store.db.activity.count()).toBe(before);
  });
  it("saves specs, choices and collections, and ignores ones that do not exist", async () => {
    const [collection] = (await admin.getChoices()).collections;
    await admin.saveProduct(by, await form(sofa.id, { specs: { ...(await see(sofa.id)).specs, width: "211", "no-such-spec": "x" }, collections: [collection!.id], options: ["fabric-colour", "nope"] }));
    const after = await see(sofa.id);
    expect(after.specs.width).toBe("211");
    expect(after.specs["no-such-spec"]).toBeUndefined();
    expect(after.collections).toEqual([collection!.id]);
    expect(after.model.optionKeys).toEqual(["fabric-colour"]);
  });
  it("adds a hidden product, and shows it only when it has a picture", async () => {
    const id = await admin.addProduct(by, await basics());
    const p = await see(id);
    expect(p).toMatchObject({ isActive: false, stock: 0, wasSold: false });
    await expect(admin.saveProduct(by, await form(id, { isActive: true }))).rejects.toThrow("Add a picture");
    await admin.addPicture(by, id, await photo());
    await admin.saveProduct(by, await form(id, { isActive: true }));
    // Lists leave out sold out products until there is stock.
    expect(await search(p.name)).toEqual([]);
    await stock.changeStock(by, { productId: id, locationId: (await stock.getStockHistory(id))!.places[0]!.id, reason: "received", quantity: 4, seen: 0, note: "" });
    expect((await search(p.name)).map((x) => x.slug)).toContain(p.slug);
  });
  it("needs a different SKU for every product, and a different address for the same name", async () => {
    const one = await admin.addProduct(by, await basics({ name: "Twin Sofa" }));
    const two = await admin.addProduct(by, await basics({ name: "Twin Sofa" }));
    expect((await see(one)).slug).toBe("twin-sofa");
    expect((await see(two)).slug).toBe("twin-sofa-2");
    await expect(admin.addProduct(by, await basics({ sku: sofa.sku }))).rejects.toThrow("already uses the SKU");
    await expect(admin.saveProduct(by, await form(two, { sku: sofa.sku }))).rejects.toThrow("already uses the SKU");
  });
  it("copies a product as another colour, without its stock and pictures", async () => {
    const id = await admin.copyProduct(by, { id: sofa.id, name: "Mira 3 Seater in Sky", sku: "T-SKY" });
    const copy = await see(id);
    expect(copy).toMatchObject({ modelId: sofa.modelId, stock: 0, isActive: false, images: [] });
    expect(copy.specs).toEqual((await see(sofa.id)).specs);
    expect(copy.siblings.map((s) => s.id)).toContain(sofa.id);
  });
  it("moves all colours and sizes when the category changes", async () => {
    const id = await admin.addProduct(by, await basics());
    const other = await admin.copyProduct(by, { id, name: "Nova other", sku: `T-OTHER-${id}` });
    const target = (await admin.getChoices()).rooms.flatMap((r) => r.children).find((c) => c.id !== sofa.categoryId)!;
    await admin.saveProduct(by, await form(id, { categoryId: target.id }));
    expect((await see(other)).categoryId).toBe(target.id);
    expect((await see(id)).model.categoryId).toBe(target.id);
  });
  it("deletes a product nobody ordered, and keeps one that was sold", async () => {
    const id = await admin.addProduct(by, await basics());
    await admin.addPicture(by, id, await photo());
    const file = (await see(id)).images[0]!.url.replace("/media/", "");
    expect(await readPicture(file)).not.toBeNull();
    await admin.deleteProduct(by, id);
    expect(await admin.getProductForStaff(id)).toBeNull();
    expect(await readPicture(file)).toBeNull();

    const desk = await product(store.db, "tez-folding-study-table-in-teak");
    const who = await newCustomer();
    await fill(who, [[desk.id]]);
    await buy(who, { method: "cod" });
    await expect(admin.deleteProduct(by, desk.id)).rejects.toThrow("Hide it instead");
  });
  it("finds products by SKU, name and stock", async () => {
    const find = async (f: Partial<admin.ProductFilter>) => (await admin.findProducts({ view: "all", search: "", categoryId: null, page: 1, ...f }));
    expect((await find({ search: sofa.sku.toLowerCase() })).rows.map((r) => r.id)).toEqual([sofa.id]);
    expect((await find({ search: "100%_" })).total).toBe(0);
    const { rooms } = await admin.getChoices();
    const inRoom = await find({ categoryId: rooms[0]!.id });
    expect(inRoom.total).toBeGreaterThan(5);
    expect((await find({ view: "out" })).rows.every((r) => r.stock === 0)).toBe(true);
    expect((await find({ page: 9999 })).rows).toEqual([]);
  });
});

describe("pictures", () => {
  it("makes photos small, and removes hidden data", async () => {
    const id = await admin.addProduct(by, await basics());
    await admin.addPicture(by, id, await photo(4000, 3000));
    const saved = (await readPicture((await see(id)).images[0]!.url.replace("/media/", "")))!;
    const info = await sharp(saved).metadata();
    expect(info).toMatchObject({ format: "webp", width: 1800, height: 1350 });
    expect(info.exif).toBeUndefined();
  });
  it("refuses files that are not photos, and leaves no file behind", async () => {
    const id = await admin.addProduct(by, await basics());
    const before = await store.db.photos.count();
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900"><script>alert(1)</script></svg>');
    for (const bad of [new TextEncoder().encode("hello"), svg, (await photo()).slice(0, 400)]) await expect(admin.addPicture(by, id, bad)).rejects.toThrow(/photo/);
    await expect(admin.addPicture(by, id, await photo(200, 900))).rejects.toThrow("too small");
    await expect(admin.addPicture(by, 999_999, await photo())).rejects.toThrow("not found");
    expect(await store.db.photos.count()).toBe(before);
  });
  it("moves, describes and removes pictures", async () => {
    const id = await admin.addProduct(by, await basics());
    for (let i = 0; i < 3; i++) await admin.addPicture(by, id, await photo());
    const [a, b, c] = (await see(id)).images.map((x) => x.id) as [number, number, number];
    const order = async () => (await see(id)).images.map((x) => x.id);
    await admin.changePicture(by, { id: c, to: "first" });
    expect(await order()).toEqual([c, a, b]);
    await admin.changePicture(by, { id: a, to: "later" });
    expect(await order()).toEqual([c, b, a]);
    await admin.changePicture(by, { id: b, to: "earlier" });
    expect(await order()).toEqual([b, c, a]);
    await admin.changePicture(by, { id: c, to: "text", alt: "From the side" });
    await admin.changePicture(by, { id: b, to: "remove" });
    expect((await see(id)).images.map((x) => [x.id, x.sort, x.alt])).toEqual([[c, 0, "From the side"], [a, 1, expect.any(String)]]);
    await admin.saveProduct(by, await form(id, { isActive: true }));
    await admin.changePicture(by, { id: a, to: "remove" });
    await expect(admin.changePicture(by, { id: c, to: "remove" })).rejects.toThrow("needs a picture");
    await expect(admin.changePicture(by, { id: b, to: "first" })).rejects.toThrow("already gone");
  });
  it("only reads its own files", async () => {
    for (const name of ["../../.env", "..\\x.webp", "a.webp", ""]) expect(await readPicture(name)).toBeNull();
  });
});

describe("product file", () => {
  const file = (rows: unknown[][]) => new TextEncoder().encode(toCsv(rows));
  it("changes nothing when the downloaded file is uploaded again", async () => {
    const report = await importProducts(by, file(await exportProducts()), true);
    expect(report).toMatchObject({ added: 0, changed: 0, errors: [] });
    expect(report.same).toBe(await store.db.products.count());
  });
  it("checks first, and saves only when asked", async () => {
    const rows = [["SKU", "Price", "Width (cm)"], [sofa.sku, "45,000", "215"]];
    expect(await importProducts(by, file(rows), false)).toMatchObject({ changed: 1, added: 0 });
    expect((await see(sofa.id)).pricePaise).toBe(4_000_000);
    await importProducts(by, file(rows), true);
    const after = await see(sofa.id);
    expect(after).toMatchObject({ pricePaise: 4_500_000, name: sofa.name });
    expect(after.specs.width).toBe("215");
  });
  it("adds new products, grouped by design", async () => {
    const head = ["SKU", "Design", "Name", "Category", "Brand", "Price", "MRP", "Fabric colour", "In the shop"];
    const [brand] = (await admin.getChoices()).brands;
    const row = (sku: string, colour: string) => [sku, "Zuri", `Zuri Sofa in ${colour}`, "Sofas", brand!.name, 30000, 35000, colour, "yes"];
    const report = await importProducts(by, file([head, row("Z-1", "Red"), row("Z-2", "Blue")]), true);
    expect(report).toMatchObject({ added: 2, errors: [] });
    expect(report.notes.join(" ")).toContain("stays hidden until it has a picture");
    const [one] = (await admin.findProducts({ view: "hidden", search: "Z-1", categoryId: null, page: 1 })).rows;
    const p = await see(one!.id);
    expect(p.siblings).toHaveLength(2);
    expect(p.model.optionKeys).toEqual(["fabric-colour"]);
    expect(p.gstPercent).toBe(18);
  });
  it("saves nothing when one row is wrong, and says which", async () => {
    const before = await store.db.products.count();
    const report = await importProducts(by, file([["SKU", "Name", "Category", "Brand", "Price", "MRP"], ["OK-1", "Good", "Sofas", "x", 10, 20], [sofa.sku, "", "Sofas", "", "abc", 20], [sofa.sku, "A", "Sofas", "", 30, 20]]), true);
    expect(report.errors.length).toBeGreaterThanOrEqual(4);
    expect(report.errors.join("\n")).toMatch(/Row 2: Brand[\s\S]*Row 3: Name[\s\S]*Row 4: .*twice/);
    expect(await store.db.products.count()).toBe(before);
    await expect(importProducts(by, file([["Name"], ["x"]]), true)).rejects.toThrow("SKU");
    await expect(importProducts(by, file([["SKU"]]), true)).rejects.toThrow("no rows");
    await expect(importProducts(by, file([["SKU", "sku"], ["a", "b"]]), true)).rejects.toThrow("twice");
  });
});

describe("stock", () => {
  const shelf = async (productId: number) => (await stock.getStockHistory(productId))!;
  it("adds, removes and counts pieces", async () => {
    const id = await admin.addProduct(by, await basics());
    const place = (await shelf(id)).places[0]!;
    const change = (reason: stock.StockChange["reason"], quantity: number, seen = 0) => stock.changeStock(by, { productId: id, locationId: place.id, reason, quantity, seen, note: "test" });
    await change("received", 10);
    await change("damaged", 3);
    expect((await shelf(id)).stock).toBe(7);
    await expect(change("damaged", 8)).rejects.toThrow("Only 7 in stock");
    await expect(change("counted", 5, 10)).rejects.toThrow("changed to 7");
    await change("counted", 5, 7);
    await expect(change("received", 0)).rejects.toThrow("how many");
    const after = await shelf(id);
    expect(after.stock).toBe(5);
    expect(after.moves.map((m) => [m.reason, m.change, m.by])).toEqual([["counted", -2, by.name], ["damaged", -3, by.name], ["received", 10, by.name]]);
  });
  it("reads a counted stock file, and leaves empty cells alone", async () => {
    const [head, ...rows] = await stock.exportStock();
    expect(await stock.importStock(by, new TextEncoder().encode(toCsv([head!, ...rows])), true)).toMatchObject({ changed: 0, errors: [] });
    const places = head!.slice(2) as string[];
    const before = await shelf(sofa.id);
    const file = toCsv([["SKU", places[0], places[1]], [sofa.sku, 42, ""]]);
    expect(await stock.importStock(by, new TextEncoder().encode(file), true)).toMatchObject({ changed: 1 });
    const after = await shelf(sofa.id);
    expect(after.places[0]!.quantity).toBe(42);
    expect(after.places[1]!.quantity).toBe(before.places[1]!.quantity);
    const wrong = await stock.importStock(by, new TextEncoder().encode(toCsv([["SKU", places[0]], ["NOPE", 1], [sofa.sku, "-4"]])), true);
    expect(wrong.errors).toHaveLength(2);
    expect((await shelf(sofa.id)).places[0]!.quantity).toBe(42);
  });
  it("shows a table of places", async () => {
    const { rows, places } = await stock.listStock({ view: "all", search: sofa.sku, categoryId: null, page: 1 });
    expect(rows).toHaveLength(1);
    expect(places.reduce((n, p) => n + (rows[0]!.shelves[p.id] ?? 0), 0)).toBe(rows[0]!.stock);
  });
});

describe("categories, collections, brands and specifications", () => {
  it("adds a category to the shop, and deletes it only when it is empty", async () => {
    const room = (await admin.getChoices()).rooms[0]!;
    const id = await groups.saveCategory(by, { id: null, name: "Bar Cabinets", singular: "Bar cabinet", parentId: room.id, blurb: "", sort: 90, filters: ["width", "nope"] });
    const find = async () => (await groups.listGroups()).categories.find((c) => c.id === id);
    expect(await find()).toMatchObject({ slug: "bar-cabinets", parentId: room.id, filters: ["width"] });
    expect((await list("bar-cabinets")).items).toEqual([]);
    const p = await admin.addProduct(by, await basics({ categoryId: id }));
    await expect(groups.deleteGroup(by, { kind: "category", id: String(id) })).rejects.toThrow("somewhere else first");
    await admin.deleteProduct(by, p);
    await groups.deleteGroup(by, { kind: "category", id: String(id) });
    expect(await find()).toBeUndefined();
  });
  it("keeps rooms and categories two levels deep", async () => {
    const { rooms } = await admin.getChoices();
    const save = (id: number | null, parentId: number | null) => groups.saveCategory(by, { id, name: "X", singular: "x", parentId, blurb: "", sort: 1, filters: [] });
    await expect(save(rooms[0]!.id, rooms[1]!.id)).rejects.toThrow("has categories inside");
    await expect(save(rooms[0]!.id, rooms[0]!.id)).rejects.toThrow("Choose a room");
    await expect(save(null, rooms[0]!.children[0]!.id)).rejects.toThrow("Choose a room");
    await expect(groups.deleteGroup(by, { kind: "category", id: String(rooms[0]!.id) })).rejects.toThrow();
  });
  it("keeps the order of a collection, and protects what the home page shows", async () => {
    const [a, b] = (await admin.findProducts({ view: "live", search: "", categoryId: null, page: 1 })).rows;
    const id = await groups.saveCollection(by, { id: null, name: "Test Sale", blurb: "", skus: [b!.sku, a!.sku] });
    expect(await groups.getCollectionSkus(id)).toEqual([b!.sku, a!.sku]);
    await expect(groups.saveCollection(by, { id, name: "Test Sale", blurb: "", skus: ["NOPE-1"] })).rejects.toThrow("NOPE-1");
    expect(await groups.getCollectionSkus(id)).toHaveLength(2);
    await groups.setGroupPicture(by, "collection", id, await photo());
    await groups.deleteGroup(by, { kind: "collection", id: String(id) });
    const home = JSON.stringify(await store.db.pageBlocks.find({ isActive: true }));
    const shown = (await groups.listGroups()).collections.find((c) => home.includes(`/collection/${c.slug}"`) || home.includes(`"collection":"${c.slug}"`));
    expect(shown).toBeDefined();
    await expect(groups.deleteGroup(by, { kind: "collection", id: String(shown!.id) })).rejects.toThrow("home page");
  });
  it("renames brands and specifications without doubles", async () => {
    const { brands, specs } = await groups.listGroups();
    await expect(groups.saveBrand(by, { id: null, name: brands[0]!.name.toUpperCase() })).rejects.toThrow("already exists");
    await groups.saveBrand(by, { id: brands[0]!.id, name: "Renamed Brand" });
    expect((await search("renamed brand")).length).toBeGreaterThan(0);
    await expect(groups.deleteGroup(by, { kind: "brand", id: String(brands[0]!.id) })).rejects.toThrow("Products use this brand");
    await groups.saveSpec(by, { key: "", label: "Seat height", unit: "cm", isHighlight: false, sort: 99 });
    await expect(groups.saveSpec(by, { key: "", label: "seat height", unit: "", isHighlight: false, sort: 0 })).rejects.toThrow("already exists");
    await expect(groups.saveSpec(by, { key: "", label: "Page", unit: "", isHighlight: false, sort: 0 })).rejects.toThrow("another name");
    await expect(groups.deleteGroup(by, { kind: "spec", id: specs.find((s) => s.products > 0)!.key })).rejects.toThrow("Products use this spec");
    await groups.deleteGroup(by, { kind: "spec", id: "seat-height" });
  });
});
