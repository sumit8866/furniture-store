import { NextResponse, type NextRequest } from "next/server";
import { siteUrl } from "@/config/brand";

/*
 * Runs before every page. It tells the browser what the page may load, so code that someone sneaks in does not run.
 * A payment service or a statistics tool needs its address added here, for example https://checkout.razorpay.com.
 */

const dev = process.env.NODE_ENV === "development";
const secure = siteUrl.startsWith("https://");

const rules = (nonce: string) =>
  [
    "default-src 'self'",
    // Only scripts that carry the secret word of this one page may run. React needs "eval" while building.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://images.unsplash.com",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    ...(secure ? ["upgrade-insecure-requests"] : []),
  ].join("; ");

const canRead = (path: string) => {
  try {
    decodeURIComponent(path);
    return true;
  } catch {
    return false;
  }
};

export function proxy(request: NextRequest) {
  const policy = rules(Buffer.from(crypto.randomUUID()).toString("base64"));
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", policy);
  // A broken address such as /product/%F0 shows the normal "not here" page.
  const response = canRead(request.nextUrl.pathname) ? NextResponse.next({ request: { headers } }) : NextResponse.rewrite(new URL("/not-here", request.url), { request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), browsing-topics=()");
  if (secure) response.headers.set("Strict-Transport-Security", "max-age=31536000");
  return response;
}

export const config = {
  matcher: [
    {
      // Files and data do not need this. Large uploads must not pass through here either.
      source: "/((?!_next/|api/|art/|media/|admin/files/|icon.svg|robots.txt|sitemap.xml).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
