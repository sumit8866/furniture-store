import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { smaller } from "@/lib/shrink";
import { databaseUri } from "@/server/db/url";
import { clean, startHousekeeping } from "@/server/housekeeping";
import { isTestMode } from "@/server/secrets";
import { deletePicture, readPicture, savePicture } from "@/server/storage";
import { useTestStore } from "./setup";
import { buy, fill, newCustomer, product, setStock } from "./shop";

process.env.STORE_TEST_MODE = "1";
const store = useTestStore();
afterEach(() => vi.unstubAllEnvs());

describe("photos in the database", () => {
  it("saves a photo, gives it back whole, and deletes it", async () => {
    const url = await savePicture(new Uint8Array(await sharp({ create: { width: 900, height: 600, channels: 3, background: "#6f7f52" } }).jpeg().toBuffer()));
    const name = url.replace("/media/", "");
    const bytes = (await readPicture(name))!;
    expect(await sharp(bytes).metadata()).toMatchObject({ format: "webp", width: 900, height: 600 });
    expect(bytes.length).toBe((await sharp(bytes).metadata()).size);
    await deletePicture("/art/desk/front");
    expect(await store.db.photos.count()).toBe(1);
    await deletePicture(url);
    expect(await readPicture(name)).toBeNull();
  });
  it("makes big photos smaller in the browser, but never too small for the store", () => {
    expect(smaller(6000, 4000)).toEqual({ width: 2400, height: 1600 });
    expect(smaller(1200, 900)).toEqual({ width: 1200, height: 900 });
    expect(smaller(10_000, 500)).toEqual({ width: 6000, height: 300 });
  });
});

describe("cleaning", () => {
  it("gives stock back after a visit, at most once a minute", async () => {
    const desk = await product(store.db, "tez-folding-study-table-in-teak");
    await setStock(store.db, desk.id, 5);
    const stock = async () => (await store.db.products.one({ id: desk.id }))!.stock;
    const late = async () => {
      const who = await newCustomer();
      await fill(who, [[desk.id]]);
      await buy(who, { now: new Date(Date.now() - 24 * 3_600_000) });
    };
    const now = Date.now() + 10 * 60_000;
    await late();
    expect(await stock()).toBe(4);
    expect(await clean(now)).toBe(true);
    expect(await stock()).toBe(5);
    await late();
    expect(await clean(now + 20_000)).toBe(false);
    expect(await stock()).toBe(4);
    expect(await clean(now + 60_000)).toBe(true);
    expect(await stock()).toBe(5);
  });
});

describe("at Vercel", () => {
  it("never opens the test shop, needs a database link, and starts no clock", () => {
    vi.stubEnv("VERCEL", "1");
    expect(isTestMode()).toBe(false);
    vi.stubEnv("MONGODB_URI", "");
    expect(() => databaseUri()).toThrow("MONGODB_URI is missing");
    const clock = vi.spyOn(globalThis, "setInterval");
    startHousekeeping();
    expect(clock).not.toHaveBeenCalled();
    clock.mockRestore();
  });
  it("uses Vercel's own address when SITE_URL is empty", async () => {
    vi.stubEnv("SITE_URL", "");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "shop.vercel.app");
    vi.resetModules();
    expect((await import("@/config/brand")).siteUrl).toBe("https://shop.vercel.app");
  });
});
