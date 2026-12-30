import "server-only";
import { MongoClient } from "mongodb";
import { openStore, type Store } from "./store";
import { databaseName, databaseUri } from "./url";

export type Db = Store;
/** The database inside a transaction. Code that gets one must use it for every query, never getDb(). */
export type Tx = Store;

const cache = globalThis as unknown as { storeDb?: Db };

/** One shared connection, kept across reloads while developing. It opens with the first question. */
export function getDb(): Db {
  if (!cache.storeDb) {
    const uri = databaseUri();
    // Vercel runs many small copies of the store. Each one takes few connections, because a free database allows 500 in all.
    const vercel = Boolean(process.env.VERCEL);
    const client = new MongoClient(uri, { maxPoolSize: Number(process.env.DB_POOL_MAX || (vercel ? 5 : 20)), ...(vercel && { maxIdleTimeMS: 30_000 }), serverSelectionTimeoutMS: 10_000, appName: "store" });
    const made = (cache.storeDb = openStore(client, databaseName(uri)));
    // A client that could not connect stays closed. Forgetting it lets the next visitor try again.
    client.connect().catch((error: unknown) => {
      console.error("The database did not open:", error instanceof Error ? error.name : error);
      if (cache.storeDb === made) cache.storeDb = undefined;
    });
  }
  return cache.storeDb;
}
