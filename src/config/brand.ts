/**
 * Everything about the brand lives here. Change these values to rename the store.
 * "Ghar & Grain" is a temporary name for the build.
 */
export const brand = {
  name: "Ghar & Grain",
  tagline: "Furniture made for Indian homes",
  description:
    "Sofas, beds, dining sets and storage in solid wood and hard-wearing fabric, delivered and installed across India.",
  announcement: "Demo store. Products, prices and reviews are samples.",
  supportHours: "10 am to 7 pm, Monday to Saturday",
  freeInstallNote: "Free installation on every order",
} as const;

/** Vercel gives its own address, which is used when SITE_URL is empty. */
const given = process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
export const siteUrl = (given || "http://localhost:3000").replace(/\/$/, "");
