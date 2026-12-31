"use client";

import { useEffect, useRef, useState } from "react";
import ReactQuill from "react-quill-new";
import "react-quill-new/dist/quill.snow.css";
import { fromOps, tidyLink, toOps, wrongLink } from "@/lib/rich-editor";

/* Loaded only in the browser, by rich-area.tsx. Quill needs the page to exist before it starts. */

const { Quill } = ReactQuill;
type Editor = InstanceType<typeof Quill>;

const LinkFormat = Quill.import("formats/link") as unknown as { new (...args: never[]): object; sanitize(url: string): string };
class ShopLink extends LinkFormat {
  static sanitize(url: string) {
    return super.sanitize(tidyLink(url));
  }
}
Quill.register("formats/link", ShopLink as never, true);

// These stay the same objects, because a new one would start the editor again.
const FORMATS = ["header", "bold", "italic", "list", "blockquote", "link"];
const MODULES = { toolbar: [[{ header: [2, 3, false] }], ["bold", "italic"], [{ list: "bullet" }, { list: "ordered" }], ["blockquote", "link"], ["clean"]] };
const NAMES: [string, string][] = [[".ql-header .ql-picker-label", "Text size"], [".ql-bold", "Bold"], [".ql-italic", "Italic"], ['.ql-list[value="bullet"]', "Points"], ['.ql-list[value="ordered"]', "Steps"], [".ql-blockquote", "Quote"], [".ql-link", "Link"], [".ql-clean", "Remove the style"]];

type Props = { start: string; labelId: string; noteId: string; wrong: boolean; onText: (text: string, badLink: string | null) => void; onReady: (editor: { focus: () => void; write: (text: string) => void }) => void };

export default function QuillEditor({ start, labelId, noteId, wrong, onText, onReady }: Props) {
  const [box, setBox] = useState<HTMLElement | null>(null);
  const [first] = useState(() => ({ ops: toOps(start) }));
  const quill = useRef<ReactQuill>(null);
  const ready = useRef(onReady);

  useEffect(() => {
    const editor = quill.current?.getEditor() as Editor | undefined;
    if (!box || !editor) return;
    for (const [part, name] of NAMES) {
      const button = box.querySelector(part);
      button?.setAttribute("aria-label", name);
      button?.setAttribute("title", name);
    }
    box.querySelector<HTMLElement>(".ql-tooltip input")?.setAttribute("data-link", "/pages/contact or https://...");
    const { root } = editor;
    for (const [key, value] of Object.entries({ role: "textbox", "aria-multiline": "true", "aria-labelledby": labelId, "aria-describedby": noteId })) root.setAttribute(key, value);
    ready.current({ focus: () => editor.focus(), write: (text) => void editor.setContents(toOps(text) as never, "silent") });
  }, [box, labelId, noteId]);

  useEffect(() => {
    const root = quill.current?.getEditor().root;
    if (wrong) root?.setAttribute("aria-invalid", "true");
    else root?.removeAttribute("aria-invalid");
  }, [box, wrong]);

  return (
    <div ref={setBox} className="rich-quill">
      {box && (
        <ReactQuill
          ref={quill}
          bounds={box}
          defaultValue={first as never}
          formats={FORMATS}
          modules={MODULES}
          onChange={(_html, _change, source, editor) => {
            if (source === "silent") return;
            const { ops } = editor.getContents();
            onText(fromOps(ops), wrongLink(ops));
          }}
        />
      )}
    </div>
  );
}
