import type { MetadataRoute } from "next";
import { siteUrl } from "@/config/brand";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/search", "/cart", "/wishlist", "/login", "/checkout", "/pay/", "/account", "/track"] }, sitemap: `${siteUrl}/sitemap.xml` };
}
