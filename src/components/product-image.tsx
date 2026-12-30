import Image from "next/image";

type Props = { src: string; alt: string; eager?: boolean; sizes?: string; className?: string; width?: number; height?: number };

/** Sample drawings are small SVG files, so they load as they are. Real photos are resized by Next.js. */
export function ProductImage({ src, alt, eager = false, sizes = "(max-width: 700px) 50vw, 25vw", className, width = 800, height = 800 }: Props) {
  if (src.startsWith("/art/")) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} width={width} height={height} className={className} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : "auto"} decoding="async" />;
  }
  return <Image src={src} alt={alt} width={width} height={height} sizes={sizes} className={className} loading={eager ? "eager" : "lazy"} />;
}
