import { toCsv } from "@/lib/csv";
import { dayOf, one, pick } from "@/lib/query";
import type { Permission } from "@/lib/staff";
import { exportOrders, ORDER_VIEWS } from "@/server/admin/orders";
import { exportProducts } from "@/server/admin/product-file";
import { indianDay } from "@/lib/dates";
import { exportStock } from "@/server/admin/stock";
import { staffFor } from "@/server/staff";

const FILES: Record<string, { permission: Permission; rows: (q: URLSearchParams) => Promise<unknown[][]> }> = {
  orders: { permission: "orders", rows: (q) => exportOrders({ view: pick(q.get("view") ?? "", ORDER_VIEWS, "all"), search: one(q.get("q") ?? ""), from: dayOf(q.get("from") ?? ""), to: dayOf(q.get("to") ?? "") }) },
  products: { permission: "products", rows: exportProducts },
  stock: { permission: "stock", rows: exportStock },
};

/** Downloads a file for Excel. */
export async function GET(request: Request, { params }: { params: Promise<{ what: string }> }) {
  const { what } = await params;
  const file = Object.hasOwn(FILES, what) ? FILES[what] : undefined;
  if (!file) return new Response("Not found", { status: 404 });
  const staff = await staffFor(file.permission);
  if (staff instanceof Response) return staff;
  return new Response(toCsv(await file.rows(new URL(request.url).searchParams)), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${what}-${indianDay(new Date())}.csv"`, "Cache-Control": "no-store" },
  });
}
