import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PreviewBar } from "@/components/admin/preview-bar";
import { ShopFrame } from "@/components/shop-frame";
import { TextPage } from "@/components/text-page";
import { idOf } from "@/lib/query";
import { getPageForStaff } from "@/server/admin/content";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Preview of a page" };

export default async function PagePreview({ params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params;
  await needStaff("content", `/admin/preview/pages/${encodeURIComponent(raw)}`);
  const id = idOf(raw);
  const page = id ? await getPageForStaff(id) : null;
  if (!page) notFound();
  return <><PreviewBar back={`/admin/pages/${page.id}`} hidden={!page.isActive} /><ShopFrame><div className="wrap"><TextPage page={page} /></div></ShopFrame></>;
}
