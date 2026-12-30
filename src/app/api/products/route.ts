import { findBySlugs, listProducts } from "@/server/services/listing";
import { filterKeys, GENERAL_FILTERS, getListingPage } from "@/server/services/catalogue";
import { resolveSearch } from "@/server/services/search";
import { parseListing } from "@/lib/listing";

/** GET /api/products?collection=sofas or ?q=blue+sofa, plus the same filters as the page address. ?slugs=a,b returns those products. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const slug = params.get("collection");
  const q = params.get("q");
  const slugs = params.get("slugs");

  if (slugs) return Response.json({ items: await findBySlugs(slugs.split(",").slice(0, 20)) });
  if (slug) {
    const page = await getListingPage(slug);
    if (!page) return Response.json({ error: "This collection does not exist." }, { status: 404 });
    return Response.json(await listProducts(page.scope, parseListing(params, filterKeys(page.attributeKeys))));
  }
  if (q) {
    const found = await resolveSearch(q);
    if (!found) return Response.json({ items: [], total: 0, pages: 1 });
    return Response.json(await listProducts(found.scope, parseListing(params, filterKeys(GENERAL_FILTERS))));
  }
  return Response.json({ error: "Add a collection or a search word (q)." }, { status: 400 });
}
