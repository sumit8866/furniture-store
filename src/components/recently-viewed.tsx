"use client";

import { useEffect, useState } from "react";
import type { ProductCard } from "@/lib/types";
import { ProductRow } from "./product-row";

const KEY = "recently-viewed";
const MAX = 10;

function read(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(saved) ? saved.filter((s): s is string => typeof s === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}

/** Shows products seen earlier in this browser. Give it the current product to remember it too. */
export function RecentlyViewed({ current }: { current?: string }) {
  const [items, setItems] = useState<ProductCard[]>([]);

  useEffect(() => {
    const seen = read();
    if (current) {
      try {
        localStorage.setItem(KEY, JSON.stringify([current, ...seen.filter((s) => s !== current)].slice(0, MAX)));
      } catch {
        // Private windows can refuse storage. The page works without it.
      }
    }
    const others = seen.filter((s) => s !== current);
    if (others.length === 0) return setItems([]);
    const stop = new AbortController();
    fetch(`/api/products?slugs=${others.map(encodeURIComponent).join(",")}`, { signal: stop.signal })
      .then((res) => (res.ok ? res.json() : { items: [] }))
      .then((data: { items: ProductCard[] }) => setItems(data.items))
      .catch(() => {});
    return () => stop.abort();
  }, [current]);

  return <ProductRow title="Recently viewed" items={items} />;
}
