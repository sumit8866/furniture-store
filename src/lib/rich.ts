import { isTextLink } from "./links";

/*
 * Simple marks for longer texts, so staff can write without HTML and nobody can put code in a page:
 *   ## Heading   ### Small heading   - point   1. step   > quote   **bold**   __italic__   [words](/pages/contact)
 * An empty line starts a new paragraph. A \ before a mark shows the mark itself.
 * The editor in the admin writes these marks (src/lib/rich-editor.ts), and the shop reads them.
 */

export type Piece = { text: string; bold?: true; italic?: true; href?: string };
export type RichBlock = { kind: "heading"; level: 2 | 3; pieces: Piece[] } | { kind: "text"; lines: Piece[][] } | { kind: "quote"; lines: Piece[][] } | { kind: "list"; ordered: boolean; items: Piece[][] };

const MARK = /\\([\\*_[\]#>•.)-])|__((?:\\.|[^_\\\n])+)__|\*\*((?:\\.|[^*\\\n])+)\*\*|\[((?:\\.|[^[\]\\\n])+)\]\(([^()\s]{1,300})\)/g;

const same = (a: Piece, b: Piece) => a.bold === b.bold && a.italic === b.italic && a.href === b.href;

/** Neighbours with the same look become one piece. */
export function joinPieces(pieces: Piece[]): Piece[] {
  const out: Piece[] = [];
  for (const p of pieces) {
    const last = out.at(-1);
    if (last && same(last, p)) out[out.length - 1] = { ...last, text: last.text + p.text };
    else if (p.text) out.push(p);
  }
  return out;
}

function read(line: string, look: Omit<Piece, "text">): Piece[] {
  const pieces: Piece[] = [];
  let at = 0;
  for (const match of line.matchAll(MARK)) {
    const [whole, plain, italic, bold, words, href] = match;
    // A link that is not allowed stays as plain text, so staff can see that something is wrong with it.
    if (href !== undefined && !isTextLink(href)) continue;
    pieces.push({ ...look, text: line.slice(at, match.index) });
    if (plain !== undefined) pieces.push({ ...look, text: plain });
    else if (italic !== undefined) pieces.push(...read(italic, { ...look, italic: true }));
    else if (bold !== undefined) pieces.push(...read(bold, { ...look, bold: true }));
    else pieces.push(...read(words!, { ...look, href }));
    at = match.index + whole.length;
  }
  pieces.push({ ...look, text: line.slice(at) });
  return pieces;
}

export const readPieces = (line: string): Piece[] => joinPieces(read(line, {}));

export function readRich(text: string): RichBlock[] {
  const blocks: RichBlock[] = [];
  let open = null as RichBlock | null;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const heading = /^(#{1,4})\s+(.+)$/.exec(line);
    const point = /^(?:[-•]|(\d{1,3})[.)])\s+(.+)$/.exec(line);
    if (line === "") open = null;
    else if (heading) {
      blocks.push({ kind: "heading", level: heading[1]!.length > 2 ? 3 : 2, pieces: readPieces(heading[2]!) });
      open = null;
    } else if (point) {
      const ordered = point[1] !== undefined;
      if (open?.kind !== "list" || open.ordered !== ordered) blocks.push((open = { kind: "list", ordered, items: [] }));
      open.items.push(readPieces(point[2]!));
    } else {
      const quote = /^>\s+(.+)$/.exec(line);
      const kind = quote ? "quote" : "text";
      if (open?.kind !== kind) blocks.push((open = { kind, lines: [] }));
      (open as { lines: Piece[][] }).lines.push(readPieces(quote ? quote[1]! : line));
    }
  }
  return blocks;
}

/** The words without the marks, for search engines. */
export const plainText = (text: string) =>
  readRich(text)
    .map((b) => (b.kind === "heading" ? [b.pieces] : b.kind === "list" ? b.items : b.lines).map((pieces) => pieces.map((p) => p.text).join("")).join(" "))
    .join(" ");

/* ---------- Writing the marks ---------- */

function writePiece({ text, bold, italic, href }: Piece) {
  // Spaces stay outside the marks: "**word** next", not "**word **next".
  const [, before, words, after] = /^(\s*)([^]*?)(\s*)$/.exec(text)!;
  if (!words) return text;
  // A link without other marks may hold its own spaces, so its words stay in one piece.
  if (href && !bold && !italic) return `[${text.replace(/[\\*_[\]]/g, "\\$&")}](${href})`;
  let out = words.replace(/[\\*_[\]]/g, "\\$&");
  if (bold) out = `**${out}**`;
  if (href) out = `[${out}](${href})`;
  if (italic) out = `__${out}__`;
  return before + out + after;
}

/** One line. A start that looks like a mark, such as "- " or "1. ", gets a \ so it stays as typed. */
const writeLine = (pieces: Piece[]) =>
  joinPieces(pieces).map(writePiece).join("").trim().replace(/^([-•>]|#{1,4})(?=\s)/, "\\$1").replace(/^(\d{1,3})([.)])(?=\s)/, "$1\\$2");

export const writeRich = (blocks: RichBlock[]) =>
  blocks
    .map((b) => {
      if (b.kind === "heading") return `${"#".repeat(b.level)} ${writeLine(b.pieces)}`;
      if (b.kind === "list") return b.items.map((item, i) => `${b.ordered ? `${(i % 999) + 1}.` : "-"} ${writeLine(item)}`).join("\n");
      return b.lines.map((line) => (b.kind === "quote" ? "> " : "") + writeLine(line)).join("\n");
    })
    .join("\n\n");
