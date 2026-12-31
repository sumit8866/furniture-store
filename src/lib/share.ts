import type { Metadata } from "next";
import { photoUrl, samplePhoto } from "@/art/photos";
import { brand, siteUrl } from "@/config/brand";

const DEFAULT_PICTURE = "/art/scene/hero";

/** The full address of a picture for other websites. Sample pictures give their photo. */
export function pictureLink(src: string, width = 1200, height = 1200): string {
  const photo = samplePhoto(src);
  return photo ? `${photoUrl(photo, width, height)}&fm=jpg` : new URL(src, siteUrl).href;
}

/** What WhatsApp, Facebook and others show when somebody shares a link. They cannot show drawings, so those give the shop's own picture. */
export function shareCard(src?: string | null, alt?: string): NonNullable<Metadata["openGraph"]> {
  const usable = src && (samplePhoto(src) || !src.startsWith("/art/")) ? src : null;
  const picture = usable ?? DEFAULT_PICTURE;
  const size = samplePhoto(picture) ? { width: 1200, height: 630 } : {};
  return { siteName: brand.name, type: "website", locale: "en_IN", images: [{ url: pictureLink(picture, 1200, 630), alt: (usable && alt) || `${brand.name}: ${brand.tagline}`, ...size }] };
}
