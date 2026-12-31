import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CHECKS, checkInvite, checkStaffLogin, type CheckName } from "@/lib/admin-checks";
import { checkAddress, checkCancel, checkEnquiry, checkLogin, checkProfile, checkReturn, checkReview, checkTrack } from "@/lib/shop-forms";

/* The checks that run in the browser before a form is sent. */

const form = (values: Record<string, string | string[]>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) for (const one of [value].flat()) data.append(key, one);
  return data;
};
const wrong = (name: CheckName, values: Record<string, string | string[]>) => CHECKS[name](form(values));

describe("shop forms", () => {
  const address = { name: "Asha", phone: "+91 98765 43210", pincode: "380054", line1: "12 Test Road", line2: "", city: "Ahmedabad", state: "Gujarat", kind: "home" };
  it("give one message for each wrong field, in the order of the rules", () => {
    expect(checkAddress(form(address))).toEqual({});
    expect(Object.keys(checkAddress(form({})))).toEqual(["name", "phone", "pincode", "line1", "city", "state", "kind"]);
    expect(checkAddress(form({ ...address, phone: "12345" }))).toEqual({ phone: "Enter a 10-digit Indian mobile number." });
    expect(checkProfile(form({ name: " ", phone: "" }))).toEqual({ name: "Enter your name." });
    expect(checkCancel(form({ reason: "" }))).toEqual({ reason: "Choose a reason." });
    expect(Object.keys(checkTrack(form({ number: "GG1", email: "" })))).toEqual(["number", "email"]);
    expect(checkTrack(form({ number: " gg7k2m9qxa ", email: "asha@example.com" }))).toEqual({});
  });
  it("check only the step of the login that is used", () => {
    expect(checkLogin(form({ step: "send", email: "asha" }))).toHaveProperty("email");
    expect(checkLogin(form({ step: "code", email: "asha@example.com", code: "12" }))).toEqual({ code: "Enter the 6-digit code." });
    expect(checkLogin(form({ step: "send", email: "asha@example.com", code: "" }))).toEqual({});
    expect(checkLogin(form({ step: "change", email: "", code: "" }))).toEqual({});
    expect(checkLogin(form({ step: "code", email: "asha@example.com", name: " ", code: "123456" }))).toEqual({ name: "Enter your name." });
    expect(checkLogin(form({ step: "send", email: "asha@example.com", name: "", code: "" }))).toEqual({});
    // While typing, no button was pressed yet.
    expect(checkLogin(form({ email: "asha@example.com", code: "1" }))).toHaveProperty("code");
  });
  it("need a product for a return, stars for a review, and the fields of each enquiry", () => {
    const back = { number: "GG7K2M9QXA", reason: "It is damaged", details: "", wants: "refund" };
    expect(checkReturn(form({ ...back, "item-3": "0", "item-4": "0" })).items).toBe("Choose at least one product.");
    expect(checkReturn(form({ ...back, "item-3": "0", "item-4": "2" }))).not.toHaveProperty("items");
    expect(Object.keys(checkReview(form({ title: "", body: "ok", author: "" })))).toEqual(["rating", "body", "author"]);
    expect(Object.keys(checkEnquiry.contact(form({})))).toEqual(["name", "phone", "about", "message"]);
    expect(Object.keys(checkEnquiry.business(form({})))).toEqual(["name", "phone", "company", "space", "city", "message"]);
    expect(Object.keys(checkEnquiry.repair(form({})))).toEqual(["name", "phone", "product", "pincode", "message"]);
  });
});

describe("admin forms", () => {
  it("check two fields together, also when a third one is wrong", () => {
    expect(wrong("addProduct", { design: "", brandId: "1", categoryId: "2", name: "Sofa", sku: "SOFA-1", pricePaise: "500", mrpPaise: "400" })).toEqual({ design: "Enter the design name, such as Mira.", mrpPaise: "The MRP cannot be lower than the price." });
    const coupon = { code: "NEW10", kind: "percent", value: "10", maxDiscountPaise: "", minOrderPaise: "0", title: "", perCustomerLimit: "", totalLimit: "", startsOn: "", endsOn: "", sort: "1" };
    expect(wrong("addCoupon", coupon)).toEqual({});
    expect(wrong("addCoupon", { ...coupon, value: "95", sort: "x" })).toEqual({ value: "Enter a percent from 1 to 90.", sort: "Enter a whole number." });
    expect(wrong("addCoupon", { ...coupon, startsOn: "2027-02-01", endsOn: "2027-01-01" })).toHaveProperty("endsOn");
    expect(wrong("addCoupon", { ...coupon, kind: "flat", value: "500", minOrderPaise: "400" })).toHaveProperty("minOrderPaise");
    expect(wrong("addCoupon", { ...coupon, kind: "flat", value: "500", minOrderPaise: "abc" })).toEqual({ minOrderPaise: "Enter an amount in rupees, such as 12499." });
  });
  it("know when an empty field is wrong", () => {
    const stock = { productId: "1", locationId: "2", reason: "received", quantity: "0", seen: "4", note: "" };
    expect(wrong("changeStock", stock)).toEqual({ quantity: "Enter how many pieces." });
    expect(wrong("changeStock", { ...stock, reason: "counted" })).toEqual({});
    expect(wrong("answerReturn", { id: "1", accept: "no", answer: "" })).toHaveProperty("answer");
    expect(wrong("answerReturn", { id: "1", accept: "yes", answer: "" })).toEqual({});
    expect(wrong("receiveReturn", { id: "1", backOnSale: "yes", locationId: "" })).toHaveProperty("locationId");
    expect(wrong("receiveReturn", { id: "1", backOnSale: "no", locationId: "" })).toEqual({});
    const page = { id: "1", title: "About", slug: "about", summary: "", body: "", form: "" };
    expect(wrong("savePage", page)).toEqual({});
    expect(wrong("savePage", { ...page, isActive: "on" })).toHaveProperty("body");
    expect(wrong("savePage", { ...page, isActive: "on", form: "contact" })).toEqual({});
    expect(wrong("moveMany", { from: "placed" })).toEqual({ number: "Tick at least one order." });
  });
  it("mark every half-filled item of a block", () => {
    expect(wrong("saveBlock-rooms", { title: "Rooms", "title-0": "Bedroom", "href-0": "/collection/bedroom", "text-1": "no title", "title-2": "Study", "href-2": "javascript:alert(1)" })).toEqual({ "title-1": "Enter a title, or empty the whole item.", "href-2": "Choose a page of the shop, such as /collection/sofas." });
    expect(wrong("saveBlock-promises", { "title-0": "Free", "text-3": "only text" })).toEqual({ "title-3": "Enter the promise." });
  });
  it("check settings, logins and new passwords", () => {
    const settings = { sellerName: "Shop", sellerAddress: "1 Road", sellerState: "Gujarat", gstin: "", sellerPhone: "", sellerEmail: "", cashLimitPaise: "0", lowStock: "3", returnDays: "7" };
    expect(wrong("saveSettings", settings)).toEqual({ payCash: "Keep at least one way to pay." });
    expect(wrong("saveSettings", { ...settings, payCash: "on" })).toEqual({});
    expect(Object.keys(checkStaffLogin(form({ email: "x", password: "" })))).toEqual(["email", "password"]);
    expect(checkInvite(form({ token: "t", password: "long enough words", again: "other" }))).toEqual({ again: "The two passwords are not the same." });
    expect(checkInvite(form({ token: "t", password: "short", again: "" }))).toEqual({ password: "Use at least 10 letters or numbers." });
  });
});

describe("every form of the admin", () => {
  const files = (folder: string): string[] => readdirSync(folder, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(folder, f.name)) : f.name.endsWith(".tsx") ? [join(folder, f.name)] : []));
  const code = (path: string) => readFileSync(path, "utf8");
  it("uses the rules of its own action", () => {
    const actions = readdirSync("src/actions/admin").map((f) => code(join("src/actions/admin", f))).join("\n");
    const rules = new Map([...actions.matchAll(/export const (\w+) = staffAction\("[^"]+", f\.(\w+)/g)].map((m) => [m[1]!, m[2]!]));
    const checks = [...code("src/lib/admin-checks.ts").matchAll(/^ {2}(\w+): checkWith\(f\.(\w+)/gm)];
    expect(checks.length).toBeGreaterThan(35);
    for (const [, name, schema] of checks) expect(`${name} ${rules.get(name!)}`).toBe(`${name} ${schema}`);
  });
  it("has rules when it has fields", () => {
    const missing: string[] = [];
    let seen = 0;
    for (const path of [...files("src/app/admin"), ...files("src/components/admin")]) {
      for (const [whole, inside] of code(path).matchAll(/<ActionForm\b([\s\S]*?)<\/ActionForm>/g)) {
        // A button-only form ends with "/>" before the next form with fields begins.
        const last = whole.slice(whole.lastIndexOf("<ActionForm"));
        if (!/<(Field|Select|TextArea|Check|RichArea|PickList|LinkField|\w+Fields|\w+Select|input)\b/.test(last)) continue;
        seen++;
        if (!/\bcheck=/.test(last)) missing.push(`${path}: ${inside!.slice(0, 80)}`);
      }
    }
    expect(seen).toBeGreaterThan(35);
    expect(missing).toEqual([]);
  });
});
