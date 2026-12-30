import type { Metadata } from "next";
import Link from "next/link";
import { ListingView } from "@/components/listing-view";
import { ProductRow } from "@/components/product-row";
import { parseListing } from "@/lib/listing";
import { filterKeys, GENERAL_FILTERS, getNavigation } from "@/server/services/catalogue";
import { getCollectionCards } from "@/server/services/home";
import { getFacets, listProducts } from "@/server/services/listing";
import { resolveSearch } from "@/server/services/search";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const readQuery = (params: Record<string, string | string[] | undefined>) => (Array.isArray(params.q) ? params.q[0] : params.q)?.trim().slice(0, 80) ?? "";

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const q = readQuery(await searchParams);
  return { title: q ? `Search: ${q}` : "Search", robots: { index: false, follow: true } };
}

export default async function SearchPage({ searchParams }: Props) {
  const params = await searchParams;
  const q = readQuery(params);
  const found = q ? await resolveSearch(q) : null;

  if (!found || found.match === "none") {
    const rooms = await getNavigation();
    return (
      <>
        <div className="wrap page-head">
          <h1>{q ? `Nothing found for “${q}”` : "What are you looking for?"}</h1>
          <p>{q ? "Try one simple word, such as sofa or bed, or start from a room." : "Type a product, a colour or a room in the search box above."}</p>
          <ul className="links-row">{rooms.map((r) => <li key={r.slug}><Link className="button button-line" href={`/collection/${r.slug}`}>{r.name}</Link></li>)}</ul>
        </div>
        <ProductRow title="Bestsellers" items={await getCollectionCards("best-sellers")} href="/collection/best-sellers" />
      </>
    );
  }

  const query = parseListing(params, filterKeys(GENERAL_FILTERS));
  const [result, facets] = await Promise.all([listProducts(found.scope, query), getFacets(found.scope, query, { attributeKeys: GENERAL_FILTERS, showCategories: true })]);
  return (
    <>
      <div className="wrap page-head">
        <h1>Results for “{q}”</h1>
        {found.match === "similar" && <p>There is no exact match, so these are the closest products.</p>}
      </div>
      <ListingView {...result} query={query} facets={facets} path="/search" fixed={{ q }} api={{ q }} />
    </>
  );
}
