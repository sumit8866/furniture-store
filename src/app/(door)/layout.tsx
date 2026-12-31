import Link from "next/link";
import { Icon, Logo } from "@/components/icons";
import { ProductImage } from "@/components/product-image";
import { brand } from "@/config/brand";

/** The login page stands alone, without the header and footer of the shop. */
export default function DoorLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="entry">
      <div className="entry-side">
        <div className="entry-top">
          <Link href="/" className="logo" aria-label={`${brand.name}, home`}><Logo /><span>{brand.name}</span></Link>
          <Link href="/" className="entry-back"><Icon name="left" size={16} />Back to the shop</Link>
        </div>
        <main id="main">{children}</main>
      </div>
      <div className="entry-photo"><ProductImage src="/art/scene/bedroom" alt="" width={900} height={1000} sizes="(max-width: 900px) 1px, 50vw" /></div>
    </div>
  );
}
