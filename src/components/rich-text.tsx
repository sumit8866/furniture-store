import Link from "next/link";
import { isInside } from "@/lib/links";
import { readRich, type Piece } from "@/lib/rich";

const Pieces = ({ pieces }: { pieces: Piece[] }) =>
  pieces.map((p, i) => {
    if (p.kind === "bold") return <b key={i}>{p.text}</b>;
    if (p.kind === "text") return p.text;
    if (isInside(p.href)) return <Link key={i} href={p.href}>{p.text}</Link>;
    return <a key={i} href={p.href} rel="noopener">{p.text}</a>;
  });

/** Text written with the simple marks of src/lib/rich.ts. It builds normal elements, so typed HTML shows as text. */
export function RichText({ text, small = false }: { text: string; small?: boolean }) {
  const Heading = small ? "h3" : "h2";
  return (
    <div className="rich">
      {readRich(text).map((b, i) => {
        if (b.kind === "heading") return <Heading key={i}><Pieces pieces={b.pieces} /></Heading>;
        if (b.kind === "text") return <p key={i}>{b.lines.map((line, n) => <span key={n}>{n > 0 && <br />}<Pieces pieces={line} /></span>)}</p>;
        const items = b.items.map((item, n) => <li key={n}><Pieces pieces={item} /></li>);
        return b.ordered ? <ol key={i}>{items}</ol> : <ul key={i}>{items}</ul>;
      })}
    </div>
  );
}
