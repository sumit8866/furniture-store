import Form from "next/form";
import Link from "next/link";
import { logoutStaff } from "@/actions/admin/login";
import { AdminNav, type NavGroup } from "@/components/admin/admin-nav";
import { Icon, Logo, type IconName } from "@/components/icons";
import { brand } from "@/config/brand";
import { can, ROLES, type Permission } from "@/lib/staff";
import { countOrders } from "@/server/admin/orders";
import { countWork } from "@/server/admin/reports";
import { cleanOnVisit } from "@/server/housekeeping";
import { isTestMode } from "@/server/secrets";
import { getStaff } from "@/server/staff";

export default async function DeskLayout({ children }: { children: React.ReactNode }) {
  const staff = await getStaff();
  // Each page sends visitors to the login itself, so they come back to the right page.
  if (!staff) return children;
  cleanOnVisit();
  const [orders, work] = await Promise.all([countOrders(), countWork()]);
  const all: { title: string; links: [Permission | null, IconName, string, string, number?][] }[] = [
    { title: "", links: [[null, "home", "/admin", "Today"]] },
    { title: "Sales", links: [["orders", "order", "/admin/orders", "Orders", orders.placed + orders.confirmed + orders.packed], ["returns", "undo", "/admin/returns", "Returns", work.returnsNew + work.returnsOpen], ["refunds", "rupee", "/admin/refunds", "Refunds", work.refunds], ["customers", "user", "/admin/customers", "Customers"], ["enquiries", "mail", "/admin/enquiries", "Enquiries", work.enquiriesNew], ["reviews", "star", "/admin/reviews", "Reviews", work.reviews]] },
    { title: "Shop", links: [["products", "sofa", "/admin/products", "Products"], ["stock", "box", "/admin/stock", "Stock"], ["products", "desk", "/admin/categories", "Categories"], ["offers", "tag", "/admin/coupons", "Coupons"]] },
    { title: "Website", links: [["content", "shop", "/admin/home", "Home page"], ["content", "list", "/admin/menus", "Menus"], ["content", "pen", "/admin/blog", "Blog"], ["content", "page", "/admin/pages", "Pages"], ["content", "help", "/admin/help", "Help"], ["content", "pin", "/admin/stores", "Stores"]] },
    { title: "Store", links: [["delivery", "truck", "/admin/delivery", "Delivery"], ["staff", "people", "/admin/staff", "Staff"], ["settings", "sliders", "/admin/settings", "Settings"], ["activity", "clock", "/admin/activity", "Activity"]] },
  ];
  const groups: NavGroup[] = all.map((g) => ({ title: g.title, links: g.links.filter(([p]) => !p || can(staff, p)).map(([, icon, href, label, count]) => ({ icon, href, label, count })) })).filter((g) => g.links.length > 0);
  const search = can(staff, "orders") ? ["/admin/orders", "Search orders by number, name or phone"] as const : can(staff, "products") ? ["/admin/products", "Search products"] as const : null;
  return (
    <div className="desk">
      <a className="skip" href="#main">Skip to content</a>
      <div className="desk-bar">
        <Link href="/admin" className="desk-logo"><Logo /><span>{brand.name}</span><b>Admin</b></Link>
        {search && (
          <Form action={search[0]} className="desk-search" role="search">
            <input name="q" type="search" aria-label={search[1]} placeholder={search[1]} />
            <button type="submit" aria-label="Search"><Icon name="search" size={20} /></button>
          </Form>
        )}
        <a href="/" target="_blank" rel="noopener" className="desk-shop"><Icon name="open" size={18} />Open the shop</a>
        <AdminNav groups={groups}>
          <div className="desk-who">
            <p><i aria-hidden="true">{staff.name.trim().charAt(0).toUpperCase()}</i><b>{staff.name}</b>{ROLES[staff.role].label}</p>
            <a href="/" target="_blank" rel="noopener">Open the shop</a>
            <form action={logoutStaff}><button type="submit">Log out</button></form>
          </div>
        </AdminNav>
      </div>
      <main id="main" className="desk-main">
        {isTestMode() && <p className="desk-test">Test mode. Customers, payments and refunds here are not real.</p>}
        {children}
      </main>
    </div>
  );
}
