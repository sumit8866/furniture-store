import { pathToFileURL } from "node:url";
import { tables, type New, type TableName } from "../src/server/db/schema";
import type { Store } from "../src/server/db/store";
import { slugify } from "../src/lib/slug";
import { refreshSearch } from "../src/server/db/search-text";
import { ATTRIBUTES, BRANDS, CATEGORIES, FABRICS, FINISHES, LEATHERETTE_CARE, MODELS, SAMPLE_REVIEWS, type CategoryDef } from "./catalogue";
import { fillContent } from "./content";

const rupees = (value: number) => value * 100;
/** Tax codes: seats 9401, lamps 9405, mirrors 7009, other furniture 9403. Ask an accountant before you go live. */
const HSN: Record<string, string> = { sofas: "9401", recliners: "9401", "lounge-chairs": "9401", "study-chairs": "9401", "floor-lamps": "9405", "table-lamps": "9405", mirrors: "7009" };
const hex = (value: string) => value.replace("#", "");

/** The same number every time for the same text, so the demo data never changes between runs. */
function pick(text: string, max: number) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) % max;
}

export async function seed(db: Store) {
  await db.transaction(async (tx) => {
    const brandRows = await tx.brands.insertMany(BRANDS);
    const brandId = new Map(brandRows.map((b) => [b.slug, b.id]));

    await tx.attributes.insertMany(
      ATTRIBUTES.map((a, sort) => ({ key: a.key, label: a.label, kind: a.kind ?? ("choice" as const), unit: a.unit, isHighlight: a.highlight ?? false, sort })),
    );

    const category = new Map<string, { id: number; def: CategoryDef; room: CategoryDef }>();
    for (const [i, room] of CATEGORIES.entries()) {
      const parent = await tx.categories.insert({ slug: room.slug, name: room.name, singular: room.singular, blurb: room.blurb, sort: i });
      await tx.categoryFilters.insertMany(room.filters.map((attributeKey, sort) => ({ categoryId: parent.id, attributeKey, sort })));
      for (const [j, def] of (room.children ?? []).entries()) {
        const row = await tx.categories.insert({ slug: def.slug, name: def.name, singular: def.singular, blurb: def.blurb, parentId: parent.id, imageUrl: def.tile ? `/art/${def.tile}` : null, sort: j });
        category.set(def.slug, { id: row.id, def, room });
        await tx.categoryFilters.insertMany(def.filters.map((attributeKey, sort) => ({ categoryId: row.id, attributeKey, sort })));
      }
    }

    const locationRows = await tx.locations.insertMany([
        { slug: "bhiwandi", kind: "warehouse" as const, name: "West warehouse", address: "Sample address", city: "Bhiwandi", state: "Maharashtra", pincode: "421302" },
        { slug: "hosur", kind: "warehouse" as const, name: "South warehouse", address: "Sample address", city: "Hosur", state: "Tamil Nadu", pincode: "635109" },
        { slug: "ahmedabad", kind: "store" as const, name: "Ahmedabad store", address: "Sample address, SG Highway", city: "Ahmedabad", state: "Gujarat", pincode: "380054", hours: "11 am to 9 pm, every day" },
        { slug: "bengaluru", kind: "store" as const, name: "Bengaluru store", address: "Sample address, HSR Layout", city: "Bengaluru", state: "Karnataka", pincode: "560102", hours: "11 am to 9 pm, every day" },
        { slug: "mumbai", kind: "store" as const, name: "Mumbai store", address: "Sample address, Andheri West", city: "Mumbai", state: "Maharashtra", pincode: "400053", hours: "11 am to 9 pm, every day" },
        { slug: "delhi", kind: "store" as const, name: "Delhi store", address: "Sample address, Saket", city: "New Delhi", state: "Delhi", pincode: "110017", hours: "11 am to 9 pm, every day" },
      ]);

    const imageRows: New<"productImages">[] = [];
        const stockRows: New<"inventory">[] = [];
    const reviewRows: New<"reviews">[] = [];
    const members = new Map<string, number[]>([["new-arrivals", []], ["best-sellers", []], ["under-10000", []], ["ready-to-ship", []], ["cane-edit", []]]);

    for (const [modelIndex, model] of MODELS.entries()) {
      const cat = category.get(model.category)!;
      const tones = model.fabrics ? model.fabrics.map((k) => ({ key: k as string, ...FABRICS[k] })) : model.finishes!.map((k) => ({ key: k as string, ...FINISHES[k] }));
      const toneKey = model.fabrics ? "fabric-colour" : "finish";

      const ratings = Array.from({ length: 3 + pick(model.name, 6) }, (_, i) => SAMPLE_REVIEWS[(pick(model.name, 5) + i * 2) % SAMPLE_REVIEWS.length]!);
      const average = ratings.reduce((sum, r) => sum + r.rating, 0) / ratings.length;
      const modelRow = await tx.productModels.insert({
          slug: slugify(`${model.name} ${model.noun}`),
          name: model.name,
          brandId: brandId.get(model.brand)!,
          categoryId: cat.id,
          optionKeys: [toneKey, ...(model.sizeKey ? [model.sizeKey] : [])],
          ratingAverage: Math.round(average * 10) / 10,
          ratingCount: ratings.length,
          ratingIsSample: true,
        });

      const rows: New<"products">[] = [];
      const extra: { urls: string[]; stock: [number, number] }[] = [];

      for (const [sizeIndex, size] of model.sizes.entries()) {
        for (const [toneIndex, tone] of tones.entries()) {
          const title = [model.name, size.label, model.noun].filter(Boolean).join(" ");
          const name = `${title} in ${tone.name}`;
          const id = `${model.name}-${size.label}-${tone.key}`;
          const sku = ["GG", cat.def.slug.slice(0, 3), model.name.slice(0, 4), (size.value ?? size.label).replace(/[^a-z0-9]/gi, "").slice(0, 4), tone.key.slice(0, 3)].filter(Boolean).join("-").toUpperCase();

          const wood = model.finishes ? tone : FINISHES[model.frame ?? "walnut"];
          const paint = tone.key === "white" ? FINISHES.teak.hex : wood.hex;
          const main = model.fabrics ? tone.hex : model.cover ? (model.cover in FABRICS ? FABRICS[model.cover].hex : tone.hex) : tone.hex;
          const isLamp = model.art === "floor-lamp" || model.art === "table-lamp";
          const art = {
            c: hex(isLamp ? "#efe0ba" : main),
            w: hex(model.art === "table-lamp" ? tone.hex : model.art === "office-chair" ? "#55595f" : paint),
          };
          const q = new URLSearchParams({ c: art.c, w: art.w, n: String(size.n ?? 2), m: size.m ?? model.m ?? "", x: String(size.x ?? 420), y: String(size.y ?? 320), s: String((modelIndex * 3 + toneIndex * 5 + sizeIndex) % 24), d: size.dims.join("x") });
          const urls = ["room", "plain", "size", "detail"].map((view) => `/art/${model.art}/${view}?${q}`);

          const soldOut = pick(id, 13) === 0;
          const stock: [number, number] = soldOut ? [0, 0] : [2 + pick(`${id}w`, 14), pick(`${id}s`, 9)];
          const attrs: Record<string, string> = {
            ...model.attrs,
            ...size.attrs,
            [toneKey]: tone.name,
            colour: tone.family,
            width: String(size.dims[0]),
            depth: String(size.dims[1]),
            height: String(size.dims[2]),
            weight: String(size.kg),
            warranty: "12 months",
            assembly: size.kg < 15 ? "Delivered assembled" : "Assembled by our team",
            origin: "India",
          };
          if (model.sizeKey) attrs[model.sizeKey] = size.value ?? size.label.toLowerCase();

          rows.push({
            modelId: modelRow.id,
            brandId: brandId.get(model.brand)!,
            categoryId: cat.id,
            sku,
            slug: slugify(name),
            name,
            description: model.text,
            highlights: model.points,
            care: model.attrs.upholstery === "Leatherette" ? LEATHERETTE_CARE : (cat.def.care ?? ""),
            pricePaise: rupees(size.price),
            mrpPaise: rupees(size.mrp),
            swatch: tone.hex,
            badge: model.badge && sizeIndex === 0 && toneIndex < 2 ? model.badge : null,
            // The first colour of each design ranks first, so lists are not four copies of one sofa.
            popularity: 1000 - toneIndex * 260 - sizeIndex * 130 - pick(model.name, 90) + (model.badge === "Bestseller" ? 60 : 0),
            packDays: model.packDays ?? 1,
            stock: stock[0] + stock[1],
            hsn: HSN[cat.def.slug] ?? "9403",
            specs: Object.fromEntries(Object.entries(attrs).filter(([, value]) => value !== "0")),
          });
          extra.push({ urls, stock });
        }
      }

      const inserted = await tx.products.insertMany(rows);
      inserted.forEach((product, i) => {
        const more = extra[i]!;
        const row = rows[i]!;
        const kinds = ["in a room", "on a plain background", "with measurements", "close-up of the material"];
        more.urls.forEach((url, sort) => imageRows.push({ productId: product.id, url, alt: `${product.name}, ${kinds[sort]}`, sort }));
        stockRows.push({ productId: product.id, locationId: locationRows[0]!.id, quantity: more.stock[0] }, { productId: product.id, locationId: locationRows[1]!.id, quantity: more.stock[1] });
        if (i < 2) {
          if (model.badge === "New") members.get("new-arrivals")!.push(product.id);
          if (model.badge === "Bestseller" && i === 0) members.get("best-sellers")!.push(product.id);
          if (row.pricePaise < rupees(10000)) members.get("under-10000")!.push(product.id);
          if ((row.packDays ?? 1) === 1 && (row.stock ?? 0) > 0) members.get("ready-to-ship")!.push(product.id);
        }
        if (/cane/i.test(model.noun)) members.get("cane-edit")!.push(product.id);
      });
      ratings.forEach((r, i) => reviewRows.push({ modelId: modelRow.id, productId: inserted[i % inserted.length]!.id, author: "Sample shopper", rating: r.rating, title: r.title, body: r.body, isSample: true, status: "approved", createdAt: new Date(Date.UTC(2026, 10, 28 - i * 6, 6)) }));
    }

    await tx.productImages.insertMany(imageRows);
    await tx.inventory.insertMany(stockRows);
    await refreshSearch(tx, {});
    await tx.reviews.insertMany(reviewRows);

    const collectionRows = await tx.collections.insertMany([
        { slug: "new-arrivals", name: "New Arrivals", blurb: "The latest designs to join the store.", imageUrl: "/art/scene/bedroom" },
        { slug: "best-sellers", name: "Bestsellers", blurb: "The designs our sample shoppers pick most.", imageUrl: "/art/scene/hero" },
        { slug: "under-10000", name: "Under ₹10,000", blurb: "Useful pieces that do not need a loan.", imageUrl: "/art/scene/study" },
        { slug: "ready-to-ship", name: "Ready to Ship", blurb: "In stock and packed within one working day.", imageUrl: "/art/scene/storage" },
        { slug: "cane-edit", name: "The Cane Edit", blurb: "Hand-woven cane for rooms that need air.", imageUrl: "/art/scene/storage" },
      ]);
    await tx.collectionProducts.insertMany(collectionRows.flatMap((c) => (members.get(c.slug) ?? []).map((productId, sort) => ({ collectionId: c.id, productId, sort }))));

    const zones = await tx.deliveryZones.insertMany([
        { name: "Metro", transitDays: 2, chargePaise: 0 },
        { name: "City", transitDays: 4, chargePaise: rupees(499) },
        { name: "Rest of India", transitDays: 7, chargePaise: rupees(999) },
        { name: "Not served", isServiceable: false },
      ]);
    const [metro, city, rest, none] = zones.map((z) => z.id) as [number, number, number, number];
    await tx.deliveryPrefixes.insertMany([
      ...([["110", "Delhi"], ["400", "Mumbai"], ["560", "Bengaluru"], ["600", "Chennai"], ["500", "Hyderabad"], ["380", "Ahmedabad"], ["411", "Pune"], ["700", "Kolkata"]] as const).map(([prefix, place]) => ({ prefix, place, zoneId: metro })),
      ...([["122", "Gurugram"], ["201", "Noida and Ghaziabad"], ["302", "Jaipur"], ["395", "Surat"], ["390", "Vadodara"], ["360", "Rajkot"], ["226", "Lucknow"], ["452", "Indore"], ["440", "Nagpur"], ["641", "Coimbatore"], ["682", "Kochi"], ["160", "Chandigarh"], ["530", "Visakhapatnam"], ["751", "Bhubaneswar"]] as const).map(([prefix, place]) => ({ prefix, place, zoneId: city })),
      ...["1", "2", "3", "4", "5", "6", "7", "8"].map((prefix) => ({ prefix, place: "", zoneId: rest })),
      ...([["744", "Andaman and Nicobar"], ["194", "Ladakh"], ["6825", "Lakshadweep"]] as const).map(([prefix, place]) => ({ prefix, place, zoneId: none })),
    ]);
    await tx.holidays.insertMany([
      { day: "2026-12-25", name: "Christmas" },
      { day: "2027-01-26", name: "Republic Day" },
      { day: "2027-08-15", name: "Independence Day" },
      { day: "2027-10-02", name: "Gandhi Jayanti" },
      { day: "2027-12-25", name: "Christmas" },
    ]);

    const bands = [[0, 10000, 299], [10000, 20000, 599], [20000, 40000, 999], [40000, 80000, 1799], [80000, 200000, 2999]] as const;
    await tx.warrantyPlans.insertMany(bands.flatMap(([min, max, price]) => [1, 2, 3].map((years) => ({ years, minPaise: rupees(min), maxPaise: rupees(max), pricePaise: rupees(years === 1 ? price : years === 2 ? Math.round(price * 1.8) : Math.round(price * 2.5)) }))));

    await tx.coupons.insertMany([
      { code: "WELCOME10", title: "10% off your first order, up to ₹2,000", kind: "percent", value: 10, maxDiscountPaise: rupees(2000), firstOrderOnly: true, sort: 0 },
      { code: "HOME500", title: "₹500 off orders above ₹10,000", kind: "flat", value: rupees(500), minOrderPaise: rupees(10000), sort: 1 },
      { code: "HOME1500", title: "₹1,500 off orders above ₹25,000", kind: "flat", value: rupees(1500), minOrderPaise: rupees(25000), sort: 2 },
      { code: "HOME4000", title: "₹4,000 off orders above ₹60,000", kind: "flat", value: rupees(4000), minOrderPaise: rupees(60000), sort: 3 },
      { code: "FREEDEL", title: "Free delivery on orders above ₹15,000", kind: "delivery", minOrderPaise: rupees(15000), perCustomerLimit: 2, sort: 4 },
    ]);
    await tx.bankOffers.insertMany([
      { title: "No-cost EMI on orders above ₹10,000 (sample offer)", minOrderPaise: rupees(10000), sort: 0 },
      { title: "5% off with a sample bank card, up to ₹3,000", minOrderPaise: rupees(15000), sort: 1 },
    ]);

    await tx.searchSynonyms.insertMany([
      ["couch", "sofa"], ["settee", "sofa"], ["divan", "sofa bed"], ["sofa cum bed", "sofa bed"], ["almirah", "wardrobe"], ["almari", "wardrobe"], ["cupboard", "wardrobe"], ["closet", "wardrobe"], ["footwear", "shoe"], ["chappal", "shoe"], ["desk", "study table"], ["office chair", "study chair"], ["computer table", "study table"], ["center table", "coffee table"], ["centre table", "coffee table"], ["tea table", "coffee table"], ["nightstand", "bedside table"], ["side table", "bedside table"], ["cot", "bed"], ["palang", "bed"], ["kursi", "chair"], ["television", "tv"], ["crockery unit", "sideboard"], ["colour", ""], ["color", ""],
    ].map(([term, replacement]) => ({ term: term!, replacement: replacement! })));

    const blocks: [string, Record<string, unknown>][] = [
      ["hero", { title: "The long-sit sofa, in mustard", text: "Mira has a solid wood frame, covers you can wash, and a seat deep enough for a Sunday.", linkText: "Shop sofas", href: "/collection/sofas", image: "/art/scene/hero", imageAlt: "Drawing of a living room with a mustard sofa, a cream chair and a green wall" }],
      ["promises", { items: [{ title: "Free installation", text: "Our team builds it in your room" }, { title: "Delivery date first", text: "Check your pincode before you pay" }, { title: "12-month warranty", text: "On every product" }, { title: "7-day replacement", text: "If it arrives damaged or wrong" }] }],
      ["categories", { title: "Shop by category", slugs: ["sofas", "beds", "dining-sets", "wardrobes", "shoe-racks", "tv-units", "lounge-chairs", "study-tables", "coffee-tables", "recliners", "bookshelves", "chest-of-drawers", "bedside-tables", "mirrors"] }],
      ["products", { title: "Bestsellers", collection: "best-sellers", href: "/collection/best-sellers" }],
      ["offers", { title: "Offers you can use today" }],
      ["story", { title: "A bedroom that stores the mess", text: "Beds with lift-up bases, bedside drawers and wardrobes we fix to the wall.", linkText: "Shop bedroom", href: "/collection/bedroom", image: "/art/scene/bedroom", imageAlt: "Drawing of a bedroom with a brick red bed and a blue wall" }],
      ["products", { title: "New arrivals", collection: "new-arrivals", href: "/collection/new-arrivals" }],
      ["rooms", { title: "Shop by room", items: [{ title: "Dining", text: "Tables for two to eight", href: "/collection/dining-kitchen", image: "/art/scene/dining" }, { title: "Study", text: "Desks, chairs and lamps", href: "/collection/study", image: "/art/scene/study" }, { title: "Storage", text: "Shoe racks, shelves and cane", href: "/collection/cane-edit", image: "/art/scene/storage" }] }],
      ["products", { title: "Under ₹10,000", collection: "under-10000", href: "/collection/under-10000" }],
      ["stores", { title: "Sit on it before you buy it", text: "Visit a store to try the seats and see the wood." }],
    ];
    await tx.pageBlocks.insertMany(blocks.map(([type, data], sort) => ({ page: "home", type, data, sort })));
  });
}

/** Adds the sample data only when there are no products yet. */
export async function seedIfEmpty(db: Store, reset = false) {
  if (reset) for (const name of [...(Object.keys(tables) as TableName[]), "counters"]) await db.mongo.collection(name).deleteMany({});
  else if (await db.products.has({})) return false;
  await seed(db);
  if (reset) await fillContent(db);
  return true;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  // Loaded only here: it reads .env.local, and the tests use this file too.
  const { databaseUri, openDatabase } = await import("./env");
  const reset = process.argv.includes("--reset");
  if (reset && !/^mongodb:\/\/([^@/]*@)?(127\.0\.0\.1|localhost)[:/]/.test(databaseUri)) {
    console.error("Stopped: --reset deletes all data and only works on a database on this computer.");
    process.exit(1);
  }
  const { db, close } = await openDatabase();
  console.log((await seedIfEmpty(db, reset)) ? "Sample products added." : "The database already has products, so nothing changed.");
  await close();
}
