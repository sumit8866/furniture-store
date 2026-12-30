import { PINCODE } from "@/lib/delivery";
import { checkDelivery } from "@/server/services/delivery";

/** GET /api/delivery?pincode=380054&product=mira-3-seater-fabric-sofa-in-moss-green */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const pincode = params.get("pincode")?.trim() ?? "";
  if (!PINCODE.test(pincode)) return Response.json({ error: "Enter a 6-digit pincode." }, { status: 400 });
  const result = await checkDelivery({ pincode, slug: params.get("product") ?? "" });
  if (!result) return Response.json({ error: "This product does not exist." }, { status: 404 });
  return Response.json(result);
}
