import { createServer, type Server } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/server/db/client";
import { addItem, applyCoupon, findCart, getBadges, setPincode, setWish, viewCart } from "@/server/services/cart";
import { clearOld, endSession, findCustomer, isNewCustomer, listAddresses, removeAddress, requestCode, saveAddress, saveProfile, verifyCode } from "@/server/services/customers";
import { sendLoginCode } from "@/server/mail";
import { emailField } from "@/lib/forms";
import { useTestStore } from "./setup";
import { ADDRESS, minutes, newCustomer, NOW, product } from "./shop";

const store = useTestStore();
beforeEach(() => void (process.env.STORE_TEST_MODE = "1"));
afterEach(() => void (process.env.STORE_TEST_MODE = "1"));
const wrong = (code: string) => (code === "000000" ? "000001" : "000000");

describe("login", () => {
  it("logs in with the right code, once", async () => {
    const email = "p9000000001@example.com";
    const { testCode = "" } = await requestCode(email, NOW);
    expect(testCode).toMatch(/^\d{6}$/);
    const token = await verifyCode({ email, code: testCode, now: NOW });
    expect(await findCustomer(token, NOW)).toMatchObject({ email, name: "" });
    await expect(verifyCode({ email, code: testCode, now: NOW })).rejects.toThrow(/ended/);
    await endSession(token);
    expect(await findCustomer(token, NOW)).toBeNull();
  });
  it("asks a new customer for a name once, and never changes a name that is there", async () => {
    const email = "p9000000011@example.com";
    expect(await isNewCustomer(email)).toBe(true);
    const enter = async (name: string | undefined, at: Date) => findCustomer(await verifyCode({ email, name, code: (await requestCode(email, at)).testCode!, now: at }), at);
    // An account from before names were asked.
    expect(await enter(undefined, NOW)).toMatchObject({ name: "" });
    expect(await isNewCustomer(email)).toBe(true);
    expect(await enter("Asha Patel", minutes(1))).toMatchObject({ email, name: "Asha Patel" });
    expect(await isNewCustomer(email)).toBe(false);
    expect(await enter("Somebody Else", minutes(2))).toMatchObject({ name: "Asha Patel" });
    const other = "p9000000012@example.com";
    const { testCode = "" } = await requestCode(other, NOW);
    await expect(verifyCode({ email: other, name: "Thief", code: wrong(testCode), now: NOW })).rejects.toThrow(/not right/);
    expect(await store.db.customers.one({ email: other })).toBeNull();
  });
  it("keeps no code or login key in readable form", async () => {
    const email = "p9000000002@example.com";
    const { testCode = "" } = await requestCode(email, NOW);
    const token = await verifyCode({ email, code: testCode, now: NOW });
    const saved = JSON.stringify([await store.db.loginCodes.find({ email }), await store.db.sessions.find()]);
    expect(saved).not.toContain(`"${testCode}"`);
    expect(saved).not.toContain(token);
  });
  it("stops after five wrong tries, even with the right code", async () => {
    const email = "p9000000003@example.com";
    const { testCode = "" } = await requestCode(email, NOW);
    for (let i = 0; i < 5; i++) await expect(verifyCode({ email, code: wrong(testCode), now: NOW })).rejects.toThrow(/not right/);
    await expect(verifyCode({ email, code: testCode, now: NOW })).rejects.toThrow(/ended/);
  });
  it("refuses an old code, a replaced code and another person's code", async () => {
    const email = "p9000000004@example.com";
    const first = await requestCode(email, NOW);
    await expect(verifyCode({ email, code: first.testCode!, now: minutes(11) })).rejects.toThrow(/ended/);
    const second = await requestCode(email, minutes(1));
    if (first.testCode !== second.testCode) await expect(verifyCode({ email, code: first.testCode!, now: minutes(1) })).rejects.toThrow(/not right/);
    await expect(verifyCode({ email: "p9000000005@example.com", code: second.testCode!, now: minutes(1) })).rejects.toThrow(/ended/);
  });
  it("limits how often an email gets a code", async () => {
    const email = "p9000000006@example.com";
    await requestCode(email, NOW);
    await expect(requestCode(email, NOW)).rejects.toThrow("Wait 30 seconds");
    const many = await Promise.allSettled([1, 1, 1].map((m) => requestCode(email, minutes(m))));
    expect(many.filter((r) => r.status === "fulfilled").length).toBe(1);
    for (const m of [2, 3, 4]) await requestCode(email, minutes(m));
    await expect(requestCode(email, minutes(5))).rejects.toThrow(/Too many/);
    await requestCode(email, minutes(66));
  });
  it("never shows a code when the store is not in test mode", async () => {
    process.env.STORE_TEST_MODE = "0";
    await expect(requestCode("p9000000007@example.com", NOW)).rejects.toThrow(/set up email/);
    delete process.env.STORE_TEST_MODE;
    await expect(requestCode("p9000000007@example.com", NOW)).rejects.toThrow(/set up email/);
  });
  it("ends a login after 30 days", async () => {
    const who = await newCustomer();
    const start = new Date();
    expect(await findCustomer(who.token, minutes(29 * 24 * 60, start))).not.toBeNull();
    expect(await findCustomer(who.token, minutes(30 * 24 * 60 + 1, start))).toBeNull();
  });
});

describe("joining the guest cart at login", () => {
  it("keeps the cart, the wishlist, the pincode and the coupon", async () => {
    const sofa = await product(store.db, "mira-3-seater-fabric-sofa-in-moss-green");
    const desk = await product(store.db, "tez-folding-study-table-in-teak");
    const guest = { guest: "guest-one" };
    await addItem(guest, { productId: sofa.id, years: 1, quantity: 2 });
    await setWish(guest, desk.id, true);
    await setPincode(guest, "380054");
    await applyCoupon(guest, "home1500", NOW);
    const who = await newCustomer("guest-one");
    const cart = await findCart(getDb(), who.owner);
    expect(cart).toMatchObject({ pincode: "380054", couponCode: "HOME1500" });
    expect((await viewCart(getDb(), cart, { now: NOW })).lines).toMatchObject([{ productId: sofa.id, years: 1, quantity: 2 }]);
    expect(await getBadges(who.owner)).toEqual({ cartCount: 2, wished: [desk.id] });
    expect(await findCart(getDb(), guest)).toBeNull();
  });
  it("adds to a cart the customer already had, without doubling", async () => {
    const sofa = await product(store.db, "mira-3-seater-fabric-sofa-in-moss-green");
    const desk = await product(store.db, "tez-folding-study-table-in-teak");
    const who = await newCustomer();
    await addItem(who.owner, { productId: sofa.id, years: 0, quantity: 1 });
    const guest = { guest: "guest-two" };
    await addItem(guest, { productId: sofa.id, years: 0, quantity: 2 });
    await addItem(guest, { productId: desk.id, years: 0, quantity: 1 });
    await store.db.loginCodes.remove({ email: who.email });
    const { testCode = "" } = await requestCode(who.email);
    await verifyCode({ email: who.email, code: testCode, guest: "guest-two" });
    const { lines } = await viewCart(getDb(), await findCart(getDb(), who.owner));
    expect(lines.map((l) => [l.productId, l.quantity])).toEqual(expect.arrayContaining([[sofa.id, 2], [desk.id, 1]]));
    expect(lines.length).toBe(2);
  });
});

describe("addresses", () => {
  it("never lets one customer reach another's address", async () => {
    const [a, b] = [await newCustomer(), await newCustomer()];
    await expect(saveAddress(b.id, { ...ADDRESS, name: "Thief" }, a.addressId)).rejects.toThrow(/removed/);
    await removeAddress(b.id, a.addressId);
    expect(await listAddresses(a.id)).toMatchObject([{ name: "Asha Test" }]);
    expect(await listAddresses(a.id)).toHaveLength(1);
  });
});

it("clears old codes, logins and guest carts only", async () => {
  const who = await newCustomer();
  await setPincode({ guest: "new-guest" }, "380054");
  await setPincode({ guest: "old-guest" }, "380054");
  await store.db.carts.update({ id: (await findCart(getDb(), { guest: "old-guest" }))!.id }, { updatedAt: minutes(-91 * 24 * 60, new Date()) });
  await clearOld();
  expect(await findCart(getDb(), { guest: "old-guest" })).toBeNull();
  expect(await findCart(getDb(), { guest: "new-guest" })).not.toBeNull();
  expect(await findCustomer(who.token)).not.toBeNull();
});

describe("login by a real email", () => {
  let server: Server;
  let letters: string[] = [];
  let refuse = false;
  /** A very small mail server that keeps what it gets. */
  beforeEach(async () => {
    letters = [];
    refuse = false;
    server = createServer((socket) => {
      let body: string | null = null;
      let rest = "";
      socket.on("error", () => {});
      socket.write("220 test\r\n");
      socket.on("data", (data) => {
        const lines = (rest + data.toString()).split("\r\n");
        rest = lines.pop()!;
        for (const line of lines) {
          if (body !== null && line === ".") {
            letters.push(body);
            body = null;
            socket.write("250 ok\r\n");
          } else if (body !== null) body += line + "\n";
          else if (line === "DATA") {
            body = "";
            socket.write("354 go\r\n");
          } else socket.write(refuse && line.startsWith("RCPT") ? "550 no such person\r\n" : "250 ok\r\n");
        }
      });
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    process.env.STORE_TEST_MODE = "0";
    Object.assign(process.env, { SMTP_HOST: "127.0.0.1", SMTP_PORT: String((server.address() as { port: number }).port), MAIL_FROM: "shop@example.com" });
  });
  afterEach(() => {
    const cache = globalThis as { storeMail?: { close(): void } };
    cache.storeMail?.close();
    delete cache.storeMail;
    for (const key of ["SMTP_HOST", "SMTP_PORT", "MAIL_FROM"]) delete process.env[key];
    server.close();
  });

  it("sends the code only by email, and the code works", async () => {
    const email = "real1@example.com";
    expect(await requestCode(email, NOW)).toEqual({});
    expect(letters).toHaveLength(1);
    expect(letters[0]).toMatch(/^To: real1@example\.com$/m);
    const code = /code for .* is (\d{6})/.exec(letters[0]!)![1]!;
    const token = await verifyCode({ email, code, now: NOW });
    expect(await findCustomer(token, NOW)).toMatchObject({ email });
  });
  it("lets the customer try again at once when the email did not go out", async () => {
    refuse = true;
    await expect(requestCode("real2@example.com", NOW)).rejects.toThrow(/could not send/);
    refuse = false;
    await expect(requestCode("real2@example.com", NOW)).resolves.toEqual({});
  });
  it("sends to one address only, whatever was typed", async () => {
    for (const bad of ["a@example.com, b@example.com", "a@example.com\nBcc: b@example.com", "A <a@example.com>", "a@b", "", `${"a".repeat(120)}@example.com`]) expect(emailField.safeParse(bad).success, bad).toBe(false);
    expect(emailField.parse(" Asha@Example.COM ")).toBe("asha@example.com");
    await sendLoginCode("real3@example.com", "123456", 10);
    expect(letters).toHaveLength(1);
  });
});

it("gives one account for one email, and keeps it apart from a phone number typed by somebody else", async () => {
  const [a, b] = [await newCustomer(), await newCustomer()];
  await saveProfile(b.id, { name: "Other", phone: a.phone });
  await store.db.loginCodes.remove({});
  const { testCode = "" } = await requestCode(a.email);
  expect((await findCustomer(await verifyCode({ email: a.email, code: testCode })))!.id).toBe(a.id);
});
