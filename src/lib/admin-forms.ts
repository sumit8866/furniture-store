import { z } from "zod";
import { BLOCK_TYPES, MAX_PROMISES, MAX_ROOMS } from "./blocks";
import { PLACE_KEYS } from "./content";
import { ENQUIRY_KINDS, ENQUIRY_STATUSES } from "./enquiries";
import { needed, line, phoneField, pincodeField, STATES, text } from "./forms";
import { isInside, isOutside } from "./links";
import { DELIVERY_PROBLEMS, STAFF_CANCEL_REASONS } from "./order-status";
import { orderNumber } from "./shop-forms";
import { ROLE_KEYS } from "./staff";
import { isGstin, STATE_CODES } from "./tax";

/* Checks for everything staff type in the admin. */

export { askReturnForm, orderNumber, readPieces } from "./shop-forms";

export const idField = z.coerce.number("Choose one.").int().min(1, "Choose one.").max(2_147_483_647);
export const flag = z.string().transform((v) => v === "on" || v === "yes" || v === "true");

/** Accepts "12499", "12,499" and "₹12,499.50". Gives paise. */
export const rupees = (options: { min?: number; max?: number; empty?: string } = {}) => {
  const { min = 0, max = 2_000_000 } = options;
  return z
    .string()
    .transform((t) => t.replace(/[₹,\s]/g, ""))
    .pipe(z.string().min(1, options.empty ?? "Enter an amount in rupees.").regex(/^\d{1,9}(\.\d{1,2})?$/, "Enter an amount in rupees, such as 12499."))
    .transform((t) => Math.round(Number(t) * 100))
    .pipe(z.number().min(min * 100, min === 1 ? "Enter an amount above 0." : `Enter ₹${min} or more.`).max(max * 100, `Enter up to ₹${max.toLocaleString("en-IN")}.`));
};
/** The same, but the box may stay empty. */
export const maybeRupees = z.string().trim().transform((t, ctx) => {
  if (t === "") return null;
  const read = rupees({ min: 1 }).safeParse(t);
  if (read.success) return read.data;
  ctx.addIssue({ code: "custom", message: read.error.issues[0]!.message });
  return z.NEVER;
});

export const whole = (min: number, max: number) => z.string().trim().regex(/^\d{1,9}$/, "Enter a whole number.").transform(Number).pipe(z.number().min(min, `Enter ${min} or more.`).max(max, `Enter ${max} or less.`));
const maybeWhole = z.string().trim().transform((t, ctx) => {
  if (t === "") return null;
  if (/^[1-9]\d{0,6}$/.test(t)) return Number(t);
  ctx.addIssue({ code: "custom", message: "Enter a whole number above 0, or leave it empty." });
  return z.NEVER;
});

const isDay = (t: string) => /^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(Date.parse(`${t}T00:00:00Z`)) && new Date(`${t}T00:00:00Z`).toISOString().startsWith(t);
export const dayField = z.string().refine(isDay, "Choose a date.");
const maybeDay = z.string().refine((t) => t === "" || isDay(t), "Choose a date.").transform((t) => t || null);

export const emailField = z.string().trim().toLowerCase().pipe(z.email("Enter a full email address, such as name@example.com.").max(120));
export const passwordField = z.string().min(10, "Use at least 10 letters or numbers.").max(200, "Use 200 letters or fewer.");

export const staffLoginForm = z.object({ email: emailField, password: z.string().min(1, "Enter your password.").max(200), next: z.string() });
export const inviteForm = z.object({ token: z.string().max(100), password: passwordField, again: z.string() });
export const SAME_PASSWORD = "The two passwords are not the same.";

/* ---------- Orders and returns ---------- */

const link = z.string().trim().max(300).refine((t) => t === "" || (/^https:\/\/[^\s"'<>\\]+$/.test(t) && URL.canParse(t)), "Enter a link that starts with https://, or leave it empty.");

export const moveForm = z.object({ number: orderNumber, from: z.enum(["placed", "confirmed", "dispatched"]) });
export const sendForm = z.object({ number: orderNumber, courier: needed(60, "Enter the courier, or your own vehicle."), trackingNumber: line(60), trackingUrl: link });
export const moveManyForm = z.object({ from: z.enum(["placed", "confirmed"]), number: z.array(orderNumber).min(1, "Tick at least one order.").max(100, "Choose up to 100 orders at once.") });
export const failedForm = z.object({ number: orderNumber, problem: z.enum(DELIVERY_PROBLEMS, "Choose what went wrong."), newDay: maybeDay });
export const cancelForm = z.object({ number: orderNumber, reason: z.enum(STAFF_CANCEL_REASONS, "Choose a reason."), cameBack: flag });
export const noteForm = z.object({ number: orderNumber, text: needed(500, "Write a note first.") });
export const fixAddressForm = z.object({ number: orderNumber, name: needed(80, "Enter the name."), phone: phoneField, line1: needed(120, "Enter the house or flat number and the building."), line2: line(120) });
export const giveBackForm = z.object({ number: orderNumber, amountPaise: rupees({ min: 1 }), reason: needed(120, "Write why. It is printed on the credit note.") });
export const answerForm = z.object({ id: idField, accept: flag, answer: line(300) });
export const receiveForm = z.object({ id: idField, backOnSale: z.enum(["yes", "no"], "Choose one.").transform((v) => v === "yes"), locationId: z.string().transform((t) => (/^\d{1,9}$/.test(t) ? Number(t) : null)) });
export const returnRefundForm = z.object({ id: idField, amountPaise: rupees({ min: 1 }) });
export const replaceForm = z.object({ id: idField, courier: needed(60, "Enter the courier, or your own vehicle."), trackingNumber: line(60) });
export const sendRefundForm = z.object({ id: idField, reference: line(60) });

/* ---------- Products ---------- */

export const skuField = z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9-]{1,39}$/, "Use 2 to 40 letters, numbers and dashes.");
const swatch = z.string().trim().toLowerCase().regex(/^#[0-9a-f]{6}$/, "Choose a colour.");
const prices = { pricePaise: rupees({ min: 1 }), mrpPaise: rupees({ min: 1 }) };
const priceRule = [(p: { pricePaise: number; mrpPaise: number }) => p.mrpPaise >= p.pricePaise, { path: ["mrpPaise"], message: "The MRP cannot be lower than the price." }] as const;
export const isPriceRight = priceRule[0];
export const PRICE_MESSAGE = priceRule[1].message;

export const productFields = {
  name: needed(140, "Enter the product name."),
  sku: skuField,
  ...prices,
  gstPercent: whole(0, 40),
  hsn: z.string().trim().regex(/^(\d{4}|\d{6}|\d{8})?$/, "Enter 4, 6 or 8 numbers, or leave it empty."),
  packDays: whole(0, 60),
  badge: line(20),
  swatch,
  description: text(3000),
  highlights: text(1500).transform((t) => t.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 12)),
  care: text(1500),
};
export const productForm = z.object({ id: idField, brandId: idField, categoryId: idField, isActive: flag, ...productFields, collections: z.array(idField), options: z.array(line(40)).max(2, "Choose up to 2.") });
export const newProductForm = z.object({ design: needed(60, "Enter the design name, such as Mira."), brandId: idField, categoryId: idField, name: productFields.name, sku: skuField, ...prices });
export const copyForm = z.object({ id: idField, name: productFields.name, sku: skuField });

/* ---------- Groups ---------- */

const position = whole(0, 999);
export const categoryForm = z.object({ id: z.string().transform((t) => (/^\d{1,9}$/.test(t) ? Number(t) : null)), name: needed(40, "Enter a name."), singular: needed(40, "Enter the name of one, such as Sofa."), parentId: z.string().transform((t) => (/^\d{1,9}$/.test(t) ? Number(t) : null)), blurb: line(160), sort: position, filters: z.array(line(40)).max(10, "Choose up to 10 filters.") });
export const collectionForm = z.object({ id: categoryForm.shape.id, name: needed(40, "Enter a name."), blurb: line(160), skus: text(20_000).transform((t) => [...new Set(t.toUpperCase().split(/[\s,;]+/).filter(Boolean))]) });
export const brandForm = z.object({ id: categoryForm.shape.id, name: needed(40, "Enter a name.") });
export const specForm = z.object({ key: line(40), label: needed(40, "Enter a name, such as Seat height."), unit: line(10), isHighlight: flag, sort: position });

/* ---------- Stock ---------- */

export const stockForm = z.object({ productId: idField, locationId: idField, reason: z.enum(["received", "damaged", "counted"], "Choose what happened."), quantity: whole(0, 100_000), seen: whole(0, 1_000_000), note: line(120) });

/* ---------- Offers ---------- */

const couponShape = z.object({
  kind: z.enum(["percent", "flat", "delivery"], "Choose a type."),
  value: z.string().trim(),
  maxDiscountPaise: maybeRupees,
  minOrderPaise: rupees({ empty: "Enter the lowest order amount, or 0." }),
  title: line(80),
  firstOrderOnly: flag,
  perCustomerLimit: maybeWhole,
  totalLimit: maybeWhole,
  startsOn: maybeDay,
  endsOn: maybeDay,
  isActive: flag,
  sort: position,
});
type CouponShape = z.infer<typeof couponShape>;

/** Turns what staff typed into the coupon's value: percent, or paise. */
export function couponAmount(c: Pick<CouponShape, "kind" | "value" | "minOrderPaise" | "startsOn" | "endsOn">): { value: number } | { field: string; message: string } {
  if (c.startsOn && c.endsOn && c.endsOn < c.startsOn) return { field: "endsOn", message: "The last day cannot be before the first day." };
  if (c.kind === "delivery") return { value: 0 };
  if (c.kind === "percent") return /^\d{1,2}$/.test(c.value) && Number(c.value) >= 1 && Number(c.value) <= 90 ? { value: Number(c.value) } : { field: "value", message: "Enter a percent from 1 to 90." };
  const amount = rupees({ min: 1 }).safeParse(c.value);
  if (!amount.success) return { field: "value", message: amount.error.issues[0]!.message };
  return c.minOrderPaise > amount.data ? { value: amount.data } : { field: "minOrderPaise", message: "The lowest order must be more than the discount." };
}
export const couponForm = couponShape.extend({ id: idField });
export const newCouponForm = couponShape.extend({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/, "Use 3 to 20 letters and numbers, without spaces.") });
export const bankOfferForm = z.object({ id: categoryForm.shape.id, title: needed(100, "Enter the offer."), minOrderPaise: rupees({ empty: "Enter the lowest order amount, or 0." }), isActive: flag, sort: position });

/* ---------- Delivery, customers, staff, settings ---------- */

export const zoneForm = z.object({ id: categoryForm.shape.id, name: needed(40, "Enter a name."), isServiceable: flag, transitDays: whole(0, 60), chargePaise: rupees({ max: 50_000, empty: "Enter the charge, or 0." }) });
export const prefixForm = z.object({ prefix: z.string().trim().regex(/^[1-9]\d{0,5}$/, "Enter a pincode, or its first 1 to 5 numbers."), zoneId: idField, place: line(60) });
export const holidayForm = z.object({ day: dayField, name: needed(60, "Enter the name of the holiday.") });

export const staffForm = z.object({ name: needed(80, "Enter the name."), email: emailField, role: z.enum(ROLE_KEYS, "Choose a role.") });
export const changeStaffForm = z.object({ id: idField, name: needed(80, "Enter the name."), role: z.enum(ROLE_KEYS, "Choose a role."), isActive: flag });

export const settingsForm = z
  .object({
    sellerName: needed(100, "Enter the legal name of the business."),
    sellerAddress: needed(200, "Enter the address."),
    sellerState: z.enum(STATES, "Choose a state."),
    gstin: z.string().trim().toUpperCase().refine((t) => t === "" || isGstin(t), "This GST number is not right. Check every letter."),
    sellerPhone: z.union([z.literal(""), phoneField]),
    sellerEmail: z.union([z.literal(""), emailField]),
    payOnline: flag,
    payCash: flag,
    cashLimitPaise: rupees({ empty: "Enter an amount, or 0." }),
    lowStock: whole(0, 1000),
    returnDays: whole(0, 90),
  })
  .refine((s) => s.payOnline || s.payCash, { path: ["payCash"], message: "Keep at least one way to pay." });
/** The first two numbers of a GST number are the state. */
export const gstinFits = (gstin: string, state: string) => gstin === "" || STATE_CODES[state] === gstin.slice(0, 2);
export const GSTIN_STATE = "The first two numbers do not belong to this state.";

/* ---------- Website ---------- */

/** The full address of a page in this shop also works: only its path is kept. */
const cleanLink = z.string().trim().transform((t) => t.replace(/^https?:\/\/(localhost(:\d+)?|127\.0\.0\.1(:\d+)?)(?=\/|$)/, "") || t);
export const insideLink = cleanLink.pipe(z.string().refine(isInside, "Choose a page of the shop, such as /collection/sofas."));
export const anyLink = cleanLink.pipe(z.string().refine((t) => isInside(t) || isOutside(t), "Choose a page of the shop, such as /collection/sofas, or a full link that starts with https://."));
const maybeOutside = z.string().trim().refine((t) => t === "" || isOutside(t), "Enter a link that starts with https://, or leave it empty.");
const webAddress = z.string().trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use small letters, numbers and dashes, such as care-for-wood.").max(80, "Use 80 letters or fewer.");
export const listMove = z.object({ id: idField, to: z.enum(["earlier", "later"]) });

export const newBlockForm = z.object({ type: z.enum(BLOCK_TYPES as [string, ...string[]], "Choose a block.") });
const title = needed(80, "Enter a title.");
const pictureText = { title, text: line(240), linkText: needed(30, "Enter the text of the button."), href: insideLink, imageAlt: line(160) };
/** The fields of each kind of block. Numbered items are read by readItems. */
export const blockForms = {
  hero: z.object(pictureText),
  story: z.object(pictureText),
  promises: z.object({}),
  rooms: z.object({ title }),
  categories: z.object({ title, slugs: z.array(line(200)).min(1, "Choose at least one category.").max(28, "Choose up to 28 categories.") }),
  products: z.object({ title, collection: needed(200, "Choose a collection.") }),
  offers: z.object({ title }),
  posts: z.object({ title }),
  stores: z.object({ title, text: line(240) }),
} as const;
/** Reads "title-0", "text-0", "title-1"... in order. */
export const readItems = (form: FormData, max: number, names: readonly string[]) =>
  Array.from({ length: max }, (_, i) => Object.fromEntries(names.map((name) => [name, String(form.get(`${name}-${i}`) ?? "").replace(/\p{Cc}/gu, " ").trim().slice(0, 300)]))) as Record<string, string>[];

/** The wrong ones among the numbered items of a block. Empty items are allowed, half-filled ones are not. */
export function wrongItems(type: "promises" | "rooms", form: FormData): Record<string, string> {
  const wrong: Record<string, string> = {};
  if (type === "promises") for (const [i, item] of readItems(form, MAX_PROMISES, ["title", "text"]).entries()) if (!item.title && item.text) wrong[`title-${i}`] = "Enter the promise.";
  if (type === "rooms") {
    for (const [i, item] of readItems(form, MAX_ROOMS, ["title", "text", "href"]).entries()) {
      if (!item.title && (item.text || item.href)) wrong[`title-${i}`] = "Enter a title, or empty the whole item.";
      if (item.title && !isInside(item.href!)) wrong[`href-${i}`] = "Choose a page of the shop, such as /collection/sofas.";
    }
  }
  return wrong;
}

export const menuLinkForm = z.object({ id: categoryForm.shape.id, place: z.enum(PLACE_KEYS), label: needed(40, "Enter the text of the link."), href: anyLink, isActive: flag });
export const siteTextsForm = z.object({
  announcement: line(140), announcementHref: z.union([z.literal(""), insideLink]), footerText: line(200), footerNote: line(200), helpHours: line(80),
  helpPhone: z.union([z.literal(""), phoneField]), helpEmail: z.union([z.literal(""), emailField]), instagram: maybeOutside, facebook: maybeOutside, youtube: maybeOutside, pinterest: maybeOutside,
});

const body = text(30_000);
export const EMPTY_POST = "Write the post before you show it.";
export const EMPTY_PAGE = "Write the page before you show it.";
export const titleForm = z.object({ title: needed(120, "Enter a title.") });
export const postForm = z.object({ id: idField, title: titleForm.shape.title, slug: webAddress, summary: line(240), body, imageAlt: line(160), collectionId: categoryForm.shape.id, day: dayField, isActive: flag });
export const pageForm = z.object({ id: idField, title: titleForm.shape.title, slug: webAddress, summary: line(240), body, form: z.enum(["", ...ENQUIRY_KINDS]).transform((v) => v || null), isActive: flag });
export const topicForm = z.object({ id: categoryForm.shape.id, title: needed(60, "Enter the name of the topic.") });
export const questionForm = z.object({ id: categoryForm.shape.id, topicId: idField, question: needed(200, "Enter the question."), answer: text(5000).pipe(z.string().min(1, "Write the answer.")), isActive: flag });
export const storeForm = z.object({
  id: categoryForm.shape.id, name: needed(80, "Enter the name of the store."), address: needed(200, "Enter the address."), city: needed(60, "Enter the city."), state: z.enum(STATES, "Choose a state."), pincode: pincodeField,
  hours: line(120), phone: z.union([z.literal(""), phoneField]), mapUrl: maybeOutside, about: line(500), isActive: flag,
});

/* ---------- Enquiries and reviews ---------- */

export const enquiryChangeForm = z.object({ id: idField, status: z.enum(ENQUIRY_STATUSES, "Choose a status."), note: text(2000) });
export const reviewStatusForm = z.object({ id: idField, status: z.enum(["approved", "hidden"]) });
export const reviewReplyForm = z.object({ id: idField, reply: text(600) });
export const nothingForm = z.object({});

/** Reads specs from fields named "spec-width". */
export const readSpecs = (form: FormData) =>
  Object.fromEntries([...form.entries()].flatMap(([key, value]) => (key.startsWith("spec-") && typeof value === "string" ? [[key.slice(5), value.replace(/\p{Cc}/gu, " ").trim().slice(0, 80)]] : [])));

export const idForm = z.object({ id: idField });
export const pictureForm = z.object({ id: idField, to: z.enum(["first", "earlier", "later", "remove"]) });
export const pictureTextForm = z.object({ id: idField, alt: needed(160, "Describe the picture.") });
export const deleteGroupForm = z.object({ kind: z.enum(["category", "collection", "brand", "spec"]), id: line(60) });
export const showForm = z.object({ id: idField, isActive: flag });
export const blockForm = z.object({ id: idField, blocked: flag });
