import Link from "next/link";
import { brand } from "@/config/brand";
import { getNavigation } from "@/server/services/catalogue";
import { getStores } from "@/server/services/product";
import { getMenus, getSiteTexts } from "@/server/services/site";
import { SOCIAL, type Social } from "@/lib/content";
import { Icon, Logo } from "./icons";
import { SearchBox } from "./search-box";
import { DesktopMenu, MenuAnchor, MobileMenu, type MenuRoom } from "./site-menu";

export async function SiteHeader({ cartCount, wishCount, name, loggedIn, isOwner }: { cartCount: number; wishCount: number; name: string; loggedIn: boolean; isOwner: boolean }) {
  const [navigation, menus, texts, hasStores] = await Promise.all([getNavigation(), getMenus(), getSiteTexts(), getStores().then((s) => s.length > 0)]);
  const rooms: MenuRoom[] = navigation.map((r) => ({ slug: r.slug, name: r.name, children: r.children.map((c) => ({ slug: c.slug, name: c.name, imageUrl: c.imageUrl })) }));
  return (
    <>
      <div className="announce">
        <div className="wrap">
          {hasStores && <Link href="/stores" className="announce-side"><Icon name="pin" size={16} />Find a store</Link>}
          {texts.announcement && <p>{texts.announcementHref ? <Link href={texts.announcementHref}>{texts.announcement}</Link> : texts.announcement}</p>}
          <span className="announce-side"><Link href="/track">Track order</Link><Link href="/help">Help</Link></span>
        </div>
      </div>
      <header className="header">
        <div className="wrap header-main">
          <MobileMenu rooms={rooms} links={[...menus.top, ...menus.phone]} isOwner={isOwner} />
          <Link href="/" className="logo" aria-label={`${brand.name}, home`}><Logo /><span>{brand.name}</span></Link>
          <SearchBox />
          <nav className="header-links" aria-label="Your store">
            {/* The admin has its own look, so it opens as a new page and not inside the shop. */}
            {isOwner && <a href="/admin" className="to-admin" aria-label="Admin"><Icon name="desk" /><span>Admin</span></a>}
            <Link href={loggedIn ? "/account" : "/login"} aria-label={loggedIn ? "Your account" : "Log in"}><Icon name="user" /><span>{loggedIn ? name.split(" ")[0]!.slice(0, 12) || "Account" : "Log in"}</span></Link>
            <Link href="/wishlist" aria-label={`Wishlist, ${wishCount} saved`}><i><Icon name="heart" />{wishCount > 0 && <b>{wishCount}</b>}</i><span>Wishlist</span></Link>
            <Link href="/cart" aria-label={`Cart, ${cartCount} ${cartCount === 1 ? "piece" : "pieces"}`}><i><Icon name="cart" />{cartCount > 0 && <b>{cartCount > 99 ? "99+" : cartCount}</b>}</i><span>Cart</span></Link>
          </nav>
        </div>
        <DesktopMenu rooms={rooms} links={menus.top} />
      </header>
    </>
  );
}

export async function SiteFooter() {
  const [rooms, stores, menus, texts] = await Promise.all([getNavigation(), getStores(), getMenus(), getSiteTexts()]);
  const social = (Object.keys(SOCIAL) as Social[]).filter((key) => texts[key]);
  const hasHelp = texts.helpPhone || texts.helpEmail || texts.helpHours;
  return (
    <footer className="footer">
      <div className="wrap footer-grid">
        <div className="footer-brand">
          <b>{brand.name}</b>
          <p>{texts.footerText}</p>
          {hasHelp && (
            <p>
              {texts.helpPhone && <><a href={`tel:+91${texts.helpPhone}`}>+91 {texts.helpPhone.slice(0, 5)} {texts.helpPhone.slice(5)}</a><br /></>}
              {texts.helpEmail && <><a href={`mailto:${texts.helpEmail}`}>{texts.helpEmail}</a><br /></>}
              {texts.helpHours && <>Help is open {texts.helpHours}.</>}
            </p>
          )}
          {social.length > 0 && <ul className="footer-social">{social.map((key) => <li key={key}><a href={texts[key]} rel="noopener">{SOCIAL[key]}</a></li>)}</ul>}
        </div>
        <nav aria-label="Shop">
          <h2>Shop</h2>
          <ul>
            {rooms.map((r) => <li key={r.slug}><Link href={`/collection/${r.slug}`}>{r.name}</Link></li>)}
            {menus.shop.map((l) => <li key={l.id}><MenuAnchor item={l} /></li>)}
          </ul>
        </nav>
        {menus.help.length > 0 && <nav aria-label="Help"><h2>Help</h2><ul>{menus.help.map((l) => <li key={l.id}><MenuAnchor item={l} /></li>)}</ul></nav>}
        {menus.company.length > 0 && <nav aria-label="About us"><h2>About us</h2><ul>{menus.company.map((l) => <li key={l.id}><MenuAnchor item={l} /></li>)}</ul></nav>}
        {stores.length > 0 && (
          <nav aria-label="Stores">
            <h2>Stores</h2>
            <ul>
              {stores.slice(0, 8).map((s) => <li key={s.id}><Link href={`/stores/${s.slug}`}>{s.city}</Link></li>)}
              <li><Link href="/stores">Find a store</Link></li>
            </ul>
          </nav>
        )}
      </div>
      <div className="wrap footer-popular">
        <h2>Popular categories</h2>
        <p>{rooms.flatMap((r) => r.children).map((c) => <Link key={c.slug} href={`/collection/${c.slug}`}>{c.name}</Link>)}</p>
      </div>
      {texts.footerNote && <p className="wrap footer-end">{texts.footerNote}</p>}
    </footer>
  );
}
