"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ProductCard as Card } from "@/lib/types";
import { Icon } from "./icons";
import { ProductCard } from "./product-card";

/** A sideways list of products. It scrolls by touch, by wheel or with the arrow buttons. */
export function ProductRow({ title, items, href }: { title: string; items: Card[]; href?: string }) {
  const track = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const update = () => setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 });
    update();
    el.addEventListener("scroll", update, { passive: true });
    const watcher = new ResizeObserver(update);
    watcher.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      watcher.disconnect();
    };
  }, [items]);

  if (items.length === 0) return null;
  const move = (way: number) => track.current?.scrollBy({ left: way * track.current.clientWidth * 0.8, behavior: "smooth" });

  return (
    <section className="section wrap" aria-label={title}>
      <div className="section-head">
        <h2>{title}</h2>
        <div className="row-tools">
          {href && <Link href={href} className="text-link">See all</Link>}
          {!(edge.start && edge.end) && (
            <span className="arrows">
              <button type="button" onClick={() => move(-1)} disabled={edge.start} aria-label={`${title}: back`}><Icon name="left" size={18} /></button>
              <button type="button" onClick={() => move(1)} disabled={edge.end} aria-label={`${title}: next`}><Icon name="right" size={18} /></button>
            </span>
          )}
        </div>
      </div>
      <ul className="row-track" ref={track}>
        {items.map((p) => <li key={p.id}><ProductCard product={p} /></li>)}
      </ul>
    </section>
  );
}
