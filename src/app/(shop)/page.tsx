import type { Metadata } from "next";
import { HomeBlocks } from "@/components/home-blocks";
import { RecentlyViewed } from "@/components/recently-viewed";
import { brand } from "@/config/brand";
import { getBlocks } from "@/server/services/home";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function HomePage() {
  const blocks = await getBlocks("home");
  return (
    <>
      {!blocks.some((b) => b.type === "hero") && <h1 className="sr-only">{brand.name}</h1>}
      <HomeBlocks blocks={blocks} />
      <RecentlyViewed />
    </>
  );
}
