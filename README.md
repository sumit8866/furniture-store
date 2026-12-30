# Furniture store

An online furniture shop: Next.js, TypeScript and MongoDB. All 5 stages are done: shop pages, buying, the admin, website content and the final checks. See [BUILD-PLAN.md](BUILD-PLAN.md) for the plan and what was left out.

## Start it

You need Node.js 22 or newer. The MongoDB program is in the `.tools` folder and starts by itself.

```
npm install
npm run dev
```

Open http://localhost:3000. The first start creates the database in `.data` and adds the sample products.

## Try buying something

This is a test shop, so nothing is real:

- **Login:** type any email address, for example test@example.com. No email is sent. The code shows on the page.
- **Payment:** choose "Pay online", then press "Pay (test)" or "Pretend the payment fails". Never type real card details.
- **Coupons:** WELCOME10, HOME500, HOME1500, HOME4000 and FREEDEL.

## Try the admin

Open http://localhost:3000/admin and choose a sample person, for example "Owner". In test mode no password is needed, so the shop opens only on this computer and not on other devices on your Wi-Fi.

- **Orders:** confirm, pack, send, deliver or cancel. Buy something in the shop first, then you see the order here.
- **Returns and refunds:** answer a return, check the product, give the money back. Marking a refund as sent only writes it down. It does not move money.
- **Products and stock:** change prices, text, photos and pieces one by one, or many at once with an Excel (CSV) file.
- **Papers:** packing slip, invoice and credit note. They say "sample" until you add your GST number in Settings.
- **Staff:** each role sees only its own pages. Every change is written in Activity.

**Check with your accountant** before real sales: every product starts with 18% GST and a common tax code (HSN). Both can be changed for each product.

## Try the website content

These pages are in the admin, under Website and Sales:

- **Home page:** add, change, move or hide blocks. Two or more banners in a row become a slider. "Preview" also shows hidden blocks.
- **Menus:** the links in the top menu, phone menu and footer, the message line at the top, and your phone, email and social links.
- **Blog, Pages, Help and Stores:** write and change texts. Buttons add headings, bold words, lists and links. "See it" shows the result.
- **Enquiries:** messages from the contact, business and repair forms. Answer the customer by phone or email yourself.
- **Reviews:** a customer can review a product after it is delivered. The review shows in the shop only after you approve it.

**Before you sell for real:** ask a professional to check the privacy, terms, returns and warranty pages. They are sample texts. Delete the sample reviews in the admin, under Reviews.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the shop for building and changing |
| `npm run build`, then `npm start` | Starts the fast version, as customers would see it |
| `npm test` | Runs the tests |
| `npm run typecheck` | Checks the code for type mistakes |
| `npm run db:reset` | Deletes the local data and adds the samples again (the shop must be running) |
| `npm run staff:owner -- name@example.com "Full name"` | Makes the first owner of a real store and prints a login link |
| `npm run db:save` | Saves the whole database into one file in `.data/backups` (with the photos) |
| `npm run db:load -- FILE` | Puts a saved file into an empty database |
| `npm run db:upload` | Copies the store of this computer to your online database |
| `npm run db:prepare` | Prepares a new online database without products |

## Where things are

| Folder | What is inside |
| --- | --- |
| `src/app` | Pages and API routes |
| `src/components` | Parts of the pages |
| `src/app/admin` | The admin pages |
| `src/actions` | What happens when a shopper or staff member presses a button |
| `src/server` | Database tables and the shop's rules: search, cart, coupons, login, orders, stock |
| `src/server/admin` | The rules of the admin |
| `src/server/storage.ts` | Where uploaded photos are kept (in the database) |
| `src/lib` | Small shared rules: money, filters, delivery dates |
| `src/config/brand.ts` | Store name and texts. Change the name here |
| `src/config/shop.ts` | Fixed rules: time to pay, login limits, tries for each visitor. Other rules are in the admin, under Settings |
| `src/proxy.ts` | Safety rules sent with every page: which scripts, pictures and forms the browser allows |
| `src/art` | Draws the sample product pictures |
| `scripts/catalogue.ts` | Sample products |
| `scripts/content.ts` | Starting texts for pages, blog, help, stores and menus. They are added only once |

## Choose the database: this computer or online

One line in `.env.local` decides it. Restart the store after a change.

| `MONGODB_URI=` | Database | Login |
| --- | --- | --- |
| empty | On this computer, in `.data/mongo` | Test mode, or real login with `STORE_REAL_LOGIN=1` |
| a link | Online, for example MongoDB Atlas | Always real login |

**A new computer:** copy the project and run `npm install`. If the `.tools` folder is missing, get MongoDB Community Server as a **zip** from https://www.mongodb.com/try/download/community (Windows 10: version 7.0) and put `mongod.exe` in `.tools/mongodb/`. If MongoDB is installed in the usual place, the store finds it by itself.

**Online with MongoDB Atlas (free, 0.5 GB):**

1. Make an account at https://www.mongodb.com/cloud/atlas/register and create a **Free** cluster. Choose Mumbai if it is in the list.
2. Make a database user. Use letters and numbers in the password. Keep the suggested role.
3. Under **Network Access**, add the IP address of this computer, and later the one of your server.
4. Press **Connect**, then **Drivers**, and copy the link. Put your password in it, and write `store` after the host: `mongodb+srv://USER:PASSWORD@HOST/store?...`
5. Paste it in `.env.local` as `MONGODB_URI='...'`, with the quotes. Never show this link to anybody: it holds the password.
6. Run `npm run db:upload`. It copies your products, customers and orders. For an empty shop, run `npm run db:prepare` instead.
7. If you have no admin login yet: `npm run staff:owner -- you@example.com "Your Name"`

Uploaded photos are in the database too. The free 0.5 GB holds roughly 1,000 to 2,000 photos.
The free Atlas database has no normal backups, so run `npm run db:save` often. It allows about 100 small steps a second, and one page needs 4 to 30. That is enough to start, not for a busy shop. After 30 days without use it is paused.

**Test mode turns off by itself** with an online database, so login codes, pretend payments and the sample staff never show in a real shop. Login then sends the code by email: fill in the `SMTP_` settings, see [DEPLOY.md](DEPLOY.md). Online payment needs Razorpay, which is connected later.

**Real login on this computer:** put `STORE_REAL_LOGIN=1` and the `SMTP_` settings in `.env.local`, start the store again, and make your admin login with `npm run staff:owner` while the store runs. The "Pay online" test and the sample staff are then off. Put `0` back for test mode. The data stays the same.

## Put it on a server

Two ways: **Vercel** ([VERCEL.md](VERCEL.md)) or your own server ([DEPLOY.md](DEPLOY.md), with the files in `deploy`).

## Before you open the store

1. Put in your own name, logo, products, prices and photos. Delete the sample reviews.
2. Get a server or hosting, a web address (domain) with https, and a MongoDB database. Set `MONGODB_URI` and `SITE_URL`. `SITE_URL` must start with `https://`.
3. Fill in the email settings for login codes, and connect Razorpay for online payment. The payment window of Razorpay is blocked until you add its address to the rules in `src/proxy.ts`.
4. Add your GST number in Settings. Ask your accountant to check the tax rates and one sample invoice.
5. Ask a professional to check the privacy, terms, returns and warranty pages.
6. Back up the database (the photos are inside it) every day, and try once to bring them back.
7. The server in front of the shop must write the visitor's address as the last one in `x-forwarded-for`. The limits in `src/config/shop.ts` use it. They are counted for each server.
8. Place one real order with a small amount, and give the money back.
