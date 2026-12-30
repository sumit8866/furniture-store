import type { Metadata } from "next";
import Link from "next/link";
import { CartView } from "@/components/cart-view";
import { ProductImage } from "@/components/product-image";
import { RecentlyViewed } from "@/components/recently-viewed";
import { formatPaise } from "@/lib/money";
import { getCartPage } from "@/server/services/cart";
import { findUnpaid } from "@/server/services/orders";
import { getCustomer, getOwner } from "@/server/session";

export const metadata: Metadata = { title: "Cart", robots: { index: false } };

export default async function CartPage() {
  const [owner, customer] = await Promise.all([getOwner(), getCustomer()]);
  const [{ view, coupons }, unpaid] = await Promise.all([getCartPage(owner), customer ? findUnpaid(customer.id) : null]);
  return (
    <>
      <div className="wrap page">
        <h1>Your cart</h1>
        {unpaid && (
          <p className="notice">
            Your order {unpaid.number} for {formatPaise(unpaid.totalPaise)} is waiting for payment. <Link href={`/pay/${unpaid.number}`} className="text-link">Finish paying</Link>
          </p>
        )}
        {view.lines.length > 0 ? (
          <CartView view={view} coupons={coupons} />
        ) : (
          <div className="empty">
            <ProductImage src="/art/armchair/plain?c=e0a100&w=12343b&m=wing" alt="" className="message-art" eager />
            <h2>Your cart is empty</h2>
            <p>Products you add will wait for you here.</p>
            <div className="empty-actions"><Link href="/collection/best-sellers" className="button">Shop bestsellers</Link><Link href="/wishlist" className="button button-line">Open wishlist</Link></div>
          </div>
        )}
      </div>
      <RecentlyViewed />
    </>
  );
}
