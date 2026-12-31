import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { ListingView } from "@/components/listing-view";
import { ProductImage } from "@/components/product-image";
import { countActive, parseListing } from "@/lib/listing";
import { shareCard } from "@/lib/share";
import { filterKeys, getListingPage } from "@/server/services/catalogue";
import { getFacets, listProducts } from "@/server/services/listing";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function load({ params, searchParams }: Props) {
  const page = await getListingPage((await params).slug);
  if (!page) notFound();
  return { page, query: parseListing(await searchParams, filterKeys(page.attributeKeys)) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { page, query } = await load(props);
  return {
    title: query.page > 1 ? `${page.name}, page ${query.page}` : page.name,
    description: page.blurb,
    alternates: { canonical: `/collection/${page.slug}${query.page > 1 ? `?page=${query.page}` : ""}` },
    openGraph: shareCard(page.imageUrl, page.name),
    // Filtered lists are copies of the main list, so search engines should skip them.
    robots: countActive(query) > 0 || query.sort !== "popular" ? { index: false, follow: true } : undefined,
  };
}

export default async function CollectionPage(props: Props) {
  const { page, query } = await load(props);
  const [result, facets] = await Promise.all([listProducts(page.scope, query), getFacets(page.scope, query, page)]);
  if (query.page > result.pages) notFound();

  return (
    <>
      <div className="wrap page-head">
        <Breadcrumbs trail={[...(page.parent ? [{ name: page.parent.name, href: `/collection/${page.parent.slug}` }] : []), { name: page.name, href: `/collection/${page.slug}` }]} />
        <h1>{page.name}</h1>
        <p>{page.blurb}</p>
        {page.children.length > 0 && (
          <ul className="tiles tiles-small">
            {page.children.map((c) => <li key={c.slug}><Link href={`/collection/${c.slug}`}>{c.imageUrl && <ProductImage src={c.imageUrl} alt="" />}<span>{c.name}</span></Link></li>)}
          </ul>
        )}
      </div>
      <ListingView {...result} query={query} facets={facets} path={`/collection/${page.slug}`} fixed={{}} api={{ collection: page.slug }} />
    </>
  );
}
