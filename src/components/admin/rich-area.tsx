"use client";

import { useContext, useEffect, useId, useRef, useState } from "react";
import { FormContext } from "../form";
import { RichText } from "../rich-text";

type Mark = { label: string; text: string; add: (chosen: string) => string };
const lines = (text: string, put: (line: string, i: number) => string) => text.split("\n").map((l, i) => (l.trim() ? put(l, i) : l)).join("\n");
const MARKS: Mark[] = [
  { label: "Heading", text: "Heading", add: (t) => `## ${t || "Heading"}` },
  { label: "Bold", text: "bold", add: (t) => `**${t || "bold"}**` },
  { label: "Points", text: "point", add: (t) => lines(t || "First point\nSecond point", (l) => `- ${l}`) },
  { label: "Steps", text: "step", add: (t) => lines(t || "First step\nSecond step", (l, i) => `${i + 1}. ${l}`) },
  { label: "Link", text: "link", add: (t) => `[${t || "words"}](/pages/contact)` },
];

/** A field for longer texts. The buttons add simple marks, and "See it" shows the result. */
export function RichArea({ label, name, defaultValue = "", rows = 14, maxLength = 30_000 }: { label: string; name: string; defaultValue?: string; rows?: number; maxLength?: number }) {
  const { errors, values } = useContext(FormContext);
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  const [seen, setSeen] = useState<string | null>(null);
  const error = errors[name];
  // A message about this text needs the field, not the preview.
  useEffect(() => {
    if (error) setSeen(null);
  }, [error]);

  // An "add" form is emptied after saving. The preview would still show the old text.
  useEffect(() => {
    const form = area.current?.form;
    const write = () => setSeen(null);
    form?.addEventListener("reset", write);
    return () => form?.removeEventListener("reset", write);
  }, []);

  function mark({ add }: Mark) {
    const el = area.current;
    if (!el) return;
    el.focus();
    const chosen = el.value.slice(el.selectionStart, el.selectionEnd);
    const start = el.selectionStart;
    const text = add(chosen);
    // This keeps the undo key working. Setting the value would lose what came before.
    if (!document.execCommand("insertText", false, text)) el.setRangeText(text, start, el.selectionEnd, "end");
  }

  return (
    <div className="field rich-area">
      <label htmlFor={id}>{label}</label>
      <div className="rich-tools" role="group" aria-label={`Marks for "${label}"`}>
        {MARKS.map((m) => <button key={m.label} type="button" onClick={() => mark(m)} disabled={seen !== null}>{m.label}</button>)}
        <button type="button" className="rich-see" aria-pressed={seen !== null} onClick={() => setSeen(seen === null ? (area.current?.value ?? "") : null)}>{seen === null ? "See it" : "Write"}</button>
      </div>
      <textarea ref={area} id={id} name={name} rows={rows} maxLength={maxLength} defaultValue={values?.[name] ?? defaultValue} hidden={seen !== null} aria-invalid={error ? true : undefined} aria-describedby={`${id}-note`} />
      {seen !== null && <div className="rich-preview">{seen.trim() ? <RichText text={seen} /> : <p className="soft">Nothing written yet.</p>}</div>}
      <p id={`${id}-note`} className={error ? "field-error" : undefined}>{error ?? "Leave an empty line between paragraphs. Select words and press a button to mark them."}</p>
    </div>
  );
}
