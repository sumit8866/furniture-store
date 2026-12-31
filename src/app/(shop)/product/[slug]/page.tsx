import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { samplePhoto, withoutTwins } from "@/art/photos";
import { Breadcrumbs, JsonLd } from "@/components/breadcrumbs";
import { BuyBox, PincodeCheck, ShareButton } from "@/components/buy-box";
import { Gallery } from "@/components/gallery";
import { OfferList } from "@/components/offer-list";
import { Price } from "@/components/product-card";
import { ProductRow } from "@/components/product-row";
import { RecentlyViewed } from "@/components/recently-viewed";
import { Stars } from "@/components/stars";
import { siteUrl } from "@/config/brand";
import { formatDate } from "@/lib/dates";
import { pictureLink, shareCard } from "@/lib/share";
import { getSettings } from "@/server/services/settings";
import { getOffers, getProduct, getRoomPicks, getSimilar, getStores } from "@/server/services/product";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  if (!product) notFound();
  return { title: product.name, description: product.description, alternates: { canonical: `/product/${product.slug}` }, openGraph: shareCard(product.images[0]?.url, product.name) };
}

export default async function ProductPage({ params }: Props) {
  const product = await getProduct((await params).slug);
  if (!product) notFound();
  const { brand, category, model, room } = product;
  const [{ returnDays }, similar, roomPicks, offers, stores] = await Promise.all([getSettings(), getSimilar(product), getRoomPicks(product, room?.children.map((c) => c.id) ?? []), getOffers(), getStores()]);
  const usable = offers.filter((o) => o.minOrderPaise <= product.pricePaise);
  const totalRatings = product.ratingBars.reduce((sum, b) => sum + b.count, 0);

  return (
    <>
      <div className="wrap product">
        <Breadcrumbs trail={[...(room ? [{ name: room.name, href: `/collection/${room.slug}` }] : []), { name: category.name, href: `/collection/${category.slug}` }, { name: product.name, href: `/product/${product.slug}` }]} />
        <Gallery key={product.slug} images={withoutTwins(product.images)} badge={product.badge} sample={product.images.some((i) => samplePhoto(i.url))} />

        <div className="product-info">
          <div className="product-title">
            <div>
              <p className="product-brand">{brand.name}</p>
              <h1>{product.name}</h1>
            </div>
            <ShareButton title={product.name} />
          </div>
          {totalRatings > 0 && <a href="#reviews" className="product-rating"><Stars rating={model.ratingAverage} count={totalRatings} sample={model.ratingIsSample} /></a>}
          <Price pricePaise={product.pricePaise} mrpPaise={product.mrpPaise} />
          <p className="tax">Price includes all taxes</p>

          {product.options.map((group) => (
            <div key={group.key} className="options">
              <p>{group.label}: <b>{group.values.find((v) => v.selected)?.value}</b></p>
              <ul>
                {group.values.map((v) => (
                  <li key={v.value}>
                    <Link href={`/product/${v.slug}`} scroll={false} className={v.swatch ? "swatch" : "pill"} aria-current={v.selected ? "true" : undefined} data-out={!v.inStock} title={v.inStock ? v.value : `${v.value}, sold out`}>
                      {v.swatch && <i style={{ background: v.swatch }} />}
                      <span className={v.swatch ? "sr-only" : undefined}>{v.value}</span>
                      {!v.inStock && <span className="sr-only">, sold out</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <BuyBox key={`buy-${product.slug}`} productId={product.id} name={product.name} pricePaise={product.pricePaise} stock={product.stock} plans={product.warrantyPlans} />
          <PincodeCheck slug={product.slug} />

          {usable.length > 0 && <details className="fold" open><summary>Offers on this product</summary><OfferList offers={usable} /></details>}
        </div>
      </div>

      <div className="wrap details">
        <section aria-labelledby="about">
          <h2 id="about">About this {category.singular.toLowerCase()}</h2>
          <p className="lead">{product.description}</p>
          <ul className="points">{product.highlights.map((h) => <li key={h}>{h}</li>)}</ul>
          <details className="fold"><summary>Care</summary><p>{product.care}</p></details>
          <details className="fold"><summary>Delivery and installation</summary><p>Enter your pincode above to see the date. Our team brings the product to your room, builds it and takes the packing away.</p></details>
          <details className="fold"><summary>Warranty and replacement</summary><p>Every product has a 12-month warranty against making faults. {returnDays > 0 && ` If it arrives damaged or wrong, tell us within ${returnDays} ${returnDays === 1 ? "day" : "days"} and we replace it.`}</p><p><Link href="/pages/warranty" className="text-link">Warranty</Link> and <Link href="/pages/returns" className="text-link">returns</Link> in detail</p></details>
          {stores.length > 0 && <details className="fold"><summary>See it in a store</summary><ul className="fold-list">{stores.map((s) => <li key={s.id}><b><Link href={`/stores/${s.slug}`}>{s.city}</Link></b> {s.address}, {s.pincode}. {s.hours}</li>)}</ul><p>Stores show a selection, so this exact product may not be there.</p></details>}
        </section>
        <section aria-labelledby="specs">
          <h2 id="specs">Size and materials</h2>
          <dl className="specs">
            {product.specs.map((s) => <div key={s.key}><dt>{s.label}</dt><dd>{s.value}</dd></div>)}
            <div><dt>Product code</dt><dd>{product.sku}</dd></div>
          </dl>
        </section>
      </div>

      {totalRatings === 0 ? (
        <section className="section wrap" id="reviews" aria-labelledby="reviews-title">
          <div className="section-head"><div><h2 id="reviews-title">Reviews</h2><p>No reviews yet. Did you buy this? Tell others what you think.</p></div><Link href={`/account/reviews/${product.id}`} className="text-link">Write a review</Link></div>
        </section>
      ) : (
        <section className="section wrap" id="reviews" aria-labelledby="reviews-title">
          <div className="section-head"><div><h2 id="reviews-title">Reviews</h2><p>{model.ratingIsSample ? "These are sample reviews for the demo. They are not from real customers." : "Only people who bought this product can review it. All colours and sizes share their reviews."}</p></div><Link href={`/account/reviews/${product.id}`} className="text-link">Write a review</Link></div>
          <div className="reviews">
            <div className="review-summary">
              <p><b>{model.ratingAverage.toFixed(1)}</b> out of 5</p>
              <Stars rating={model.ratingAverage} />
              <ul>
                {product.ratingBars.map((b) => <li key={b.stars}><span>{b.stars} star</span><i><u style={{ width: `${(b.count / totalRatings) * 100}%` }} /></i><span>{b.count}</span></li>)}
              </ul>
            </div>
            <ul className="review-list">
              {product.reviews.map((r) => (
                <li key={r.id}><Stars rating={r.rating} />{r.title && <h3>{r.title}</h3>}<p>{r.body}</p><small>{r.author}{r.isSample ? " (sample)" : `, ${formatDate(r.createdAt)}`}</small>{r.reply && <p className="review-reply"><b>Answer from the store</b>{r.reply}</p>}</li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <ProductRow title={`More ${category.name.toLowerCase()}`} items={similar} href={`/collection/${category.slug}`} />
      <ProductRow title="Goes in the same room" items={roomPicks} href={room ? `/collection/${room.slug}` : undefined} />
      <RecentlyViewed current={product.slug} />

      {/* Sample ratings are left out on purpose, so search engines never show them as real. */}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Product",
          name: product.name,
          sku: product.sku,
          description: product.description,
          image: withoutTwins(product.images).map((i) => pictureLink(i.url)),
          brand: { "@type": "Brand", name: brand.name },
          ...(!model.ratingIsSample && totalRatings > 0 && { aggregateRating: { "@type": "AggregateRating", ratingValue: model.ratingAverage, reviewCount: totalRatings } }),
          offers: { "@type": "Offer", url: `${siteUrl}/product/${product.slug}`, priceCurrency: "INR", price: (product.pricePaise / 100).toFixed(2), availability: `https://schema.org/${product.stock > 0 ? "InStock" : "OutOfStock"}` },
        }}
      />
    </>
  );
}
