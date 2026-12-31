"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Icon, type IconName } from "../icons";

export type NavGroup = { title: string; links: { href: string; label: string; icon: IconName; count?: number }[] };

/** The side menu. On a phone it opens from the top bar. */
export function AdminNav({ groups, children }: { groups: NavGroup[]; children: React.ReactNode }) {
  const path = usePathname();
  // The menu belongs to the page it was opened on, so it closes by itself after a tap on a link.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  const isOn = (href: string) => (href === "/admin" ? path === href : path === href || path.startsWith(`${href}/`));
  return (
    <>
      <button type="button" className="desk-menu" aria-expanded={open} aria-controls="desk-nav" onClick={() => setOpenOn(open ? null : path)}><Icon name={open ? "close" : "menu"} /><span>Menu</span></button>
      <div className="desk-side" id="desk-nav" data-open={open} onKeyDown={(e) => e.key === "Escape" && setOpenOn(null)}>
        <nav aria-label="Admin">
          {groups.map((g) => (
            <div key={g.title}>
              {g.title && <h2>{g.title}</h2>}
              <ul>{g.links.map((l) => <li key={l.href}><Link href={l.href} aria-current={isOn(l.href) ? "page" : undefined} onClick={() => setOpenOn(null)}><Icon name={l.icon} size={19} /><span>{l.label}</span>{l.count ? <b>{l.count > 99 ? "99+" : l.count}<span className="sr-only"> waiting</span></b> : null}</Link></li>)}</ul>
            </div>
          ))}
        </nav>
        {children}
      </div>
    </>
  );
}
