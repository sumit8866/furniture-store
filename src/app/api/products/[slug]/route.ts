import { getProduct } from "@/server/services/product";

/** GET /api/products/mira-3-seater-fabric-sofa-in-moss-green */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const product = await getProduct((await params).slug);
  if (!product) return Response.json({ error: "This product does not exist." }, { status: 404 });
  const { id, slug, sku, name, description, highlights, care, pricePaise, mrpPaise, badge, stock, brand, category, model, images, specs, options, warrantyPlans } = product;
  return Response.json({
    id, slug, sku, name, description, highlights, care, pricePaise, mrpPaise, badge,
    inStock: stock > 0,
    brand: brand.name,
    category: { slug: category.slug, name: category.name },
    rating: { average: model.ratingAverage, count: model.ratingCount },
    images: images.map(({ url, alt }) => ({ url, alt })),
    specs, options, warrantyPlans,
  });
}
