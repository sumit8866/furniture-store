"use client";

import Link from "next/link";
import { useEffect, useTransition } from "react";
import * as actions from "@/actions/cart";
import type { ActionResult } from "@/actions/cart";
import { shop } from "@/config/shop";
import { PINCODE } from "@/lib/delivery";
import { formatPaise } from "@/lib/money";
import { couponCode } from "@/lib/shop-forms";
import type { CartLine, CartView as View } from "@/server/services/cart";
import { useOneField } from "./form";
import { Icon } from "./icons";
import { Dropdown } from "./pickers";
import { ProductImage } from "./product-image";
import { Summary } from "./summary";
import { toast } from "./toaster";

type Run = (work: () => Promise<ActionResult>, onError?: (message: string) => void, done?: string) => void;

export function CartView({ view, coupons }: { view: View; coupons: { code: string; title: string; problem: string | null }[] }) {
  const [pending, start] = useTransition();
  const run: Run = (work, onError = toast, done) => {
    if (pending) return;
    start(async () => {
      const result = await work();
      if (!result.ok) onError(result.error);
      else if (done) toast(done);
    });
  };
  const blocked = view.lines.some((l) => l.problem) || view.delivery?.status === "not-served";

  return (
    <div className="with-side" aria-busy={pending}>
      <ul className="lines">
        {view.lines.map((line) => <Line key={`${line.productId}-${line.years}`} line={line} run={run} />)}
      </ul>
      <aside className="side" aria-label="Price and coupons">
        <CartPincode view={view} run={run} />
        <CouponBox view={view} coupons={coupons} run={run} />
        <Summary totals={view.totals} couponCode={view.coupon?.code ?? null} totalLabel={view.totals.deliveryPaise === null ? "Total without delivery" : "Total"} />
        {blocked ? (
          <p className="side-stop">{view.lines.some((l) => l.problem) ? "Fix the products marked in red to continue." : "Choose a pincode we deliver to, to continue."}</p>
        ) : (
          <Link href="/checkout" className="button button-accent side-go">Go to checkout</Link>
        )}
      </aside>
    </div>
  );
}

function Line({ line, run }: { line: CartLine; run: Run }) {
  const { productId, years, quantity } = line;
  const max = Math.min(line.stock, shop.maxPerProduct);
  const change = (next: { quantity?: number; toYears?: number }) => run(() => actions.changeLine({ productId, years, quantity: next.quantity ?? quantity, toYears: next.toYears ?? years }));
  return (
    <li className="line" data-problem={line.problem !== null}>
      <Link href={`/product/${line.slug}`} className="line-image" tabIndex={-1} aria-hidden="true"><ProductImage src={line.image} alt="" sizes="140px" /></Link>
      <div className="line-text">
        <h2><Link href={`/product/${line.slug}`}>{line.name}</Link></h2>
        <p className="price"><span className="price-now">{formatPaise(line.pricePaise)}</span>{line.mrpPaise > line.pricePaise && <s><span className="sr-only">Old price </span>{formatPaise(line.mrpPaise)}</s>}</p>
        {line.problem && <p className="line-problem">{line.problem}</p>}
        <div className="line-tools">
          <div className="quantity" role="group" aria-label={`Quantity of ${line.name}`}>
            <button type="button" aria-label="One less" disabled={quantity <= 1} onClick={() => change({ quantity: Math.min(quantity - 1, Math.max(max, 1)) })}>−</button>
            <output aria-live="polite">{quantity}</output>
            <button type="button" aria-label="One more" disabled={quantity >= max} onClick={() => change({ quantity: quantity + 1 })}>+</button>
          </div>
          {line.plans.length > 0 && (
            <label className="line-warranty">
              <span className="sr-only">Warranty for {line.name}</span>
              <Dropdown value={line.plans.some((p) => p.years === years) ? years : 0} onChange={(e) => change({ toYears: Number(e.target.value) })}>
                <option value={0}>12-month warranty, included</option>
                {line.plans.map((p) => <option key={p.years} value={p.years}>+{p.years} {p.years === 1 ? "year" : "years"} warranty, {formatPaise(p.pricePaise)} each</option>)}
              </Dropdown>
            </label>
          )}
        </div>
        <div className="line-actions">
          <button type="button" onClick={() => run(() => actions.saveForLater({ productId, years }), undefined, "Moved to your wishlist.")}><Icon name="heart" size={17} /> Save for later</button>
          <button type="button" onClick={() => run(() => actions.changeLine({ productId, years, quantity: 0, toYears: years }), undefined, "Removed from your cart.")}><Icon name="trash" size={17} /> Remove</button>
        </div>
      </div>
      <p className="line-total">{formatPaise((line.pricePaise + line.warrantyPaise) * quantity)}</p>
    </li>
  );
}

function CartPincode({ view, run }: { view: View; run: Run }) {
  const save = (code: string) => {
    run(() => actions.setCartPincode(code), setError);
    try {
      if (PINCODE.test(code)) localStorage.setItem("pincode", code);
    } catch {
      // The cart keeps the pincode even when the browser refuses storage.
    }
  };
  const { value: pincode, setValue: setPincode, error, setError, form } = useOneField(view.pincode ?? "", (code) => (PINCODE.test(code) ? undefined : "Enter a 6-digit pincode, such as 380054."), save);

  // Uses the pincode the shopper already typed on a product page.
  useEffect(() => {
    if (view.pincode) return;
    try {
      const saved = localStorage.getItem("pincode");
      if (!saved || !PINCODE.test(saved)) return;
      setPincode(saved);
      save(saved);
    } catch {
      // No saved pincode, so the shopper types it here.
    }
    // Runs once, when the cart opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const d = view.delivery;
  return (
    <form className="pincode" {...form}>
      <label htmlFor="cart-pincode"><Icon name="pin" size={18} /> Deliver to</label>
      <div>
        <input id="cart-pincode" inputMode="numeric" autoComplete="postal-code" maxLength={6} placeholder="6-digit pincode" value={pincode} aria-invalid={error !== ""} aria-describedby="cart-pincode-result" onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))} />
        <button type="submit">{view.pincode ? "Change" : "Check"}</button>
      </div>
      <p id="cart-pincode-result" role="status" data-kind={error || d?.status === "not-served" ? "error" : "done"}>
        {error || (d?.status === "ok" ? <><b>By {d.label}</b> to {d.place || d.pincode}</> : d ? `We do not deliver to ${d.place || d.pincode} yet.` : "")}
      </p>
    </form>
  );
}

function CouponBox({ view, coupons, run }: { view: View; coupons: { code: string; title: string; problem: string | null }[]; run: Run }) {
  const apply = (value: string) => {
    setError("");
    run(() => actions.applyCoupon(value), setError, `Coupon ${value.trim().toUpperCase()} is on.`);
  };
  const { value: code, setValue: setCode, error, setError, form } = useOneField("", (typed) => couponCode.safeParse(typed).error?.issues[0]?.message, apply);
  const used = view.coupon;
  return (
    <section className="coupon" aria-label="Coupons">
      {used ? (
        <div className="coupon-used" data-off={used.problem !== null}>
          <Icon name="tag" size={20} />
          <p><b>{used.code}</b>{used.problem ?? used.title}</p>
          <button type="button" onClick={() => run(actions.removeCoupon)}>Remove<span className="sr-only"> coupon {used.code}</span></button>
        </div>
      ) : (
        <form {...form}>
          <label htmlFor="coupon">Coupon code</label>
          <div className="join">
            <input id="coupon" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={30} value={code} aria-invalid={error !== ""} aria-describedby="coupon-error" onChange={(e) => setCode(e.target.value)} />
            <button type="submit">Apply</button>
          </div>
        </form>
      )}
      <p id="coupon-error" className="field-error" role="status">{error}</p>
      {coupons.length > 0 && (
        <details className="fold">
          <summary>See all coupons ({coupons.length})</summary>
          <ul>
            {coupons.map((c) => (
              <li key={c.code}>
                <p><b>{c.code}</b>{c.title}{c.problem && <small>{c.problem}</small>}</p>
                {used?.code === c.code ? <span>Added</span> : !c.problem && <button type="button" onClick={() => apply(c.code)}>Apply<span className="sr-only"> {c.code}</span></button>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

export function MoveToCart({ productId, inStock }: { productId: number; inStock: boolean }) {
  const [pending, start] = useTransition();
  if (!inStock) return <p className="wish-out">Sold out for now</p>;
  return (
    <button type="button" className="button button-line" disabled={pending} onClick={() => start(async () => { const r = await actions.moveToCart({ productId }); toast(r.ok ? "Moved to your cart." : r.error, { href: "/cart", label: "View cart" }); })}>
      Move to cart
    </button>
  );
}
