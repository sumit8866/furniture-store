import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { TextPage } from "@/components/text-page";
import { getPage } from "@/server/services/content";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await getPage((await params).slug);
  if (!page) notFound();
  return { title: page.title, description: page.summary || undefined, alternates: { canonical: `/pages/${page.slug}` } };
}

export default async function InfoPage({ params }: Props) {
  const page = await getPage((await params).slug);
  if (!page) notFound();
  return (
    <div className="wrap">
      <TextPage page={page}><Breadcrumbs trail={[{ name: page.title, href: `/pages/${page.slug}` }]} /></TextPage>
    </div>
  );
}
