import Link from "next/link";
import { discountPercent, formatPaise } from "@/lib/money";
import type { ProductCard as Card } from "@/lib/types";
import { ProductImage } from "./product-image";
import { Stars } from "./stars";
import { WishButton } from "./wish";

export function Price({ pricePaise, mrpPaise }: { pricePaise: number; mrpPaise: number }) {
  const off = discountPercent(pricePaise, mrpPaise);
  return (
    <p className="price">
      <span className="price-now">{formatPaise(pricePaise)}</span>
      {off > 0 && (
        <>
          <s><span className="sr-only">Old price </span>{formatPaise(mrpPaise)}</s>
          <span className="price-off">{off}% off</span>
        </>
      )}
    </p>
  );
}

export function ProductCard({ product, eager = false }: { product: Card; eager?: boolean }) {
  const more = product.swatches.length - 4;
  return (
    <article className="card">
      <div className="card-media">
        <ProductImage src={product.image} alt="" eager={eager} />
        <ProductImage src={product.imagePlain} alt="" className="card-alt" />
        {!product.inStock ? <span className="badge badge-out">Sold out</span> : product.badge && <span className="badge">{product.badge}</span>}
      </div>
      <div className="card-body">
        <p className="card-brand">{product.brand}</p>
        <h3><Link href={`/product/${product.slug}`} className="card-link">{product.name}</Link></h3>
        <WishButton productId={product.id} name={product.name} className="card-wish" />
        <Price pricePaise={product.pricePaise} mrpPaise={product.mrpPaise} />
        <div className="card-foot">
          {product.ratingCount > 0 && <Stars rating={product.rating} count={product.ratingCount} sample={product.ratingIsSample} />}
          {product.swatches.length > 1 && (
            <span className="dots" role="img" aria-label={`${product.swatches.length} colours`}>
              {product.swatches.slice(0, 4).map((s) => <i key={s} style={{ background: s }} />)}
              {more > 0 && <b>+{more}</b>}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
