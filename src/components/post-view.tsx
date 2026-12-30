import { formatPlainDay } from "@/lib/dates";
import type { Post } from "@/server/services/content";
import { getNewestPosts } from "@/server/services/content";
import { getCollectionCards } from "@/server/services/home";
import { PostList } from "./post-list";
import { ProductImage } from "./product-image";
import { ProductRow } from "./product-row";
import { RichText } from "./rich-text";

/** One blog post, with products of its collection and more posts below. */
export async function PostView({ post }: { post: Post }) {
  const [products, more] = await Promise.all([post.collection ? getCollectionCards(post.collection.slug) : [], getNewestPosts(3, post.id)]);
  return (
    <>
      <article className="post wrap">
        <header>
          <h1>{post.title}</h1>
          {post.summary && <p>{post.summary}</p>}
          <small><time dateTime={post.day}>{formatPlainDay(post.day)}</time></small>
        </header>
        {post.imageUrl && <ProductImage src={post.imageUrl} alt={post.imageAlt} width={1600} height={700} eager sizes="(max-width: 1100px) 100vw, 1100px" />}
        <RichText text={post.body} />
      </article>
      {post.collection && <ProductRow title={post.collection.name} items={products} href={`/collection/${post.collection.slug}`} />}
      {more.length > 0 && <section className="section wrap" aria-label="More to read"><div className="section-head"><h2>More to read</h2></div><PostList posts={more} /></section>}
    </>
  );
}
