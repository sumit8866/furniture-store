import { importProducts } from "@/server/admin/product-file";
import { importStock } from "@/server/admin/stock";
import { staffFor } from "@/server/staff";
import { answer, readBytes } from "@/server/upload";

const MAX = 8 * 1024 * 1024;

/** Reads a CSV file. It only checks the file, unless ?save=1 is there. */
export async function POST(request: Request, { params }: { params: Promise<{ what: string }> }) {
  const { what } = await params;
  if (what !== "products" && what !== "stock") return new Response("Not found", { status: 404 });
  const staff = await staffFor(what, request);
  if (staff instanceof Response) return staff;
  const save = new URL(request.url).searchParams.get("save") === "1";
  return answer(async () => (what === "products" ? importProducts : importStock)(staff, await readBytes(request, MAX), save));
}
