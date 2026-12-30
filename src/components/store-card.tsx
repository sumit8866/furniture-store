import Link from "next/link";
import { mapLink, type Store } from "@/server/services/content";
import { Icon } from "./icons";
import { ProductImage } from "./product-image";

export const storePhone = (phone: string) => `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`;

/** "pictures" keeps a place for a photo, so cards with and without one line up. */
export function StoreCard({ store, pictures }: { store: Store; pictures: boolean }) {
  return (
    <li>
      {store.imageUrl ? <ProductImage src={store.imageUrl} alt="" width={1600} height={900} sizes="(max-width: 700px) 100vw, 33vw" /> : pictures && <i aria-hidden="true"><Icon name="pin" size={34} /></i>}
      <div>
        <h2><Link href={`/stores/${store.slug}`}>{store.name}</Link></h2>
        <address>{store.address}, {store.city} {store.pincode}</address>
        {store.hours && <p>{store.hours}</p>}
        <p className="store-links"><a href={mapLink(store)} target="_blank" rel="noopener" className="text-link">Open in maps</a>{store.phone && <a href={`tel:+91${store.phone}`} className="text-link">{storePhone(store.phone)}</a>}</p>
      </div>
    </li>
  );
}
