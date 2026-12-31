import Image from "next/image";
import { photoUrl, samplePhoto } from "@/art/photos";

type Props = { src: string; alt: string; eager?: boolean; sizes?: string; className?: string; width?: number; height?: number };

const WIDTHS = [160, 320, 480, 640, 960, 1280, 1920];

/** Sample products show a free photo from Unsplash, or their drawing. Uploaded photos are resized by Next.js. */
export function ProductImage({ src, alt, eager = false, sizes = "(max-width: 700px) 50vw, 25vw", className, width = 800, height = 800 }: Props) {
  const photo = samplePhoto(src);
  const load = { width, height, className, loading: eager ? "eager" : "lazy", fetchPriority: eager ? "high" : "auto", decoding: "async" } as const;
  if (photo) {
    const at = (w: number) => photoUrl(photo, w, Math.round((w * height) / width));
    // The sample texts describe the old drawings, so a photo of a room brings its own text.
    const text = alt.startsWith("Drawing of") ? (photo.alt ?? "") : alt;
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={at(960)} srcSet={WIDTHS.map((w) => `${at(w)} ${w}w`).join(", ")} sizes={sizes} alt={text} {...load} />;
  }
  if (src.startsWith("/art/")) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} {...load} />;
  }
  return <Image src={src} alt={alt} width={width} height={height} sizes={sizes} className={className} loading={eager ? "eager" : "lazy"} />;
}
