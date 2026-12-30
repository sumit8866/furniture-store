import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { PostList } from "@/components/post-list";
import { pageOf, type Params } from "@/lib/query";
import { listPosts } from "@/server/services/content";

type Props = { searchParams: Params };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const page = pageOf((await searchParams).page);
  return { title: page > 1 ? `Blog, page ${page}` : "Blog", description: "Ideas and simple advice for your home and furniture.", alternates: { canonical: page > 1 ? `/blog?page=${page}` : "/blog" } };
}

export default async function BlogPage({ searchParams }: Props) {
  const page = pageOf((await searchParams).page);
  const { rows, pages } = await listPosts(page);
  if (page > pages) notFound();
  return (
    <div className="wrap">
      <header className="page-head"><Breadcrumbs trail={[{ name: "Blog", href: "/blog" }]} /><h1>Blog</h1><p>Ideas and simple advice for your home and furniture.</p></header>
      {rows.length === 0 ? <div className="empty"><h2>No posts yet</h2><p>Come back soon.</p></div> : <PostList posts={rows} heading="h2" />}
      {pages > 1 && (
        <nav className="page-links" aria-label="Pages">
          {page > 1 && <Link href={page === 2 ? "/blog" : `/blog?page=${page - 1}`} className="button button-line">Newer posts</Link>}
          <span>Page {page} of {pages}</span>
          {page < pages && <Link href={`/blog?page=${page + 1}`} className="button button-line">Older posts</Link>}
        </nav>
      )}
    </div>
  );
}
