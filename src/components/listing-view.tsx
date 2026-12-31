"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { countActive, listingParams, SORTS, togglePick, type ListingQuery, type Sort } from "@/lib/listing";
import { formatPaise } from "@/lib/money";
import type { Facets, ProductCard as Card } from "@/lib/types";
import { Icon } from "./icons";
import { Dropdown } from "./pickers";
import { ProductCard } from "./product-card";

type Result = { items: Card[]; total: number; pages: number };

type Props = Result & {
  /** Page address without filters, and the fixed part of its query, such as { q: "sofa" }. */
  path: string;
  fixed: Record<string, string>;
  /** The same fixed part, as the products API wants it. */
  api: Record<string, string>;
  query: ListingQuery;
  facets: Facets;
};

function join(fixed: Record<string, string>, query: ListingQuery) {
  const params = new URLSearchParams(fixed);
  listingParams(query).forEach((value, key) => params.append(key, value));
  return params.toString();
}

export function ListingView({ path, fixed, api, query, facets, ...first }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(query);
  const drawer = useRef<HTMLDialogElement>(null);
  const top = useRef<HTMLDivElement>(null);

  const href = (q: ListingQuery) => {
    const text = join(fixed, q);
    return text ? `${path}?${text}` : path;
  };
  const apply = (next: ListingQuery) =>
    startTransition(() => {
      setShown(next);
      router.push(href({ ...next, page: 1 }), { scroll: false });
      if (top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView();
    });
  const clear = () => apply({ ...query, picks: {}, minRupees: null, maxRupees: null, discount: null, includeSoldOut: false, page: 1 });

  const active = countActive(shown);
  const label = (key: string, value: string) => facets.groups.find((g) => g.key === key)?.values.find((v) => v.value === value)?.label ?? value;
  const chips = [
    ...Object.entries(shown.picks).flatMap(([key, values]) => values.map((v) => ({ key: `${key}-${v}`, text: label(key, v), next: togglePick(shown, key, v) }))),
    ...(shown.minRupees !== null || shown.maxRupees !== null ? [{ key: "price", text: priceText(shown), next: { ...shown, minRupees: null, maxRupees: null } }] : []),
    ...(shown.discount !== null ? [{ key: "discount", text: `${shown.discount}% off or more`, next: { ...shown, discount: null } }] : []),
    ...(shown.includeSoldOut ? [{ key: "stock", text: "With sold out", next: { ...shown, includeSoldOut: false } }] : []),
  ];
  const panel = <FilterPanel query={shown} facets={facets} apply={apply} />;

  return (
    <div className="listing wrap" ref={top}>
      <aside className="filters" aria-label="Filters">
        <div className="filters-head"><h2>Filters</h2>{active > 0 && <button type="button" className="text-link" onClick={clear}>Clear all</button>}</div>
        {panel}
      </aside>

      <div className="results">
        <div className="toolbar">
          <p role="status">{first.total === 1 ? "1 product" : `${first.total} products`}</p>
          <button type="button" className="button button-line filter-open" onClick={() => drawer.current?.showModal()}><Icon name="filter" size={18} /> Filters{active > 0 && ` (${active})`}</button>
          <label className="sort">
            <span>Sort by</span>
            <Dropdown value={shown.sort} onChange={(e) => apply({ ...shown, sort: e.target.value as Sort })}>
              {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </Dropdown>
          </label>
        </div>

        {chips.length > 0 && (
          <ul className="chips" aria-label="Chosen filters">
            {chips.map((c) => <li key={c.key}><button type="button" onClick={() => apply(c.next)} aria-label={`Remove ${c.text}`}>{c.text}<Icon name="close" size={13} /></button></li>)}
          </ul>
        )}

        <div className="results-body" data-pending={pending} aria-busy={pending}>
          {first.items.length === 0 ? (
            <div className="empty">
              <h2>No products match these filters</h2>
              <p>Remove a filter, or include sold-out products.</p>
              <div className="empty-actions">
                {active > 0 && <button type="button" className="button" onClick={clear}>Clear all filters</button>}
                {!shown.includeSoldOut && facets.soldOut > 0 && <button type="button" className="button button-line" onClick={() => apply({ ...shown, includeSoldOut: true })}>Show sold out ({facets.soldOut})</button>}
              </div>
            </div>
          ) : (
            <Grid key={href({ ...query, page: 1 }) + query.page} first={first} startPage={query.page} cacheKey={href(query)} api={(page) => `/api/products?${join(api, { ...query, page })}`} href={(page) => href({ ...query, page })} />
          )}
        </div>
      </div>

      <dialog ref={drawer} className="drawer drawer-right" aria-label="Filters" onClick={(e) => e.target === e.currentTarget && drawer.current?.close()}>
        <div className="drawer-inner">
          <div className="drawer-head"><b>Filters</b><button type="button" className="icon-button" aria-label="Close filters" onClick={() => drawer.current?.close()}><Icon name="close" /></button></div>
          <div className="drawer-scroll">{panel}</div>
          <div className="drawer-actions">
            <button type="button" className="button button-line" onClick={clear} disabled={active === 0}>Clear all</button>
            <button type="button" className="button" onClick={() => drawer.current?.close()}>{pending ? "Updating" : `Show ${first.total}`}</button>
          </div>
        </div>
      </dialog>
    </div>
  );
}

function priceText({ minRupees: min, maxRupees: max }: ListingQuery) {
  if (min !== null && max !== null) return `${formatPaise(min * 100)} to ${formatPaise(max * 100)}`;
  return min !== null ? `${formatPaise(min * 100)} and above` : `Up to ${formatPaise(max! * 100)}`;
}

function FilterPanel({ query, facets, apply }: { query: ListingQuery; facets: Facets; apply: (q: ListingQuery) => void }) {
  return (
    <div className="filter-groups">
      {facets.groups.map((group, i) => (
        <details key={group.key} open={i < 4 || !!query.picks[group.key]}>
          <summary>{group.label}</summary>
          <ul>
            {group.values.map((v) => {
              const checked = query.picks[group.key]?.includes(v.value) ?? false;
              return (
                <li key={v.value}>
                  <label className="tick" data-empty={v.count === 0}>
                    <input type="checkbox" checked={checked} disabled={v.count === 0 && !checked} onChange={() => apply(togglePick(query, group.key, v.value))} />
                    <span>{v.label}</span><small>{v.count}</small>
                  </label>
                </li>
              );
            })}
          </ul>
        </details>
      ))}

      <details open>
        <summary>Price</summary>
        <PriceForm key={`${query.minRupees}-${query.maxRupees}`} query={query} facets={facets} apply={apply} />
      </details>

      {facets.discounts.length > 0 && (
        <details open={query.discount !== null}>
          <summary>Discount</summary>
          <ul>
            {facets.discounts.map((d) => (
              <li key={d.percent}>
                <label className="tick">
                  <input type="checkbox" checked={query.discount === d.percent} onChange={() => apply({ ...query, discount: query.discount === d.percent ? null : d.percent })} />
                  <span>{d.percent}% or more</span><small>{d.count}</small>
                </label>
              </li>
            ))}
          </ul>
        </details>
      )}

      {(facets.soldOut > 0 || query.includeSoldOut) && (
        <label className="tick tick-alone">
          <input type="checkbox" checked={query.includeSoldOut} onChange={() => apply({ ...query, includeSoldOut: !query.includeSoldOut })} />
          <span>Show sold out too</span><small>{facets.soldOut}</small>
        </label>
      )}
    </div>
  );
}

function PriceForm({ query, facets, apply }: { query: ListingQuery; facets: Facets; apply: (q: ListingQuery) => void }) {
  const read = (data: FormData, key: string) => {
    const digits = String(data.get(key) ?? "").replace(/\D/g, "").slice(0, 8);
    return digits ? Number(digits) : null;
  };
  return (
    <form
      className="price-form"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        let [min, max] = [read(data, "min"), read(data, "max")];
        if (min !== null && max !== null && min > max) [min, max] = [max, min];
        apply({ ...query, minRupees: min, maxRupees: max });
      }}
    >
      <label>From<input name="min" inputMode="numeric" defaultValue={query.minRupees ?? ""} placeholder={String(facets.price.minRupees)} /></label>
      <label>To<input name="max" inputMode="numeric" defaultValue={query.maxRupees ?? ""} placeholder={String(facets.price.maxRupees)} /></label>
      <button type="submit" className="button button-line">Set price</button>
    </form>
  );
}

/** Pages already loaded in this visit, so the Back button returns to the same place in a long list. */
const visited = new Map<string, { items: Card[]; page: number }>();

function Grid({ first, startPage, cacheKey, api, href }: { first: Result; startPage: number; cacheKey: string; api: (page: number) => string; href: (page: number) => string }) {
  const [list, setList] = useState(() => visited.get(cacheKey) ?? { items: first.items, page: startPage });
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");
  const more = useRef<HTMLAnchorElement>(null);
  const busy = useRef(false);
  const hasMore = list.page < first.pages;

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setState("loading");
    try {
      const res = await fetch(api(list.page + 1));
      if (!res.ok) throw new Error(String(res.status));
      const next: Result = await res.json();
      const known = new Set(list.items.map((i) => i.id));
      const joined = { items: [...list.items, ...next.items.filter((i) => !known.has(i.id))], page: list.page + 1 };
      visited.set(cacheKey, joined);
      setList(joined);
      setState("idle");
    } catch {
      setState("failed");
    } finally {
      busy.current = false;
    }
  }, [api, cacheKey, list]);

  useEffect(() => {
    if (!more.current || state !== "idle") return;
    const watcher = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && load(), { rootMargin: "500px" });
    watcher.observe(more.current);
    return () => watcher.disconnect();
  }, [load, state]);

  return (
    <>
      {startPage > 1 && <p className="load-more"><Link className="button button-line" href={href(startPage - 1)}>Previous products</Link></p>}
      <ul className="grid">
        {list.items.map((p, i) => <li key={p.id}><ProductCard product={p} eager={i < 4} /></li>)}
      </ul>
      {hasMore && (
        <p className="load-more">
          {state === "failed" && <span role="alert">More products did not load. Check your connection and try again.</span>}
          <a ref={more} className="button button-line" href={href(list.page + 1)} onClick={(e) => { e.preventDefault(); void load(); }}>{state === "loading" ? "Loading" : "Load more"}</a>
        </p>
      )}
    </>
  );
}
