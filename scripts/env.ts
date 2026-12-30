import { existsSync } from "node:fs";
import { MongoClient, type MongoClientOptions } from "mongodb";
import { openStore, type Store } from "../src/server/db/store";
import { databaseName, databaseUri as readUri } from "../src/server/db/url";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

export const databaseUri = readUri();
/** True when MONGODB_URI is empty: "npm run dev" then starts its own MongoDB on this computer. */
export const usesLocalDatabase = !process.env.MONGODB_URI;

/** Says in plain words why the database did not open. Never shows the link, because it holds a password. */
function explain(error: unknown) {
  const text = error instanceof Error ? `${error.name} ${error.message} ${String(error.cause ?? "")}` : String(error);
  if (/not authorized|not allowed to do action/i.test(text)) return "The database user may not do this. In MongoDB Atlas, open Database Access, edit the user and choose the role Atlas admin.";
  if (/auth/i.test(text)) return "The user name or the password in MONGODB_URI is not right. Special letters in a password, such as @ or #, must be written as %40 or %23.";
  if (/ENOTFOUND|querySrv|EREFUSED|ETIMEOUT/i.test(text)) return "The server name in MONGODB_URI was not found. Copy the link again, and check your internet.";
  if (/ServerSelection|timed out|ECONNREFUSED|tls|ssl/i.test(text)) return usesLocalDatabase ? 'The database of this computer is not running. Start the store with "npm run dev" first.' : "The database did not answer. In MongoDB Atlas, open Network Access and add the IP address of this computer or server.";
  return null;
}

/** Runs a step and ends with a plain reason when the database refuses it. */
export async function plainly<T>(step: Promise<T>): Promise<T> {
  try {
    return await step;
  } catch (error) {
    const reason = explain(error);
    if (!reason) throw error;
    console.error(`Stopped: ${reason}`);
    process.exit(1);
  }
}

/** Opens the database for a script. */
export async function openDatabase(options?: MongoClientOptions): Promise<{ db: Store; client: MongoClient; close: () => Promise<void> }> {
  try {
    const client = await new MongoClient(databaseUri, { serverSelectionTimeoutMS: 15_000, ...options }).connect();
    const hello = await client.db().command({ hello: 1 });
    if (!hello.setName && hello.msg !== "isdbgrid") throw new Error('This MongoDB runs alone, but the store needs a "replica set", so that an order is saved completely or not at all. MongoDB Atlas and deploy/setup.sh have one already.');
    return { db: openStore(client, databaseName(databaseUri)), client, close: () => client.close() };
  } catch (error) {
    console.error(`Stopped: ${explain(error) ?? (error instanceof Error ? error.message : "the database did not open.")}`);
    process.exit(1);
  }
}
