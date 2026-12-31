import { isTextLink } from "./links";
import { joinPieces, readRich, writeRich, type Piece, type RichBlock } from "./rich";

/* Turns the marks of rich.ts into what the Quill editor shows, and back. HTML is never saved. */

export type Op = { insert?: unknown; attributes?: Record<string, unknown> };

/** Helps with links as people type them: "www.shop.in" and "name@shop.in" work too. */
export function tidyLink(typed: string): string {
  const link = typed.trim().replace(/^http:\/\//i, "https://").replace(/[()\s]/g, (c) => ({ "(": "%28", ")": "%29" })[c] ?? "%20");
  if (isTextLink(link)) return link;
  const longer = /^[^\s/@:]+@[^\s/@:]+\.[^\s/@:]+$/.test(link) ? `mailto:${link}` : /^[a-z\d-]+(\.[a-z\d-]+)+([/?#].*)?$/i.test(link) ? `https://${link}` : "";
  return isTextLink(longer) ? longer : typed.trim();
}

const lineLook = (b: RichBlock) => (b.kind === "heading" ? { header: b.level } : b.kind === "list" ? { list: b.ordered ? "ordered" : "bullet" } : b.kind === "quote" ? { blockquote: true } : undefined);
const linesOf = (b: RichBlock) => (b.kind === "heading" ? [b.pieces] : b.kind === "list" ? b.items : b.lines);

/** Marks to editor. Two blocks of the same kind get an empty line between them, as in the marks. */
export function toOps(text: string): Op[] {
  const ops: Op[] = [];
  let last = "";
  for (const b of readRich(text)) {
    const attributes = lineLook(b);
    const kind = JSON.stringify(attributes ?? {});
    if (kind === last && b.kind !== "heading") ops.push({ insert: "\n" });
    last = kind;
    for (const pieces of linesOf(b)) {
      for (const { text: insert, bold, italic, href } of pieces) ops.push(bold || italic || href ? { insert, attributes: { ...(bold && { bold }), ...(italic && { italic }), ...(href && { link: href }) } } : { insert });
      ops.push(attributes ? { insert: "\n", attributes } : { insert: "\n" });
    }
  }
  return ops.length > 0 ? ops : [{ insert: "\n" }];
}

/** Editor to marks. Anything the shop cannot show, such as a pasted picture or a colour, is left out. */
export function fromOps(ops: Op[]): string {
  const blocks: RichBlock[] = [];
  let open = null as RichBlock | null;
  let line: Piece[] = [];
  const endLine = (look: Record<string, unknown>) => {
    const pieces = joinPieces(line);
    line = [];
    if (!pieces.some((p) => p.text.trim())) {
      open = null;
      return;
    }
    if (look.header) {
      blocks.push({ kind: "heading", level: Number(look.header) > 2 ? 3 : 2, pieces });
      open = null;
    } else if (look.list) {
      const ordered = look.list === "ordered";
      if (open?.kind !== "list" || open.ordered !== ordered) blocks.push((open = { kind: "list", ordered, items: [] }));
      open.items.push(pieces);
    } else {
      const kind = look.blockquote ? "quote" : "text";
      if (open?.kind !== kind) blocks.push((open = { kind, lines: [] }));
      (open as { lines: Piece[][] }).lines.push(pieces);
    }
  };
  for (const { insert, attributes: look = {} } of ops) {
    if (typeof insert !== "string") continue;
    insert.split("\n").forEach((part, i) => {
      if (i > 0) endLine(look);
      const text = part.replace(/\p{Cc}/gu, " ");
      if (text) line.push({ text, ...(look.bold ? { bold: true as const } : {}), ...(look.italic ? { italic: true as const } : {}), ...(typeof look.link === "string" && isTextLink(look.link) ? { href: look.link } : {}) });
    });
  }
  endLine({});
  return writeRich(blocks);
}

/** The first link the shop would not open, or null. */
export const wrongLink = (ops: Op[]) => ops.map((op) => op.attributes?.link).find((link): link is string => typeof link === "string" && !isTextLink(link)) ?? null;
