# Put the store on your own server

For Vercel, see [VERCEL.md](VERCEL.md).

The store and the database (with the photos) run on one Ubuntu 24.04 server. A backup goes to another company every night.
All programs used here are free. These files were tested on a Windows computer with stand-ins, **not yet on a real server**. Do the private test (steps 1 to 6) before you open the shop.

## Free choices

| Part | Free choice | Know this |
| --- | --- | --- |
| Server | Oracle Cloud "Always Free", Ampere (ARM) | Limits can change, there may be no free place, and Oracle can stop a server that is little used |
| Database | MongoDB on the same server | Or a free MongoDB Atlas cluster (0.5 GB), see step 2 |
| Web address | A DuckDNS name, for example `myshop.duckdns.org` | Good for the test. For a real shop your own domain looks safer to customers. It costs money every year |
| https | Let's Encrypt (Caddy gets it by itself) | Nothing to do |
| Login email | Gmail, about 500 emails a day, or Brevo, 300 a day | Enough for a small shop. Each login uses one email |
| Backup | Backblaze B2 or Cloudflare R2, first 10 GB | Set a spending limit or alert if they offer one |

Check the limits on the company's own page before you sign up.

## 1. Make the server

1. Make an SSH key on your computer (once): `ssh-keygen -t ed25519`. Press Enter for each question.
2. Create the server with **Ubuntu 24.04**, 2 CPU and at least 4 GB memory. Paste the text of `C:\Users\<you>\.ssh\id_ed25519.pub` as the SSH key.
3. Oracle only: in the network's security list, allow TCP ports **80** and **443** from `0.0.0.0/0`.
4. Point your web address to the IP address of the server.

The login is `ubuntu@IP` at Oracle and `root@IP` at most others.

## 2. Prepare it (once)

```
npm run server:setup -- ubuntu@IP myshop.duckdns.org
```

This puts MongoDB on the server too. To use MongoDB Atlas instead, add the word `atlas` at the end. Then:

1. In Atlas, under Network Access, add the IP address of the server.
2. On the server: `sudo nano /etc/store/store.env`, and paste the link between the quotes of `MONGODB_URI=''`.

The setup shows a name and password for visitors. Write them down. Nobody else can see the shop until you open it.

## 3. Send the store

```
npm run server:send -- ubuntu@IP
```

Use the same command after every change. If the new version does not open, the old one comes back.
Your local data is not sent. A new, empty database gets the sample products.

**To bring the products of your own computer** (database on the server):

1. On your computer: `npm run db:save -- mystore.jsonl.gz`
2. `scp mystore.jsonl.gz ubuntu@IP:`
3. On the server: `sudo store-restore ~/mystore.jsonl.gz`
4. Delete `mystore.jsonl.gz` in both places. It holds customer data.

With Atlas, run `npm run db:upload` on your computer instead. It copies everything, also the photos.

## 4. Make your admin login

On the server (`ssh ubuntu@IP`), with your own email and name:

```
sudo bash -c 'cd /srv/store/current && set -a && . /etc/store/store.env && HOME=/srv/store && runuser -u store -- npm run staff:owner -- you@example.com "Your Name"'
```

Open the link it shows and choose a password.

## 5. Turn on login emails

With Gmail (make a separate Gmail account for the shop):

1. Turn on 2-step verification in that Google account, then make an **app password** at https://myaccount.google.com/apppasswords
2. On the server: `sudo nano /etc/store/store.env`. Fill in:
   - `SMTP_HOST=smtp.gmail.com`
   - `SMTP_USER=` and `MAIL_FROM=` the full Gmail address
   - `SMTP_PASSWORD=` the app password **without spaces**
3. `sudo systemctl restart store`, then log in to the shop with your own email.

If the email does not come: look in spam, then run `sudo journalctl -u store -n 50`. It shows the reason.

## 6. Turn on the backup

1. Make a private storage bucket at another company, and a key that can use only this bucket.
2. On the server: `sudo nano /etc/store/backup.env`. Fill in the address and the two keys.
   - Backblaze: `s3:https://s3.REGION.backblazeb2.com/BUCKET`
   - Cloudflare: `s3:https://ACCOUNT.r2.cloudflarestorage.com/BUCKET`
3. Copy `RESTIC_PASSWORD` from that file to a safe place that is not the server. **Without it nobody can open the backup.**
4. Make one backup and try it: `sudo store-backup`, then `sudo store-restore --test`.

It then runs every night at 2:30 (India time). It keeps 14 daily, 8 weekly and 12 monthly backups. Try `--test` again every month.

## Commands on the server

| Command | What it does |
| --- | --- |
| `sudo systemctl status store` | Shows if the shop runs |
| `sudo journalctl -u store -n 100` | Shows the last messages of the shop |
| `sudo systemctl status store-backup` | Shows if the last backup was good |
| `sudo store-restore --list` | Shows all backups |
| `sudo store-restore latest` | Brings the newest backup back. It asks first |
| `sudo store-open` | Takes the visitor password away and opens the shop |

## Before `store-open`

Razorpay is not written yet, so customers can only pay cash on delivery. Without step 5 they cannot log in. Also do the list "Before you open the store" in [README.md](README.md).
