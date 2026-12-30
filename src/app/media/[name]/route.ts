import { readPicture } from "@/server/storage";

/** Sends an uploaded photo. A photo never changes under the same name, so browsers may keep it for a year. */
export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const picture = await readPicture((await params).name);
  if (!picture) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(picture), { headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable" } });
}
