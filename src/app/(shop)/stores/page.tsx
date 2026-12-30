import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { StoreCard } from "@/components/store-card";
import { one, type Params } from "@/lib/query";
import { findStores } from "@/server/services/content";
import { getStores } from "@/server/services/product";

export const metadata: Metadata = { title: "Find a store", description: "Sit on the sofas and see the wood. Find the store near you by city or pincode.", alternates: { canonical: "/stores" } };

export default async function StoresPage({ searchParams }: { searchParams: Params }) {
  const near = one((await searchParams).near, 60);
  const { stores, found } = findStores(await getStores(), near);
  return (
    <div className="wrap">
      <header className="page-head"><Breadcrumbs trail={[{ name: "Stores", href: "/stores" }]} /><h1>Find a store</h1><p>Sit on the sofas and see the wood before you buy.</p></header>
      {stores.length === 0 ? <div className="empty"><h2>No stores yet</h2><p>You can buy everything on this website.</p></div> : (
        <>
          <Form action="/stores" className="find" role="search" key={near}>
            <input name="near" type="search" defaultValue={near} aria-label="City or pincode" placeholder="City or pincode" maxLength={60} />
            <button type="submit" className="button">Search</button>
          </Form>
          {near && <p className="find-note" role="status">{found ? `${stores.length} ${stores.length === 1 ? "store" : "stores"} near "${near}".` : `We have no store near "${near}" yet. These are all our stores.`} {found && <Link href="/stores" className="text-link">Show all stores</Link>}</p>}
          <ul className="store-cards" data-pictures={stores.some((s) => s.imageUrl)}>{stores.map((s) => <StoreCard key={s.id} store={s} pictures={stores.some((x) => x.imageUrl)} />)}</ul>
        </>
      )}
    </div>
  );
}
