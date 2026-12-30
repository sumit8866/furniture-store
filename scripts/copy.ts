import { once } from "node:events";
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline";
import { finished } from "node:stream/promises";
import { createGunzip, createGzip } from "node:zlib";
import { BSON, MongoClient, type Document } from "mongodb";
import { tables, type TableName } from "../src/server/db/schema";
import { openStore, prepareStore, type Store } from "../src/server/db/store";
import { LOCAL_DATABASE_URI } from "../src/server/db/url";
import { openDatabase, usesLocalDatabase } from "./env";
import { startLocalDatabase } from "./local-db";

/* Saves, loads and uploads the whole database, with the photos.
     npm run db:save                  saves the store into one file in .data/backups (or write a file name)
     npm run db:load -- FILE          puts such a file into a database that has no products, customers or orders yet
     npm run db:upload                copies the store of this computer to the online database in MONGODB_URI
   For the server's backup: "load FILE --into NAME" uses another database, "drop NAME" removes it again. */

const names = Object.keys(tables) as TableName[];
const EXTRA = ["counters"];
const KEEP = ["products", "customers", "orders", "staff", "enquiries"] as const satisfies TableName[];
const { EJSON } = BSON;

class Stop extends Error {}

async function save(db: Store, client: MongoClient, file: string) {
  mkdirSync(dirname(file), { recursive: true });
  const part = `${file}.part`;
  const zip = createGzip();
  const out = zip.pipe(createWriteStream(part, { mode: 0o600 }));
  const done = finished(out);
  const write = async (row: Document) => void (zip.write(`${EJSON.stringify(row)}\n`) || (await once(zip, "drain")));
  // Everything is read as it was at one moment, also when customers buy during the backup.
  const session = client.startSession({ snapshot: true });
  let rows = 0;
  try {
    await write({ store: 1, savedAt: new Date() });
    for (const name of [...names, ...EXTRA]) for await (const row of db.mongo.collection(name).find({}, { session })) (await write({ c: name, row }), rows++);
    await write({ end: rows });
    zip.end();
    await done;
  } finally {
    await session.endSession();
  }
  // Only a complete file gets the real name.
  renameSync(part, file);
  return rows;
}

/** Removes what an empty or half-loaded database holds. Never called when the store has real rows. */
const clear = async (db: Store) => {
  const there = new Set((await db.mongo.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
  for (const name of [...names, ...EXTRA, "locks"]) if (there.has(name)) await db.mongo.collection(name).drop();
};

async function load(db: Store, file: string) {
  if (!existsSync(file)) throw new Stop(`The file ${file} was not found.`);
  for (const name of KEEP) if (await db.mongo.collection(name).findOne({})) throw new Stop(`This database already has ${name}. Nothing was changed. Use a new, empty database.`);
  await clear(db);
  await prepareStore(db);
  const counts = new Map<string, number>();
  let waiting: Document[] = [];
  let into = "";
  let size = 0;
  let end: number | undefined;
  let first = true;
  const flush = async () => {
    if (waiting.length) await db.mongo.collection(into).insertMany(waiting);
    waiting = [];
    size = 0;
  };
  try {
    for await (const line of createInterface({ input: createReadStream(file).pipe(createGunzip()), crlfDelay: Infinity })) {
      const entry = EJSON.parse(line) as Document;
      if (first) {
        if (entry.store !== 1) throw new Stop("This file is not a saved store.");
        first = false;
      } else if ("end" in entry) end = entry.end;
      else {
        if (![...names, ...EXTRA].includes(entry.c)) throw new Stop(`This file has an unknown part: ${entry.c}`);
        if (entry.c !== into || waiting.length >= 500 || size > 8_000_000) await flush();
        into = entry.c;
        waiting.push(entry.row);
        // Photos are big, so fewer of them go together.
        size += line.length;
        counts.set(into, (counts.get(into) ?? 0) + 1);
      }
    }
    await flush();
    if (end !== [...counts.values()].reduce((a, b) => a + b, 0)) throw new Stop("This file is not complete.");
    for (const name of names) if ((await db.mongo.collection(name).countDocuments()) !== (counts.get(name) ?? 0)) throw new Stop(`Not all ${name} were saved.`);
  } catch (error) {
    await clear(db);
    throw error;
  }
  return counts;
}

/** The store of this computer. It may be running, or it is started only for this copy. */
async function openLocal() {
  let stop: (() => Promise<void>) | undefined;
  const connect = () => new MongoClient(LOCAL_DATABASE_URI, { serverSelectionTimeoutMS: 1500 }).connect();
  const client = await connect().catch(async () => {
    stop = await startLocalDatabase();
    return connect();
  });
  return { client, db: openStore(client, "store"), close: async () => (await client.close(), await stop?.()) };
}

const say = (counts: Map<string, number>) => ["products", "customers", "orders"].map((n) => `${counts.get(n) ?? 0} ${n}`).join(", ");
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-");

const [job, ...rest] = process.argv.slice(2);
const at = rest.indexOf("--into");
const other = at >= 0 ? rest.splice(at, 2)[1] : undefined;
if (at >= 0 && !/^[a-z0-9_-]{1,38}$/i.test(other ?? "")) throw new Error("Write a database name after --into.");
/** The database this command works with: the online one, or the one on this computer. */
const open = async () => {
  if (usesLocalDatabase) return openLocal();
  const { db, client, close } = await openDatabase();
  return { db: other ? openStore(client, other) : db, client, close };
};

const jobs: Record<string, () => Promise<void>> = {
  async save() {
    const file = resolve(rest[0] ?? `.data/backups/store-${stamp()}.jsonl.gz`);
    const { db, client, close } = await open();
    try {
      if (!(await db.mongo.collection("settings").findOne({}))) throw new Stop("This database has no store in it.");
      console.log(`Saved ${await save(db, client, file)} rows in ${file}`);
    } finally {
      await close();
    }
  },
  async load() {
    if (!rest[0]) throw new Stop("Write the name of the file.");
    const { db, close } = await open();
    try {
      console.log(`Loaded: ${say(await load(db, resolve(rest[0])))}.`);
    } finally {
      await close();
    }
  },
  async upload() {
    if (usesLocalDatabase) throw new Stop("MONGODB_URI is empty. First write the link of your online database in .env.local.");
    const file = resolve(`.data/backups/upload-${stamp()}.jsonl.gz`);
    // The online database is opened first: a wrong link then stops here, before a file with customer data is made.
    const online = await openDatabase();
    try {
      const local = await openLocal();
      try {
        await save(local.db, local.client, file);
      } finally {
        await local.close();
      }
      console.log("Copying to the online database. This can take a few minutes...");
      console.log(`Done. The online database now has ${say(await load(online.db, file))}. The store on this computer was not changed.`);
    } finally {
      await online.close();
      rmSync(file, { force: true });
    }
  },
  async drop() {
    if (!/^store_(test|old|new)_/.test(rest[0] ?? "")) throw new Stop("Only databases that start with store_test_, store_new_ or store_old_ can be removed here.");
    const { client, close } = await openDatabase();
    try {
      await clear(openStore(client, rest[0]!));
    } finally {
      await close();
    }
  },
};

try {
  if (!jobs[job ?? ""]) throw new Stop("Write save, load or upload.");
  await jobs[job!]!();
  process.exit(0);
} catch (error) {
  console.error(`Stopped: ${error instanceof Stop || error instanceof Error ? error.message : error}`);
  process.exit(1);
}
