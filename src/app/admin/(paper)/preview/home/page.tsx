import type { Metadata } from "next";
import { HomeBlocks } from "@/components/home-blocks";
import { PreviewBar } from "@/components/admin/preview-bar";
import { ShopFrame } from "@/components/shop-frame";
import { getBlocks } from "@/server/services/home";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Preview of the home page" };

export default async function HomePreview() {
  await needStaff("content", "/admin/preview/home");
  const blocks = await getBlocks("home", true);
  return <><PreviewBar back="/admin/home" hidden={blocks.some((b) => b.hidden)} /><ShopFrame><HomeBlocks blocks={blocks} /></ShopFrame></>;
}
