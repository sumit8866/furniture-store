"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { formatPaise } from "@/lib/money";
import type { Suggestions } from "@/lib/types";
import { Icon } from "./icons";
import { ProductImage } from "./product-image";

export function SearchBox() {
  const router = useRouter();
  const pathname = usePathname();
  const listId = useId();
  const root = useRef<HTMLFormElement>(null);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [data, setData] = useState<Suggestions | null>(null);

  const query = text.trim();
  useEffect(() => {
    if (query.length < 2) return setData(null);
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search/suggest?q=${encodeURIComponent(query)}`, { signal: stop.signal });
        if (res.ok) {
          setData(await res.json());
          setActive(-1);
        }
      } catch {
        // A newer key press replaced this request, or the network failed. Pressing Enter still searches.
      }
    }, 160);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [query]);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const away = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, []);

  const links = useMemo(() => (data ? [...data.categories, ...data.designs, ...data.products].map((x) => x.href) : []), [data]);
  const shown = open && links.length > 0;
  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };
  const option = (index: number) => ({ id: `${listId}-${index}`, role: "option", "aria-selected": index === active, tabIndex: -1, onClick: () => setOpen(false) }) as const;
  const firstDesign = data?.categories.length ?? 0;
  const firstProduct = firstDesign + (data?.designs.length ?? 0);

  return (
    <form
      ref={root}
      className="search"
      role="search"
      action="/search"
      onSubmit={(e) => {
        e.preventDefault();
        const picked = shown ? links[active] : undefined;
        if (picked) go(picked);
        else if (query) go(`/search?q=${encodeURIComponent(query)}`);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
        if (!shown || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
        e.preventDefault();
        setActive((i) => (e.key === "ArrowDown" ? (i + 1) % links.length : (i <= 0 ? links.length : i) - 1));
      }}
    >
      <input
        type="search"
        name="q"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder="Search sofas, beds, shoe racks"
        aria-label="Search the store"
        role="combobox"
        aria-expanded={shown}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={shown && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        maxLength={80}
      />
      <button type="submit" aria-label="Search"><Icon name="search" size={20} /></button>
      <div className="suggest" id={listId} role="listbox" aria-label="Suggestions" hidden={!shown}>
        {data && shown && (
          <>
            {data.categories.length > 0 && <p aria-hidden="true">Categories</p>}
            {data.categories.map((c, i) => <Link key={c.href} href={c.href} className="suggest-text" {...option(i)}>{c.name}</Link>)}
            {data.designs.length > 0 && <p aria-hidden="true">Designs</p>}
            {data.designs.map((d, i) => <Link key={d.href} href={d.href} className="suggest-text" {...option(firstDesign + i)}>{d.name}</Link>)}
            {data.products.length > 0 && <p aria-hidden="true">Products</p>}
            {data.products.map((p, i) => (
              <Link key={p.href} href={p.href} className="suggest-product" {...option(firstProduct + i)}>
                <ProductImage src={p.image} alt="" />
                <span>{p.name}</span>
                <b>{formatPaise(p.pricePaise)}</b>
              </Link>
            ))}
          </>
        )}
      </div>
    </form>
  );
}
