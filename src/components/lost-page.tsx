import Link from "next/link";
import { ProductImage } from "@/components/product-image";
import { getNavigation } from "@/server/services/catalogue";

/** Shown for a link that leads nowhere. */
export async function LostPage() {
  const rooms = await getNavigation();
  return (
    <div className="wrap message">
      <ProductImage src="/art/armchair/plain?c=e0a100&w=12343b&m=wing" alt="" className="message-art" />
      <h1>This page is not here</h1>
      <p>The link may be old, or the product may be gone. Search above, or start from a room.</p>
      <ul className="links-row">{rooms.map((r) => <li key={r.slug}><Link className="button button-line" href={`/collection/${r.slug}`}>{r.name}</Link></li>)}</ul>
    </div>
  );
}
