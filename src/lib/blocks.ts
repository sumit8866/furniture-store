import { z } from "zod";
import { isInside } from "./links";

/* The parts a home page is made of. The shop, the editor and the sample data all use this list. */

const path = z.string().refine(isInside, "Use a link inside this website");
const picture = { title: z.string(), text: z.string(), linkText: z.string(), href: path, image: z.string().min(1), imageAlt: z.string() };

export const blockData = z.discriminatedUnion("type", [
  z.object({ type: z.literal("hero"), ...picture }),
  z.object({ type: z.literal("promises"), items: z.array(z.object({ title: z.string(), text: z.string() })) }),
  z.object({ type: z.literal("categories"), title: z.string(), slugs: z.array(z.string()) }),
  z.object({ type: z.literal("products"), title: z.string(), collection: z.string(), href: path }),
  z.object({ type: z.literal("offers"), title: z.string() }),
  z.object({ type: z.literal("story"), ...picture }),
  z.object({ type: z.literal("rooms"), title: z.string(), items: z.array(z.object({ title: z.string(), text: z.string(), href: path, image: z.string().min(1) })) }),
  z.object({ type: z.literal("posts"), title: z.string() }),
  z.object({ type: z.literal("stores"), title: z.string(), text: z.string() }),
]);
export type BlockData = z.infer<typeof blockData>;
export type BlockType = BlockData["type"];
export type BlockOf<T extends BlockType> = Extract<BlockData, { type: T }>;

export const MAX_PROMISES = 4;
export const MAX_ROOMS = 6;

/** Names and starting values. A new block is hidden until staff have filled it. */
export const BLOCKS: { [T in BlockType]: { label: string; text: string; start: Omit<BlockOf<T>, "type"> } } = {
  hero: { label: "Banner", text: "A big picture with a title and a button. Two or more banners in a row become a slider.", start: { title: "New banner", text: "", linkText: "Shop now", href: "/collection/new-arrivals", image: "/art/scene/hero", imageAlt: "" } },
  promises: { label: "Promises", text: "A line with up to four short promises, such as free installation.", start: { items: [{ title: "New promise", text: "" }] } },
  categories: { label: "Categories", text: "Small pictures that lead to categories.", start: { title: "Shop by category", slugs: [] } },
  products: { label: "Products", text: "A sideways list with the products of one collection.", start: { title: "New product list", collection: "", href: "/" } },
  offers: { label: "Offers", text: "Coupons and bank offers that are on now.", start: { title: "Offers you can use today" } },
  story: { label: "Story", text: "A wide picture with a text box, for one idea or collection.", start: { title: "New story", text: "", linkText: "See more", href: "/collection/new-arrivals", image: "/art/scene/bedroom", imageAlt: "" } },
  rooms: { label: "Picture links", text: "Up to six pictures in rows of three, each with its own link.", start: { title: "Shop by room", items: [] } },
  posts: { label: "Blog", text: "The three newest blog posts.", start: { title: "From the blog" } },
  stores: { label: "Stores", text: "Your stores with address and opening times.", start: { title: "Visit a store", text: "" } },
};
export const BLOCK_TYPES = Object.keys(BLOCKS) as BlockType[];

/** What stops a block from being shown, or null when it is ready. */
export function whatIsMissing(b: BlockData): string | null {
  if (b.type === "categories" && b.slugs.length === 0) return "Choose at least one category first.";
  if (b.type === "products" && !b.collection) return "Choose a collection first.";
  if ((b.type === "rooms" || b.type === "promises") && b.items.length === 0) return "Fill at least one item first.";
  return null;
}

/** A short name for the list in the admin. */
export const blockTitle = (b: BlockData) => (b.type === "promises" ? b.items.map((i) => i.title).join(", ") : b.title);
/** Every uploaded or sample picture a block uses. */
export const blockPictures = (b: BlockData) => ("image" in b ? [b.image] : b.type === "rooms" ? b.items.map((i) => i.image) : []);
/** Every page a block links to. */
export const blockLinks = (b: BlockData) =>
  b.type === "hero" || b.type === "story" ? [b.href] : b.type === "rooms" ? b.items.map((i) => i.href) : b.type === "categories" ? b.slugs.map((s) => `/collection/${s}`) : b.type === "products" && b.collection ? [`/collection/${b.collection}`] : [];
