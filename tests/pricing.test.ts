import { describe, expect, it } from "vitest";
import { addressForm, phoneField, readForm, safeNext } from "@/lib/forms";
import { addUp, couponProblem, couponValue, type CouponRule } from "@/lib/pricing";
import { formatDate, formatTime } from "@/lib/dates";

const now = new Date("2026-12-26T06:00:00Z");
const coupon = (more: Partial<CouponRule>): CouponRule => ({ code: "X", title: "X", kind: "flat", value: 50000, maxDiscountPaise: null, minOrderPaise: 0, startsAt: null, endsAt: null, isActive: true, ...more });
const lines = [
  { pricePaise: 3499900, mrpPaise: 5499900, warrantyPaise: 99900, quantity: 2 },
  { pricePaise: 449900, mrpPaise: 699900, warrantyPaise: 0, quantity: 1 },
];

describe("prices", () => {
  it("adds up products, warranty, delivery and coupon", () => {
    expect(addUp(lines, coupon({}), 49900)).toEqual({ count: 3, mrpPaise: 11699700, itemsPaise: 7449700, warrantyPaise: 199800, couponPaise: 50000, deliveryPaise: 49900, totalPaise: 7649400 });
    expect(addUp([], null, null).totalPaise).toBe(0);
  });
  it("keeps delivery unknown until there is a pincode", () => {
    const t = addUp(lines, null, null);
    expect(t.deliveryPaise).toBeNull();
    expect(t.totalPaise).toBe(7649500);
  });
  it("rounds a percent coupon down to a full rupee and respects its limit", () => {
    expect(couponValue(coupon({ kind: "percent", value: 10 }), 449900, null)).toBe(44900);
    expect(couponValue(coupon({ kind: "percent", value: 10, maxDiscountPaise: 20000 }), 449900, null)).toBe(20000);
  });
  it("takes off only the delivery charge for a delivery coupon", () => {
    expect(couponValue(coupon({ kind: "delivery" }), 449900, 99900)).toBe(99900);
    expect(couponValue(coupon({ kind: "delivery" }), 449900, null)).toBe(0);
  });
  it("never takes off more than the products cost", () => {
    expect(couponValue(coupon({ value: 900000 }), 449900, 0)).toBe(449900);
  });
  it("explains why a coupon does not work", () => {
    expect(couponProblem(coupon({}), 1, now)).toBeNull();
    expect(couponProblem(coupon({ isActive: false }), 1, now)).toMatch(/ended/);
    expect(couponProblem(coupon({ endsAt: now }), 1, now)).toMatch(/ended/);
    expect(couponProblem(coupon({ startsAt: new Date(now.getTime() + 1) }), 1, now)).toMatch(/not started/);
    expect(couponProblem(coupon({ minOrderPaise: 1000000 }), 449900, now)).toBe("Add products worth ₹5,501 more to use this coupon.");
  });
});

describe("forms", () => {
  it("reads phone numbers the way people type them", () => {
    for (const text of ["9876543210", "+91 98765 43210", "919876543210", "09876543210", "98765-43210"]) expect(phoneField.parse(text)).toBe("9876543210");
    for (const text of ["", "12345", "5876543210", "98765432101", "+1 9876543210", "98765４3210"]) expect(phoneField.safeParse(text).success, text).toBe(false);
  });
  it("gives one message for each wrong field and keeps what was typed", () => {
    const form = new FormData();
    form.set("name", " ");
    form.set("phone", "123");
    form.set("line1", "A\u0000B");
    form.set("state", "Atlantis");
    const result = readForm(addressForm, form);
    expect("state" in result && Object.keys(result.state.fields!).sort()).toEqual(["city", "kind", "line1", "name", "phone", "pincode", "state"]);
    expect("state" in result && result.state.values!.phone).toBe("123");
  });
  it("only sends people to pages of this shop after login", () => {
    expect(safeNext("/checkout?address=3")).toBe("/checkout?address=3");
    for (const bad of ["//evil.example", "/\\evil.example", "https://evil.example", "javascript:alert(1)", "/a\nb", "", null, ["/x"]]) expect(safeNext(bad), String(bad)).toBe("/account");
  });
  it("shows Indian time", () => {
    expect(formatTime(new Date("2026-12-26T20:00:00Z"))).toMatch(/^27 Dec,? 1:30\sam$/i);
    expect(formatDate(new Date("2026-12-26T20:00:00Z"))).toBe("27 Dec 2026");
  });
});
