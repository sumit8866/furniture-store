"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { BlockOf } from "@/lib/blocks";
import { Icon } from "./icons";
import { ProductImage } from "./product-image";

type Banner = BlockOf<"hero"> & { id: number };

/** One banner, or a slider when there are more. It never moves by itself, so nobody loses what they are reading. */
export function Banners({ banners, main }: { banners: Banner[]; /** The first banner holds the title of the page. */ main: boolean }) {
  const track = useRef<HTMLUListElement>(null);
  const [at, setAt] = useState(0);
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const update = () => setAt(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
    el.addEventListener("scroll", update, { passive: true });
    return () => el.removeEventListener("scroll", update);
  }, []);
  if (banners.length === 1) return <section className="hero"><BannerText banner={banners[0]!} main={main} /></section>;
  const go = (to: number) => track.current?.scrollTo({ left: to * track.current.clientWidth, behavior: "smooth" });
  return (
    <section className="banners" aria-roledescription="slider" aria-label="Offers and news">
      <ul ref={track}>{banners.map((b, i) => <li key={b.id} className="hero" inert={i !== at} aria-label={`${i + 1} of ${banners.length}`}><BannerText banner={b} main={main && i === 0} /></li>)}</ul>
      <div className="banner-tools">
        <button type="button" onClick={() => go(at - 1)} disabled={at === 0} aria-label="Banner before"><Icon name="left" size={18} /></button>
        <span aria-live="polite">{at + 1} of {banners.length}</span>
        <button type="button" onClick={() => go(at + 1)} disabled={at >= banners.length - 1} aria-label="Next banner"><Icon name="right" size={18} /></button>
      </div>
    </section>
  );
}

function BannerText({ banner, main }: { banner: Banner; main: boolean }) {
  const Title = main ? "h1" : "h2";
  return (
    <>
      <ProductImage src={banner.image} alt={banner.imageAlt} width={2240} height={700} eager={main} sizes="100vw" />
      <div className="hero-text">
        <Title>{banner.title}</Title>
        {banner.text && <p>{banner.text}</p>}
        <Link href={banner.href} className="button button-accent">{banner.linkText}</Link>
      </div>
    </>
  );
}
