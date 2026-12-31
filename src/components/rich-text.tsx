import Link from "next/link";
import { isInside } from "@/lib/links";
import { readRich, type Piece } from "@/lib/rich";

const Pieces = ({ pieces }: { pieces: Piece[] }) =>
  pieces.map(({ text, bold, italic, href }, i) => {
    let out: React.ReactNode = text;
    if (bold) out = <b>{out}</b>;
    if (italic) out = <em>{out}</em>;
    if (href) out = isInside(href) ? <Link href={href}>{out}</Link> : <a href={href} rel="noopener">{out}</a>;
    return <span key={i}>{out}</span>;
  });

const Lines = ({ lines }: { lines: Piece[][] }) => lines.map((line, n) => <span key={n}>{n > 0 && <br />}<Pieces pieces={line} /></span>);

/** Text written with the simple marks of src/lib/rich.ts. It builds normal elements, so typed HTML shows as text. */
export function RichText({ text, small = false }: { text: string; small?: boolean }) {
  return (
    <div className="rich">
      {readRich(text).map((b, i) => {
        if (b.kind === "heading") {
          const Heading = `h${b.level + (small ? 1 : 0)}` as "h2" | "h3" | "h4";
          return <Heading key={i}><Pieces pieces={b.pieces} /></Heading>;
        }
        if (b.kind === "text") return <p key={i}><Lines lines={b.lines} /></p>;
        if (b.kind === "quote") return <blockquote key={i}><Lines lines={b.lines} /></blockquote>;
        const items = b.items.map((item, n) => <li key={n}><Pieces pieces={item} /></li>);
        return b.ordered ? <ol key={i}>{items}</ol> : <ul key={i}>{items}</ul>;
      })}
    </div>
  );
}
