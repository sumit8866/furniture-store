import { suggest } from "@/server/services/search";

/** GET /api/search/suggest?q=sof */
export async function GET(request: Request) {
  return Response.json(await suggest(new URL(request.url).searchParams.get("q") ?? ""));
}
