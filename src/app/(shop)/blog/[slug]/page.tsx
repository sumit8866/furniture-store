import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs, JsonLd } from "@/components/breadcrumbs";
import { PostView } from "@/components/post-view";
import { brand, siteUrl } from "@/config/brand";
import { pictureLink, shareCard } from "@/lib/share";
import { getPost } from "@/server/services/content";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await getPost((await params).slug);
  if (!post) notFound();
  return { title: post.title, description: post.summary || undefined, alternates: { canonical: `/blog/${post.slug}` }, openGraph: { ...shareCard(post.imageUrl, post.title), type: "article", publishedTime: post.day } };
}

export default async function PostPage({ params }: Props) {
  const post = await getPost((await params).slug);
  if (!post) notFound();
  return (
    <>
      <div className="wrap page-head"><Breadcrumbs trail={[{ name: "Blog", href: "/blog" }, { name: post.title, href: `/blog/${post.slug}` }]} /></div>
      <PostView post={post} />
      <JsonLd data={{ "@context": "https://schema.org", "@type": "BlogPosting", headline: post.title, description: post.summary, datePublished: post.day, dateModified: post.updatedAt.toISOString(), mainEntityOfPage: `${siteUrl}/blog/${post.slug}`, publisher: { "@type": "Organization", name: brand.name }, ...(post.imageUrl && { image: pictureLink(post.imageUrl) }) }} />
    </>
  );
}
