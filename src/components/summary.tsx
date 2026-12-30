import { formatPaise } from "@/lib/money";
import type { Totals } from "@/lib/pricing";

/** The price list used in the cart, the checkout and on an order. */
export function Summary({ totals: t, couponCode, totalLabel = "Total" }: { totals: Omit<Totals, "count">; couponCode: string | null; totalLabel?: string }) {
  const off = t.mrpPaise - t.itemsPaise;
  const saved = off + t.couponPaise;
  return (
    <>
      <dl className="summary">
        <div><dt>Price (MRP)</dt><dd>{formatPaise(t.mrpPaise)}</dd></div>
        {off > 0 && <div data-good><dt>Discount</dt><dd>− {formatPaise(off)}</dd></div>}
        {t.warrantyPaise > 0 && <div><dt>Extra warranty</dt><dd>{formatPaise(t.warrantyPaise)}</dd></div>}
        <div><dt>Delivery</dt><dd>{t.deliveryPaise === null ? "Add your pincode" : t.deliveryPaise === 0 ? "Free" : formatPaise(t.deliveryPaise)}</dd></div>
        <div><dt>Installation</dt><dd>Free</dd></div>
        {t.couponPaise > 0 && <div data-good><dt>Coupon {couponCode}</dt><dd>− {formatPaise(t.couponPaise)}</dd></div>}
        <div className="summary-total"><dt>{totalLabel}</dt><dd>{formatPaise(t.totalPaise)}</dd></div>
      </dl>
      <p className="summary-note">{saved > 0 && <b>You save {formatPaise(saved)}. </b>}Prices include all taxes.</p>
    </>
  );
}
