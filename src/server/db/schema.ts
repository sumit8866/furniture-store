import type { Paper } from "../../lib/tax";
import { anything, boolean, file, list, moment, number, object, oneOf, serial, table, text, type NewOf, type RowOf } from "./column";

/*
 * Every collection of the database. scripts/prepare.ts makes them, with their rules and indexes.
 * Money is stored in paise (1 rupee = 100 paise) so totals never lose a fraction. Days are text, such as "2026-12-29".
 */

const only = (field: string, type: "number" | "string") => ({ fields: [field], where: { [field]: { $type: type } } });
const between = (field: string, low: number, high: number) => ({ $and: [{ $gte: [field, low] }, { $lte: [field, high] }] });

export type ShipTo = { name: string; phone: string; line1: string; line2: string; city: string; state: string; pincode: string };

const orderStatus = () => oneOf("awaiting_payment", "placed", "confirmed", "packed", "dispatched", "delivered", "cancelled");
const outcome = () => oneOf("refund", "replacement");
const enquiryKind = () => oneOf("contact", "business", "repair");

export const tables = {
  /* ---------- Catalogue ---------- */

  brands: table({ id: serial(), slug: text(), name: text(), isOwn: boolean().default(false) }, { unique: [{ fields: ["slug"] }] }),

  categories: table(
    {
      id: serial(),
      parentId: number().nullable(),
      slug: text(),
      name: text(),
      /** Used inside sentences and product titles, for example "Shoe rack". */
      singular: text(),
      blurb: text().default(""),
      imageUrl: text().nullable(),
      sort: number().default(0),
    },
    { unique: [{ fields: ["slug"] }], index: [{ parentId: 1 }] },
  ),

  /** Hand-picked groups, such as "New arrivals" or a festival sale. */
  collections: table({ id: serial(), slug: text(), name: text(), blurb: text().default(""), imageUrl: text().nullable() }, { unique: [{ fields: ["slug"] }] }),

  /** A design, such as "Mira". Its colours and sizes are separate products that share reviews. */
  productModels: table(
    {
      id: serial(),
      slug: text(),
      name: text(),
      brandId: number().of("brands"),
      categoryId: number().of("categories"),
      /** Spec keys a shopper can switch between, such as ["finish", "seats"]. */
      optionKeys: list<string>().default([]),
      ratingAverage: number().default(0),
      ratingCount: number().default(0),
      /** True while the rating comes only from sample reviews. The first real review replaces all samples of a design. */
      ratingIsSample: boolean().default(false),
    },
    { unique: [{ fields: ["slug"] }], index: [{ brandId: 1 }, { categoryId: 1 }] },
  ),

  products: table(
    {
      id: serial(),
      modelId: number().of("productModels"),
      brandId: number().of("brands"),
      categoryId: number().of("categories"),
      sku: text(),
      slug: text(),
      name: text(),
      description: text().default(""),
      highlights: list<string>().default([]),
      care: text().default(""),
      pricePaise: number(),
      mrpPaise: number(),
      swatch: text().default("#cccccc"),
      badge: text().nullable(),
      /** Higher shows first when sorting by popularity. */
      popularity: number().default(0),
      packDays: number().default(1),
      /** The tax code printed on invoices, and the GST that is already inside the price. */
      hsn: text().default(""),
      gstPercent: number().default(18),
      isActive: boolean().default(true),
      /** Total free stock across locations. Kept in step with the inventory. */
      stock: number().default(0),
      /** Material, colour, width and so on. The keys come from the attributes. */
      specs: object<Record<string, string>>().default({}),
      /* Written by search-text.ts for the shop search. */
      searchText: text().default(""),
      searchWords: list<string>().default([]),
      createdAt: moment().now(),
    },
    {
      unique: [{ fields: ["sku"] }, { fields: ["slug"] }],
      index: [{ categoryId: 1, isActive: 1 }, { modelId: 1 }, { brandId: 1 }, { pricePaise: 1 }, { popularity: -1 }, { searchWords: 1 }],
      check: { $and: [{ $gt: ["$pricePaise", 0] }, { $gte: ["$mrpPaise", "$pricePaise"] }, { $gte: ["$stock", 0] }, between("$gstPercent", 0, 40)] },
    },
  ),

  productImages: table({ id: serial(), productId: number().of("products", "cascade"), url: text(), alt: text(), sort: number().default(0) }, { unique: [{ fields: ["productId", "sort"] }] }),

  collectionProducts: table(
    { collectionId: number().of("collections", "cascade"), productId: number().of("products", "cascade"), sort: number().default(0) },
    { unique: [{ fields: ["collectionId", "productId"] }], index: [{ productId: 1 }] },
  ),

  /* ---------- Specs and filters ---------- */

  attributes: table(
    {
      key: text(),
      label: text(),
      kind: oneOf("choice", "number").default("choice"),
      unit: text().nullable(),
      /** Shown in the short highlights table on the product page. */
      isHighlight: boolean().default(false),
      sort: number().default(0),
    },
    { unique: [{ fields: ["key"] }] },
  ),

  /** Which filters each category shows, and in what order. */
  categoryFilters: table({ categoryId: number().of("categories", "cascade"), attributeKey: text(), sort: number().default(0) }, { unique: [{ fields: ["categoryId", "attributeKey"] }] }),

  /* ---------- Stock and delivery ---------- */

  locations: table(
    {
      id: serial(),
      slug: text(),
      kind: oneOf("warehouse", "store"),
      name: text(),
      address: text(),
      city: text(),
      state: text(),
      pincode: text(),
      hours: text().default(""),
      /* The rest is only for stores that customers can visit. */
      phone: text().default(""),
      /** A link to the exact place on a map. Without it the address is used. */
      mapUrl: text().default(""),
      about: text().default(""),
      imageUrl: text().nullable(),
      isActive: boolean().default(true),
      sort: number().default(0),
    },
    { unique: [{ fields: ["slug"] }] },
  ),

  inventory: table(
    { productId: number().of("products", "cascade"), locationId: number().of("locations"), quantity: number().default(0) },
    { unique: [{ fields: ["productId", "locationId"] }], index: [{ locationId: 1 }], check: { $gte: ["$quantity", 0] } },
  ),

  deliveryZones: table({ id: serial(), name: text(), isServiceable: boolean().default(true), transitDays: number().default(0), chargePaise: number().default(0) }),

  /** A pincode uses the longest prefix that matches it: "560" beats "5". */
  deliveryPrefixes: table({ prefix: text(), zoneId: number().of("deliveryZones"), place: text().default("") }, { unique: [{ fields: ["prefix"] }], index: [{ zoneId: 1 }] }),

  holidays: table({ day: text(), name: text() }, { unique: [{ fields: ["day"] }] }),

  /* ---------- Selling extras ---------- */

  /** Applies when the product price is from minPaise up to, but not including, maxPaise. */
  warrantyPlans: table({ id: serial(), years: number(), minPaise: number(), maxPaise: number(), pricePaise: number() }),

  /** Offers a bank runs. The store only shows them; the bank gives the discount. */
  bankOffers: table({ id: serial(), title: text(), minOrderPaise: number().default(0), sort: number().default(0), isActive: boolean().default(true) }),

  coupons: table(
    {
      id: serial(),
      /** Always in capital letters. */
      code: text(),
      title: text(),
      kind: oneOf("flat", "percent", "delivery"),
      /** Paise for a flat coupon, percent for a percent coupon, unused for free delivery. */
      value: number().default(0),
      /** The most a percent coupon can take off. */
      maxDiscountPaise: number().nullable(),
      minOrderPaise: number().default(0),
      firstOrderOnly: boolean().default(false),
      perCustomerLimit: number().nullable(),
      totalLimit: number().nullable(),
      startsAt: moment().nullable(),
      endsAt: moment().nullable(),
      isActive: boolean().default(true),
      sort: number().default(0),
    },
    {
      unique: [{ fields: ["code"] }],
      check: {
        $and: [
          { $eq: ["$code", { $toUpper: "$code" }] },
          { $switch: { branches: [{ case: { $eq: ["$kind", "flat"] }, then: { $and: [{ $gt: ["$value", 0] }, { $gt: ["$minOrderPaise", "$value"] }] } }, { case: { $eq: ["$kind", "percent"] }, then: between("$value", 1, 90) }], default: true } },
        ],
      },
    },
  ),

  reviews: table(
    {
      id: serial(),
      modelId: number().of("productModels", "cascade"),
      productId: number().nullable().of("products", "null"),
      /** The customer who bought it and wrote this. Empty for sample reviews. */
      customerId: number().nullable().of("customers", "null"),
      author: text(),
      rating: number(),
      title: text().default(""),
      body: text().default(""),
      isSample: boolean().default(false),
      status: oneOf("pending", "approved", "hidden").default("pending"),
      /** What the store answers under the review. */
      reply: text().default(""),
      createdAt: moment().now(),
    },
    {
      // One review for each customer and design. Colours and sizes of a design share it.
      unique: [{ fields: ["customerId", "modelId"], where: { customerId: { $type: "number" } } }],
      index: [{ modelId: 1, status: 1 }, { status: 1, id: 1 }, { productId: 1 }],
      check: between("$rating", 1, 5),
    },
  ),

  /* ---------- Page content ---------- */

  /** The home page is a list of blocks. src/lib/blocks.ts says what each type holds. */
  pageBlocks: table({ id: serial(), page: text(), type: text(), data: object<Record<string, unknown>>(), sort: number().default(0), isActive: boolean().default(true) }, { index: [{ page: 1, sort: 1 }] }),

  /** Links that staff choose for the menus. "place" is one of src/lib/content.ts, such as "top" or "help". */
  menuLinks: table({ id: serial(), place: text(), label: text(), href: text(), sort: number().default(0), isActive: boolean().default(true) }, { index: [{ place: 1, sort: 1 }] }),

  /** Pages with text, such as "About us" or the privacy rules. The body uses the simple marks of src/lib/rich.ts. */
  pages: table(
    {
      id: serial(),
      slug: text(),
      title: text(),
      /** One sentence for search engines, shown under the title. */
      summary: text().default(""),
      body: text().default(""),
      /** The form at the end of the page, if there is one. */
      form: enquiryKind().nullable(),
      isActive: boolean().default(true),
      updatedAt: moment().now(),
    },
    { unique: [{ fields: ["slug"] }] },
  ),

  /** Blog posts. */
  posts: table(
    {
      id: serial(),
      slug: text(),
      title: text(),
      summary: text().default(""),
      body: text().default(""),
      imageUrl: text().nullable(),
      imageAlt: text().default(""),
      /** Its products show at the end of the post. */
      collectionId: number().nullable().of("collections", "null"),
      /** The post shows in the shop from this Indian day, when it is switched on. */
      day: text(),
      isActive: boolean().default(false),
      updatedAt: moment().now(),
    },
    { unique: [{ fields: ["slug"] }], index: [{ isActive: 1, day: 1 }, { collectionId: 1 }] },
  ),

  helpTopics: table({ id: serial(), slug: text(), title: text(), sort: number().default(0) }, { unique: [{ fields: ["slug"] }] }),
  helpQuestions: table({ id: serial(), topicId: number().of("helpTopics", "cascade"), question: text(), answer: text(), sort: number().default(0), isActive: boolean().default(true) }, { index: [{ topicId: 1, sort: 1 }] }),

  /** Messages from the contact, business and repair forms. */
  enquiries: table(
    {
      id: serial(),
      /** The number customers see. Random, so nobody can count the messages. */
      number: text(),
      kind: enquiryKind(),
      status: oneOf("new", "open", "closed").default("new"),
      name: text(),
      phone: text(),
      email: text().default(""),
      message: text(),
      /** The extra answers of each form, such as the company or the order number. */
      details: object<Record<string, string>>().default({}),
      /** Set when the person was logged in. */
      customerId: number().nullable().of("customers", "null"),
      /** Only staff can see this. */
      note: text().default(""),
      createdAt: moment(),
      updatedAt: moment(),
    },
    { unique: [{ fields: ["number"] }], index: [{ status: 1, id: 1 }, { phone: 1, createdAt: 1 }, { createdAt: 1 }] },
  ),

  searchSynonyms: table({ term: text(), replacement: text() }, { unique: [{ fields: ["term"] }] }),

  /* ---------- Customers ---------- */

  customers: table(
    {
      id: serial(),
      /** The customer logs in with this. Small letters only. Empty for an account from before email login. */
      email: text().default(""),
      /** 10 digits, without the country code, or empty. Typed by the customer and not checked, so it never proves who somebody is. */
      phone: text().default(""),
      name: text().default(""),
      /** A blocked customer cannot log in or order. */
      blockedAt: moment().nullable(),
      createdAt: moment().now(),
    },
    { unique: [{ fields: ["email"], where: { email: { $gt: "" } } }], index: [{ phone: 1 }] },
  ),

  /** Codes sent by email for login. Only a scrambled copy of each code is kept. */
  loginCodes: table(
    { id: serial(), email: text(), salt: text(), codeHash: text(), attempts: number().default(0), expiresAt: moment(), usedAt: moment().nullable(), createdAt: moment() },
    { index: [{ email: 1, createdAt: 1 }] },
  ),

  sessions: table({ tokenHash: text(), customerId: number().of("customers", "cascade"), expiresAt: moment(), createdAt: moment().now() }, { unique: [{ fields: ["tokenHash"] }], index: [{ customerId: 1 }, { expiresAt: 1 }] }),

  addresses: table(
    {
      id: serial(),
      customerId: number().of("customers", "cascade"),
      kind: oneOf("home", "office", "other").default("home"),
      name: text(),
      phone: text(),
      line1: text(),
      line2: text().default(""),
      city: text(),
      state: text(),
      pincode: text(),
      createdAt: moment().now(),
      /** The address used last comes first in the list. */
      usedAt: moment().now(),
    },
    { index: [{ customerId: 1, usedAt: 1 }] },
  ),

  /* ---------- Cart and wishlist ---------- */

  /** Belongs to a customer, or to a browser that has not logged in yet. Login joins the two. */
  carts: table(
    { id: serial(), customerId: number().nullable().of("customers", "cascade"), guestHash: text().nullable(), pincode: text().nullable(), couponCode: text().nullable(), updatedAt: moment().now() },
    { unique: [only("customerId", "number"), only("guestHash", "string")], index: [{ updatedAt: 1 }], check: { $ne: [{ $eq: ["$customerId", null] }, { $eq: ["$guestHash", null] }] } },
  ),

  cartItems: table(
    {
      cartId: number().of("carts", "cascade"),
      productId: number().of("products", "cascade"),
      /** Years of extra warranty. 0 means only the included warranty. */
      years: number().default(0),
      quantity: number(),
      addedAt: moment().now(),
    },
    { unique: [{ fields: ["cartId", "productId", "years"] }], index: [{ productId: 1 }], check: { $gt: ["$quantity", 0] } },
  ),

  wishlistItems: table({ cartId: number().of("carts", "cascade"), productId: number().of("products", "cascade"), addedAt: moment().now() }, { unique: [{ fields: ["cartId", "productId"] }], index: [{ productId: 1 }] }),

  /* ---------- Orders ---------- */

  orders: table(
    {
      id: serial(),
      /** The number customers see. Random, so nobody can guess another order. */
      number: text(),
      customerId: number().of("customers"),
      status: orderStatus(),
      method: oneOf("online", "cod"),
      /** Made once per checkout page, so a double click cannot place two orders. */
      checkoutKey: text(),
      /* Prices are copied here, so later price changes never alter an old order. */
      mrpPaise: number(),
      itemsPaise: number(),
      warrantyPaise: number(),
      couponPaise: number(),
      deliveryPaise: number(),
      totalPaise: number(),
      couponCode: text().nullable(),
      shipTo: object<ShipTo>(),
      deliveryDay: text(),
      /** An unpaid order is cancelled at this time and its stock goes back on sale. */
      payBy: moment().nullable(),
      paidAt: moment().nullable(),
      cancelReason: text().nullable(),
      courier: text().default(""),
      trackingNumber: text().default(""),
      trackingUrl: text().default(""),
      /** How many times the courier could not deliver, and why the last time. */
      deliveryTries: number().default(0),
      deliveryProblem: text().default(""),
      deliveredAt: moment().nullable(),
      createdAt: moment(),
    },
    {
      unique: [{ fields: ["number"] }, { fields: ["customerId", "checkoutKey"] }],
      index: [{ customerId: 1, createdAt: 1 }, { status: 1, createdAt: 1 }, { createdAt: 1 }],
      check: { $and: [{ $gt: ["$totalPaise", 0] }, { $eq: ["$totalPaise", { $subtract: [{ $add: ["$itemsPaise", "$warrantyPaise", "$deliveryPaise"] }, "$couponPaise"] }] }] },
    },
  ),

  orderItems: table(
    {
      id: serial(),
      orderId: number().of("orders", "cascade"),
      productId: number().of("products"),
      sku: text(),
      slug: text(),
      name: text(),
      image: text(),
      mrpPaise: number(),
      pricePaise: number(),
      years: number(),
      /** Extra warranty price for one piece. */
      warrantyPaise: number(),
      quantity: number(),
      /** This line's share of the coupon, for all its pieces together. */
      couponPaise: number().default(0),
      hsn: text().default(""),
      gstPercent: number().default(18),
    },
    { index: [{ orderId: 1 }, { productId: 1 }] },
  ),

  /** Every step of an order, in time order. */
  orderEvents: table({ id: serial(), orderId: number().of("orders", "cascade"), status: orderStatus(), note: text().default(""), createdAt: moment() }, { index: [{ orderId: 1, id: 1 }] }),

  /** One row for each try to pay. */
  payments: table(
    {
      id: serial(),
      orderId: number().of("orders", "cascade"),
      /** "test" for now. Razorpay is added when the store has an account. */
      gateway: text(),
      gatewayPaymentId: text().nullable(),
      amountPaise: number(),
      status: oneOf("created", "paid", "failed").default("created"),
      createdAt: moment().now(),
      updatedAt: moment().now(),
    },
    { unique: [only("gatewayPaymentId", "string")], index: [{ orderId: 1 }, { status: 1 }] },
  ),

  couponUses: table({ orderId: number().of("orders", "cascade"), couponId: number().of("coupons"), customerId: number().of("customers") }, { unique: [{ fields: ["orderId"] }], index: [{ couponId: 1, customerId: 1 }] }),

  /** Money that has to go back to a customer. Each refund belongs to the payment it gives back. */
  refunds: table(
    {
      id: serial(),
      orderId: number().of("orders", "cascade"),
      paymentId: number().of("payments", "cascade"),
      returnId: number().nullable().of("returns", "null"),
      amountPaise: number(),
      reason: text(),
      status: oneOf("due", "sent").default("due"),
      /** The number the bank or the payment service gives for the transfer. */
      reference: text().default(""),
      createdAt: moment(),
      sentAt: moment().nullable(),
    },
    { unique: [only("returnId", "number")], index: [{ orderId: 1 }, { status: 1, createdAt: 1 }], check: { $gt: ["$amountPaise", 0] } },
  ),

  /** A customer sends back some pieces of an order, for money or for a new piece. */
  returns: table(
    {
      id: serial(),
      orderId: number().of("orders", "cascade"),
      status: oneOf("requested", "approved", "refused", "received", "closed").default("requested"),
      reason: text(),
      details: text().default(""),
      /** What the customer asked for. The store decides the outcome after it checks the product. */
      wants: outcome(),
      outcome: outcome().nullable(),
      /** What the store tells the customer, such as why a return was refused. */
      answer: text().default(""),
      courier: text().default(""),
      trackingNumber: text().default(""),
      createdAt: moment(),
      updatedAt: moment(),
    },
    { index: [{ orderId: 1 }, { status: 1, createdAt: 1 }] },
  ),

  returnItems: table({ returnId: number().of("returns", "cascade"), orderItemId: number().of("orderItems", "cascade"), quantity: number() }, { unique: [{ fields: ["returnId", "orderItemId"] }], check: { $gt: ["$quantity", 0] } }),

  /** Notes staff write for each other. Customers never see them. */
  orderNotes: table({ id: serial(), orderId: number().of("orders", "cascade"), staffName: text(), text: text(), createdAt: moment().now() }, { index: [{ orderId: 1 }] }),

  /** Invoices and credit notes. The data is a finished copy, so a paper never changes after it is made. */
  papers: table(
    { id: serial(), kind: oneOf("invoice", "credit_note"), number: text(), orderId: number().of("orders"), refundId: number().nullable().of("refunds"), data: object<Paper>(), issuedAt: moment() },
    { unique: [{ fields: ["number"] }, only("refundId", "number"), { fields: ["orderId"], where: { kind: "invoice" } }], index: [{ orderId: 1, id: 1 }, { issuedAt: 1 }] },
  ),

  /** The last number used in each series. Tax rules ask for numbers without gaps. */
  paperCounters: table({ series: text(), last: number() }, { unique: [{ fields: ["series"] }] }),

  /** Every change to stock and why. Adding them up explains the stock you see today. */
  stockMovements: table(
    {
      id: serial(),
      productId: number().of("products", "cascade"),
      locationId: number().of("locations"),
      change: number(),
      reason: oneOf("order", "order_cancelled", "received", "counted", "damaged", "returned", "replacement"),
      orderId: number().nullable().of("orders", "null"),
      returnId: number().nullable().of("returns", "null"),
      staffId: number().nullable().of("staff", "null"),
      note: text().default(""),
      createdAt: moment().now(),
    },
    { index: [{ productId: 1, id: 1 }, { orderId: 1 }, { locationId: 1 }] },
  ),

  /* ---------- Staff ---------- */

  staff: table(
    {
      id: serial(),
      /** Always in small letters. */
      email: text(),
      name: text(),
      role: oneOf("owner", "catalogue", "operations", "care", "marketing", "accounts"),
      /** Empty until the person opens the invite link and chooses a password. */
      passwordHash: text().nullable(),
      isActive: boolean().default(true),
      wrongTries: number().default(0),
      lockedUntil: moment().nullable(),
      lastLoginAt: moment().nullable(),
      createdAt: moment().now(),
    },
    { unique: [{ fields: ["email"] }] },
  ),

  /** One-time links that let a staff member choose a password. */
  staffInvites: table({ tokenHash: text(), staffId: number().of("staff", "cascade"), expiresAt: moment() }, { unique: [{ fields: ["tokenHash"] }, { fields: ["staffId"] }] }),
  staffSessions: table({ tokenHash: text(), staffId: number().of("staff", "cascade"), expiresAt: moment() }, { unique: [{ fields: ["tokenHash"] }], index: [{ staffId: 1 }] }),

  /** Who changed what, and when. Rows are only ever added. */
  activity: table(
    {
      id: serial(),
      staffId: number().nullable().of("staff", "null"),
      staffName: text(),
      area: text(),
      /** A full sentence without the name, such as "changed the price of Mira". */
      text: text(),
      href: text().default(""),
      /** What was there before and after, for each changed field. */
      changes: object<Record<string, [from: unknown, to: unknown]>>().default({}),
      createdAt: moment().now(),
    },
    { index: [{ area: 1, id: 1 }] },
  ),

  /** Uploaded photos. Their addresses are /media/ and the name. Kept here so the store works on servers without a disk, such as Vercel. */
  photos: table({ name: text(), data: file(), createdAt: moment().now() }, { unique: [{ fields: ["name"] }] }),

  /** Choices the owner makes in the admin. Missing ones use the defaults in the code. */
  settings: table({ key: text(), value: anything() }, { unique: [{ fields: ["key"] }] }),
};

export type Tables = typeof tables;
export type TableName = keyof Tables;
/** One row of a collection, such as Row<"orders">. */
export type Row<N extends TableName> = RowOf<Tables[N]>;
/** What is needed to add a row. */
export type New<N extends TableName> = NewOf<Tables[N]>;
