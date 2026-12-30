/* Which links staff may write. A link goes to a page of this shop, or to another website with https. */

/** A page of this shop. "//site" and "/\site" would leave the shop, so they are refused. */
export const isInside = (href: string) => /^\/(?![/\\])[^\\\s"'<>\p{Cc}]*$/u.test(href) && href.length <= 300;
export const isOutside = (href: string) => /^https:\/\/[^\s"'<>\\\p{Cc}]+$/u.test(href) && href.length <= 300 && URL.canParse(href);
const isContact = (href: string) => /^(tel:\+?\d{3,15}|mailto:[^\s"'<>\\@?]+@[^\s"'<>\\@?]+)$/.test(href);

/** Links allowed inside a text. */
export const isTextLink = (href: string) => isInside(href) || isOutside(href) || isContact(href);
/** The part of an address that says which page it is. */
export const pathOf = (href: string) => href.replace(/[?#].*$/, "").replace(/(.)\/+$/, "$1");
