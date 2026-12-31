"use client";

import { useContext, useEffect, useId, useRef, useState, type ComponentType } from "react";
import { FormContext } from "../form";
import type QuillEditor from "./quill-editor";

type Handle = Parameters<Parameters<typeof QuillEditor>[0]["onReady"]>[0];

/**
 * A field for longer texts, with the Quill editor. The form sends the simple marks of src/lib/rich.ts, not HTML.
 * Until the editor has loaded, or when it cannot load, the same text is in a normal field.
 */
export function RichArea({ label, name, defaultValue = "", rows = 14, maxLength = 30_000 }: { label: string; name: string; defaultValue?: string; rows?: number; maxLength?: number }) {
  const { errors, values, recheck } = useContext(FormContext);
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(values?.[name] ?? defaultValue);
  const [Editor, setEditor] = useState<ComponentType<Parameters<typeof QuillEditor>[0]> | null>(null);
  const [handle, setHandle] = useState<Handle | null>(null);
  const [badLink, setBadLink] = useState<string | null>(null);
  const error = errors[name];

  useEffect(() => {
    let here = true;
    import("./quill-editor").then((m) => here && setEditor(() => m.default), () => {});
    return () => void (here = false);
  }, []);

  // An "add" form is emptied after saving.
  useEffect(() => {
    const form = area.current?.form;
    const empty = () => {
      setText(defaultValue);
      setBadLink(null);
      handle?.write(defaultValue);
    };
    form?.addEventListener("reset", empty);
    return () => form?.removeEventListener("reset", empty);
  }, [handle, defaultValue]);

  const hint = handle ? "Select words and press a button. Press Enter twice for a new paragraph." : "Leave an empty line between paragraphs.";
  const link = badLink && `The link "${badLink}" does not work, so it is not saved. Use a page of the shop, such as /pages/contact, or an address with https://.`;
  return (
    <div className="field rich-area" style={{ "--rows": rows } as React.CSSProperties}>
      <label id={`${id}-label`} htmlFor={id} onClick={() => handle?.focus()}>{label}</label>
      <textarea ref={area} id={id} name={name} rows={rows} maxLength={handle ? undefined : maxLength} value={text} onChange={(e) => setText(e.target.value)} hidden={handle !== null} aria-invalid={error && !handle ? true : undefined} aria-describedby={`${id}-note`} />
      {Editor && (
        <Editor
          start={text}
          labelId={`${id}-label`}
          noteId={`${id}-note`}
          wrong={Boolean(error)}
          onReady={setHandle}
          onText={(next, bad) => {
            setText(next);
            setBadLink(bad);
            // The check reads the form, so it waits until the new text is in it.
            setTimeout(() => recheck(name));
          }}
        />
      )}
      <p id={`${id}-note`} className={error || link ? "field-error" : undefined}>{error ?? link ?? hint}</p>
    </div>
  );
}
