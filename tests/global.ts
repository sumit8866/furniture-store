import { mkdtemp, rm } from "node:fs/promises";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MongoClient } from "mongodb";
import type { TestProject } from "vitest/node";
import { fillContent } from "../scripts/content";
import { startLocalDatabase } from "../scripts/local-db";
import { seed } from "../scripts/seed";
import { openStore, prepareStore } from "../src/server/db/store";
import { LOCAL_SET } from "../src/server/db/url";

declare module "vitest" {
  export interface ProvidedContext {
    databaseLink: string;
  }
}

const freePort = () => new Promise<number>((done) => {
  const server = createServer().listen(0, "127.0.0.1", () => {
    const { port } = server.address() as AddressInfo;
    server.close(() => done(port));
  });
});

/** Starts a separate MongoDB for the tests and fills one sample store. Each test file then works on its own copy. */
export default async function setup(project: TestProject) {
  const folder = await mkdtemp(join(tmpdir(), "store-test-"));
  const port = await freePort();
  const stop = await startLocalDatabase({ folder, port });
  const link = `mongodb://127.0.0.1:${port}/?replicaSet=${LOCAL_SET}`;
  const client = new MongoClient(link);
  const db = openStore(client, "sample");
  await prepareStore(db);
  await seed(db);
  await fillContent(db);
  await client.close();
  project.provide("databaseLink", link);
  return async () => {
    await stop();
    await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
}
