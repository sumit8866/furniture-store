import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PreviewBar } from "@/components/admin/preview-bar";
import { PostView } from "@/components/post-view";
import { ShopFrame } from "@/components/shop-frame";
import { idOf } from "@/lib/query";
import { getPostForStaff } from "@/server/admin/content";
import { getPostById } from "@/server/services/content";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Preview of a post" };

export default async function PostPreview({ params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params;
  await needStaff("content", `/admin/preview/blog/${encodeURIComponent(raw)}`);
  const id = idOf(raw);
  const [post, row] = id ? await Promise.all([getPostById(id), getPostForStaff(id)]) : [null, null];
  if (!post || !row) notFound();
  return <><PreviewBar back={`/admin/blog/${post.id}`} hidden={!row.isActive} /><ShopFrame><PostView post={post} /></ShopFrame></>;
}
