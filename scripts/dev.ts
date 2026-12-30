import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { prepareStore } from "../src/server/db/store";
import { fillContent } from "./content";
import { databaseUri, openDatabase, plainly, usesLocalDatabase } from "./env";
import { startLocalDatabase } from "./local-db";
import { seedIfEmpty } from "./seed";

/* Starts the database, prepares it, then starts the website. */

const production = process.argv.includes("--production");
let stopDatabase: (() => Promise<void>) | undefined;

const live = process.env.STORE_LIVE === "1";
if (live && usesLocalDatabase) {
  // Without this, a missing setting would open the test shop, with its admin without passwords, to everybody.
  console.error("Stopped: this is the live server, but MONGODB_URI is missing.");
  process.exit(1);
}
// STORE_REAL_LOGIN=1 in .env.local gives this computer real logins too: codes by email and a password for the admin.
const testMode = usesLocalDatabase && process.env.STORE_REAL_LOGIN !== "1";
const port = process.env.PORT ?? "3000";
// The test shop has an admin without passwords, so only this computer can open it, not others on the same Wi-Fi.
// On the live server only the web server (Caddy) on the same machine talks to the shop.
const onlyHere = usesLocalDatabase || live;

const isFree = await new Promise<boolean>((done) => {
  const probe = createServer().once("error", () => done(false)).once("listening", () => probe.close(() => done(true)));
  if (onlyHere) probe.listen(Number(port), "127.0.0.1");
  else probe.listen(Number(port));
});
if (!isFree) {
  console.error(`Stopped: the store already runs in another window, or another program uses port ${port}. Close that one first.`);
  process.exit(1);
}

if (usesLocalDatabase) {
  console.log("Starting MongoDB on this computer...");
  try {
    stopDatabase = await startLocalDatabase();
  } catch (error) {
    console.error(`Stopped: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  }
} else console.log("Opening the database of MONGODB_URI...");
const { db, close: closeDatabase } = await openDatabase();
await plainly(prepareStore(db));
if (usesLocalDatabase && (await seedIfEmpty(db))) console.log("Added the sample products.");
if (await fillContent(db)) console.log("Added starting texts for menus, help, pages and the blog.");
await closeDatabase();

if (usesLocalDatabase) console.log(testMode ? "Test mode: login codes show on the page." : "Real login: codes go by email and the admin needs a password.");
if (!testMode && !(process.env.SMTP_HOST && process.env.MAIL_FROM)) console.warn("Customers cannot log in yet: SMTP_HOST and MAIL_FROM are empty.");

const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const site = spawn(process.execPath, [next, production ? "start" : "dev", "--port", port, ...(onlyHere ? ["--hostname", "127.0.0.1"] : [])], {
  stdio: "inherit",
  env: { ...process.env, SITE_URL: process.env.SITE_URL ?? `http://localhost:${port}`, MONGODB_URI: databaseUri, STORE_TEST_MODE: testMode ? "1" : "0" },
});

let closing = false;
async function close(code: number) {
  if (closing) return;
  closing = true;
  site.kill();
  await stopDatabase?.();
  process.exit(code);
}
site.on("exit", (code) => void close(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, () => void close(0));
