import "server-only";
import { getDb, type Tx } from "@/server/db/client";
import type { Row } from "@/server/db/schema";
import type { Rows } from "@/server/db/store";
import { putSiteTexts, readSiteTexts, type SiteTexts } from "@/server/services/site";
import { deletePicture, savePicture } from "@/server/storage";
import { blockForms, EMPTY_PAGE, EMPTY_POST, readItems, wrongItems } from "@/lib/admin-forms";
import { blockData, blockLinks, blockPictures, BLOCKS, blockTitle, MAX_PROMISES, MAX_ROOMS, whatIsMissing, type BlockData, type BlockType } from "@/lib/blocks";
import { KEPT_PAGES, PLACES, type Place } from "@/lib/content";
import { indianDay } from "@/lib/dates";
import type { EnquiryKind } from "@/lib/enquiries";
import { readForm, type FormState } from "@/lib/forms";
import { Problem } from "@/lib/problem";
import { slugify } from "@/lib/slug";
import type { Staff } from "@/lib/staff";
import { diff, record } from "./activity";
import { needPage, needUnused } from "./links";

/* What staff can change on the website: home page, menus, blog, pages and help. */

const note = (tx: Tx, by: Staff, text: string, href: string, changes?: Record<string, [unknown, unknown]>) => record(tx, by, { area: "content", text, href, changes });

/* ---------- Order of lists ---------- */

/** Lists that staff can sort. Rows with the same group form one list. */
const LISTS = { block: ["pageBlocks", "page"], link: ["menuLinks", "place"], topic: ["helpTopics", null], question: ["helpQuestions", "topicId"], store: ["locations", "kind"] } as const;

/** Moves one row up or down in its list, and numbers the list again. */
export async function moveInList(by: Staff, list: keyof typeof LISTS, id: number, to: "earlier" | "later") {
  const [name, group] = LISTS[list];
  await getDb().transaction(async (tx) => {
    const table = tx[name] as unknown as Rows<"helpTopics", { id: number; sort: number } & Record<string, unknown>>;
    const mine = await table.one({ id });
    const rows = mine ? await table.lock(group ? { [group]: mine[group] } : {}, { sort: { sort: 1, id: 1 } }) : [];
    const at = rows.findIndex((r) => r.id === id);
    if (at < 0) throw new Problem("This was not found. Load the page again.");
    const next = to === "earlier" ? at - 1 : at + 1;
    if (next < 0 || next >= rows.length) return;
    [rows[at], rows[next]] = [rows[next]!, rows[at]!];
    for (const [sort, row] of rows.entries()) if (row.sort !== sort) await table.update({ id: row.id }, { sort });
    const href = { block: "/admin/home", link: "/admin/menus", topic: "/admin/help", question: "/admin/help", store: "/admin/stores" }[list];
    await note(tx, by, { block: "changed the order of the home page", link: "changed the order of a menu", topic: "changed the order of the help topics", question: "changed the order of the help questions", store: "changed the order of the stores" }[list], href);
  });
}
/** The place after the last row of a list. */
const after = (last: { sort: number } | null) => (last?.sort ?? -1) + 1;

/* ---------- Home page ---------- */

const HOME = "/admin/home";
type BlockRow = Row<"pageBlocks">;
const toBlock = (row: Pick<BlockRow, "type" | "data">) => blockData.safeParse({ ...row.data, type: row.type }).data ?? null;

export async function listBlocks() {
  const rows = await getDb().pageBlocks.find({ page: "home" }, { sort: { sort: 1, id: 1 } });
  return rows.map((row) => ({ id: row.id, isActive: row.isActive, block: toBlock(row) }));
}
export const getBlock = async (id: number) => (await listBlocks()).find((b) => b.id === id) ?? null;

/** Adds a block at the end of the home page. It is hidden until staff show it. */
export async function addBlock(by: Staff, type: BlockType): Promise<number> {
  return getDb().transaction(async (tx) => {
    const sort = after(await tx.pageBlocks.one({ page: "home" }, { sort: { sort: -1 } }));
    const made = await tx.pageBlocks.insert({ page: "home", type, data: BLOCKS[type].start as Record<string, unknown>, sort, isActive: false });
    await note(tx, by, `added a block to the home page: ${BLOCKS[type].label}`, `${HOME}/${made.id}`);
    return made.id;
  });
}

async function needBlock(tx: Tx, id: number) {
  const row = await tx.pageBlocks.lockOne({ id, page: "home" });
  if (!row) throw new Problem("This block was deleted. Go back to the home page list.");
  return row;
}

/** A block that shows must be complete, and its links must work. */
async function needReady(tx: Tx, block: BlockData) {
  const missing = whatIsMissing(block);
  if (missing) throw new Problem(missing);
  for (const href of blockLinks(block)) await needPage(tx, href);
}

/** Turns the sent form into the data of a block. Pictures are kept: they are changed with their own upload. */
function readBlock(before: BlockData, form: FormData): { data: BlockData } | { state: FormState } {
  const { type } = before;
  const read = readForm(blockForms[type], form);
  if ("state" in read) return read;
  if (type === "promises" || type === "rooms") {
    const fields = wrongItems(type, form);
    if (Object.keys(fields).length) return { state: { fields } };
  }
  if (type === "promises") return { data: { type, items: readItems(form, MAX_PROMISES, ["title", "text"]).filter((i) => i.title) as { title: string; text: string }[] } };
  if (type === "rooms") {
    const items = readItems(form, MAX_ROOMS, ["title", "text", "href"]).flatMap((item, i) => (item.title ? [{ title: item.title, text: item.text!, href: item.href!, image: before.items[i]?.image ?? "/art/scene/storage" }] : []));
    return { data: { type, title: (read.data as { title: string }).title, items } };
  }
  if (type === "products") {
    const data = read.data as { title: string; collection: string };
    return { data: { type, ...data, href: `/collection/${data.collection}` } };
  }
  return { data: { ...before, ...read.data } as BlockData };
}

export async function saveBlock(by: Staff, id: number, form: FormData): Promise<FormState | void> {
  let unused: string[] = [];
  const state = await getDb().transaction(async (tx) => {
    const row = await needBlock(tx, id);
    const before = toBlock(row);
    if (!before) throw new Problem("This block has broken data. Delete it and add a new one.");
    const read = readBlock(before, form);
    if ("state" in read) return { ok: false, error: "Check the marked fields.", ...read.state };
    // A hidden block may be unfinished, but its links must always work.
    if (row.isActive) await needReady(tx, read.data);
    else for (const href of blockLinks(read.data)) await needPage(tx, href, [...form].find(([, value]) => value === href)?.[0]);
    const { type, ...data } = read.data;
    await tx.pageBlocks.update({ id }, { data });
    await note(tx, by, `changed the home page block "${blockTitle(read.data)}"`, `${HOME}/${id}`, diff(row.data, data));
    const kept = blockPictures(read.data);
    unused = blockPictures(before).filter((url) => !kept.includes(url));
    void type;
  });
  for (const url of unused) await deletePicture(url);
  return state;
}

export async function showBlock(by: Staff, id: number, isActive: boolean) {
  await getDb().transaction(async (tx) => {
    const block = toBlock(await needBlock(tx, id));
    if (isActive) {
      if (!block) throw new Problem("This block has broken data. Delete it and add a new one.");
      await needReady(tx, block);
    }
    await tx.pageBlocks.update({ id }, { isActive });
    await note(tx, by, `${isActive ? "showed" : "hid"} the home page block "${block ? blockTitle(block) : id}"`, `${HOME}/${id}`);
  });
}

export async function deleteBlock(by: Staff, id: number) {
  const block = await getDb().transaction(async (tx) => {
    const found = toBlock(await needBlock(tx, id));
    await tx.pageBlocks.remove({ id });
    await note(tx, by, `deleted the home page block "${found ? blockTitle(found) : id}"`, HOME);
    return found;
  });
  for (const url of block ? blockPictures(block) : []) await deletePicture(url);
}

/** Saves a photo, puts it in place with "change", and removes the old one. A failed change removes the new one. */
async function swapPicture(bytes: Uint8Array, change: (tx: Tx, url: string) => Promise<string | null>) {
  const url = await savePicture(bytes, 2400);
  let old: string | null;
  try {
    old = await getDb().transaction((tx) => change(tx, url));
  } catch (error) {
    await deletePicture(url);
    throw error;
  }
  if (old) await deletePicture(old);
}

/** Changes the picture of a banner or story, or of one item of "Picture links". */
export const setBlockPicture = (by: Staff, id: number, item: number, bytes: Uint8Array) =>
  swapPicture(bytes, async (tx, url) => {
    const block = toBlock(await needBlock(tx, id));
    let old: string;
    if (block?.type === "rooms" && block.items[item]) {
      old = block.items[item].image;
      block.items[item].image = url;
    } else if (block && "image" in block) {
      old = block.image;
      block.image = url;
    } else throw new Problem("Save the block first, then add its picture.");
    const { type, ...data } = block;
    void type;
    await tx.pageBlocks.update({ id }, { data });
    await note(tx, by, `changed a picture of the home page block "${blockTitle(block)}"`, `${HOME}/${id}`);
    return old;
  });

export const listCategoryChoices = () => getDb().categories.find({}, { sort: { sort: 1, id: 1 }, pick: ["id", "slug", "name", "parentId"] });
export const listCollectionChoices = () => getDb().collections.find({}, { sort: { id: 1 }, pick: ["id", "slug", "name"] });

/* ---------- Menus and texts around the page ---------- */

export const listMenuLinks = () => getDb().menuLinks.find({}, { sort: { sort: 1, id: 1 } });

export async function saveMenuLink(by: Staff, input: { id: number | null; place: Place; label: string; href: string; isActive: boolean }) {
  const { id, ...data } = input;
  await getDb().transaction(async (tx) => {
    await tx.hold("menus");
    if (data.isActive) {
      await needPage(tx, data.href, "href");
      const { max, label } = PLACES[data.place];
      if ((await tx.menuLinks.count({ place: data.place, isActive: true, id: { $ne: id ?? 0 } })) >= max) throw new Problem(`"${label}" has room for ${max} links. Hide or delete one first.`);
    }
    if (id) {
      const before = await tx.menuLinks.lockOne({ id });
      if (!before) throw new Problem("This link was deleted.");
      await tx.menuLinks.update({ id }, { label: data.label, href: data.href, isActive: data.isActive });
      await note(tx, by, `changed the menu link "${data.label}"`, "/admin/menus", diff(before as Record<string, unknown>, { label: data.label, href: data.href, isActive: data.isActive }));
    } else {
      const sort = after(await tx.menuLinks.one({ place: data.place }, { sort: { sort: -1 } }));
      await tx.menuLinks.insert({ ...data, sort });
      await note(tx, by, `added the menu link "${data.label}" to "${PLACES[data.place].label}"`, "/admin/menus");
    }
  });
}

export async function deleteMenuLink(by: Staff, id: number) {
  await getDb().transaction(async (tx) => {
    const [gone] = await tx.menuLinks.remove({ id });
    if (gone) await note(tx, by, `deleted the menu link "${gone.label}"`, "/admin/menus");
  });
}

export async function saveSiteTexts(by: Staff, after: SiteTexts) {
  await getDb().transaction(async (tx) => {
    await tx.hold("site texts");
    if (after.announcementHref) await needPage(tx, after.announcementHref, "announcementHref");
    const changes = diff(await readSiteTexts(tx), after);
    if (Object.keys(changes).length === 0) return;
    await putSiteTexts(tx, after);
    await note(tx, by, "changed the texts at the top and bottom", "/admin/menus?tab=texts", changes);
  });
}

/* ---------- Blog and pages ---------- */

const rowsOf = (tx: Tx, table: "posts" | "pages") => tx[table] as unknown as Rows<"pages">;

async function freeSlug(tx: Tx, table: "posts" | "pages", title: string) {
  const base = slugify(title).slice(0, 70).replace(/-+$/, "") || (table === "posts" ? "post" : "page");
  for (let n = 1; ; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (!(await rowsOf(tx, table).has({ slug }))) return slug;
  }
}

/** Locks new addresses, so two people cannot take the same one at the same moment. */
const lockSlugs = (tx: Tx) => tx.hold("page addresses");

/** Checks a change of the address, or of "show it in the shop", for a post or page. */
async function needFreeMove(tx: Tx, table: "posts" | "pages", area: "blog" | "pages", before: { id: number; slug: string; isActive: boolean; day?: string }, after: { slug: string; isActive: boolean; day?: string }) {
  const moved = before.slug !== after.slug;
  if (moved && (await rowsOf(tx, table).has({ slug: after.slug, id: { $ne: before.id } }))) return { ok: false, error: "Check the marked fields.", fields: { slug: "This address is already used." } };
  // A post that comes out later is not in the shop yet, just like a hidden one.
  const today = indianDay(new Date());
  const shows = (p: { isActive: boolean; day?: string }) => p.isActive && (p.day === undefined || p.day <= today);
  if (shows(before) && (moved || !shows(after))) await needUnused(tx, `/${area}/${before.slug}`, area === "blog" ? "post" : "page");
  return null;
}

export async function listPostsForStaff(page: number) {
  const PAGE = 30;
  const db = getDb();
  const [rows, total] = await Promise.all([db.posts.find({}, { sort: { day: -1, id: -1 }, limit: PAGE, skip: (page - 1) * PAGE }), db.posts.count()]);
  const today = indianDay(new Date());
  return { rows: rows.map((p) => ({ ...p, state: !p.isActive ? ("hidden" as const) : p.day > today ? ("planned" as const) : ("shown" as const) })), total, pages: Math.max(1, Math.ceil(total / PAGE)) };
}
export const getPostForStaff = (id: number) => getDb().posts.one({ id });

export async function addPost(by: Staff, title: string): Promise<number> {
  return getDb().transaction(async (tx) => {
    await lockSlugs(tx);
    const made = await tx.posts.insert({ title, slug: await freeSlug(tx, "posts", title), day: indianDay(new Date()) });
    await note(tx, by, `started the blog post "${title}"`, `/admin/blog/${made.id}`);
    return made.id;
  });
}

export async function savePost(by: Staff, input: { id: number; title: string; slug: string; summary: string; body: string; imageAlt: string; collectionId: number | null; day: string; isActive: boolean }): Promise<FormState | void> {
  const { id, ...data } = input;
  return getDb().transaction(async (tx) => {
    await lockSlugs(tx);
    const before = await tx.posts.lockOne({ id });
    if (!before) throw new Problem("This post was deleted.");
    if (data.isActive && !data.body) return { ok: false, error: "Check the marked fields.", fields: { body: EMPTY_POST } };
    const stop = await needFreeMove(tx, "posts", "blog", before, data);
    if (stop) return stop;
    if (data.collectionId !== null && !(await tx.collections.lockOne({ id: data.collectionId }))) throw new Problem("This collection was deleted. Choose another one.", "collectionId");
    const changes = diff(before as Record<string, unknown>, data);
    if (Object.keys(changes).length === 0) return;
    await tx.posts.update({ id }, { ...data, updatedAt: new Date() });
    await note(tx, by, `changed the blog post "${data.title}"`, `/admin/blog/${id}`, short(changes));
  });
}
/** Long texts are not copied into the activity list. */
const short = (changes: Record<string, [unknown, unknown]>) => Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, key === "body" ? (["Old text", "New text"] as [string, string]) : value]));

export async function deletePost(by: Staff, id: number) {
  const picture = await getDb().transaction(async (tx) => {
    const post = await tx.posts.lockOne({ id });
    if (!post) throw new Problem("This post was already deleted.");
    if (post.isActive) await needUnused(tx, `/blog/${post.slug}`, "post");
    await tx.posts.remove({ id });
    await note(tx, by, `deleted the blog post "${post.title}"`, "/admin/blog");
    return post.imageUrl;
  });
  if (picture) await deletePicture(picture);
}

export const setPostPicture = (by: Staff, id: number, bytes: Uint8Array) =>
  swapPicture(bytes, async (tx, url) => {
    const before = await tx.posts.lockOne({ id });
    if (!before) throw new Problem("This post was deleted.");
    await tx.posts.update({ id }, { imageUrl: url, updatedAt: new Date() });
    await note(tx, by, `changed the picture of the blog post "${before.title}"`, `/admin/blog/${id}`);
    return before.imageUrl;
  });

export const listPagesForStaff = () => getDb().pages.find({}, { sort: { title: 1, id: 1 } });
export const getPageForStaff = (id: number) => getDb().pages.one({ id });

export async function addPage(by: Staff, title: string): Promise<number> {
  return getDb().transaction(async (tx) => {
    await lockSlugs(tx);
    const made = await tx.pages.insert({ title, slug: await freeSlug(tx, "pages", title), isActive: false });
    await note(tx, by, `started the page "${title}"`, `/admin/pages/${made.id}`);
    return made.id;
  });
}

export async function savePage(by: Staff, input: { id: number; title: string; slug: string; summary: string; body: string; form: EnquiryKind | null; isActive: boolean }): Promise<FormState | void> {
  const { id, ...data } = input;
  return getDb().transaction(async (tx) => {
    await lockSlugs(tx);
    const before = await tx.pages.lockOne({ id });
    if (!before) throw new Problem("This page was deleted.");
    if (KEPT_PAGES.includes(before.slug) && (data.slug !== before.slug || !data.isActive)) throw new Problem("The shop itself links to this page, so it must stay at its address. You can change its text.");
    if (data.isActive && !data.body && !data.form) return { ok: false, error: "Check the marked fields.", fields: { body: EMPTY_PAGE } };
    const stop = await needFreeMove(tx, "pages", "pages", before, data);
    if (stop) return stop;
    const changes = diff(before as Record<string, unknown>, data);
    if (Object.keys(changes).length === 0) return;
    await tx.pages.update({ id }, { ...data, updatedAt: new Date() });
    await note(tx, by, `changed the page "${data.title}"`, `/admin/pages/${id}`, short(changes));
  });
}

export async function deletePage(by: Staff, id: number) {
  await getDb().transaction(async (tx) => {
    const page = await tx.pages.lockOne({ id });
    if (!page) throw new Problem("This page was already deleted.");
    if (KEPT_PAGES.includes(page.slug)) throw new Problem("The shop itself links to this page, so it cannot be deleted.");
    if (page.isActive) await needUnused(tx, `/pages/${page.slug}`);
    await tx.pages.remove({ id });
    await note(tx, by, `deleted the page "${page.title}"`, "/admin/pages");
  });
}

/* ---------- Help ---------- */

const HELP = "/admin/help";

export async function listHelpForStaff() {
  const db = getDb();
  const [topics, questions] = await Promise.all([db.helpTopics.find({}, { sort: { sort: 1, id: 1 } }), db.helpQuestions.find({}, { sort: { sort: 1, id: 1 } })]);
  return topics.map((t) => ({ ...t, questions: questions.filter((q) => q.topicId === t.id) }));
}

export async function saveTopic(by: Staff, input: { id: number | null; title: string }) {
  await getDb().transaction(async (tx) => {
    await tx.hold("help topics");
    if ((await tx.helpTopics.find({ id: { $ne: input.id ?? 0 } })).some((t) => t.title.toLowerCase() === input.title.toLowerCase())) throw new Problem("A topic with this name already exists.", "title");
    if (input.id) {
      if ((await tx.helpTopics.update({ id: input.id }, { title: input.title })) === 0) throw new Problem("This topic was deleted.");
    } else {
      const base = slugify(input.title).slice(0, 50) || "topic";
      const slug = (await tx.helpTopics.has({ slug: base })) ? `${base}-${Date.now().toString(36)}` : base;
      const sort = after(await tx.helpTopics.one({}, { sort: { sort: -1 } }));
      await tx.helpTopics.insert({ title: input.title, slug, sort });
    }
    await note(tx, by, `${input.id ? "renamed a help topic to" : "added the help topic"} "${input.title}"`, HELP);
  });
}

export async function deleteTopic(by: Staff, id: number) {
  await getDb().transaction(async (tx) => {
    const topic = await tx.helpTopics.lockOne({ id });
    if (!topic) throw new Problem("This topic was already deleted.");
    if (await tx.helpQuestions.has({ topicId: id })) throw new Problem("Delete the questions of this topic first, or move them to another topic.");
    await tx.helpTopics.remove({ id });
    await note(tx, by, `deleted the help topic "${topic.title}"`, HELP);
  });
}

export async function saveQuestion(by: Staff, input: { id: number | null; topicId: number; question: string; answer: string; isActive: boolean }) {
  const { id, ...data } = input;
  await getDb().transaction(async (tx) => {
    if (!(await tx.helpTopics.lockOne({ id: data.topicId }))) throw new Problem("This topic was deleted. Choose another one.", "topicId");
    const end = async () => after(await tx.helpQuestions.one({ topicId: data.topicId }, { sort: { sort: -1 } }));
    if (id) {
      const before = await tx.helpQuestions.lockOne({ id });
      if (!before) throw new Problem("This question was deleted.");
      await tx.helpQuestions.update({ id }, { ...data, ...(before.topicId !== data.topicId && { sort: await end() }) });
      await note(tx, by, `changed the help question "${data.question}"`, HELP, diff(before as Record<string, unknown>, data));
    } else {
      await tx.helpQuestions.insert({ ...data, sort: await end() });
      await note(tx, by, `added the help question "${data.question}"`, HELP);
    }
  });
}

export async function deleteQuestion(by: Staff, id: number) {
  await getDb().transaction(async (tx) => {
    const [gone] = await tx.helpQuestions.remove({ id });
    if (gone) await note(tx, by, `deleted the help question "${gone.question}"`, HELP);
  });
}
