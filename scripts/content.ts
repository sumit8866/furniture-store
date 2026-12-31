import type { Store } from "../src/server/db/store";
import type { EnquiryKind } from "../src/lib/enquiries";
import type { Place } from "../src/lib/content";

/* Starting texts for menus, pages, help and the blog. They are added once, also to a store that is already running. */

const CHECK = "This is sample text. Ask a professional to check it before you sell for real.";

const PAGES: { slug: string; title: string; summary: string; body: string; form?: EnquiryKind }[] = [
  {
    slug: "about", title: "About us", summary: "Who makes the furniture, and what we care about.",
    body: `Ghar & Grain is a sample furniture store, built to show how the website works. Replace this text with your own story.

## What we make
We make furniture for Indian homes: rooms that get dust, monsoon damp, bare feet and a lot of guests. That is why seats are wide, legs are high enough to mop under, and covers come off for washing.

## How we work
- Solid wood where strength matters, engineered wood where weight matters
- Every design is used in a real home before we sell it
- Our own team builds it in your room and takes the packing away

## Come and see it
You can sit on most designs in [one of our stores](/stores).`,
  },
  {
    slug: "contact", title: "Contact us", summary: "Write to us, call us or visit a store.", form: "contact",
    body: `Many answers are on the [help page](/help). To see where your order is, use [track an order](/track).

For anything else, send us a message. Our team reads every one.`,
  },
  {
    slug: "business", title: "Furniture for business", summary: "Desks, chairs, beds and tables for offices, hotels, cafes and rented homes.", form: "business",
    body: `Do you need ten chairs or two hundred beds? Tell us about the place, and we plan it with you.

- One person from our team for the whole order
- Prices for larger orders
- Delivery floor by floor, on the days you choose
- GST invoice for every order`,
  },
  {
    slug: "repair", title: "Repair service", summary: "Help with a loose joint, a torn cover or a drawer that sticks.", form: "repair",
    body: `Furniture gets used. If something is loose, torn or stuck, we can often repair it at your home.

1. Tell us what is wrong with the form below
2. We call you, ask a few questions and plan a visit
3. You hear the price before any work starts

Repairs that the [warranty](/pages/warranty) covers are free.`,
  },
  {
    slug: "delivery", title: "Delivery and installation", summary: "How we bring your furniture, and what it costs.",
    body: `Enter your pincode on a product page or in the cart. You see the date and the price for your area before you pay.

## On the day
- We call you before we come
- Our team brings the product to your room, builds it and takes the packing away
- Please check that the product fits through your door, stairs and lift

## If nobody is home
We try again on another day. If we cannot deliver after that, we may cancel the order and give your money back.

${CHECK}`,
  },
  {
    slug: "returns", title: "Cancel, return and replace", summary: "What to do when you change your mind, or when something is wrong.",
    body: `${CHECK}

## Cancel
You can cancel an order until we send it. Open the order in [your account](/account/orders) and choose "Cancel". If you paid online, we give the money back to the same account.

## Return or replace
You can ask for a return when a product is damaged, faulty, not complete or not what you ordered. Your order page shows the last day to ask.

1. Open the order and choose "Return or replace a product"
2. Tell us what is wrong
3. We call you to plan the pickup, and check the product
4. You get a new piece, or your money back

## What we cannot take back
- Products that were damaged after the delivery
- Products that were changed or built by someone else

## When the money arrives
We send refunds after we have checked the product. Your bank may need some more days to show it.`,
  },
  {
    slug: "warranty", title: "Warranty", summary: "What we repair or replace for free, and for how long.",
    body: `${CHECK}

Every product has a 12-month warranty from the day of delivery. You can add 1, 2 or 3 more years on the product page.

## What it covers
- Joints, frames and legs that break in normal use
- Drawers, hinges and lifts that stop working
- Polish that peels, or covers that open at the seam

## What it does not cover
- Normal wear, fading and small scratches
- Damage from water, fire, pests or accidents
- Use outside or in a shop, unless we agreed on it

## Ask for a repair
Use the [repair form](/pages/repair), and keep your invoice ready.`,
  },
  {
    slug: "privacy", title: "Privacy", summary: "Which data the store keeps, and why.",
    body: `${CHECK}

## What we keep
- Your email address, and your name and mobile number if you give them
- Your addresses, orders, returns and reviews
- Messages you send with our forms
- A small file (cookie) in your browser, so your cart and login work

## Why we keep it
We use it to deliver your orders, to help you, and to make invoices, which the law asks us to keep. We do not sell your data.

## Who else sees it
Only companies that need it to do their work for you, such as the courier and the payment company. We never see or keep your card number.

## Your choices
You can change your details and addresses in [your account](/account). To get a copy of your data or to have it deleted, [write to us](/pages/contact).`,
  },
  {
    slug: "terms", title: "Terms of use", summary: "The rules for buying in this store.",
    body: `${CHECK}

## Orders and prices
Prices include GST. The price that counts is the one you see when you place the order. If a price on the website is clearly wrong, we call you before we send anything.

## Colours and wood
Wood and fabric look a little different on each screen, and every piece of wood has its own pattern. Small differences are normal.

## Reviews
Only people who bought a product can review it. We read each review before we show it. We hide reviews with bad language, private data or advertising, but never because they are critical.

## Your account
Keep your login code to yourself. Our team never asks for it.`,
  },
];

const HELP: { slug: string; title: string; questions: [string, string][] }[] = [
  {
    slug: "orders", title: "Orders",
    questions: [
      ["Where is my order?", "Open [track an order](/track) and enter the order number and the email you ordered with. If you are logged in, you also see it in [your orders](/account/orders)."],
      ["Can I change my order?", "You can cancel it until we send it, and then order again. For a small change, such as a wrong flat number, [write to us](/pages/contact) quickly."],
      ["Do I need an account?", "You log in with your email when you place an order. We send you a code. There is no password to remember."],
    ],
  },
  {
    slug: "delivery", title: "Delivery and installation",
    questions: [
      ["When will it arrive?", "Enter your pincode on the product page. You see the date before you pay. We do not deliver on Sundays and public holidays."],
      ["What does delivery cost?", "It depends on your area. The cart shows the price for your pincode before you pay."],
      ["Do you build the furniture?", "Yes, for free. Our team builds it in your room and takes the packing away. Small products come ready to use."],
      ["Will it fit through my door?", "Measure your door, stairs and lift, and compare them with the size on the product page. Ask us when you are not sure."],
    ],
  },
  {
    slug: "payment", title: "Payment and offers",
    questions: [
      ["How can I pay?", "You can pay online, or in cash on delivery up to the amount the checkout shows."],
      ["How do I use a coupon?", "Type the code in your cart. The cart also lists the coupons you can use. You can use one coupon for each order."],
      ["My payment failed. Did I lose money?", "The order page shows whether we received your payment. If your bank took the money but the order is not paid, the bank gives it back, often within a few days."],
    ],
  },
  {
    slug: "returns", title: "Returns, warranty and repair",
    questions: [
      ["Something arrived damaged. What now?", "Open the order in [your orders](/account/orders) and choose \"Return or replace a product\". Your order page shows the last day to ask. Read more about [returns](/pages/returns)."],
      ["What does the warranty cover?", "Faults in the making, for 12 months. You can add up to 3 more years. See [what the warranty covers](/pages/warranty)."],
      ["Can you repair an old piece?", "Often, yes. Tell us about it with the [repair form](/pages/repair)."],
    ],
  },
  {
    slug: "care", title: "Care",
    questions: [
      ["How do I clean solid wood?", "Wipe it with a soft, slightly damp cloth, then dry it at once. Do not use spirit or strong cleaners. Read our [guide to wood in the monsoon](/blog/wood-in-the-monsoon)."],
      ["Can I wash the sofa covers?", "Look under \"Care\" on the product page. If the covers come off, wash them cold and dry them in the shade."],
    ],
  },
];

const POSTS: { slug: string; title: string; summary: string; image: string; alt: string; collection: string; day: string; body: string }[] = [
  {
    slug: "measure-before-you-buy-a-sofa", title: "Measure these five things before you buy a sofa", summary: "Ten minutes with a tape saves a very heavy mistake.", image: "/art/scene/hero", alt: "Drawing of a living room with a mustard sofa and a cream chair", collection: "best-sellers", day: "2026-12-20",
    body: `A sofa looks smaller in a photo than in your hall. Take a tape, a pencil and ten minutes.

## 1. The wall
Measure the wall where the sofa will stand. Leave at least 30 cm free on each side, so the room does not look full.

## 2. The way in
Measure the narrowest point: the main door, the lift, the turn on the stairs. Compare it with the **height and depth** of the sofa, not only with its width.

## 3. The walking space
Keep 75 cm free where people walk, and about 45 cm between the sofa and the coffee table.

## 4. Your seat
Sit on your favourite chair and measure from the floor to the back of your knee. A seat of the same height is easy to get up from.

## 5. The shape on the floor
Put newspaper on the floor in the size of the sofa and leave it there for a day. You will soon know if you walk into it.

Not sure? Visit [one of our stores](/stores) and sit down.`,
  },
  {
    slug: "wood-in-the-monsoon", title: "How to look after wood in the monsoon", summary: "Damp air makes wood swell. These small habits help.", image: "/art/scene/dining", alt: "Drawing of a dining room with a wooden table", collection: "cane-edit", day: "2026-12-12",
    body: `Wood takes in water from the air and grows a little. In the dry months it gives it back. That is why a drawer can stick in July and run smoothly in January.

## Give it air
Keep furniture 5 to 8 cm away from the wall. Open the windows on dry days, and leave wardrobe doors open for an hour.

## Keep it dry
- Wipe spills at once
- Use coasters and mats
- Put a small box of dry neem leaves or silica in closed cupboards

## Clean it gently
Use a soft, slightly damp cloth and dry the wood right after. Do not use wet mops on the legs.

## When a drawer sticks
Do not pull hard. Empty it, rub a plain candle along the runners, and wait for a dry week. If it still sticks, ask for [a repair](/pages/repair).`,
  },
  {
    slug: "small-bedroom-more-space", title: "A small bedroom that holds everything", summary: "Four ideas for rooms where the bed takes most of the floor.", image: "/art/scene/bedroom", alt: "Drawing of a bedroom with a brick red bed and a blue wall", collection: "ready-to-ship", day: "2026-12-04",
    body: `In many city homes the bed fills half of the bedroom. The trick is to let every piece do two jobs.

- **Use the space under the bed.** A bed with a lift-up base hides suitcases, quilts and the winter clothes.
- **Go up, not out.** A tall wardrobe needs the same floor as a low one and holds much more.
- **Choose drawers for small things.** They open towards you, so nothing gets lost at the back.
- **Leave one wall empty.** A free wall makes the room feel bigger than any mirror does.

Start with a list of what must stay in the room, then measure. Most people need less than they think.`,
  },
];

export async function fillContent(db: Store): Promise<boolean> {
  return db.transaction(async (tx) => {
    await tx.hold("starting content");
    // The mark stays when staff delete these texts, so they never come back by themselves.
    if (await tx.settings.has({ key: "starting-content" })) return false;
    await tx.settings.insert({ key: "starting-content", value: true });

    const there = await tx.pages.distinct("slug");
    await tx.pages.insertMany(PAGES.filter((p) => !there.includes(p.slug)).map((p) => ({ slug: p.slug, title: p.title, summary: p.summary, body: p.body, form: p.form ?? null })));
    for (const [sort, topic] of HELP.entries()) {
      const made = await tx.helpTopics.insert({ slug: topic.slug, title: topic.title, sort });
      await tx.helpQuestions.insertMany(topic.questions.map(([question, answer], n) => ({ topicId: made.id, question, answer, sort: n })));
    }

    const collections = await tx.collections.find({}, { pick: ["id", "slug"] });
    const has = (slug: string) => collections.some((c) => c.slug === slug);
    await tx.posts.insertMany(POSTS.map((p) => ({ slug: p.slug, title: p.title, summary: p.summary, body: p.body, imageUrl: p.image, imageAlt: p.alt, day: p.day, isActive: true, collectionId: collections.find((c) => c.slug === p.collection)?.id ?? null })));

    const links: [Place, string, string][] = [
      ["top", "New Arrivals", "/collection/new-arrivals"], ["top", "Under ₹10,000", "/collection/under-10000"],
      ["phone", "Bestsellers", "/collection/best-sellers"], ["phone", "Stores", "/stores"], ["phone", "Blog", "/blog"], ["phone", "Track an order", "/track"], ["phone", "Help", "/help"],
      ["shop", "Bestsellers", "/collection/best-sellers"],
      ["help", "Track an order", "/track"], ["help", "Questions and answers", "/help"], ["help", "Delivery and installation", "/pages/delivery"], ["help", "Cancel and return", "/pages/returns"], ["help", "Warranty", "/pages/warranty"], ["help", "Repair service", "/pages/repair"], ["help", "Contact us", "/pages/contact"],
      ["company", "About us", "/pages/about"], ["company", "Blog", "/blog"], ["company", "Furniture for business", "/pages/business"], ["company", "Privacy", "/pages/privacy"], ["company", "Terms of use", "/pages/terms"],
    ];
    const count = new Map<string, number>();
    await tx.menuLinks.insertMany(
      links.filter(([, , href]) => !href.startsWith("/collection/") || has(href.slice("/collection/".length))).map(([place, label, href]) => {
        const sort = count.get(place) ?? 0;
        count.set(place, sort + 1);
        return { place, label, href, sort };
      }),
    );

    // The sample home page gets the newest blog posts, just before the stores.
    const blocks = await tx.pageBlocks.find({ page: "home" }, { sort: { sort: 1, id: 1 } });
    if (blocks.length > 0 && !blocks.some((b) => b.type === "posts")) {
      const at = blocks.findIndex((b) => b.type === "stores");
      const sort = at < 0 ? blocks.length : at;
      for (const [i, b] of blocks.entries()) await tx.pageBlocks.update({ id: b.id }, { sort: i < sort ? i : i + 1 });
      await tx.pageBlocks.insert({ page: "home", type: "posts", data: { title: "From the blog" }, sort });
    }
    return true;
  });
}
