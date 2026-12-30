import { BSON, MongoServerError, type AnyBulkWriteOperation, type ClientSession, type Collection, type Db as MongoDb, type Document, type MongoClient, type UpdateFilter } from "mongodb";
import type { Column } from "./column";
import { tables, type New, type Row, type TableName } from "./schema";

/*
 * The one place that talks to MongoDB. The services use db.products.find(...), db.orders.insert(...) and so on.
 * Rows have number ids, starting values for missing fields, and a hidden "_lock" field.
 */

type Is<V> = V | { $eq?: V; $ne?: V; $in?: readonly V[]; $nin?: readonly V[]; $gt?: V; $gte?: V; $lt?: V; $lte?: V; $regex?: RegExp };
export type Where<R> = { [K in keyof R]?: Is<R[K]> } & { [path: `${string}.${string}`]: unknown } & { $or?: Where<R>[]; $and?: Where<R>[]; $expr?: unknown };
export type Sort<R> = { [K in keyof R]?: 1 | -1 };
type Options<R, K extends keyof R> = { sort?: Sort<R>; limit?: number; skip?: number; pick?: readonly K[] };

const HIDDEN = { _id: 0, _lock: 0 } as const;
const COUNTERS = "counters";
const LOCKS = "locks";

/** True when the database refused a value that must be unique, such as a SKU. */
export const isDuplicate = (error: unknown) => error instanceof MongoServerError && error.code === 11000;

const columnsOf = (name: TableName) => Object.entries(tables[name].columns) as [string, Column<unknown, boolean>][];
/** Which rows point to each collection, so a delete can clean up after itself. */
const children = new Map<string, { table: TableName; field: string; onDelete: string }[]>();
for (const table of Object.keys(tables) as TableName[]) {
  for (const [field, { parent }] of columnsOf(table)) if (parent) children.set(parent.table, [...(children.get(parent.table) ?? []), { table, field, onDelete: parent.onDelete }]);
}
const known = Object.fromEntries((Object.keys(tables) as TableName[]).map((name) => [name, new Set(Object.keys(tables[name].columns))])) as Record<TableName, Set<string>>;

/** Leaves out fields that are not set or do not belong to the collection. */
const clean = (name: TableName, values: object) => Object.fromEntries(Object.entries(values).filter(([key, value]) => value !== undefined && known[name].has(key)));

export class Rows<N extends TableName, R extends object = Row<N>> {
  private readonly rows: Collection<Document>;
  constructor(private readonly name: N, private readonly store: Store) {
    this.rows = store.mongo.collection(name);
  }
  private get session() {
    return this.store.session;
  }

  async find<K extends keyof R = keyof R>(where: Where<R> = {}, { sort, limit, skip, pick }: Options<R, K> = {}): Promise<Pick<R, K>[]> {
    const cursor = this.rows.find(where as Document, { session: this.session, projection: pick ? { _id: 0, ...Object.fromEntries(pick.map((k) => [k, 1])) } : HIDDEN });
    if (sort) cursor.sort(sort as Record<string, 1 | -1>);
    if (skip) cursor.skip(skip);
    if (limit) cursor.limit(limit);
    return (await this.store.inTurn(() => cursor.toArray())) as unknown as Pick<R, K>[];
  }
  async one<K extends keyof R = keyof R>(where: Where<R>, options: Omit<Options<R, K>, "limit"> = {}): Promise<Pick<R, K> | null> {
    return (await this.find(where, { ...options, limit: 1 }))[0] ?? null;
  }
  count(where: Where<R> = {}): Promise<number> {
    return this.store.inTurn(() => this.rows.countDocuments(where as Document, { session: this.session }));
  }
  has = async (where: Where<R>) => (await this.store.inTurn(() => this.rows.findOne(where as Document, { session: this.session, projection: { _id: 1 } }))) !== null;
  distinct = async <K extends keyof R & string>(field: K, where: Where<R> = {}) => (await this.store.inTurn(() => this.rows.distinct(field, where as Document, { session: this.session }))) as R[K][];
  /** How many rows have each value of a field, such as { new: 3, open: 1 }. */
  async tally<K extends keyof R & string>(field: K, where: Where<R> = {}) {
    const rows = await this.aggregate<{ _id: string | number; n: number }>([{ $match: where as Document }, { $group: { _id: `$${field}`, n: { $sum: 1 } } }]);
    return Object.fromEntries(rows.map((r) => [r._id, r.n])) as Partial<Record<`${R[K] & (string | number)}`, number>>;
  }
  /** Runs MongoDB's own steps, for sums and groups. */
  aggregate = <T>(steps: Document[]) => this.store.inTurn(() => this.rows.aggregate(steps, { session: this.session, allowDiskUse: true }).toArray()) as Promise<T[]>;

  /** Adds rows and gives them back with their ids and starting values. */
  async insertMany(values: readonly New<N>[]): Promise<R[]> {
    if (values.length === 0) return [];
    const now = new Date();
    const columns = columnsOf(this.name);
    const serial = columns.find(([, c]) => c.isSerial)?.[0];
    let id = serial ? await this.store.takeIds(this.name, values.filter((v) => (v as Document)[serial] === undefined).length) : 0;
    const rows = values.map((v) => {
      const given = v as Document;
      return Object.fromEntries(columns.flatMap(([key, c]) => {
        const value = given[key] !== undefined ? given[key] : c.isSerial ? id++ : c.fallback?.(now);
        return value === undefined ? [] : [[key, value]];
      }));
    });
    await this.store.inTurn(() => this.rows.insertMany(rows.map((r) => ({ ...r })), { session: this.session }));
    return rows as unknown as R[];
  }
  insert = async (values: New<N>): Promise<R> => (await this.insertMany([values]))[0]!;

  /** Changes every row that fits. "add" counts up or down. Gives the number of rows found. */
  async update(where: Where<R>, set: Partial<R>, add?: Partial<Record<keyof R, number>>): Promise<number> {
    const change = this.change(set, add);
    return change ? (await this.store.inTurn(() => this.rows.updateMany(where as Document, change, { session: this.session }))).matchedCount : this.count(where);
  }
  /** Changes one row and gives it back as it is now, or null when nothing fits. */
  async updateOne(where: Where<R>, set: Partial<R>, add?: Partial<Record<keyof R, number>>, sort?: Sort<R>): Promise<R | null> {
    return (await this.store.inTurn(() => this.rows.findOneAndUpdate(where as Document, this.change(set, add) ?? { $inc: { _lock: 1 } }, { session: this.session, returnDocument: "after", projection: HIDDEN, sort: sort as Record<string, 1 | -1> }))) as unknown as R | null;
  }
  private change(set: object, add?: object) {
    const values = clean(this.name, set);
    const change: UpdateFilter<Document> = { ...(Object.keys(values).length && { $set: values }), ...(add && { $inc: add as Record<string, number> }) };
    return Object.keys(change).length ? change : null;
  }

  /** Changes many rows, each in its own way, in one trip to the database. */
  async updateEach(changes: { where: Where<R>; set?: Partial<R>; add?: Partial<Record<keyof R, number>>; /** Adds the row when it is not there yet. */ orAdd?: boolean }[]) {
    const steps = changes.flatMap(({ where, set = {}, add, orAdd }): AnyBulkWriteOperation[] => {
      const update = this.change(set, add);
      return update ? [{ updateOne: { filter: where as Document, update, upsert: orAdd ?? false } }] : [];
    });
    if (steps.length) await this.store.inTurn(() => this.rows.bulkWrite(steps, { session: this.session }));
  }

  /** Adds a row, or changes the one with the same key. For collections without number ids. */
  async put(key: Partial<R>, set: Partial<R>, add?: Partial<Record<keyof R, number>>): Promise<R> {
    if (columnsOf(this.name).some(([, c]) => c.isSerial)) throw new Error(`${this.name} has number ids. Use insert or update.`);
    const now = new Date();
    const values = clean(this.name, set);
    const start = Object.fromEntries(columnsOf(this.name).filter(([k, c]) => c.fallback && !(k in key) && !(k in values) && !(add && k in add)).map(([k, c]) => [k, c.fallback!(now)]));
    const change = { ...(Object.keys(values).length && { $set: values }), ...(add && { $inc: add }), ...(Object.keys(start).length && { $setOnInsert: start }) };
    return (await this.store.inTurn(() => this.rows.findOneAndUpdate(key as Document, Object.keys(change).length ? change : { $setOnInsert: key }, { session: this.session, upsert: true, returnDocument: "after", projection: HIDDEN }))) as unknown as R;
  }

  /** Deletes the rows and what belongs to them, and gives them back. */
  async remove(where: Where<R>): Promise<R[]> {
    const gone = await this.find(where);
    if (gone.length === 0) return [];
    const mine = (children.get(this.name) ?? []) as { table: TableName; field: string; onDelete: string }[];
    if (mine.length) {
      const ids = gone.map((r) => (r as unknown as { id: number }).id);
      for (const child of mine) {
        const rows = this.store[child.table] as unknown as Rows<TableName, Document>;
        const theirs = { [child.field]: { $in: ids } } as Where<Document>;
        if (child.onDelete === "cascade") await rows.remove(theirs);
        else if (child.onDelete === "null") await rows.update(theirs, { [child.field]: null });
        else if (await rows.has(theirs)) throw new Error(`${this.name} ${ids.join(", ")} cannot be deleted: ${child.table} still uses it.`);
      }
    }
    await this.store.inTurn(() => this.rows.deleteMany(where as Document, { session: this.session }));
    return gone as unknown as R[];
  }

  /**
   * Reads rows and holds them until the transaction ends. If somebody else changes one of them at the same moment,
   * MongoDB stops one of the two transactions, and it starts again with the new data.
   */
  async lock(where: Where<R>, options: Pick<Options<R, keyof R>, "sort"> = {}): Promise<R[]> {
    if (!this.session) throw new Error("lock() works only inside a transaction.");
    await this.store.inTurn(() => this.rows.updateMany(where as Document, { $inc: { _lock: 1 } }, { session: this.session }));
    return (await this.find(where, options)) as unknown as R[];
  }
  lockOne = async (where: Where<R>): Promise<R | null> => (await this.lock(where))[0] ?? null;
}

export type Store = { [N in TableName]: Rows<N> } & {
  readonly mongo: MongoDb;
  readonly session?: ClientSession;
  /** Everything in "work" is saved together, or nothing is. "work" can run again when two people change the same thing, so it must not change anything outside the database. */
  transaction<T>(work: (tx: Store) => Promise<T>): Promise<T>;
  /** Only one transaction at a time can hold a name. For rules about rows that do not exist yet. */
  hold(name: string): Promise<void>;
  takeIds(name: string, count: number): Promise<number>;
  /** MongoDB answers one question at a time in a transaction. This keeps them in a line, also when the code asks several together. */
  inTurn<T>(ask: () => Promise<T>): Promise<T>;
};

export function openStore(client: MongoClient, name: string, session?: ClientSession): Store {
  const mongo = client.db(name);
  let line: Promise<unknown> = Promise.resolve();
  const store: Store = {
    mongo,
    session,
    inTurn<T>(ask: () => Promise<T>): Promise<T> {
      if (!session) return ask();
      const answer = line.then(ask);
      line = answer.catch(() => {});
      return answer;
    },
    async transaction<T>(work: (tx: Store) => Promise<T>): Promise<T> {
      if (session) throw new Error("A transaction is already open. Use its tx.");
      for (let tries = 1; ; tries++) {
        try {
          return await client.withSession((s) => s.withTransaction(() => work(openStore(client, name, s)), { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" }));
        } catch (error) {
          // Two people added the same thing at the same moment. The second try finds the first one's row.
          if (!isDuplicate(error) || tries >= 3) throw error;
        }
      }
    },
    async hold(key: string) {
      if (!session) throw new Error("hold() works only inside a transaction.");
      await store.inTurn(() => mongo.collection<{ _id: string; n: number }>(LOCKS).updateOne({ _id: key }, { $inc: { n: 1 } }, { session, upsert: true }));
    },
    // Ids are taken outside the transaction, so two orders never wait for each other. A number can be skipped, which is fine.
    async takeIds(table: string, count: number) {
      if (count === 0) return 0;
      const row = await mongo.collection<{ _id: string; last: number }>(COUNTERS).findOneAndUpdate({ _id: table }, { $inc: { last: count } }, { upsert: true, returnDocument: "after" });
      return row!.last - count + 1;
    },
  } as Store;
  for (const table of Object.keys(tables) as TableName[]) {
    let rows: unknown;
    Object.defineProperty(store, table, { get: () => (rows ??= new Rows(table, store)) });
  }
  return store;
}

/** Makes the collections, their rules and their indexes. Safe to run many times, also on a store with data. */
export async function prepareStore(store: Store) {
  const { mongo } = store;
  const there = new Map((await mongo.listCollections().toArray()).map((c) => [c.name, "options" in c ? c.options : undefined]));
  for (const name of [COUNTERS, LOCKS]) if (!there.has(name)) await mongo.createCollection(name);
  for (const name of Object.keys(tables) as TableName[]) {
    const { check, unique, index } = tables[name];
    const columns = columnsOf(name);
    const validator = {
      $jsonSchema: { bsonType: "object", required: columns.map(([key]) => key), properties: { _id: {}, _lock: {}, ...Object.fromEntries(columns.map(([key, c]) => [key, c.rule])) }, additionalProperties: false },
      ...(check && { $expr: check }),
    };
    // "moderate" lets staff still change an old row from before a new rule.
    if (there.has(name)) {
      // Only when a rule changed: this needs more rights than the store needs from day to day.
      if (BSON.EJSON.stringify(there.get(name)?.validator) !== BSON.EJSON.stringify(validator)) await mongo.command({ collMod: name, validator, validationLevel: "moderate" });
    } else await mongo.createCollection(name, { validator, validationLevel: "moderate" });
    const serial = columns.find(([, c]) => c.isSerial)?.[0];
    const indexes = [
      ...(serial ? [{ key: { [serial]: 1 as const }, unique: true }] : []),
      ...unique.map((u) => ({ key: Object.fromEntries(u.fields.map((f) => [f, 1 as const])), unique: true, ...(u.where && { partialFilterExpression: u.where }), name: `${u.fields.join("_")}_unique${u.where && !u.fields.some((f) => f in u.where!) ? "_some" : ""}` })),
      ...index.map((key) => ({ key })),
    ];
    if (indexes.length) await mongo.collection(name).createIndexes(indexes);
  }
}

/** For a search box: rows whose text has these letters anywhere, in small or capital letters. */
export const contains = (text: string) => ({ $regex: new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") });
