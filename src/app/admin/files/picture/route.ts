import { idOf } from "@/lib/query";
import { setGroupPicture } from "@/server/admin/groups";
import { addPicture } from "@/server/admin/products";
import { setBlockPicture, setPostPicture } from "@/server/admin/content";
import { setStorePicture } from "@/server/admin/stores";
import { staffFor } from "@/server/staff";
import type { Staff } from "@/lib/staff";
import { MAX_PICTURE_BYTES } from "@/server/storage";
import { answer, readBytes } from "@/server/upload";

type Save = (staff: Staff, id: number, bytes: Uint8Array, item: number) => Promise<unknown>;
/** What a photo can be added to, and who may do that. */
const TARGETS: Record<string, { permission: "products" | "content"; save: Save }> = {
  product: { permission: "products", save: addPicture },
  category: { permission: "products", save: (by, id, bytes) => setGroupPicture(by, "category", id, bytes) },
  collection: { permission: "products", save: (by, id, bytes) => setGroupPicture(by, "collection", id, bytes) },
  block: { permission: "content", save: (by, id, bytes, item) => setBlockPicture(by, id, item, bytes) },
  post: { permission: "content", save: setPostPicture },
  store: { permission: "content", save: setStorePicture },
};

/** Adds one photo. */
export async function POST(request: Request) {
  const q = new URL(request.url).searchParams;
  const to = q.get("to") ?? "";
  const target = Object.hasOwn(TARGETS, to) ? TARGETS[to] : undefined;
  const staff = await staffFor(target?.permission ?? "products", request);
  if (staff instanceof Response) return staff;
  const id = idOf(q.get("id") ?? "");
  const item = Number(/^\d$/.exec(q.get("item") ?? "0")?.[0] ?? 0);
  if (!id || !target) return Response.json({ error: "The place for this photo was not found." }, { status: 404 });
  return answer(async () => void (await target.save(staff, id, await readBytes(request, MAX_PICTURE_BYTES), item)));
}
