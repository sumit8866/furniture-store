# Furniture store build plan

Based on a study of urbanladder.com on 25 December 2026. The aim is a store with similar features, under your own brand.

**How sure each part is**

- **Seen**: I opened or tested it on the live site.
- **Guide**: taken from the public Fynd Commerce guide, the platform Urban Ladder runs on. Urban Ladder's own admin is private, so its settings may differ.
- **Our design**: my recommendation for your store.

---

## 1. Size of the site (Seen)

| Item | Count |
|---|---|
| Product pages | about 55,700 |
| Collection (category) pages | 1,029 |
| Brands | 159 |
| Landing pages ("sections") | 42 |
| Help topics | 12 |
| Offer and information pages | 10 |
| Blog posts | 10 |

Most pages share a few designs. You need about 25 page designs, not 57,000 pages.

---

## 2. Customer website

### Header, menu and footer (Seen)
- Top bar: nearest store, running offer, gift cards, franchise link, help.
- Main bar: logo, search, store finder, account, wishlist, cart with item count.
- Large dropdown menu with 11 main groups, sub-links and pictures.
- Footer: app links, company links, policies, popular categories, payment logos.
- Floating button for chat and video shopping.

### Home page (Seen)
Banner, EMI strip, category tiles, bank and coupon offers, several product sliders, collection stories, partner brands. The team should be able to reorder these blocks in the admin.

### Category page (Seen and tested)
- Loads 12 products, then loads more as you scroll.
- Sort: popularity, price high to low, price low to high, biggest discount. Price low to high worked.
- Shoe racks have 13 filters: material, brand, storage type, doors, drawers, door type, discount, model, primary colour, price, colour, availability, country. The brand filter worked.
- Filters differ by category. For example, a sofa search shows seating capacity.
- Three filter types: choose many, choose one, and range (price, discount).
- Out-of-stock items are hidden at first: 500 products in total, 460 shown.
- Card: photo, badge, wishlist heart, brand, name, price, MRP, % off, colour options.
- Filters and sorting are kept in the page link, so a filtered page can be shared.

### Search (Seen)
Suggestions while typing, such as "sofa 3 seater" and "sofa bed", then a results page with the same filters.

### Product page (Seen and tested)
- Photo gallery with zoom, share, wishlist.
- Finish and capacity options. Each option opens its own product page.
- Deal price, MRP, % off, tax note, bank offers, coupon codes.
- Quantity, pincode check with a delivery date.
- Highlights, description, specifications, care, warranty, returns, quality promise.
- Extended warranty for 1, 2 or 3 years.
- Nearby stores, ratings and reviews, similar products, recently viewed.
- Sticky bar with price and Add to Cart.

### Cart (Seen and tested)
- Change quantity, remove, move to wishlist, share cart.
- Delivery date for the pincode.
- Coupon list opens only after login.
- Price summary: MRP, discount, subtotal, delivery charge, amount payable, savings.
- Delivery was ₹999 on both test carts (₹12,499 and ₹22,999). The site says a coupon can remove it after login.
- Login is required before checkout.

### Login (Seen, not submitted)
Mobile number with a 4-digit OTP, or a password. Mobile is required, email is optional.

### Checkout and account (Our design: could not be seen without login)
- Address, delivery date, payment, confirmation.
- Orders, order details, cancel, return, invoice, addresses, profile, wishlist.

### Other pages (Seen)
Store finder by city or pincode, track order by order ID, blog, help, contact, about, 7 policy pages, sale page, collection stories, business furniture, repair services, partner programme, fabric protection.

**Not used on the live site:** compare, all categories and all brands pages show "not configured".

---

## 3. Business rules found

| Rule | Detail |
|---|---|
| Cancellation | Allowed until the item ships. Made-to-order items cannot be cancelled. |
| Returns | Within 7 days of delivery, for damaged, faulty, incomplete or wrong items. |
| Trial | Products sold with a 30 or 100 day trial can be cancelled or replaced in that time. |
| Refund | 5 to 7 working days to the original payment account. Gift card refunds take 24 hours. |
| Delivery attempts | Up to 3, then the order may be cancelled. |
| No-cost EMI | Orders from ₹10,000, on selected bank credit cards. |
| Coupons | Value rises with the order: ₹1,000 off above ₹15,000, up to ₹10,000 off above ₹1,50,000. |
| Extended warranty | Price depends on product price. At ₹12,499: ₹495, ₹900, ₹1,350. At ₹22,999: ₹825, ₹1,500, ₹2,250. |
| Reviews | Ratings belong to the model, so all colours share them. The shoe rack had 1,678 ratings but only 4 written reviews. |

These are Urban Ladder's rules. You must choose your own and write your own policy text.

---

## 4. Backend (Our design)

**Technology:** Next.js and TypeScript for the website and admin, Node.js for the backend, MongoDB for data (changed from PostgreSQL in December 2026), Razorpay for payments, Cloudinary or Amazon S3 for images.

### Backend parts

| Part | Job |
|---|---|
| Catalogue | Products, options, categories, collections, brands, filters |
| Search | Suggestions, results, filter counts |
| Pricing | Price, MRP, coupons, bank offers, warranty, tax |
| Cart | Guest cart, joins the customer's cart after login |
| Delivery | Pincode check, charge, delivery date |
| Orders | Create, track, cancel, return |
| Payments | Razorpay order, verification, refunds |
| Stock | Stock per warehouse or store, reserve and release |
| Customers | OTP login, addresses, wishlist |
| Content | Home blocks, menus, blog, policies, help |
| Messages | SMS, email, WhatsApp |
| Staff | Login, roles, activity log |

### Database tables
- **Catalogue:** brands, categories, collections, collection_products, product_models, products, product_images, attributes, product_attributes
- **Stock and delivery:** locations, inventory, stock_movements, pincodes, delivery_zones
- **Customers:** customers, otp_requests, addresses, wishlists
- **Buying:** carts, cart_items, coupons, coupon_uses, bank_offers, warranty_plans
- **Orders:** orders, order_items, shipments, shipment_events, payments, refunds, returns, invoices
- **Content:** pages, page_blocks, menus, banners, blog_posts, faqs, stores, leads, reviews
- **Staff:** staff_users, roles, permissions, audit_logs

A **product model** (Bennis) groups **products** (Bennis white, Bennis walnut). Reviews join to the model. Price and stock join to the product.

### How the delivery date is calculated (Guide)
Waiting time until the store opens + packing time + courier time + holidays + a safety buffer.

### Payment steps
1. The backend calculates the total again from the database.
2. It reserves the stock and creates a Razorpay order.
3. The customer pays in Razorpay's window. Card details never touch your server.
4. The backend checks Razorpay's signature.
5. Razorpay also notifies the backend directly, in case the customer closes the page.
6. The order is confirmed once, even if the notice arrives twice.
7. If payment fails or times out, the stock is released.

---

## 5. Admin panel

### Order steps (Guide)

`New → Confirmed → To be packed → Ready to dispatch → Dispatched → Delivered`

- **Cancelled:** before dispatch. The refund starts and stock returns.
- **Delivery failed:** goes to a problem list to try again or bring back.
- **Return:** requested, checked, picked up, received, quality check, accepted, refund or replacement.

### Admin screens

| Screen | What staff do | Source |
|---|---|---|
| Dashboard | Sales, orders, returns, low stock, by date, category and brand | Guide |
| Orders | Search, filter, confirm, pack, dispatch, cancel, bulk actions | Guide |
| Create order | Take phone orders for a customer | Guide |
| Returns and refunds | Approve, quality check, refund | Guide |
| Invoices | Tax invoice, shipping label, credit note | Guide |
| Products | Add, edit, photos, options, Excel or CSV upload | Guide |
| Stock | Quantity per location, history of changes | Guide |
| Categories and collections | Group products, choose filters and order | Guide |
| Coupons and offers | %, flat amount, buy X get Y, minimum cart, dates, use limits, bank offers | Guide |
| Delivery | Pincodes, zones, charges, delivery times, couriers | Guide |
| Payments | Turn methods on or off, cash on delivery limits | Guide |
| Customers | Profile, orders, groups, block | Guide |
| Reviews | Approve or hide | Guide, our design |
| Website content | Banners, home blocks, menus, blog, pages, help | Guide |
| Enquiries | Business, repair and contact forms | Our design |
| Stores | Address, timings, map, photos | Our design |
| Messages | SMS and email text for each event | Guide |
| Staff and roles | Who can see and change what | Guide |
| Activity log | Who changed what, and when | Guide |

### Suggested staff roles

| Role | Access |
|---|---|
| Owner | Everything |
| Catalogue | Products, stock, categories |
| Operations | Orders, packing, dispatch, returns |
| Customer care | View and cancel orders, start returns |
| Marketing | Offers, banners, blog |
| Accounts | Payments, refunds, invoices, reports |

---

## 6. Google, tracking and speed

- **Seen:** separate title and link for each page, product data for Google, breadcrumbs, sitemaps, Google Tag Manager, Google Analytics, Facebook tracking, error tracking.
- **Seen:** the shoe rack page made about 197 requests and its page file was about 1.1 MB. Ours can be lighter.
- **Our design:** ask visitors for consent before tracking.

---

## 7. Build order

Times are Claude's working time, including testing. Your review time is extra.

**Done:** all 5 stages. Stage 5 checked safety, speed, phones and one full order. What to do before opening is in README.md. Stage 4 leaves out photos in reviews and repair requests, a map inside the store pages (a button opens the map), and email or SMS messages. The policy pages are sample texts and need a check by a professional. Stage 3 leaves out phone orders made by staff, "buy X get Y" coupons, and SMS or email messages. In stage 2, login codes show on the page and payment uses a pretend bank, because the real SMS and Razorpay accounts are not ready.

| Stage | Includes | Time |
|---|---|---|
| 1. Base | Database, sample products, home, category, search, product page | 45 to 75 min |
| 2. Buying | OTP login (test mode), cart, coupons, warranty, delivery check, checkout, test payment | 45 to 75 min |
| 3. Admin | Orders, products, stock, returns, refunds, coupons, delivery, staff roles, log | 60 to 90 min |
| 4. Content | Home editor, menus, blog, help, stores, enquiries, reviews | 30 to 45 min |
| 5. Final checks | Mobile, speed, security, full order test | 20 to 30 min |

**Total: about 3 to 5 hours.**

### Not included
Mobile apps, video shopping, gift card sales, the Interiors website, selling on Amazon or Flipkart, and shop billing machines.

---

## 8. What you need to provide

| Item | Notes |
|---|---|
| Brand name, logo, colours | A temporary name works for the build |
| Products, photos, prices, sizes | Excel or CSV. Use your own photos and text. |
| Razorpay account | KYC needs PAN, bank and business details. Test mode works before approval. |
| SMS (DLT) registration | Required in India before sending OTP SMS |
| Courier account | Ask whether they carry large furniture |
| Domain and hosting | Needed to go live |
| GST number | For tax invoices |
| Policies | Have a professional check returns, privacy and terms |

---

## 9. What I could not check

- Checkout, payment screens and account pages. They need a real login.
- The real Urban Ladder admin.
- Whether each coupon works. The list needs a login.
- Contact, business and repair forms. I did not send any.
- Every product and collection page. I checked samples of each design.

## Sources

- Urban Ladder: https://www.urbanladder.com/
- Orders: https://documentation.fynd.com/commerce/docs/oms/oms-overview
- Returns: https://documentation.fynd.com/commerce/docs/oms/return-processing
- Staff roles: https://documentation.fynd.com/commerce/docs/manage-company/team
- Coupons: https://documentation.fynd.com/commerce/docs/marketing/coupons/how-to-create-coupon
- Delivery dates: https://documentation.fynd.com/commerce/docs/logistics/promise-configurations
- Payments and refunds: https://documentation.fynd.com/commerce/docs/manage-website/payments/overview
- Razorpay account: https://razorpay.com/docs/payments/account-activation-support.md
- SMS registration: https://developer.exotel.com/docs/sms-support/dlt-registration
