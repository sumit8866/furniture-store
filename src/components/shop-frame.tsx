import { SiteFooter, SiteHeader } from "@/components/site-frame";
import { WishProvider } from "@/components/wish";
import { isOwnerEmail } from "@/server/admin/staff";
import { cleanOnVisit } from "@/server/housekeeping";
import { getBadges } from "@/server/services/cart";
import { getCustomer, getOwner } from "@/server/session";

/** The header and footer around every shop page. The admin and printed papers do not use it. */
export async function ShopFrame({ children }: { children: React.ReactNode }) {
  cleanOnVisit();
  const [customer, isOwner, { cartCount, wished }] = await Promise.all([getCustomer(), getCustomer().then((c) => c !== null && isOwnerEmail(c.email)), getOwner().then(getBadges)]);
  return (
    <WishProvider ids={wished}>
      <SiteHeader cartCount={cartCount} wishCount={wished.length} name={customer?.name ?? ""} loggedIn={customer !== null} isOwner={isOwner} />
      <main id="main">{children}</main>
      <SiteFooter />
    </WishProvider>
  );
}
