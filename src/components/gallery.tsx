"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { ProductImage } from "./product-image";

type Picture = { url: string; alt: string };

export function Gallery({ images, badge, sample }: { images: Picture[]; badge: string | null; /** Free stock photos stand in until the shop adds its own. */ sample: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  const zoom = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const [big, setBig] = useState({ on: false, x: 50, y: 50 });

  const show = (next: number, smooth = true) => {
    const to = (next + images.length) % images.length;
    setIndex(to);
    setBig({ on: false, x: 50, y: 50 });
    track.current?.scrollTo({ left: to * track.current.clientWidth, behavior: smooth ? "smooth" : "instant" });
  };

  // Follow finger swipes. The page keeps the right small picture marked.
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout>;
    const settle = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setIndex(Math.round(el.scrollLeft / el.clientWidth)), 90);
    };
    el.addEventListener("scroll", settle, { passive: true });
    return () => {
      clearTimeout(timer);
      el.removeEventListener("scroll", settle);
    };
  }, []);

  const current = images[index] ?? images[0]!;
  return (
    <div className="gallery">
      <div className="stage">
        <div className="stage-track" ref={track}>
          {images.map((img, i) => (
            <button key={img.url} type="button" tabIndex={i === index ? 0 : -1} aria-label={`Enlarge: ${img.alt}`} onClick={() => zoom.current?.showModal()}>
              <ProductImage src={img.url} alt={img.alt} eager={i === 0} sizes="(max-width: 900px) 100vw, 50vw" />
            </button>
          ))}
        </div>
        {badge && <span className="badge">{badge}</span>}
        <span className="stage-hint" aria-hidden="true"><Icon name="zoom" size={18} /></span>
      </div>
      <div className="thumbs">
        {images.map((img, i) => (
          <button key={img.url} type="button" aria-label={`Show picture ${i + 1} of ${images.length}`} aria-current={i === index} onClick={() => show(i)}><ProductImage src={img.url} alt="" /></button>
        ))}
      </div>

      {sample && <p className="sample-note">Sample photo. The real product can look different.</p>}

      <dialog
        ref={zoom}
        className="zoom"
        aria-label="Enlarged picture"
        onClose={() => setBig({ on: false, x: 50, y: 50 })}
        onClick={(e) => e.target === e.currentTarget && zoom.current?.close()}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") show(index + 1, false);
          if (e.key === "ArrowLeft") show(index - 1, false);
        }}
      >
        <button
          type="button"
          className="zoom-picture"
          data-big={big.on}
          aria-label={big.on ? "Zoom out" : "Zoom in"}
          onClick={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            const byKey = e.detail === 0;
            setBig({ on: !big.on, x: byKey ? 50 : ((e.clientX - box.left) / box.width) * 100, y: byKey ? 50 : ((e.clientY - box.top) / box.height) * 100 });
          }}
          onPointerMove={(e) => {
            if (!big.on) return;
            const box = e.currentTarget.getBoundingClientRect();
            setBig({ on: true, x: ((e.clientX - box.left) / box.width) * 100, y: ((e.clientY - box.top) / box.height) * 100 });
          }}
        >
          <span style={{ transformOrigin: `${big.x}% ${big.y}%` }}><ProductImage src={current.url} alt={current.alt} sizes="100vw" /></span>
        </button>
        <button type="button" className="icon-button zoom-close" aria-label="Close" onClick={() => zoom.current?.close()}><Icon name="close" /></button>
        <button type="button" className="icon-button zoom-back" aria-label="Previous picture" onClick={() => show(index - 1, false)}><Icon name="left" /></button>
        <button type="button" className="icon-button zoom-next" aria-label="Next picture" onClick={() => show(index + 1, false)}><Icon name="right" /></button>
      </dialog>
    </div>
  );
}
