import { isTextLink } from "./links";

/*
 * Simple marks for longer texts, so staff can write without HTML and nobody can put code in a page:
 *   ## Heading      - point      1. step      **bold**      [words](/pages/contact)
 * An empty line starts a new paragraph.
 */

export type Piece = { kind: "text"; text: string } | { kind: "bold"; text: string } | { kind: "link"; text: string; href: string };
export type RichBlock = { kind: "heading"; pieces: Piece[] } | { kind: "text"; lines: Piece[][] } | { kind: "list"; ordered: boolean; items: Piece[][] };

const MARK = /\*\*([^*\n]{1,500})\*\*|\[([^[\]\n]{1,200})\]\(([^()\s]{1,300})\)/g;

export function readPieces(line: string): Piece[] {
  const pieces: Piece[] = [];
  let at = 0;
  for (const match of line.matchAll(MARK)) {
    const [whole, bold, words, href] = match;
    // A link that is not allowed stays as plain text, so staff can see that something is wrong with it.
    if (href !== undefined && !isTextLink(href)) continue;
    if (match.index > at) pieces.push({ kind: "text", text: line.slice(at, match.index) });
    pieces.push(bold !== undefined ? { kind: "bold", text: bold } : { kind: "link", text: words!, href: href! });
    at = match.index + whole.length;
  }
  if (at < line.length) pieces.push({ kind: "text", text: line.slice(at) });
  return pieces;
}

export function readRich(text: string): RichBlock[] {
  const blocks: RichBlock[] = [];
  let open: RichBlock | null = null;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const heading = /^#{1,4}\s+(.+)$/.exec(line);
    const point = /^(?:[-•]|(\d{1,3})[.)])\s+(.+)$/.exec(line);
    if (line === "") open = null;
    else if (heading) {
      blocks.push({ kind: "heading", pieces: readPieces(heading[1]!) });
      open = null;
    } else if (point) {
      const ordered = point[1] !== undefined;
      if (open?.kind !== "list" || open.ordered !== ordered) blocks.push((open = { kind: "list", ordered, items: [] }));
      open.items.push(readPieces(point[2]!));
    } else {
      if (open?.kind !== "text") blocks.push((open = { kind: "text", lines: [] }));
      open.lines.push(readPieces(line));
    }
  }
  return blocks;
}

/** The words without the marks, for search engines. */
export const plainText = (text: string) =>
  readRich(text)
    .map((b) => (b.kind === "heading" ? [b.pieces] : b.kind === "text" ? b.lines : b.items).map((pieces) => pieces.map((p) => p.text).join("")).join(" "))
    .join(" ");
