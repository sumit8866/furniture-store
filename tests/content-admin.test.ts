import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";
import * as content from "@/server/admin/content";
import { countWork } from "@/server/admin/reports";
import * as enquiries from "@/server/admin/enquiries";
import { deleteGroup } from "@/server/admin/groups";
import { listLinkChoices } from "@/server/admin/links";
import * as stores from "@/server/admin/stores";
import type { BlockOf } from "@/lib/blocks";
import { can, type Staff } from "@/lib/staff";
import { getPage, getPost } from "@/server/services/content";
import { sendEnquiry } from "@/server/services/enquiries";
import { getBlocks } from "@/server/services/home";
import { readSiteTexts } from "@/server/services/site";
import { newStaff } from "./staff";
import { useTestStore } from "./setup";
import { product } from "./shop";

process.env.STORE_TEST_MODE = "1";
const store = useTestStore();
let by: Staff;
beforeAll(async () => {
  by = await newStaff("marketing");
});

const form = (values: Record<string, string | string[]>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) for (const v of [value].flat()) data.append(key, v);
  return data;
};
const picture = async () => new Uint8Array(await sharp({ create: { width: 900, height: 500, channels: 3, background: "#c33" } }).jpeg().toBuffer());
const lastActivity = async () => (await store.db.activity.one({}, { sort: { id: -1 } }))!;
const banner = { title: "Diwali", text: "Lights on", linkText: "Shop", href: "/collection/sofas", imageAlt: "" };

describe("home page editor", () => {
  it("adds a hidden block at the end, fills it and shows it", async () => {
    const id = await content.addBlock(by, "hero");
    expect((await getBlocks("home")).some((b) => b.id === id)).toBe(false);
    expect((await getBlocks("home", true)).at(-1)).toMatchObject({ id, hidden: true });
    expect(await content.saveBlock(by, id, form(banner))).toBeUndefined();
    await content.showBlock(by, id, true);
    expect((await getBlocks("home")).at(-1)).toMatchObject({ id, title: "Diwali", href: "/collection/sofas" });
    expect(await lastActivity()).toMatchObject({ area: "content", text: 'showed the home page block "Diwali"' });
    await content.deleteBlock(by, id);
  });
  it("refuses empty fields, other websites and pages that do not exist", async () => {
    const id = await content.addBlock(by, "hero");
    expect(await content.saveBlock(by, id, form({ ...banner, title: "" }))).toMatchObject({ ok: false, fields: { title: expect.any(String) } });
    expect(await content.saveBlock(by, id, form({ ...banner, href: "https://example.com" }))).toMatchObject({ ok: false, fields: { href: expect.any(String) } });
    await expect(content.saveBlock(by, id, form({ ...banner, href: "/collection/nothing-here" }))).rejects.toThrow("no page /collection/nothing-here");
    await content.deleteBlock(by, id);
  });
  it("does not show an unfinished block", async () => {
    for (const type of ["categories", "products", "rooms"] as const) {
      const id = await content.addBlock(by, type);
      await expect(content.showBlock(by, id, true), type).rejects.toThrow("first");
      await content.deleteBlock(by, id);
    }
  });
  it("keeps the order of categories, and closes gaps in lists", async () => {
    const list = await content.addBlock(by, "categories");
    await content.saveBlock(by, list, form({ title: "Rooms", slugs: ["beds", "sofas"] }));
    expect((await content.getBlock(list))!.block).toMatchObject({ slugs: ["beds", "sofas"] });
    const rooms = await content.addBlock(by, "rooms");
    await content.saveBlock(by, rooms, form({ title: "Rooms", "title-0": "A", "href-0": "/collection/sofas", "title-2": "C", "text-2": "c", "href-2": "/collection/beds" }));
    expect((await content.getBlock(rooms))!.block).toMatchObject({ items: [{ title: "A" }, { title: "C", text: "c" }] });
    expect(await content.saveBlock(by, rooms, form({ title: "Rooms", "title-0": "", "text-0": "words" }))).toMatchObject({ fields: { "title-0": expect.any(String) } });
    expect(await content.saveBlock(by, rooms, form({ title: "Rooms", "title-1": "B", "href-1": "nowhere" }))).toMatchObject({ fields: { "href-1": expect.any(String) } });
    for (const id of [list, rooms]) await content.deleteBlock(by, id);
  });
  it("moves blocks, and stops at both ends", async () => {
    const ids = async () => (await content.listBlocks()).map((b) => b.id);
    const start = await ids();
    await content.moveInList(by, "block", start[1]!, "earlier");
    expect((await ids()).slice(0, 2)).toEqual([start[1], start[0]]);
    await content.moveInList(by, "block", start[1]!, "earlier");
    await content.moveInList(by, "block", start[1]!, "later");
    await content.moveInList(by, "block", start.at(-1)!, "later");
    expect(await ids()).toEqual(start);
    await expect(content.moveInList(by, "block", 999_999, "later")).rejects.toThrow("not found");
  });
  it("saves pictures, keeps the right one for each item and removes old files", async () => {
    const files = async () => (await store.db.photos.find({}, { pick: ["name"] })).map((p) => p.name);
    const hero = await content.addBlock(by, "hero");
    await content.setBlockPicture(by, hero, 0, await picture());
    await content.setBlockPicture(by, hero, 0, await picture());
    expect(await files()).toHaveLength(1);
    const rooms = await content.addBlock(by, "rooms");
    await expect(content.setBlockPicture(by, rooms, 0, await picture())).rejects.toThrow("Save the block first");
    expect(await files()).toHaveLength(1);
    const items = { "title-0": "A", "href-0": "/collection/sofas", "title-1": "B", "href-1": "/collection/beds" };
    await content.saveBlock(by, rooms, form({ title: "Rooms", ...items }));
    await content.setBlockPicture(by, rooms, 0, await picture());
    await content.setBlockPicture(by, rooms, 1, await picture());
    const second = ((await content.getBlock(rooms))!.block as BlockOf<"rooms">).items[1]!.image;
    await content.saveBlock(by, rooms, form({ title: "Rooms", ...items, "title-0": "", "href-0": "" }));
    expect(((await content.getBlock(rooms))!.block as BlockOf<"rooms">).items).toMatchObject([{ title: "B", image: second }]);
    expect(await files()).toHaveLength(2);
    for (const id of [hero, rooms]) await content.deleteBlock(by, id);
    expect(await files()).toEqual([]);
  });
});

describe("links stay alive", () => {
  it("does not delete or hide what the home page or a menu uses", async () => {
    const [sofas] = await store.db.collections.find({ slug: "best-sellers" });
    await expect(deleteGroup(by, { kind: "collection", id: String(sofas!.id) })).rejects.toThrow("home page");
    const [about] = await store.db.pages.find({ slug: "about" });
    const same = { id: about!.id, title: about!.title, slug: about!.slug, summary: about!.summary, body: about!.body, form: null };
    await expect(content.savePage(by, { ...same, isActive: false })).rejects.toThrow('"About us"');
    await expect(content.savePage(by, { ...same, slug: "about-us", isActive: true })).rejects.toThrow('"About us"');
    await expect(content.deletePage(by, about!.id)).rejects.toThrow('"About us"');
    const link = (await content.listMenuLinks()).find((l) => l.href === "/pages/about")!;
    await content.saveMenuLink(by, { id: link.id, place: "company", label: link.label, href: link.href, isActive: false });
    await content.savePage(by, { ...same, isActive: false });
    expect(await getPage("about")).toBeNull();
    await expect(content.saveMenuLink(by, { id: link.id, place: "company", label: link.label, href: link.href, isActive: true })).rejects.toThrow("no page /pages/about");
    await content.savePage(by, { ...same, isActive: true });
    await content.saveMenuLink(by, { id: link.id, place: "company", label: link.label, href: link.href, isActive: true });
  });
  it("keeps the pages the shop needs", async () => {
    const [privacy] = await store.db.pages.find({ slug: "privacy" });
    await expect(content.deletePage(by, privacy!.id)).rejects.toThrow("shop itself");
    await expect(content.savePage(by, { id: privacy!.id, title: "P", slug: "privacy", summary: "", body: "x", form: null, isActive: false })).rejects.toThrow("shop itself");
  });
  it("offers only pages that customers can open", async () => {
    await store.db.posts.insert({ slug: "next-year", title: "Next year", body: "x", day: "2099-01-01", isActive: true });
    const choices = (await listLinkChoices()).map((c) => c.href);
    expect(choices).toContain("/collection/sofas");
    expect(choices).not.toContain("/blog/next-year");
    expect(new Set(choices).size).toBe(choices.length);
    await expect(content.saveMenuLink(by, { id: null, place: "help", label: "Soon", href: "/blog/next-year", isActive: true })).rejects.toThrow("no page");
  });
  it("limits how many links a menu shows", async () => {
    const add = (label: string) => content.saveMenuLink(by, { id: null, place: "top", label, href: "/blog", isActive: true });
    await add("One");
    await add("Two");
    await expect(add("Three")).rejects.toThrow("room for 4 links");
  });
  it("accepts another website, and a product only while it is in the shop", async () => {
    await content.saveMenuLink(by, { id: null, place: "help", label: "Partner", href: "https://example.com/", isActive: true });
    const sofa = await product(store.db, "mira-3-seater-fabric-sofa-in-moss-green");
    await content.saveMenuLink(by, { id: null, place: "help", label: "Mira", href: `/product/${sofa.slug}?from=menu`, isActive: true });
    const { applyChange } = await import("@/server/admin/products");
    await expect(store.db.transaction((tx) => applyChange(tx as never, sofa, { isActive: false }, {}))).rejects.toThrow('"Mira"');
  });
});

describe("blog and pages", () => {
  const post = (id: number, change: object = {}) => ({ id, title: "Teak or sheesham", slug: "teak-or-sheesham", summary: "", body: "Both are good.", imageAlt: "", collectionId: null, day: "2026-01-02", isActive: true, ...change });
  it("starts hidden, gets a free address and shows after saving", async () => {
    const id = await content.addPost(by, "Teak or sheesham");
    const twin = await content.addPost(by, "Teak or sheesham!");
    expect((await content.getPostForStaff(twin))!.slug).toBe("teak-or-sheesham-2");
    expect(await getPost("teak-or-sheesham")).toBeNull();
    expect(await content.savePost(by, post(id, { body: "" }))).toMatchObject({ ok: false, fields: { body: expect.any(String) } });
    expect(await content.savePost(by, post(id))).toBeUndefined();
    expect(await getPost("teak-or-sheesham")).toMatchObject({ body: "Both are good." });
    expect(await content.savePost(by, post(twin))).toMatchObject({ fields: { slug: expect.any(String) } });
    expect(JSON.stringify((await lastActivity()).changes)).not.toContain("Both are good.");
    await content.deletePost(by, twin);
    await content.deletePost(by, id);
    await expect(content.deletePost(by, id)).rejects.toThrow("already deleted");
  });
  it("does not delay a post that a menu links to", async () => {
    const id = await content.addPost(by, "Linked");
    await content.savePost(by, post(id, { slug: "linked" }));
    await content.saveMenuLink(by, { id: null, place: "company", label: "Linked", href: "/blog/linked", isActive: true });
    await expect(content.savePost(by, post(id, { slug: "linked", day: "2099-01-01" }))).rejects.toThrow('"Linked"');
  });
  it("writes a name of only Hindi letters as a usable address", async () => {
    const id = await content.addPage(by, "हमारे बारे में");
    expect((await content.getPageForStaff(id))!.slug).toMatch(/^[a-z0-9-]+$/);
    await content.deletePage(by, id);
  });
});

describe("help, texts and stores", () => {
  it("adds, moves and deletes questions, and keeps topics that have some", async () => {
    await content.saveTopic(by, { id: null, title: "Gifts" });
    await expect(content.saveTopic(by, { id: null, title: "gifts" })).rejects.toThrow("already exists");
    const topic = (await content.listHelpForStaff()).at(-1)!;
    for (const question of ["A?", "B?"]) await content.saveQuestion(by, { id: null, topicId: topic.id, question, answer: "Yes.", isActive: true });
    const read = async () => (await content.listHelpForStaff()).find((t) => t.id === topic.id)!.questions;
    await content.moveInList(by, "question", (await read())[1]!.id, "earlier");
    expect((await read()).map((q) => q.question)).toEqual(["B?", "A?"]);
    await expect(content.deleteTopic(by, topic.id)).rejects.toThrow("Delete the questions");
    for (const q of await read()) await content.deleteQuestion(by, q.id);
    await content.deleteTopic(by, topic.id);
  });
  it("saves the texts and logs only what changed", async () => {
    const before = await readSiteTexts();
    await content.saveSiteTexts(by, { ...before, helpPhone: "9876543210" });
    expect(await readSiteTexts()).toMatchObject({ helpPhone: "9876543210", footerText: before.footerText });
    expect(Object.keys((await lastActivity()).changes as object)).toEqual(["helpPhone"]);
    await expect(content.saveSiteTexts(by, { ...before, announcementHref: "/pages/none" })).rejects.toThrow("no page");
  });
  it("adds, changes and deletes stores, but never a warehouse", async () => {
    const input = { name: "Pune store", address: "1 MG Road", city: "Pune", state: "Maharashtra", pincode: "411001", hours: "", phone: "", mapUrl: "", about: "", isActive: true };
    const id = await stores.saveStore(by, null, input);
    expect(await stores.getStoreForStaff(id)).toMatchObject({ slug: "pune-store", kind: "store" });
    await stores.setStorePicture(by, id, await picture());
    await stores.saveStore(by, id, { ...input, hours: "11 to 9" });
    expect((await lastActivity()).changes).toEqual({ hours: ["", "11 to 9"] });
    await stores.deleteStore(by, id);
    expect(await store.db.photos.find()).toEqual([]);
    const [warehouse] = await store.db.locations.find({ kind: "warehouse" }, { sort: { id: 1 } });
    expect(await stores.getStoreForStaff(warehouse!.id)).toBeNull();
    await expect(stores.saveStore(by, warehouse!.id, input)).rejects.toThrow("deleted");
    await expect(stores.deleteStore(by, warehouse!.id)).rejects.toThrow("deleted");
  });
});

describe("enquiries for the staff", () => {
  it("counts, finds, changes and deletes", async () => {
    await sendEnquiry({ kind: "repair", name: "Ravi", phone: "9111111111", email: "", message: "The drawer is stuck 100%", details: { product: "Desk", pincode: "380054", order: "GGAAAAAAAA" }, customerId: null });
    expect(await countWork()).toMatchObject({ enquiriesNew: 1 });
    const find = (search: string, kind: "repair" | "contact" | null = null) => enquiries.findEnquiries({ status: "closed", kind, search, page: 1 });
    for (const search of ["ravi", "91111 11111", "100%"]) expect((await find(search)).total, search).toBe(1);
    expect((await find("ravi", "contact")).total).toBe(0);
    expect((await find("%%")).total).toBe(0);
    const { id } = (await find("ravi")).rows[0]!;
    expect(await enquiries.getEnquiry(id)).toMatchObject({ order: null, details: { product: "Desk" } });
    await enquiries.changeEnquiry(by, { id, status: "open", note: "Called. Private words." });
    expect(await countWork()).toMatchObject({ enquiriesNew: 0, enquiriesOpen: 1 });
    // Notes about people stay with the message and are not copied into the activity list.
    expect(JSON.stringify(await lastActivity())).not.toContain("Private words");
    await enquiries.deleteEnquiry(by, id);
    expect(await enquiries.getEnquiry(id)).toBeNull();
  });
  it("gives each role only its own part", () => {
    expect((["enquiries", "reviews", "content"] as const).map((p) => can({ role: "care" }, p))).toEqual([true, true, false]);
    expect((["enquiries", "reviews", "content"] as const).map((p) => can({ role: "marketing" }, p))).toEqual([false, true, true]);
    for (const role of ["catalogue", "accounts"] as const) for (const p of ["enquiries", "reviews", "content"] as const) expect(can({ role }, p), `${role} ${p}`).toBe(false);
  });
});
