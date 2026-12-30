# Put the store on Vercel

The website runs at Vercel. The database, with the photos, is in MongoDB Atlas. Tested on this computer with Vercel's settings, **not yet at Vercel itself**.

**Cost:** Vercel's free plan is only for personal or non-commercial use. Use it for a demo or a test. A shop that really sells most likely needs the paid plan.

## 1. MongoDB Atlas

1. **Database Access:** change the password of the database user if you ever showed it to anybody. Use only letters and numbers.
2. Put the new link in `.env.local` on your computer, and start the store once. This also prepares the database.
3. **Network Access:** add `0.0.0.0/0`. Vercel has no fixed address. The password now is the only lock, so make it long.

## 2. Make the project

In the folder of the store:

```
npx vercel login
```

```
npx vercel link
```

Press Enter for each question.

## 3. Add the settings

On vercel.com open the project, then **Settings**, **Environment Variables**. Add:

| Name | Value |
| --- | --- |
| `MONGODB_URI` | The link from `.env.local`, without the quotes |
| `SITE_URL` | Your address, such as `https://yourshop.vercel.app` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | The same as in `.env.local` |

After you change a setting, deploy again.

## 4. Deploy

```
npx vercel --prod
```

Use the same command after every change. Your private files (`.env.local`, `.data`) are not sent.

## 5. Check it

1. Open the shop, and log in with your own email.
2. Open `/admin`, log in, and add a photo to one product.
3. Place one cash on delivery order and cancel it.

## Know this

- The shop on your computer and the one at Vercel use the **same** database. A change in one shows in both.
- Old unpaid orders are cleaned when somebody opens a page, not by a clock.
- The limits on many quick tries count for each copy of the program, so they are weaker than on one server. Wrong codes and passwords are still counted in the database.
- The server is in Mumbai (`bom1` in `vercel.json`), near the database.
- Free Atlas makes no backups. Run `npm run db:save` often.
