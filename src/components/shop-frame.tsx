import { SiteFooter, SiteHeader } from "@/components/site-frame";
import { WishProvider } from "@/components/wish";
import { cleanOnVisit } from "@/server/housekeeping";
import { getBadges } from "@/server/services/cart";
import { getCustomer, getOwner } from "@/server/session";

/** The header and footer around every shop page. The admin and printed papers do not use it. */
export async function ShopFrame({ children }: { children: React.ReactNode }) {
  cleanOnVisit();
  const [customer, { cartCount, wished }] = await Promise.all([getCustomer(), getOwner().then(getBadges)]);
  return (
    <WishProvider ids={wished}>
      <SiteHeader cartCount={cartCount} wishCount={wished.length} name={customer?.name ?? ""} loggedIn={customer !== null} />
      <main id="main">{children}</main>
      <SiteFooter />
    </WishProvider>
  );
}
