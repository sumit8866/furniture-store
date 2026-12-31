import Link from "next/link";
import type { BlockOf } from "@/lib/blocks";
import { getNavigation } from "@/server/services/catalogue";
import { getNewestPosts } from "@/server/services/content";
import { getCollectionCards, type HomeBlock } from "@/server/services/home";
import { getOffers, getStores } from "@/server/services/product";
import { Banners } from "./banners";
import { Icon } from "./icons";
import { OfferList } from "./offer-list";
import { PostList } from "./post-list";
import { ProductImage } from "./product-image";
import { ProductRow } from "./product-row";

/** The blocks of the home page in order. Banners next to each other share one slider. */
export function HomeBlocks({ blocks }: { blocks: (HomeBlock & { hidden: boolean })[] }) {
  const groups: (HomeBlock & { hidden: boolean })[][] = [];
  for (const block of blocks) {
    const last = groups.at(-1);
    if (block.type === "hero" && last?.[0]!.type === "hero" && last[0]!.hidden === block.hidden) last.push(block);
    else groups.push([block]);
  }
  const main = groups.findIndex((g) => g[0]!.type === "hero" && !g[0]!.hidden);
  return groups.map((group, i) => {
    const first = group[0]!;
    const shown = first.type === "hero" ? <Banners key={first.id} banners={group as (BlockOf<"hero"> & { id: number })[]} main={i === main} /> : <Block key={first.id} block={first} />;
    return first.hidden ? <div key={first.id} className="hidden-block"><p>Hidden in the shop</p>{shown}</div> : shown;
  });
}

async function Block({ block }: { block: HomeBlock }) {
  switch (block.type) {
    case "hero":
      return <Banners banners={[block]} main={false} />;
    case "promises":
      return (
        <ul className="promises wrap">
          {block.items.map((item) => <li key={item.title}><Icon name="check" size={20} /><span><b>{item.title}</b>{item.text}</span></li>)}
        </ul>
      );
    case "categories": {
      const all = (await getNavigation()).flatMap((r) => r.children);
      const picked = block.slugs.flatMap((slug) => all.find((c) => c.slug === slug) ?? []);
      return (
        <section className="section wrap" aria-label={block.title}>
          <div className="section-head"><h2>{block.title}</h2></div>
          <ul className="tiles">
            {picked.map((c) => (
              <li key={c.slug}><Link href={`/collection/${c.slug}`}>{c.imageUrl && <ProductImage src={c.imageUrl} alt="" />}<span>{c.name}</span></Link></li>
            ))}
          </ul>
        </section>
      );
    }
    case "products":
      return <ProductRow title={block.title} items={await getCollectionCards(block.collection)} href={block.href} />;
    case "offers":
      return (
        <section className="section wrap" aria-label={block.title}>
          <div className="section-head"><h2>{block.title}</h2></div>
          <OfferList offers={await getOffers()} />
        </section>
      );
    case "story":
      return (
        <section className="story">
          <ProductImage src={block.image} alt={block.imageAlt} width={1600} height={700} sizes="100vw" />
          <div className="story-text">
            <h2>{block.title}</h2>
            <p>{block.text}</p>
            <Link href={block.href} className="button">{block.linkText}</Link>
          </div>
        </section>
      );
    case "rooms":
      return (
        <section className="section wrap" aria-label={block.title}>
          <div className="section-head"><h2>{block.title}</h2></div>
          <ul className="rooms" data-count={block.items.length}>
            {block.items.map((item, i) => (
              <li key={i}><Link href={item.href}><ProductImage src={item.image} alt="" width={1200} height={900} sizes="(max-width: 860px) 100vw, 60vw" /><span><span><b>{item.title}</b>{item.text}</span><Icon name="right" size={18} /></span></Link></li>
            ))}
          </ul>
        </section>
      );
    case "posts": {
      const posts = await getNewestPosts(3);
      if (posts.length === 0) return null;
      return (
        <section className="section wrap" aria-label={block.title}>
          <div className="section-head"><h2>{block.title}</h2><Link href="/blog" className="text-link">All posts</Link></div>
          <PostList posts={posts} />
        </section>
      );
    }
    case "stores": {
      const stores = await getStores();
      if (stores.length === 0) return null;
      return (
        <section className="section wrap" aria-label={block.title}>
          <div className="section-head"><div><h2>{block.title}</h2>{block.text && <p>{block.text}</p>}</div><Link href="/stores" className="text-link">Find a store</Link></div>
          <ul className="stores">
            {stores.map((s) => <li key={s.id}><b><Link href={`/stores/${s.slug}`}>{s.city}</Link></b><span>{s.address}, {s.pincode}</span><span>{s.hours}</span></li>)}
          </ul>
        </section>
      );
    }
  }
}
