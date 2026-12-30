"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { shrinkPhoto } from "@/lib/shrink";
import type { FileReport } from "@/server/admin/stock";
import { toast } from "../toaster";

/** Sends a file. Gives the answer, or a message that says what went wrong. */
async function post<T>(url: string, file: Blob): Promise<T | { error: string }> {
  try {
    const response = await fetch(url, { method: "POST", body: file });
    // The hosting itself refuses very big files, before the store sees them.
    if (response.status === 413) return { error: "This file is too big. Use a smaller one, below 4 MB." };
    const data = (await response.json().catch(() => null)) as T | null;
    return data ?? { error: "The store could not read this file. Try again." };
  } catch {
    return { error: "The file was not sent. Check your internet connection and try again." };
  }
}

/** Adds photos by choosing files or by dropping them here. */
export function PictureUpload({ to, id, item, many = false, label }: { to: "product" | "category" | "collection" | "block" | "post" | "store"; id: number; item?: number; many?: boolean; label: string }) {
  const router = useRouter();
  const field = useId();
  const [status, setStatus] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [over, setOver] = useState(false);
  const [drawing, startDrawing] = useTransition();
  const busy = status !== "" || drawing;

  async function add(files: File[]) {
    const list = many ? files : files.slice(0, 1);
    if (list.length === 0 || busy) return;
    const failed: string[] = [];
    // One after the other, so the pictures keep the order they were chosen in.
    for (const [i, file] of list.entries()) {
      setStatus(list.length > 1 ? `Adding photo ${i + 1} of ${list.length}` : "Adding the photo");
      const answer = await post<{ ok: true }>(`/admin/files/picture?to=${to}&id=${id}${item === undefined ? "" : `&item=${item}`}`, await shrinkPhoto(file));
      if ("error" in answer) failed.push(`${file.name}: ${answer.error}`);
    }
    setErrors(failed);
    setStatus("");
    const added = list.length - failed.length;
    if (added > 0) toast(added === 1 ? "Photo added" : `${added} photos added`);
    startDrawing(() => router.refresh());
  }

  return (
    <div className="drop" data-over={over} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void add([...e.dataTransfer.files]); }}>
      <input id={field} type="file" className="sr-only" accept="image/jpeg,image/png,image/webp,image/avif" multiple={many} disabled={busy} onChange={(e) => { const files = [...(e.currentTarget.files ?? [])]; e.currentTarget.value = ""; void add(files); }} />
      <label htmlFor={field} className="button button-line">{busy ? status || "Loading" : label}</label>
      <p>JPG, PNG or WebP. Big photos are made smaller first. You can also drop files here.</p>
      <div role="status">{errors.map((e) => <p key={e} className="field-error">{e}</p>)}</div>
    </div>
  );
}

/** Checks a CSV file first, shows what would change, and saves it only after a second click. */
export function FileImport({ what }: { what: "products" | "stock" }) {
  const router = useRouter();
  const field = useId();
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<FileReport | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(chosen: File, save: boolean) {
    setBusy(true);
    setError("");
    const answer = await post<FileReport>(`/admin/files/import/${what}${save ? "?save=1" : ""}`, chosen);
    setBusy(false);
    if ("error" in answer) return setError(answer.error);
    setReport(answer);
    if (save && answer.errors.length === 0) {
      toast("File saved");
      setFile(null);
      setReport(null);
      router.refresh();
    }
  }
  const count = report ? report.added + report.changed : 0;
  const names = (n: number) => `${n.toLocaleString("en-IN")} ${n === 1 ? "product" : "products"}`;

  return (
    <div className="form">
      <div className="drop">
        <input id={field} type="file" className="sr-only" accept=".csv,text/csv" disabled={busy} onChange={(e) => { const chosen = e.currentTarget.files?.[0] ?? null; e.currentTarget.value = ""; setFile(chosen); setReport(null); setError(""); if (chosen) void send(chosen, false); }} />
        <label htmlFor={field} className="button button-line">{busy ? "Reading the file" : file ? "Choose another file" : "Choose a CSV file"}</label>
        <p>{file ? file.name : "The file is only checked first. You save it in the next step."}</p>
      </div>
      <div role="status" className="stack">
        {error && <p className="field-error">{error}</p>}
        {report && report.errors.length > 0 && (
          <div><p className="field-error">{report.errors.length} {report.errors.length === 1 ? "problem" : "problems"}. Nothing was saved. Fix them in the file and choose it again.</p><ul className="report">{report.errors.slice(0, 100).map((e) => <li key={e}>{e}</li>)}{report.errors.length > 100 && <li>and {report.errors.length - 100} more</li>}</ul></div>
        )}
        {report && report.errors.length === 0 && <p><b>{count === 0 ? "This file changes nothing." : `This file ${[report.added > 0 && `adds ${names(report.added)}`, report.changed > 0 && `changes ${names(report.changed)}`].filter(Boolean).join(" and ")}.`}</b>{report.same > 0 && ` ${names(report.same)} ${report.same === 1 ? "stays" : "stay"} the same.`}</p>}
        {report && report.notes.length > 0 && <ul className="report">{report.notes.slice(0, 50).map((n) => <li key={n}>{n}</li>)}</ul>}
      </div>
      {file && report && report.errors.length === 0 && count > 0 && <button type="button" className="button button-accent" disabled={busy} onClick={() => void send(file, true)}>{busy ? "Saving" : `Save ${names(count)}`}</button>}
    </div>
  );
}
