"use client";

import { createContext, useContext, useOptimistic, useTransition } from "react";
import { setWish } from "@/actions/cart";
import { Icon } from "./icons";
import { toast } from "./toaster";

const Wished = createContext<readonly number[]>([]);

/** Tells every heart on the page which products are saved. */
export function WishProvider({ ids, children }: { ids: number[]; children: React.ReactNode }) {
  return <Wished.Provider value={ids}>{children}</Wished.Provider>;
}

export function WishButton({ productId, name, className, text = false }: { productId: number; name: string; className?: string; text?: boolean }) {
  const saved = useContext(Wished).includes(productId);
  const [shown, setShown] = useOptimistic(saved);
  const [, start] = useTransition();
  const toggle = () =>
    start(async () => {
      setShown(!shown);
      const result = await setWish({ productId, saved: !shown });
      if (!result.ok) toast(result.error);
      else if (!shown) toast("Saved to your wishlist.", { href: "/wishlist", label: "View wishlist" });
    });
  return (
    <button type="button" className={className} aria-pressed={shown} aria-label={text ? undefined : `Save ${name} to wishlist`} onClick={toggle}>
      <Icon name="heart" className="heart" />
      {text && (shown ? "Saved" : "Save to wishlist")}
    </button>
  );
}
