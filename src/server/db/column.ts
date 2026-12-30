/* Small helpers to describe what a collection holds. They give the TypeScript types, the values used when a field is left out, and the rules MongoDB checks itself. */

export type OnDelete = "restrict" | "cascade" | "null";

export class Column<T, Optional extends boolean = false> {
  declare readonly T: T;
  declare readonly Optional: Optional;
  constructor(
    readonly rule: Record<string, unknown>,
    readonly fallback?: (now: Date) => unknown,
    readonly parent?: { table: string; onDelete: OnDelete },
    readonly isSerial = false,
  ) {}
  default(value: T) {
    return new Column<T, true>(this.rule, () => structuredClone(value), this.parent);
  }
  /** Starts as the moment the row is added. */
  now() {
    return new Column<T, true>(this.rule, (now) => now, this.parent);
  }
  nullable() {
    const { bsonType, enum: values } = this.rule as { bsonType: string; enum?: unknown[] };
    return new Column<T | null, true>({ ...this.rule, bsonType: [bsonType, "null"], ...(values && { enum: [...values, null] }) }, () => null, this.parent);
  }
  /** Points to the id of another collection. Says what happens to this row when that one is deleted. */
  of(table: string, onDelete: OnDelete = "restrict") {
    return new Column<T, Optional>(this.rule, this.fallback, { table, onDelete });
  }
}

/** 1, 2, 3 and so on. */
export const serial = () => new Column<number, true>({ bsonType: "number" }, undefined, undefined, true);
export const text = () => new Column<string>({ bsonType: "string" });
export const oneOf = <const V extends string>(...values: V[]) => new Column<V>({ bsonType: "string", enum: values });
export const number = () => new Column<number>({ bsonType: "number" });
export const boolean = () => new Column<boolean>({ bsonType: "bool" });
export const moment = () => new Column<Date>({ bsonType: "date" });
/** A list or an object, kept as it is. */
export const list = <T>() => new Column<T[]>({ bsonType: "array" });
export const object = <T>() => new Column<T>({ bsonType: "object" });
/** A file, such as a photo. MongoDB allows up to 16 MB in one row. */
export const file = () => new Column<Uint8Array>({ bsonType: "binData" });
export const anything = () => new Column<unknown>({});

export type Columns = Record<string, Column<unknown, boolean>>;
type Unique = { fields: string[]; where?: Record<string, unknown> };

export type Table<C extends Columns = Columns> = {
  columns: C;
  unique: Unique[];
  index: Record<string, 1 | -1>[];
  /** A MongoDB expression that must be true for every row. */
  check?: Record<string, unknown>;
};

export const table = <C extends Columns>(columns: C, rules: Partial<Omit<Table, "columns">> = {}): Table<C> => ({ columns, unique: rules.unique ?? [], index: rules.index ?? [], check: rules.check });

export type RowOf<T extends Table> = { [K in keyof T["columns"]]: T["columns"][K]["T"] };
type OptionalKeys<C extends Columns> = { [K in keyof C]: C[K]["Optional"] extends true ? K : never }[keyof C];
/** What a new row needs. Fields with a starting value can be left out. */
export type NewOf<T extends Table> = { [K in Exclude<keyof T["columns"], OptionalKeys<T["columns"]>>]: T["columns"][K]["T"] } & { [K in OptionalKeys<T["columns"]>]?: T["columns"][K]["T"] | undefined };
