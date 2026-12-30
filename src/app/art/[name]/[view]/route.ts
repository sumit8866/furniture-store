import { drawings, type DrawingName } from "@/art/draw";
import { renderProduct, renderWide, type View } from "@/art/scene";

const HEX = /^[0-9a-f]{6}$/i;
const VIEWS = new Set<View>(["room", "plain", "size", "detail"]);

function whole(value: string | null, fallback: number, max: number) {
  const n = Number(value);
  return value !== null && Number.isFinite(n) ? Math.min(max, Math.max(0, Math.round(n))) : fallback;
}

export async function GET(request: Request, { params }: { params: Promise<{ name: string; view: string }> }) {
  const { name, view } = await params;
  const q = new URL(request.url).searchParams;

  let svg: string | null = null;
  if (name === "scene") svg = renderWide(view);
  else if (Object.hasOwn(drawings, name) && VIEWS.has(view as View)) {
    // Only plain letters, digits, dots and hyphens reach the drawing, so the address cannot inject markup.
    const colour = (key: string, fallback: string) => (HEX.test(q.get(key) ?? "") ? `#${q.get(key)}` : fallback);
    const layout = (q.get("m") ?? "").replace(/[^a-z0-9.-]/g, "").slice(0, 40);
    const [w = 0, d = 0, h = 0] = (q.get("d") ?? "").split("x").map((v) => whole(v, 0, 999));
    svg = renderProduct(
      name as DrawingName,
      {
        c: colour("c", "#8a8f86"),
        w: colour("w", "#7a4a2b"),
        n: whole(q.get("n"), 2, 8),
        m: layout,
        x: whole(q.get("x"), 420, 640),
        y: whole(q.get("y"), 320, 520),
      },
      view as View,
      whole(q.get("s"), 1, 999),
      { w, d, h },
    );
  }

  if (!svg) return new Response("Not found", { status: 404 });
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": process.env.NODE_ENV === "production" ? "public, max-age=31536000, immutable" : "no-cache",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}
