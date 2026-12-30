import Link from "next/link";
import type { PostCard } from "@/server/services/content";
import { formatPlainDay } from "@/lib/dates";
import { ProductImage } from "./product-image";

export function PostList({ posts, heading: Heading = "h3" }: { posts: PostCard[]; heading?: "h2" | "h3" }) {
  return (
    <ul className="posts">
      {posts.map((p) => (
        <li key={p.id}>
          {p.imageUrl ? <ProductImage src={p.imageUrl} alt="" width={1600} height={700} sizes="(max-width: 700px) 100vw, 33vw" /> : <i />}
          <Heading><Link href={`/blog/${p.slug}`} className="card-link">{p.title}</Link></Heading>
          <p>{p.summary}</p>
          <small><time dateTime={p.day}>{formatPlainDay(p.day)}</time></small>
        </li>
      ))}
    </ul>
  );
}
