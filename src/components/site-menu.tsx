"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { ProductImage } from "./product-image";

export type MenuItem = { id: number; label: string; href: string };
/** A link of a menu. Other websites open in the same tab, like every other link. */
export const MenuAnchor = ({ item, ...rest }: { item: MenuItem; className?: string; onClick?: () => void }) => (item.href.startsWith("/") ? <Link href={item.href} {...rest}>{item.label}</Link> : <a href={item.href} rel="noopener" {...rest}>{item.label}</a>);
export type MenuRoom = { slug: string; name: string; children: { slug: string; name: string; imageUrl: string | null }[] };

/** The row of rooms on large screens. Each one opens a panel on hover, on click of its arrow, or by keyboard. */
export function DesktopMenu({ rooms, links }: { rooms: MenuRoom[]; links: MenuItem[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => setOpen(null), [pathname]);

  return (
    <nav className="menu" aria-label="Rooms" onMouseLeave={() => setOpen(null)} onKeyDown={(e) => e.key === "Escape" && setOpen(null)} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(null)}>
      <ul className="wrap">
        {rooms.map((room) => (
          <li key={room.slug} onMouseEnter={() => setOpen(room.slug)} data-open={open === room.slug}>
            <Link href={`/collection/${room.slug}`} onClick={() => setOpen(null)}>{room.name}</Link>
            <button type="button" className="menu-toggle" aria-label={`${room.name} categories`} aria-expanded={open === room.slug} onClick={() => setOpen(open === room.slug ? null : room.slug)}>
              <Icon name="right" size={13} />
            </button>
            {open === room.slug && (
              <div className="mega">
                <div className="wrap mega-grid">
                  {room.children.map((c) => (
                    <Link key={c.slug} href={`/collection/${c.slug}`} onClick={() => setOpen(null)}>
                      {c.imageUrl && <ProductImage src={c.imageUrl} alt="" />}
                      <span>{c.name}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </li>
        ))}
        {links.map((l) => <li key={l.id} onMouseEnter={() => setOpen(null)}><MenuAnchor item={l} /></li>)}
      </ul>
    </nav>
  );
}

export function MobileMenu({ rooms, links, isOwner }: { rooms: MenuRoom[]; links: MenuItem[]; isOwner: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  useEffect(() => dialog.current?.close(), [pathname]);
  const close = () => dialog.current?.close();

  return (
    <>
      <button type="button" className="icon-button only-mobile" aria-label="Open menu" onClick={() => dialog.current?.showModal()}><Icon name="menu" /></button>
      <dialog ref={dialog} className="drawer" aria-label="Menu" onClick={(e) => e.target === e.currentTarget && close()}>
        <div className="drawer-inner">
          <div className="drawer-head">
            <b>Shop by room</b>
            <button type="button" className="icon-button" aria-label="Close menu" onClick={close}><Icon name="close" /></button>
          </div>
          {isOwner && <a className="drawer-link" href="/admin">Admin</a>}
          {rooms.map((room) => (
            <details key={room.slug} name="rooms">
              <summary>{room.name}</summary>
              <ul>
                <li><Link href={`/collection/${room.slug}`} onClick={close}>Everything in {room.name}</Link></li>
                {room.children.map((c) => <li key={c.slug}><Link href={`/collection/${c.slug}`} onClick={close}>{c.name}</Link></li>)}
              </ul>
            </details>
          ))}
          <Link className="drawer-link" href="/account" onClick={close}>Your account</Link>
          {links.map((l) => <MenuAnchor key={l.id} item={l} className="drawer-link" onClick={close} />)}
        </div>
      </dialog>
    </>
  );
}
