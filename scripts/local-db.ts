import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { MongoClient, type Document } from "mongodb";
import { LOCAL_DB_PORT, LOCAL_SET } from "../src/server/db/url";

const program = process.platform === "win32" ? "mongod.exe" : "mongod";

const pause = (ms: number) => new Promise((next) => setTimeout(next, ms));

/** The MongoDB program: from MONGOD_PATH, from the .tools folder of the store, or installed on this computer. */
function findProgram() {
  if (process.env.MONGOD_PATH) return process.env.MONGOD_PATH;
  const inside = (folder: string, rest = "") => (existsSync(folder) ? readdirSync(folder).sort().reverse().map((name) => join(folder, name, rest, program)) : []);
  return [...inside(".tools"), ...inside("C:/Program Files/MongoDB/Server", "bin"), "/usr/bin/mongod", "/usr/local/bin/mongod", "/opt/homebrew/bin/mongod"].find((path) => existsSync(path));
}

/** Starts MongoDB on this computer. Data is kept in the .data folder. LOCAL_DB_DIR and LOCAL_DB_PORT start a second one, for tests. */
export async function startLocalDatabase({ folder = process.env.LOCAL_DB_DIR ?? ".data/mongo", port = LOCAL_DB_PORT } = {}) {
  const dbpath = resolve(folder);
  const address = `127.0.0.1:${port}`;
  // A client that could not connect stays closed, so every try gets a new one.
  const connect = () => new MongoClient(`mongodb://${address}/?directConnection=true`, { serverSelectionTimeoutMS: 1000 }).connect().catch(() => null);
  let client = await connect();

  // A window that was closed too fast can leave the database running. It is used again when it is really ours.
  const running = await client?.db("admin").command({ getCmdLineOpts: 1 }).catch((): Document => ({}));
  let ended: Promise<unknown> = Promise.resolve();
  if (running) {
    if (resolve(running.parsed?.storage?.dbPath ?? "") !== dbpath) {
      await client?.close();
      throw new Error(`Another database already uses port ${port}. Close it, or set LOCAL_DB_PORT to another number.`);
    }
  } else {
    const path = findProgram();
    if (!path) throw new Error('The MongoDB program was not found. Put it in the .tools folder (see README.md), or write an online database link in MONGODB_URI in .env.local.');
    mkdirSync(dbpath, { recursive: true });
    const child = spawn(path, ["--dbpath", dbpath, "--port", String(port), "--bind_ip", "127.0.0.1", "--replSet", LOCAL_SET, "--oplogSize", "256", "--wiredTigerCacheSizeGB", "0.5", "--logpath", join(dbpath, "mongod.log")], { stdio: "ignore", windowsHide: true });
    let failed: string | null = null;
    ended = new Promise<void>((done) => {
      child.on("error", (error) => done(void (failed = error.message)));
      child.on("exit", (code) => done(void (failed = `it stopped with code ${code}. Look in ${join(dbpath, "mongod.log")}`)));
    });
    // The first start makes many files, which can take a while on a slow disk.
    for (const end = Date.now() + 90_000; !(client = await connect()); await pause(200)) {
      if (failed) throw new Error(`MongoDB did not start: ${failed}`);
      if (Date.now() > end) {
        child.kill();
        throw new Error(`MongoDB did not start in time. Look in ${join(dbpath, "mongod.log")}`);
      }
    }
  }

  const db = client!;
  const admin = db.db("admin");
  // Transactions need a "replica set". This one has a single member: this computer.
  // Just after the start MongoDB may still be reading its settings, and it closes connections when they change. So lost answers are normal, and all of this is tried again.
  let problem: unknown;
  const setUp = async () => {
    if ((await admin.command({ hello: 1 })).isWritablePrimary) return true;
    const saved = await admin.command({ replSetGetConfig: 1 }).then((r) => r.config, (error) => (error?.codeName === "NotYetInitialized" ? null : Promise.reject(error)));
    if (!saved) await admin.command({ replSetInitiate: { _id: LOCAL_SET, members: [{ _id: 0, host: address }] } });
    else if (saved.members[0].host !== address) await admin.command({ replSetReconfig: { ...saved, version: saved.version + 1, members: [{ ...saved.members[0], host: address }] }, force: true });
    return false;
  };
  for (const end = Date.now() + 60_000; !(await setUp().catch((error) => void (problem = error))); await pause(100)) {
    if (Date.now() > end) throw new Error("MongoDB started, but it is not ready to save data.", { cause: problem });
  }

  return async () => {
    // Asking it to stop saves everything first. Just ending the program would not.
    await admin.command({ shutdown: 1, force: true, timeoutSecs: 5 }).catch(() => {});
    await db.close().catch(() => {});
    await Promise.race([ended, pause(10_000)]);
  };
}
