import { logout } from "@/actions/account";
import { AccountNav } from "@/components/account-nav";
import { getCustomer } from "@/server/session";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const customer = await getCustomer();
  // Each page sends logged-out visitors to the login itself, so they come back to the right page.
  if (!customer) return children;
  return (
    <div className="wrap page account">
      <aside>
        <p className="account-who"><b>{customer.name || "Your account"}</b><span className="cut">{customer.email}</span></p>
        <AccountNav />
        <form action={logout}><button type="submit" className="text-link">Log out</button></form>
      </aside>
      <div className="account-main">{children}</div>
    </div>
  );
}
