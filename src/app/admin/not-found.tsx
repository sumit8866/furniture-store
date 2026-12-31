import Link from "next/link";
import { Lost404 } from "@/components/lost-page";

export const metadata = { title: "Page not found" };

export default function AdminNotFound() {
  return (
    <div className="desk-message">
      <Lost404 />
      <h1>This page is not here</h1>
      <p>It may be deleted, or the link may be wrong.</p>
      <div className="form-actions"><Link href="/admin" className="button">Go to the start page</Link><Link href="/admin/products" className="button button-line">Products</Link><Link href="/admin/orders" className="button button-line">Orders</Link></div>
    </div>
  );
}
