import { randomUUID } from "node:crypto";
import { MongoClient } from "mongodb";
import { afterAll, beforeAll, inject } from "vitest";
import { openStore, prepareStore, type Store } from "@/server/db/store";
import { parseListing } from "@/lib/listing";
import { filterKeys, getListingPage } from "@/server/services/catalogue";
import { listProducts } from "@/server/services/listing";

export type TestDb = Store;

/** Gives a test file its own copy of the sample store. */
export function useTestStore() {
  const store = {} as { db: TestDb };
  let client: MongoClient;
  beforeAll(async () => {
    client = new MongoClient(inject("databaseLink"));
    store.db = openStore(client, `test-${randomUUID()}`);
    await prepareStore(store.db);
    const sample = client.db("sample");
    await Promise.all((await sample.listCollections({}, { nameOnly: true }).toArray()).map(async ({ name }) => {
      const rows = await sample.collection(name).find().toArray();
      if (rows.length) await store.db.mongo.collection(name).insertMany(rows);
    }));
    (globalThis as { storeDb?: unknown }).storeDb = store.db;
  });
  afterAll(async () => {
    await store.db.mongo.dropDatabase();
    await client.close();
  });
  return store;
}

export async function list(slug: string, params: Record<string, string | string[]> = {}) {
  const page = (await getListingPage(slug))!;
  const query = parseListing(params, filterKeys(page.attributeKeys));
  return { page, query, ...(await listProducts(page.scope, query)) };
}
