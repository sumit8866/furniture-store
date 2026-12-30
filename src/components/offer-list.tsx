"use client";

import { formatPaise } from "@/lib/money";
import { Icon } from "./icons";
import { toast } from "./toaster";

type Offer = { title: string; code: string | null; minOrderPaise: number };

export function OfferList({ offers }: { offers: Offer[] }) {
  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast(`${code} copied. Use it in your cart.`);
    } catch {
      toast(`Your browser blocked copying. The code is ${code}.`);
    }
  };
  return (
    <ul className="offers">
      {offers.map((o) => (
        <li key={o.title}>
          <Icon name="tag" size={20} />
          <span><b>{o.title}</b>{!o.code && `On orders above ${formatPaise(o.minOrderPaise)}`}{o.code && <button type="button" onClick={() => copy(o.code!)}>Copy code {o.code}</button>}</span>
        </li>
      ))}
    </ul>
  );
}
