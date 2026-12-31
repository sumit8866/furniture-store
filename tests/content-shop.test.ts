import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { blockData, BLOCKS, BLOCK_TYPES, whatIsMissing } from "@/lib/blocks";
import { insideLink, anyLink } from "@/lib/admin-forms";
import { PLACE_KEYS } from "@/lib/content";
import { readForm } from "@/lib/forms";
import { isInside, isOutside, isTextLink, pathOf } from "@/lib/links";
import { plainText, readPieces, readRich } from "@/lib/rich";
import { fromOps, tidyLink, toOps, wrongLink } from "@/lib/rich-editor";
import type { Staff } from "@/lib/staff";
import * as orders from "@/server/admin/orders";
import * as admin from "@/server/admin/reviews";
import { needPage } from "@/server/admin/links";
import { findStores, getContentPaths, getHelp, getNewestPosts, getPage, getPost, listPosts, mapLink } from "@/server/services/content";
import { enquiryForm, reviewForm } from "@/lib/shop-forms";
import { sendEnquiry } from "@/server/services/enquiries";
import { getBlocks } from "@/server/services/home";
import { getProduct, getStores } from "@/server/services/product";
import { findBought, listBought, saveReview } from "@/server/services/reviews";
import { getMenus, getSiteTexts } from "@/server/services/site";
import { fillContent } from "../scripts/content";
import { newStaff } from "./staff";
import { useTestStore } from "./setup";
import { buy, fill, minutes, newCustomer, NOW, product, setStock, type Shopper } from "./shop";

process.env.STORE_TEST_MODE = "1";
const store = useTestStore();

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};

describe("links", () => {
  it("knows pages of this shop from other places", () => {
    for (const good of ["/", "/collection/sofas?sort=price", "/pages/contact#form"]) expect(isInside(good), good).toBe(true);
    for (const bad of ["//evil.example", "/\\evil.example", "https://a.example", "javascript:alert(1)", "sofas", "/a b", '/a"b', "/a\n"]) expect(isInside(bad), bad).toBe(false);
    expect(isOutside("https://example.com/a")).toBe(true);
    for (const bad of ["http://example.com", "https://", "ftp://example.com", "https://a.example/<b>"]) expect(isOutside(bad), bad).toBe(false);
    for (const good of ["tel:+919876543210", "mailto:help@example.com"]) expect(isTextLink(good), good).toBe(true);
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "mailto:a@b.example?bcc=c@d.example"]) expect(isTextLink(bad), bad).toBe(false);
    expect(pathOf("/collection/sofas/?a=1#b")).toBe("/collection/sofas");
  });
  it("accepts a full address of this computer and keeps only the path", () => {
    expect(insideLink.parse("http://localhost:3000/collection/sofas")).toBe("/collection/sofas");
    expect(insideLink.safeParse("http://localhost.evil.example/x").success).toBe(false);
    expect(insideLink.safeParse("https://example.com").success).toBe(false);
    expect(anyLink.parse("https://example.com/a")).toBe("https://example.com/a");
  });
});

describe("simple marks in texts", () => {
  it("reads headings, points, steps, bold words and links", () => {
    const blocks = readRich("## Care\nWipe it\ndry it\n\n- one\n- two\n1. first\n2. **second**\n\nSee [help](/help).");
    expect(blocks.map((b) => b.kind)).toEqual(["heading", "text", "list", "list", "text"]);
    expect(blocks[1]).toMatchObject({ lines: [[{ text: "Wipe it" }], [{ text: "dry it" }]] });
    expect(blocks[2]).toMatchObject({ ordered: false });
    expect(blocks[3]).toMatchObject({ ordered: true, items: [[{ text: "first" }], [{ bold: true, text: "second" }]] });
    expect(blocks[4]).toMatchObject({ lines: [[{ text: "See " }, { text: "help", href: "/help" }, { text: "." }]] });
  });
  it("shows code and dangerous links as plain text", () => {
    expect(readPieces("<script>alert(1)</script>")).toEqual([{ text: "<script>alert(1)</script>" }]);
    expect(readPieces("[x](javascript:alert(1))").every((p) => p.href === undefined)).toBe(true);
    expect(readPieces("[x](//evil.example)").every((p) => p.href === undefined)).toBe(true);
  });
  it("gives the words without the marks", () => {
    expect(plainText("## A\n**b** [c](/help)\n- d")).toBe("A b c d");
  });
  it("stays fast with very long texts", () => {
    const start = performance.now();
    for (const text of ["[".repeat(30_000), "**".repeat(15_000), "[a](".repeat(7_000), "- ".repeat(15_000)]) readRich(text);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe("the editor of the admin", () => {
  const again = (text: string) => fromOps(toOps(text));
  it("keeps every part of a text", () => {
    const text = "## Care\n\nWipe it\ndry it\n\nNew part\n\n### Small\n\n- one\n- **two**\n\n- other list\n\n1. first\n2. __second__\n\n> Said so\n\nSee [**help** page](/help) and __[**this**](https://example.com/a_b)__.";
    expect(readRich(again(text))).toEqual(readRich(text));
    expect(again(again(text))).toBe(again(text));
  });
  it("shows typed signs as they are", () => {
    for (const typed of ["- not a point", "1. not a step", "## no heading", "> no quote", "2 ** 3 ** 4", "a__b__c", "[x](/help)", "C:\\- \\*x", "\\"]) {
      const saved = fromOps([{ insert: `${typed}\n` }]);
      expect(readRich(saved)).toEqual([{ kind: "text", lines: [[{ text: typed }]] }]);
      expect(toOps(saved)).toEqual([{ insert: typed }, { insert: "\n" }]);
    }
  });
  it("keeps styles that touch each other", () => {
    const ops = [{ insert: "a", attributes: { bold: true } }, { insert: "b ", attributes: { bold: true, italic: true } }, { insert: "c", attributes: { italic: true } }, { insert: "d" }, { insert: "\n" }];
    expect(readPieces(fromOps(ops))).toEqual([{ text: "a", bold: true }, { text: "b", bold: true, italic: true }, { text: " " }, { text: "c", italic: true }, { text: "d" }]);
  });
  it("leaves out pictures, colours and dangerous links", () => {
    const ops = [{ insert: { image: "data:image/png;base64,AAAA" } }, { insert: "words", attributes: { color: "red", link: "javascript:alert(1)" } }, { insert: "\n", attributes: { align: "center" } }];
    expect(fromOps(ops)).toBe("words");
    expect(wrongLink(ops)).toBe("javascript:alert(1)");
    expect(fromOps([{ insert: "\n" }])).toBe("");
  });
  it("completes links as people type them", () => {
    expect(["www.shop.in/a", "name@shop.in", "http://shop.in", "/help", "/a (b)"].map(tidyLink)).toEqual(["https://www.shop.in/a", "mailto:name@shop.in", "https://shop.in", "/help", "/a%20%28b%29"]);
  });
  it("opens every starting text without a change", () => {
    const content = readFileSync(new URL("../scripts/content.ts", import.meta.url), "utf8");
    const texts = [...content.matchAll(/body: `([^`]+)`/g)].map((m) => m[1]!);
    expect(texts.length).toBeGreaterThan(8);
    for (const text of texts) expect(readRich(again(text))).toEqual(readRich(text));
  });
});

describe("starting texts", () => {
  it("are added only once, also after staff deleted them", async () => {
    const before = await store.db.pages.count();
    expect(await fillContent(store.db)).toBe(false);
    expect(await store.db.pages.count()).toBe(before);
  });
  it("only link to pages that exist", async () => {
    const texts = [...(await store.db.pages.find()).map((p) => p.body), ...(await store.db.posts.find()).map((p) => p.body), ...(await store.db.helpQuestions.find()).map((q) => q.answer)];
    const inTexts = texts.flatMap((t) => [...t.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]!));
    const inMenus = (await store.db.menuLinks.find()).map((l) => l.href);
    expect(inTexts.length).toBeGreaterThan(15);
    expect(inMenus.length).toBeGreaterThan(15);
    for (const href of [...inTexts, ...inMenus]) await expect(needPage(store.db as never, href), href).resolves.toBeUndefined();
  });
  it("fill every menu and the home page", async () => {
    const menus = await getMenus();
    for (const place of PLACE_KEYS) expect(menus[place].length, place).toBeGreaterThan(0);
    const types = (await getBlocks("home")).map((b) => b.type);
    expect(types.at(-2)).toBe("posts");
    expect(types.at(-1)).toBe("stores");
    expect(await getSiteTexts()).toMatchObject({ helpPhone: "", instagram: "" });
  });
  it("give every kind of block a valid start", () => {
    for (const type of BLOCK_TYPES) expect(blockData.safeParse({ type, ...BLOCKS[type].start }).success, type).toBe(true);
    expect(whatIsMissing({ type: "categories", title: "x", slugs: [] })).toMatch(/category/);
    expect(whatIsMissing({ type: "stores", title: "x", text: "" })).toBeNull();
  });
});

describe("blog, pages and help", () => {
  it("shows a post on its day, not before, and never a hidden one", async () => {
    await store.db.posts.insertMany([{ slug: "later", title: "Later", body: "x", day: "2099-01-01", isActive: true }, { slug: "secret", title: "Secret", body: "x", day: "2026-01-01", isActive: false }]);
    expect(await getPost("later")).toBeNull();
    expect(await getPost("secret")).toBeNull();
    const slugs = (await listPosts(1)).rows.map((p) => p.slug);
    expect(slugs).not.toContain("later");
    expect(slugs).not.toContain("secret");
    // The day changes at midnight in India, which is 18:30 the day before in London.
    expect((await listPosts(1, new Date("2098-12-31T18:29:00Z"))).rows.map((p) => p.slug)).not.toContain("later");
    expect((await listPosts(1, new Date("2098-12-31T18:31:00Z"))).rows[0]!.slug).toBe("later");
    expect(await getContentPaths()).not.toContain("/blog/later");
    expect((await getNewestPosts(1, 0, new Date("2099-06-01"))).map((p) => p.slug)).toEqual(["later"]);
  });
  it("finds pages by address", async () => {
    expect((await getPage("contact"))?.form).toBe("contact");
    expect(await getPage("nope")).toBeNull();
    expect(await getPage("../admin")).toBeNull();
  });
  it("searches questions, answers and topics with every word", async () => {
    const all = (await getHelp()).flatMap((t) => t.questions).length;
    const found = (await getHelp("bank money")).flatMap((t) => t.questions);
    expect(found.length).toBeGreaterThan(0);
    expect(found.length).toBeLessThan(all);
    expect(await getHelp("zzzz")).toEqual([]);
    expect((await getHelp("%")).length).toBe(0);
  });
});

describe("store finder", () => {
  it("finds by city, state and pincode, and says when nothing is near", async () => {
    const stores = await getStores();
    expect(stores.length).toBeGreaterThan(2);
    const cities = (near: string) => findStores(stores, near).stores.map((s) => s.city);
    expect(cities("mumbai")).toEqual(["Mumbai"]);
    expect(cities("Gujarat")).toEqual(["Ahmedabad"]);
    expect(cities("380 054")[0]).toBe("Ahmedabad");
    expect(cities("382421")).toEqual(["Ahmedabad"]);
    expect(findStores(stores, "795001")).toEqual({ stores, found: false });
    expect(findStores(stores, "Kochi")).toEqual({ stores, found: false });
    expect(findStores(stores, "")).toEqual({ stores, found: true });
  });
  it("opens the map at the saved link or the address", async () => {
    const [first] = await getStores();
    expect(mapLink(first!)).toMatch(/^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=/);
    expect(mapLink({ ...first!, mapUrl: "https://maps.app.goo.gl/x" })).toBe("https://maps.app.goo.gl/x");
  });
  it("hides stores that staff turned off", async () => {
    const [first] = await getStores();
    await store.db.locations.update({ id: first!.id }, { isActive: false });
    expect((await getStores()).map((s) => s.id)).not.toContain(first!.id);
    await store.db.locations.update({ id: first!.id }, { isActive: true });
  });
});

describe("enquiries", () => {
  const input = { kind: "contact" as const, name: "Asha", phone: "9000000001", email: "", message: "Is the sofa soft?", details: { about: "A product", order: "" }, customerId: null };
  it("checks each form", () => {
    const base = { name: "Asha", phone: "+91 98765 43210", email: "", message: "Hello" };
    expect(readForm(enquiryForm("contact"), form({ ...base, about: "Payment", order: "gg7k2m9qxa" }))).toMatchObject({ data: { phone: "9876543210", order: "GG7K2M9QXA" } });
    expect(readForm(enquiryForm("contact"), form({ ...base, about: "Hacking", order: "" }))).toMatchObject({ state: { fields: { about: expect.any(String) } } });
    expect(readForm(enquiryForm("contact"), form({ ...base, message: " ", about: "Payment", order: "12" }))).toMatchObject({ state: { fields: { message: "Write your message.", order: expect.any(String) } } });
    expect(readForm(enquiryForm("repair"), form({ ...base, product: "Sofa", pincode: "123", order: "" }))).toMatchObject({ state: { fields: { pincode: expect.any(String) } } });
    expect(readForm(enquiryForm("business"), form({ ...base, company: "Cafe", space: "Office", city: "Pune", budget: "" }))).toHaveProperty("data");
  });
  it("keeps the same message once, and stops too many from one phone", async () => {
    const first = await sendEnquiry({ ...input, now: NOW });
    expect(first).toMatch(/^EN/);
    expect(await sendEnquiry({ ...input, now: minutes(1) })).toBe(first);
    await sendEnquiry({ ...input, message: "Two", now: minutes(2) });
    await sendEnquiry({ ...input, message: "Three", now: minutes(3) });
    await expect(sendEnquiry({ ...input, message: "Four", now: minutes(4) })).rejects.toThrow("in an hour");
    await sendEnquiry({ ...input, phone: "9000000002", message: "Four", now: minutes(4) });
    await sendEnquiry({ ...input, message: "Four", now: minutes(65) });
    expect(await store.db.enquiries.count()).toBe(5);
    expect((await store.db.enquiries.find({ number: first }))[0]!.details).toEqual({ about: "A product" });
  });
});

describe("reviews by customers", () => {
  let by: Staff;
  let asha: Shopper;
  let sofa: Awaited<ReturnType<typeof product>>;
  let twin: typeof sofa;
  const words = { rating: 2, title: "Hard seat", body: "The seat is harder than I expected.", author: "Asha" };
  const model = async () => (await store.db.productModels.find({ id: sofa.modelId }))[0]!;
  const mine = async (who: Shopper) => (await store.db.reviews.find({ customerId: who.id }))[0]!;
  async function receive(who: Shopper) {
    await fill(who, [[sofa.id]]);
    const { number } = await buy(who, { method: "cod" });
    for (const from of ["placed", "confirmed"] as const) await orders.moveOrder(by, { number, from, now: NOW });
    await orders.moveOrder(by, { number, from: "packed", shipment: { courier: "Own van", trackingNumber: "", trackingUrl: "" }, now: NOW });
    await expect(saveReview(who.id, sofa.id, words)).rejects.toThrow("after we have delivered it");
    await orders.moveOrder(by, { number, from: "dispatched", now: NOW });
  }
  beforeAll(async () => {
    by = await newStaff();
    sofa = await product(store.db, "tez-folding-study-table-in-teak");
    twin = (await store.db.products.find({ modelId: sofa.modelId })).find((p) => p.id !== sofa.id) ?? sofa;
    await setStock(store.db, sofa.id, 20);
    asha = await newCustomer();
  });

  it("are only for people who received the product", async () => {
    expect(await listBought(asha.id)).toEqual([]);
    await expect(saveReview(asha.id, sofa.id, words)).rejects.toThrow("after we have delivered it");
    await receive(asha);
    expect((await listBought(asha.id)).map((b) => b.productId)).toEqual([sofa.id]);
    expect((await findBought(asha.id, twin.id))?.modelId).toBe(sofa.modelId);
    expect(await findBought(asha.id, 999_999)).toBeNull();
  });
  it("wait for the staff, and the rating does not change before that", async () => {
    const before = await model();
    expect(before.ratingIsSample).toBe(true);
    await saveReview(asha.id, sofa.id, words);
    expect(await mine(asha)).toMatchObject({ status: "pending", isSample: false, rating: 2 });
    expect(await model()).toMatchObject({ ratingCount: before.ratingCount, ratingIsSample: true });
    expect((await getProduct(sofa.slug))!.reviews.every((r) => r.isSample)).toBe(true);
    expect((await admin.findReviews({ status: "pending", rating: null, search: "harder", page: 1 })).rows).toHaveLength(1);
  });
  it("replace the sample reviews after approval", async () => {
    const id = (await mine(asha)).id;
    await admin.setReviewStatus(by, id, "approved");
    expect(await model()).toMatchObject({ ratingCount: 1, ratingAverage: 2, ratingIsSample: false });
    await admin.replyToReview(by, id, "Thank you. We can send a softer seat.");
    const page = (await getProduct(sofa.slug))!;
    expect(page.reviews).toHaveLength(1);
    expect(page.reviews[0]).toMatchObject({ body: words.body, reply: "Thank you. We can send a softer seat." });
  });
  it("need a new check after a change, and there is one for each design", async () => {
    await saveReview(asha.id, sofa.id, { ...words, rating: 5 });
    expect(await mine(asha)).toMatchObject({ status: "pending", rating: 5, reply: "" });
    expect(await store.db.reviews.count({ customerId: asha.id })).toBe(1);
    // With no approved real review left, the samples show again, marked as samples.
    expect(await model()).toMatchObject({ ratingIsSample: true });
    await admin.setReviewStatus(by, (await mine(asha)).id, "approved");
    const ravi = await newCustomer();
    await receive(ravi);
    await saveReview(ravi.id, sofa.id, { ...words, rating: 2, author: "Ravi" });
    await admin.setReviewStatus(by, (await mine(ravi)).id, "approved");
    expect(await model()).toMatchObject({ ratingCount: 2, ratingAverage: 3.5 });
    await admin.setReviewStatus(by, (await mine(ravi)).id, "hidden");
    expect(await model()).toMatchObject({ ratingCount: 1, ratingAverage: 5 });
  });
  it("stay when all sample reviews are deleted", async () => {
    await admin.deleteSampleReviews(by);
    expect(await store.db.reviews.count({ isSample: true })).toBe(0);
    expect(await model()).toMatchObject({ ratingCount: 1, ratingIsSample: false });
    const others = (await store.db.productModels.find()).filter((m) => m.id !== sofa.modelId);
    expect(others.every((m) => m.ratingCount === 0 && m.ratingAverage === 0 && !m.ratingIsSample)).toBe(true);
    await expect(admin.deleteSampleReviews(by)).rejects.toThrow("no sample reviews");
  });
  it("need stars and a few words", () => {
    expect(readForm(reviewForm, form({ title: "", body: "ok", author: "" }))).toMatchObject({ state: { fields: { rating: "Choose 1 to 5 stars.", body: expect.any(String), author: expect.any(String) } } });
    expect(readForm(reviewForm, form({ rating: "6", title: "", body: "A good solid table", author: "A" }))).toHaveProperty("state");
    expect(readForm(reviewForm, form({ rating: "4", title: "", body: "A good solid table", author: "A" }))).toMatchObject({ data: { rating: 4 } });
  });
});
