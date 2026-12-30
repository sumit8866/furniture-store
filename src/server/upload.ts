import "server-only";
import { Problem } from "@/lib/problem";

/** Reads a sent file, and stops as soon as it is too big. */
export async function readBytes(request: Request, max: number): Promise<Uint8Array> {
  const tooBig = new Problem(`This file is too big. Use a file up to ${Math.floor(max / 1024 / 1024)} MB.`);
  if (Number(request.headers.get("content-length") ?? 0) > max) throw tooBig;
  const parts: Uint8Array[] = [];
  let size = 0;
  if (request.body) {
    for await (const part of request.body as unknown as AsyncIterable<Uint8Array>) {
      size += part.length;
      if (size > max) throw tooBig;
      parts.push(part);
    }
  }
  if (size === 0) throw new Problem("Choose a file first.");
  return new Uint8Array(Buffer.concat(parts));
}

/** Turns a Problem into an answer the page can show. */
export async function answer(work: () => Promise<unknown>) {
  try {
    return Response.json((await work()) ?? { ok: true });
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    return Response.json({ error: error.message }, { status: 400 });
  }
}
