import type { Metadata } from "next";
import Link from "next/link";
import { MoveToCart } from "@/components/cart-view";
import { Icon } from "@/components/icons";
import { ProductCard } from "@/components/product-card";
import { getWishlist } from "@/server/services/cart";
import { getOwner } from "@/server/session";

export const metadata: Metadata = { title: "Wishlist", robots: { index: false } };

export default async function WishlistPage() {
  const owner = await getOwner();
  const items = await getWishlist(owner);
  const guest = !owner || "guest" in owner;
  return (
    <div className="wrap page">
      <h1>Your wishlist</h1>
      {items.length > 0 ? (
        <>
          {guest && <p className="notice">Saved in this browser only. <Link href="/login?next=/wishlist" className="text-link">Log in</Link> to see it on every device.</p>}
          <ul className="grid grid-wide">
            {items.map((p, i) => <li key={p.id} className="wish-item"><ProductCard product={p} eager={i < 4} /><MoveToCart productId={p.id} inStock={p.inStock} /></li>)}
          </ul>
        </>
      ) : (
        <div className="empty">
          <Icon name="heart" size={44} />
          <h2>Nothing saved yet</h2>
          <p>Tap the heart on a product to keep it here.</p>
          <div className="empty-actions"><Link href="/collection/new-arrivals" className="button">See new arrivals</Link></div>
        </div>
      )}
    </div>
  );
}
