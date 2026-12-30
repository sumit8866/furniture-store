"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [["/account/orders", "Orders"], ["/account/reviews", "Reviews"], ["/account/addresses", "Addresses"], ["/account", "Details"], ["/wishlist", "Wishlist"]] as const;

export function AccountNav() {
  const path = usePathname();
  return (
    <nav aria-label="Your account">
      <ul>{LINKS.map(([href, label]) => <li key={href}><Link href={href} aria-current={path === href || (href !== "/account" && path.startsWith(`${href}/`)) ? "page" : undefined}>{label}</Link></li>)}</ul>
    </nav>
  );
}
