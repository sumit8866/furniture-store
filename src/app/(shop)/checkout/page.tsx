import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AddressForm } from "@/components/address-form";
import { AddressText } from "@/components/address-text";
import { PayForm } from "@/components/checkout-form";
import { ProductImage } from "@/components/product-image";
import { Summary } from "@/components/summary";
import { getDb } from "@/server/db/client";
import { isTestMode } from "@/server/secrets";
import { findCart, viewCart } from "@/server/services/cart";
import { listAddresses } from "@/server/services/customers";
import { getSettings } from "@/server/services/settings";
import { needCustomer } from "@/server/session";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

type Props = { searchParams: Promise<{ address?: string | string[]; edit?: string | string[] }> };

export default async function CheckoutPage({ searchParams }: Props) {
  const { address: wanted, edit } = await searchParams;
  const customer = await needCustomer(typeof wanted === "string" && /^\d+$/.test(wanted) ? `/checkout?address=${wanted}` : "/checkout");
  const [cart, addresses, rules] = await Promise.all([findCart(getDb(), { customerId: customer.id }), listAddresses(customer.id), getSettings()]);
  const editing = addresses.find((a) => String(a.id) === edit);
  const adding = addresses.length === 0 || wanted === "new";
  const chosen = adding || editing ? null : (addresses.find((a) => String(a.id) === wanted) ?? addresses[0]!);
  const view = await viewCart(getDb(), cart, { pincode: chosen?.pincode });
  if (view.lines.length === 0 || view.lines.some((l) => l.problem)) redirect("/cart");
  const served = view.delivery?.status === "ok";

  return (
    <div className="wrap page">
      <h1>Checkout</h1>
      <div className="with-side">
        <ol className="steps">
          <li>
            <h2>Delivery address</h2>
            {adding || editing ? (
              <AddressForm key={editing?.id ?? "new"} address={editing} start={{ name: customer.name, phone: customer.phone, pincode: cart?.pincode ?? "" }} from="checkout" back={addresses.length ? "/checkout" : undefined} />
            ) : (
              <>
                <ul className="choices">
                  {addresses.map((a) => (
                    <li key={a.id} data-on={a.id === chosen?.id}>
                      <Link href={`/checkout?address=${a.id}`} replace scroll={false} aria-current={a.id === chosen?.id ? "true" : undefined}><AddressText address={a} kind={a.kind} /></Link>
                      <Link href={`/checkout?edit=${a.id}`} scroll={false} className="text-link choice-edit">Edit<span className="sr-only"> address of {a.name}, {a.city}</span></Link>
                    </li>
                  ))}
                </ul>
                <Link href="/checkout?address=new" scroll={false} className="text-link">Add a new address</Link>
              </>
            )}
          </li>
          <li>
            <h2>Delivery date</h2>
            {!chosen ? <p className="soft">Save the address to see the date.</p> : view.delivery?.status === "ok" ? (
              <p><b>By {view.delivery.label}.</b> Everything arrives together, and our team builds it in your room for free.</p>
            ) : (
              <p className="field-error">We do not deliver to {chosen.pincode} yet. Choose another address.</p>
            )}
          </li>
          <li>
            <h2>Payment</h2>
            {chosen && served ? (
              <PayForm addressId={chosen.id} totalPaise={view.totals.totalPaise} checkoutKey={randomUUID()} online={isTestMode() && rules.payOnline} cash={rules.payCash} cashLimitPaise={rules.cashLimitPaise} />
            ) : <p className="soft">Choose an address we deliver to first.</p>}
          </li>
        </ol>
        <aside className="side" aria-label="Order summary">
          <div className="side-head"><h2>Your order</h2><Link href="/cart" className="text-link">Change cart</Link></div>
          <ul className="mini-lines">
            {view.lines.map((l) => (
              <li key={`${l.productId}-${l.years}`}>
                <ProductImage src={l.image} alt="" sizes="60px" />
                <span>{l.name}<small>{l.quantity} {l.quantity === 1 ? "piece" : "pieces"}{l.years > 0 && `, +${l.years} ${l.years === 1 ? "year" : "years"} warranty`}</small></span>
              </li>
            ))}
          </ul>
          {view.coupon?.problem && <p className="field-error">{view.coupon.code} is not used. {view.coupon.problem}</p>}
          <Summary totals={view.totals} couponCode={view.coupon?.code ?? null} totalLabel={view.totals.deliveryPaise === null ? "Total without delivery" : "Total"} />
        </aside>
      </div>
    </div>
  );
}
