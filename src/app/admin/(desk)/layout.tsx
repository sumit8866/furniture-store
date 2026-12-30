import Link from "next/link";
import { logoutStaff } from "@/actions/admin/login";
import { AdminNav, type NavGroup } from "@/components/admin/admin-nav";
import { Logo } from "@/components/icons";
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
  const all: { title: string; links: [Permission | null, string, string, number?][] }[] = [
    { title: "", links: [[null, "/admin", "Today"]] },
    { title: "Sales", links: [["orders", "/admin/orders", "Orders", orders.placed + orders.confirmed + orders.packed], ["returns", "/admin/returns", "Returns", work.returnsNew + work.returnsOpen], ["refunds", "/admin/refunds", "Refunds", work.refunds], ["customers", "/admin/customers", "Customers"], ["enquiries", "/admin/enquiries", "Enquiries", work.enquiriesNew], ["reviews", "/admin/reviews", "Reviews", work.reviews]] },
    { title: "Shop", links: [["products", "/admin/products", "Products"], ["stock", "/admin/stock", "Stock"], ["products", "/admin/categories", "Categories"], ["offers", "/admin/coupons", "Coupons"]] },
    { title: "Website", links: [["content", "/admin/home", "Home page"], ["content", "/admin/menus", "Menus"], ["content", "/admin/blog", "Blog"], ["content", "/admin/pages", "Pages"], ["content", "/admin/help", "Help"], ["content", "/admin/stores", "Stores"]] },
    { title: "Store", links: [["delivery", "/admin/delivery", "Delivery"], ["staff", "/admin/staff", "Staff"], ["settings", "/admin/settings", "Settings"], ["activity", "/admin/activity", "Activity"]] },
  ];
  const groups: NavGroup[] = all.map((g) => ({ title: g.title, links: g.links.filter(([p]) => !p || can(staff, p)).map(([, href, label, count]) => ({ href, label, count })) })).filter((g) => g.links.length > 0);
  return (
    <div className="desk">
      <a className="skip" href="#main">Skip to content</a>
      <div className="desk-bar">
        <Link href="/admin" className="desk-logo"><Logo /><span>{brand.name}</span></Link>
        <AdminNav groups={groups}>
          <div className="desk-who">
            <p><b>{staff.name}</b>{ROLES[staff.role].label}</p>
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
