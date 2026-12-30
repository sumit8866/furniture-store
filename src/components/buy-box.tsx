"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { addToCart } from "@/actions/cart";
import { shop } from "@/config/shop";
import { PINCODE } from "@/lib/delivery";
import { formatPaise } from "@/lib/money";
import type { DeliveryResult } from "@/lib/types";
import { useOneField } from "./form";
import { Icon } from "./icons";
import { toast } from "./toaster";
import { WishButton } from "./wish";

export function BuyBox({ productId, name, pricePaise, stock, plans }: { productId: number; name: string; pricePaise: number; stock: number; plans: { years: number; pricePaise: number }[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const max = Math.min(stock, shop.maxPerProduct);
  const [quantity, setQuantity] = useState(1);
  const [years, setYears] = useState(0);
  const [barOpen, setBarOpen] = useState(false);
  const actions = useRef<HTMLDivElement>(null);
  const plan = plans.find((p) => p.years === years);
  const total = (pricePaise + (plan?.pricePaise ?? 0)) * quantity;

  const add = (then: "stay" | "checkout") => {
    if (pending) return;
    start(async () => {
      const result = await addToCart({ productId, years, quantity, mode: then === "checkout" ? "set" : "add" });
      if (!result.ok) toast(result.error, { href: "/cart", label: "View cart" });
      else if (then === "checkout") router.push("/checkout");
      else toast(quantity === 1 ? "Added to your cart." : `${quantity} added to your cart.`, { href: "/cart", label: "View cart" });
    });
  };

  useEffect(() => {
    if (!actions.current) return;
    const watcher = new IntersectionObserver(([entry]) => setBarOpen(!entry!.isIntersecting && entry!.boundingClientRect.top < 0));
    watcher.observe(actions.current);
    return () => watcher.disconnect();
  }, []);

  if (stock === 0)
    return (
      <div className="sold-out">
        <b>This colour or size is sold out</b>
        <p>Pick another option above, or save it and look again later.</p>
        <WishButton productId={productId} name={name} className="button button-line" text />
      </div>
    );

  return (
    <>
      {plans.length > 0 && (
        <fieldset className="plans">
          <legend>Extra warranty</legend>
          <label><input type="radio" name="plan" checked={years === 0} onChange={() => setYears(0)} /><span>12 months<small>Included</small></span></label>
          {plans.map((p) => (
            <label key={p.years}><input type="radio" name="plan" checked={years === p.years} onChange={() => setYears(p.years)} /><span>+{p.years} {p.years === 1 ? "year" : "years"}<small>{formatPaise(p.pricePaise)}</small></span></label>
          ))}
        </fieldset>
      )}
      <div className="buy" ref={actions} aria-busy={pending}>
        <div className="quantity" role="group" aria-label="Quantity">
          <button type="button" aria-label="One less" disabled={quantity <= 1} onClick={() => setQuantity(quantity - 1)}>−</button>
          <output aria-live="polite">{quantity}</output>
          <button type="button" aria-label="One more" disabled={quantity >= max} onClick={() => setQuantity(quantity + 1)}>+</button>
        </div>
        <button type="button" className="button button-line" onClick={() => add("stay")}>Add to cart</button>
        <button type="button" className="button button-accent" onClick={() => add("checkout")}>Buy now</button>
        <WishButton productId={productId} name={name} className="icon-button wish" />
      </div>
      <p className="buy-note">
        {stock <= 3 ? <b className="low">Only {stock} left</b> : <span>In stock</span>}
        {(quantity > 1 || plan) && <span>Total {formatPaise(total)}</span>}
      </p>
      <div className="sticky" data-open={barOpen} inert={!barOpen}>
        <div className="wrap"><span><b>{name}</b>{formatPaise(total)}</span><button type="button" className="button button-accent" onClick={() => add("stay")}>Add to cart</button></div>
      </div>
    </>
  );
}

export function PincodeCheck({ slug }: { slug: string }) {
  const [state, setState] = useState<{ kind: "idle" | "loading" } | { kind: "done"; result: DeliveryResult }>({ kind: "idle" });
  const latest = useRef(0);

  const check = async (code: string) => {
    const turn = ++latest.current;
    setState({ kind: "loading" });
    try {
      const res = await fetch(`/api/delivery?${new URLSearchParams({ pincode: code, product: slug })}`);
      const data = await res.json();
      if (turn !== latest.current) return;
      if (!res.ok) return fail(data.error);
      setState({ kind: "done", result: data });
      try {
        localStorage.setItem("pincode", code);
      } catch {
        // The check still works when the browser refuses storage.
      }
    } catch {
      if (turn === latest.current) fail("The check did not work. Look at your connection and try again.");
    }
  };
  const { value: pincode, setValue: setPincode, error, setError, form } = useOneField("", (code) => (PINCODE.test(code) ? undefined : "Enter a 6-digit pincode, such as 380054."), check);
  const fail = (message: string) => {
    setState({ kind: "idle" });
    setError(message);
  };

  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem("pincode");
    } catch {
      return;
    }
    if (!saved || !PINCODE.test(saved)) return;
    setPincode(saved);
    void check(saved);
    // Runs once for each product.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const result = state.kind === "done" ? state.result : null;
  return (
    <form className="pincode" {...form}>
      <label htmlFor="pincode"><Icon name="pin" size={18} /> Delivery date</label>
      <div>
        <input id="pincode" inputMode="numeric" autoComplete="postal-code" maxLength={6} placeholder="6-digit pincode" value={pincode} aria-invalid={error !== ""} aria-describedby="pincode-result" onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))} />
        <button type="submit" disabled={state.kind === "loading"}>{state.kind === "loading" ? "Checking" : "Check"}</button>
      </div>
      <p id="pincode-result" role="status" data-kind={error ? "error" : state.kind}>
        {error}
        {!error && result?.status === "ok" && <><b>Delivery by {result.label}</b> to {result.place || result.pincode}. {result.chargePaise === 0 ? "Free delivery." : `Delivery costs ${formatPaise(result.chargePaise)}.`} Installation is free.</>}
        {!error && result?.status === "not-served" && <>We do not deliver to {result.place || result.pincode} yet.</>}
      </p>
    </form>
  );
}

export function ShareButton({ title }: { title: string }) {
  const share = async () => {
    const url = window.location.origin + window.location.pathname;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(url);
        toast("Link copied.");
      }
    } catch (error) {
      if ((error as Error).name !== "AbortError") toast("Your browser blocked sharing. Copy the link from the address bar.");
    }
  };
  return <button type="button" className="icon-button" aria-label="Share this product" onClick={share}><Icon name="share" size={20} /></button>;
}
