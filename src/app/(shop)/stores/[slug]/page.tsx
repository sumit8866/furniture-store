import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs, JsonLd } from "@/components/breadcrumbs";
import { ProductImage } from "@/components/product-image";
import { ProductRow } from "@/components/product-row";
import { storePhone } from "@/components/store-card";
import { brand, siteUrl } from "@/config/brand";
import { shareCard } from "@/lib/share";
import { getStore, mapLink } from "@/server/services/content";
import { getCollectionCards } from "@/server/services/home";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const store = await getStore((await params).slug);
  if (!store) notFound();
  return { title: store.name, description: `${store.name}: ${store.address}, ${store.city} ${store.pincode}. ${store.hours}`, alternates: { canonical: `/stores/${store.slug}` }, openGraph: shareCard(store.imageUrl, store.name) };
}

export default async function StorePage({ params }: Props) {
  const store = await getStore((await params).slug);
  if (!store) notFound();
  return (
    <>
      <div className="wrap">
        <header className="page-head"><Breadcrumbs trail={[{ name: "Stores", href: "/stores" }, { name: store.name, href: `/stores/${store.slug}` }]} /><h1>{store.name}</h1></header>
        <div className="store" data-picture={store.imageUrl !== null}>
          {store.imageUrl && <ProductImage src={store.imageUrl} alt={`${store.name}`} width={1600} height={900} eager sizes="(max-width: 860px) 100vw, 60vw" />}
          <div>
            <dl>
              <div><dt>Address</dt><dd>{store.address}<br />{store.city}, {store.state} {store.pincode}</dd></div>
              {store.hours && <div><dt>Open</dt><dd>{store.hours}</dd></div>}
              {store.phone && <div><dt>Phone</dt><dd><a href={`tel:+91${store.phone}`} className="text-link">{storePhone(store.phone)}</a></dd></div>}
            </dl>
            {store.about && <p>{store.about}</p>}
            <p>Stores show a selection. If you want to see one product, call or write to us first.</p>
            <a href={mapLink(store)} target="_blank" rel="noopener" className="button">Open in maps</a>
          </div>
        </div>
      </div>
      <ProductRow title="Bestsellers" items={await getCollectionCards("best-sellers")} href="/collection/best-sellers" />
      <JsonLd data={{ "@context": "https://schema.org", "@type": "FurnitureStore", name: `${brand.name} ${store.name}`, url: `${siteUrl}/stores/${store.slug}`, address: { "@type": "PostalAddress", streetAddress: store.address, addressLocality: store.city, addressRegion: store.state, postalCode: store.pincode, addressCountry: "IN" }, ...(store.phone && { telephone: `+91${store.phone}` }), ...(store.imageUrl && { image: siteUrl + store.imageUrl }) }} />
    </>
  );
}
