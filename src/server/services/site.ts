import "server-only";
import { cache } from "react";
import { z } from "zod";
import { brand } from "@/config/brand";
import { getDb, type Db, type Tx } from "@/server/db/client";
import { PLACE_KEYS, type Place } from "@/lib/content";

/** The short texts around every page, with the values used until staff change them. */
const siteTexts = z.object({
  /** The line at the very top. Empty means no line. */
  announcement: z.string().default(brand.announcement),
  announcementHref: z.string().default(""),
  footerText: z.string().default(`${brand.tagline}. ${brand.freeInstallNote}.`),
  footerNote: z.string().default(brand.announcement),
  helpHours: z.string().default(brand.supportHours),
  helpPhone: z.string().default(""),
  helpEmail: z.string().default(""),
  instagram: z.string().default(""),
  facebook: z.string().default(""),
  youtube: z.string().default(""),
  pinterest: z.string().default(""),
});
export type SiteTexts = z.infer<typeof siteTexts>;

export async function readSiteTexts(db: Db | Tx = getDb()): Promise<SiteTexts> {
  const row = await db.settings.one({ key: "site" });
  return siteTexts.parse(row?.value ?? {});
}
export const getSiteTexts = cache(() => readSiteTexts());
export const putSiteTexts = (db: Db | Tx, value: SiteTexts) => db.settings.put({ key: "site" }, { value });

export type MenuLink = { id: number; label: string; href: string };

/** The links of every menu, in order. */
export const getMenus = cache(async (): Promise<Record<Place, MenuLink[]>> => {
  const rows = await getDb().menuLinks.find({ isActive: true }, { sort: { sort: 1, id: 1 } });
  return Object.fromEntries(PLACE_KEYS.map((place) => [place, rows.filter((r) => r.place === place).map(({ id, label, href }) => ({ id, label, href }))])) as Record<Place, MenuLink[]>;
});
