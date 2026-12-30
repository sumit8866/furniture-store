import { formatPaise } from "./money";

/* All price rules in one place. No database here, so every rule is easy to test. */

export type PricedLine = { pricePaise: number; mrpPaise: number; warrantyPaise: number; quantity: number };

export type CouponRule = {
  code: string;
  title: string;
  kind: "flat" | "percent" | "delivery";
  value: number;
  maxDiscountPaise: number | null;
  minOrderPaise: number;
  startsAt: Date | null;
  endsAt: Date | null;
  isActive: boolean;
};

export type Totals = {
  count: number;
  mrpPaise: number;
  /** Products at today's price, without warranty, delivery or coupon. */
  itemsPaise: number;
  warrantyPaise: number;
  couponPaise: number;
  /** Null until we know the pincode. */
  deliveryPaise: number | null;
  totalPaise: number;
};

const sum = (lines: PricedLine[], pick: (line: PricedLine) => number) => lines.reduce((total, line) => total + pick(line) * line.quantity, 0);

/** Why a coupon cannot be used right now, or null when it can. */
export function couponProblem(coupon: CouponRule, itemsPaise: number, now: Date): string | null {
  if (!coupon.isActive || (coupon.endsAt && coupon.endsAt <= now)) return "This coupon has ended.";
  if (coupon.startsAt && coupon.startsAt > now) return "This coupon has not started yet.";
  if (itemsPaise < coupon.minOrderPaise) return `Add products worth ${formatPaise(coupon.minOrderPaise - itemsPaise)} more to use this coupon.`;
  return null;
}

/** How much a coupon takes off. Percent coupons round down to a full rupee. */
export function couponValue(coupon: CouponRule, itemsPaise: number, deliveryPaise: number | null) {
  if (coupon.kind === "delivery") return deliveryPaise ?? 0;
  if (coupon.kind === "flat") return Math.min(coupon.value, itemsPaise);
  const off = Math.floor((itemsPaise * coupon.value) / 100 / 100) * 100;
  return Math.min(off, coupon.maxDiscountPaise ?? off);
}

export function addUp(lines: PricedLine[], coupon: CouponRule | null, deliveryPaise: number | null): Totals {
  const itemsPaise = sum(lines, (l) => l.pricePaise);
  const warrantyPaise = sum(lines, (l) => l.warrantyPaise);
  const couponPaise = coupon ? couponValue(coupon, itemsPaise, deliveryPaise) : 0;
  return {
    count: lines.reduce((n, l) => n + l.quantity, 0),
    mrpPaise: sum(lines, (l) => l.mrpPaise),
    itemsPaise,
    warrantyPaise,
    couponPaise,
    deliveryPaise,
    totalPaise: itemsPaise + warrantyPaise + (deliveryPaise ?? 0) - couponPaise,
  };
}

/** A clear sentence for shoppers, made from the rules, so the words and the discount always agree. */
export function couponTitle(c: Pick<CouponRule, "kind" | "value" | "maxDiscountPaise" | "minOrderPaise"> & { firstOrderOnly: boolean }) {
  const what = c.kind === "delivery" ? "Free delivery" : c.kind === "flat" ? `${formatPaise(c.value)} off` : `${c.value}% off`;
  const where = c.firstOrderOnly ? (c.kind === "delivery" ? " on your first order" : " your first order") : c.minOrderPaise > 0 ? (c.kind === "delivery" ? " on orders" : " orders") : c.kind === "delivery" ? " on every order" : " every order";
  return `${what}${where}${c.minOrderPaise > 0 ? ` above ${formatPaise(c.minOrderPaise)}` : ""}${c.kind === "percent" && c.maxDiscountPaise ? `, up to ${formatPaise(c.maxDiscountPaise)}` : ""}`;
}
