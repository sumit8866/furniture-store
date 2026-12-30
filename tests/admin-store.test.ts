import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { shop } from "@/config/shop";
import { can, PERMISSIONS, ROLE_KEYS, ROLES, type Staff } from "@/lib/staff";
import { listActivity } from "@/server/admin/activity";
import { findCustomers, getCustomerForStaff, setBlocked } from "@/server/admin/customers";
import * as delivery from "@/server/admin/delivery";
import * as offers from "@/server/admin/offers";
import { getSales, countWork } from "@/server/admin/reports";
import { saveSettings } from "@/server/admin/settings";
import * as staff from "@/server/admin/staff";
import { applyCoupon } from "@/server/services/cart";
import { findCustomer, requestCode } from "@/server/services/customers";
import { getSettings } from "@/server/services/settings";
import { newStaff } from "./staff";
import { useTestStore } from "./setup";
import { buy, cartOf, fill, minutes, newCustomer, NOW, product } from "./shop";

process.env.STORE_TEST_MODE = "1";
const store = useTestStore();
let owner: Staff;
let desk: Awaited<ReturnType<typeof product>>;
beforeAll(async () => {
  owner = await newStaff();
  desk = await product(store.db, "tez-folding-study-table-in-teak");
});

/* Made-up values, only for this test database. */
const GOOD = "correct horse battery 7";
const BAD = "not the right one 9";

describe("staff login", () => {
  const join1 = async (email: string, role: (typeof ROLE_KEYS)[number] = "care") => staff.choosePassword({ token: await staff.addStaff(owner, { email, name: "New Person", role, now: NOW }), password: GOOD, now: NOW });

  it("uses an invite link once, and then the password", async () => {
    const token = await staff.addStaff(owner, { email: "One@Example.com", name: "One", role: "care", now: NOW });
    expect(await staff.findInvite(token, NOW)).toEqual({ name: "One", email: "one@example.com" });
    const key = await staff.choosePassword({ token, password: GOOD, now: NOW });
    expect(await staff.findStaff(key, NOW)).toMatchObject({ email: "one@example.com", role: "care" });
    await expect(staff.choosePassword({ token, password: GOOD, now: NOW })).rejects.toThrow("already used");
    expect(await staff.findInvite(token, NOW)).toBeNull();
    expect(await staff.findStaff(await staff.loginStaff({ email: "ONE@example.com", password: GOOD, now: NOW }), NOW)).not.toBeNull();
    await expect(staff.addStaff(owner, { email: "one@example.com", name: "x", role: "care" })).rejects.toThrow("already on the list");
  });
  it("shows the admin button in the shop only for an active owner", async () => {
    await staff.addStaff(owner, { email: "boss@example.com", name: "Boss", role: "owner", now: NOW });
    await staff.addStaff(owner, { email: "helper@example.com", name: "Helper", role: "care", now: NOW });
    expect(await staff.isOwnerEmail("Boss@example.com")).toBe(true);
    for (const email of ["helper@example.com", "shopper@example.com", ""]) expect(await staff.isOwnerEmail(email)).toBe(false);
    await store.db.staff.update({ email: "boss@example.com" }, { isActive: false });
    expect(await staff.isOwnerEmail("boss@example.com")).toBe(false);
  });
  it("ends links and logins after their time", async () => {
    const token = await staff.addStaff(owner, { email: "late@example.com", name: "Late", role: "care", now: NOW });
    await expect(staff.choosePassword({ token, password: GOOD, now: minutes(shop.staffLogin.inviteHours * 60 + 1) })).rejects.toThrow("ended");
    const key = await join1("ends@example.com");
    expect(await staff.findStaff(key, minutes(shop.staffLogin.sessionHours * 60 - 1))).not.toBeNull();
    expect(await staff.findStaff(key, minutes(shop.staffLogin.sessionHours * 60 + 1))).toBeNull();
  });
  it("never keeps a password that can be read", async () => {
    await join1("hash@example.com");
    const [row] = await store.db.staff.find({ email: "hash@example.com" });
    expect(row!.passwordHash).not.toContain(GOOD);
    expect((await staff.hashPassword(GOOD)) === (await staff.hashPassword(GOOD))).toBe(false);
  });
  it("gives the same answer for a wrong email and a wrong password, and stops after too many tries", async () => {
    await join1("lock@example.com");
    const message = async (email: string, password: string, now = NOW) => staff.loginStaff({ email, password, now }).then(() => "in", (e: Error) => e.message);
    const wrong = await message("lock@example.com", BAD);
    expect(await message("nobody@example.com", BAD)).toBe(wrong);
    for (let i = 1; i < shop.staffLogin.triesBeforeLock; i++) await message("lock@example.com", BAD);
    expect(await message("lock@example.com", GOOD)).toBe(wrong);
    expect(await message("lock@example.com", GOOD, minutes(shop.staffLogin.lockMinutes + 1))).toBe("in");
  });
  it("does not open an account that has no password yet", async () => {
    await staff.addStaff(owner, { email: "empty@example.com", name: "Empty", role: "owner" });
    await expect(staff.loginStaff({ email: "empty@example.com", password: "" })).rejects.toThrow("not right");
  });
  it("logs a person out at once when their access ends or their password changes", async () => {
    const key = await join1("gone@example.com");
    const person = (await staff.findStaff(key, NOW))!;
    const link = await staff.inviteAgain(owner, person.id, NOW);
    await staff.choosePassword({ token: link, password: BAD, now: NOW });
    expect(await staff.findStaff(key, NOW)).toBeNull();
    const again = await staff.loginStaff({ email: "gone@example.com", password: BAD, now: NOW });
    await staff.changeStaff(owner, { id: person.id, name: "Gone", role: "care", isActive: false });
    expect(await staff.findStaff(again, NOW)).toBeNull();
    await expect(staff.loginStaff({ email: "gone@example.com", password: BAD, now: NOW })).rejects.toThrow();
    await expect(staff.inviteAgain(owner, person.id)).rejects.toThrow("access on first");
  });
  it("always keeps an owner", async () => {
    await expect(staff.changeStaff(owner, { id: owner.id, name: owner.name, role: "care", isActive: true })).rejects.toThrow("your own owner access");
    for (const p of (await staff.listStaff()).filter((x) => x.role === "owner" && x.isActive && x.id !== owner.id)) await staff.changeStaff(owner, { ...p, isActive: false });
    const helper = await newStaff("care");
    await expect(staff.changeStaff(helper, { id: owner.id, name: owner.name, role: "care", isActive: true })).rejects.toThrow("at least one owner");
  });
  it("makes the first owner from the command line only once", async () => {
    const token = await staff.firstOwner({ email: "boss@example.com", name: "Boss", now: NOW });
    await staff.choosePassword({ token, password: GOOD, now: NOW });
    await expect(staff.firstOwner({ email: "thief@example.com", name: "Thief" })).rejects.toThrow("already has an owner");
  });
  it("opens the sample login only in test mode", async () => {
    const open = await staff.loginAsSample("owner");
    expect(await staff.findStaff(open)).not.toBeNull();
    process.env.STORE_TEST_MODE = "0";
    try {
      expect(await staff.findStaff(open)).toBeNull();
      await expect(staff.loginAsSample("owner")).rejects.toThrow("turned off");
    } finally {
      process.env.STORE_TEST_MODE = "1";
    }
  });
});

describe("who may do what", () => {
  it("gives the owner everything, and nobody else the staff list, settings or activity", () => {
    expect(ROLES.owner.can).toEqual(PERMISSIONS);
    for (const role of ROLE_KEYS.filter((r) => r !== "owner")) for (const p of ["staff", "settings", "activity"] as const) expect(can({ role }, p), `${role} ${p}`).toBe(false);
    expect(can({ role: "care" }, "refunds")).toBe(false);
    expect(can({ role: "catalogue" }, "customers")).toBe(false);
  });

  const files = (folder: string, name: RegExp): string[] => readdirSync(folder, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(folder, f.name), name) : name.test(f.name) ? [join(folder, f.name).replaceAll("\\", "/")] : []));
  it("guards every admin page", () => {
    const open = ["src/app/admin/login/page.tsx", "src/app/admin/invite/[token]/page.tsx"];
    const pages = files("src/app/admin", /^page\.tsx$/);
    expect(pages.length).toBeGreaterThan(20);
    for (const page of pages.filter((p) => !open.includes(p))) expect(readFileSync(page, "utf8"), page).toMatch(/await needStaff\(/);
  });
  it("guards every admin action", () => {
    for (const file of files("src/actions/admin", /\.ts$/).filter((f) => !f.endsWith("/login.ts"))) {
      const text = readFileSync(file, "utf8");
      expect(text.startsWith('"use server";'), file).toBe(true);
      const exports = text.match(/^export .*/gm) ?? [];
      expect(exports.length).toBeGreaterThan(5);
      for (const line of exports) expect(line, file).toMatch(/^export const \w+ = staffAction\("[a-z.]+", /);
    }
  });
  it("guards every download and upload, and checks where uploads come from", () => {
    const routes = files("src/app/admin", /^route\.ts$/);
    expect(routes.length).toBe(3);
    for (const file of routes) {
      const text = readFileSync(file, "utf8");
      expect(text, file).toMatch(/await staffFor\(/);
      expect(text, file).toContain("if (staff instanceof Response) return staff;");
      if (text.includes("function POST")) expect(text, file).toMatch(/staffFor\([^)]*, request\)/);
    }
  });
});

describe("coupons", () => {
  const input = (change: Partial<offers.CouponInput> = {}): offers.CouponInput => ({ kind: "percent", value: 10, maxDiscountPaise: null, minOrderPaise: 0, title: "", firstOrderOnly: false, perCustomerLimit: 1, totalLimit: null, startsOn: null, endsOn: null, isActive: true, sort: 50, ...change });
  const find = async (code: string) => (await offers.listCoupons(NOW)).find((c) => c.code === code)!;

  it("works in the cart at once, and counts its uses", async () => {
    // Discounts are whole rupees.
    const off = Math.floor(desk.pricePaise / 1000) * 100;
    await offers.addCoupon(owner, "TEST10", input());
    await expect(offers.addCoupon(owner, "TEST10", input())).rejects.toThrow("already exists");
    const who = await newCustomer();
    await fill(who, [[desk.id]]);
    await applyCoupon(who.owner, "test10", NOW);
    expect((await cartOf(who)).totals.couponPaise).toBe(off);
    await buy(who, { method: "cod" });
    const used = await find("TEST10");
    expect(used).toMatchObject({ uses: 1, savedPaise: off, state: "running" });
    expect(used.title).toMatch(/10%/);
    await expect(offers.deleteCoupon(owner, used.id)).rejects.toThrow("Orders used this coupon");
    await offers.saveCoupon(owner, used.id, input({ isActive: false }));
    const other = await newCustomer();
    await fill(other, [[desk.id]]);
    await expect(applyCoupon(other.owner, "TEST10", NOW)).rejects.toThrow();
  });
  it("starts and ends with the Indian day", async () => {
    await offers.addCoupon(owner, "DAYS", input({ startsOn: "2026-12-29", endsOn: "2026-12-30" }));
    const { id } = await find("DAYS");
    const state = async (at: string) => (await offers.listCoupons(new Date(at))).find((c) => c.id === id)!.state;
    expect(await state("2026-12-28T18:29:59Z")).toBe("planned");
    expect(await state("2026-12-28T18:30:00Z")).toBe("running");
    expect(await state("2026-12-30T18:29:59Z")).toBe("running");
    expect(await state("2026-12-30T18:30:00Z")).toBe("ended");
    await offers.deleteCoupon(owner, id);
    expect(await offers.getCoupon(id)).toBeNull();
  });
});

describe("delivery", () => {
  it("changes the charge and the area of a pincode in the cart", async () => {
    await delivery.saveZone(owner, { id: null, name: "Test area", isServiceable: true, transitDays: 9, chargePaise: 123_400 });
    const zone = (await delivery.getDelivery(NOW)).zones.find((z) => z.name === "Test area")!;
    await delivery.savePrefix(owner, { prefix: "380054", zoneId: zone.id, place: "Test place" });
    const who = await newCustomer();
    await fill(who, [[desk.id]]);
    expect((await cartOf(who, "380054")).totals.deliveryPaise).toBe(123_400);
    await delivery.saveZone(owner, { id: zone.id, name: "Test area", isServiceable: true, transitDays: 9, chargePaise: 0 });
    expect((await cartOf(who, "380054")).totals.deliveryPaise).toBe(0);
    await expect(delivery.deleteZone(owner, zone.id)).rejects.toThrow("pincodes of this area first");
    await delivery.deletePrefix(owner, "380054");
    await delivery.deleteZone(owner, zone.id);
    expect((await delivery.getDelivery(NOW)).zones.some((z) => z.id === zone.id)).toBe(false);
  });
  it("adds and removes a holiday", async () => {
    await delivery.saveHoliday(owner, { day: "2027-01-05", name: "Closed" });
    expect((await delivery.getDelivery(NOW)).holidays.some((h) => h.day === "2027-01-05")).toBe(true);
    await delivery.deleteHoliday(owner, "2027-01-05");
    expect((await delivery.getDelivery(NOW)).holidays.some((h) => h.day === "2027-01-05")).toBe(false);
  });
});

describe("customers", () => {
  it("finds a customer, and blocks one everywhere", async () => {
    const who = await newCustomer();
    expect((await findCustomers({ search: who.phone, page: 1 })).rows.map((c) => c.id)).toEqual([who.id]);
    expect((await findCustomers({ search: "%", page: 1 })).total).toBe(0);
    await setBlocked(owner, who.id, true, NOW);
    expect(await findCustomer(who.token)).toBeNull();
    await expect(requestCode(who.email)).rejects.toThrow();
    await setBlocked(owner, who.id, false);
    await expect(requestCode(who.email, minutes(60, new Date()))).resolves.toBeDefined();
    expect((await getCustomerForStaff(who.id))!.addresses).toHaveLength(1);
  });
});

describe("settings", () => {
  it("turns off cash, and changes the limit", async () => {
    const before = await getSettings();
    const who = await newCustomer();
    await fill(who, [[desk.id]]);
    await saveSettings(owner, { ...before, payCash: false });
    await expect(buy(who, { method: "cod" })).rejects.toThrow();
    await saveSettings(owner, { ...before, cashLimitPaise: 100 });
    await expect(buy(who, { method: "cod" })).rejects.toThrow("Cash on delivery is only");
    await saveSettings(owner, before);
    await buy(who, { method: "cod" });
    const { rows } = await listActivity({ area: "settings", before: undefined });
    expect(rows[0]!.changes).toEqual({ cashLimitPaise: [100, before.cashLimitPaise] });
  });
});

describe("sales figures", () => {
  it("counts real orders on the right Indian day, and leaves out cancelled and unpaid ones", async () => {
    const day = "2031-05-10";
    const who = await newCustomer();
    await fill(who, [[desk.id, 2]]);
    const { number } = await buy(who, { method: "cod" });
    const at = async (time: string, status = "placed") => store.db.orders.update({ number }, { createdAt: new Date(time), status: status as "placed" });
    const [order] = await store.db.orders.find({ number });
    await at("2031-05-09T18:30:00Z");
    const sales = await getSales(day, day);
    expect(sales.now).toEqual({ orders: 1, sales: order!.totalPaise });
    expect(sales.days).toEqual([{ day, orders: 1, sales: order!.totalPaise }]);
    expect(sales.byProduct).toEqual([{ name: desk.name, pieces: 2, sales: desk.pricePaise * 2 }]);
    expect((await getSales("2031-05-11", "2031-05-11")).last).toEqual({ orders: 1, sales: order!.totalPaise });
    await at("2031-05-09T18:29:59Z");
    expect((await getSales(day, day)).now.orders).toBe(0);
    for (const status of ["cancelled", "awaiting_payment"]) {
      await at("2031-05-10T05:00:00Z", status);
      expect((await getSales(day, day)).now.orders, status).toBe(0);
    }
    expect((await getSales("2031-05-01", "2031-05-30")).days).toHaveLength(30);
    expect(await countWork()).toMatchObject({ returnsNew: 0, refunds: 0 });
  });
});
