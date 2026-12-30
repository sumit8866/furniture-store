import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { changeStock } from "@/actions/admin/products";
import { ActionForm } from "@/components/admin/action-form";
import { Empty, Head, Panel } from "@/components/admin/parts";
import { Field, Select } from "@/components/form";
import { formatTime } from "@/lib/dates";
import { idOf } from "@/lib/query";
import { can } from "@/lib/staff";
import { getStockHistory, STOCK_TEXT } from "@/server/admin/stock";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Stock of a product" };

export default async function ProductStockPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await needStaff("stock", `/admin/stock/${encodeURIComponent(id)}`);
  const number = idOf(id);
  const product = number ? await getStockHistory(number) : null;
  if (!product) notFound();
  return (
    <>
      <Head title={product.name} back={["/admin/stock", "Stock"]} note={`${product.sku}. ${product.stock} ${product.stock === 1 ? "piece" : "pieces"} free to sell.`}>{can(staff, "products") && <Link href={`/admin/products/${product.id}`} className="button button-line">Open the product</Link>}</Head>
      <div className="places">
        {product.places.map((p) => (
          <Panel key={p.id} title={p.name} action={<b className="big">{p.quantity}</b>}>
            <details className="more" data-close open={p.kind === "warehouse"}>
              <summary>Change</summary>
              <ActionForm action={changeStock} check="changeStock" submit="Save" done="Stock saved" hidden={{ productId: product.id, locationId: p.id, seen: p.quantity }} reset>
                <div className="cols">
                  <Select label="What happened?" name="reason" defaultValue="received"><option value="received">New stock came in</option><option value="damaged">Damaged or lost</option><option value="counted">I counted all pieces</option></Select>
                  <Field label="Pieces" name="quantity" inputMode="numeric" autoComplete="off" />
                </div>
                <Field label="Note (optional)" name="note" maxLength={120} />
              </ActionForm>
            </details>
          </Panel>
        ))}
      </div>
      <h2>History</h2>
      {product.moves.length === 0 ? <Empty>No changes since the first stock.</Empty> : (
        <table className="table">
          <thead><tr><th>When</th><th>What</th><th>Place</th><th className="num">Pieces</th><th>Who or which order</th></tr></thead>
          <tbody>
            {product.moves.map((m) => (
              <tr key={m.id}>
                <td className="main-cell">{formatTime(m.createdAt)}</td>
                <td data-label="What"><span>{STOCK_TEXT[m.reason]}{m.note && <small>{m.note}</small>}</span></td>
                <td data-label="Place">{m.place}</td>
                <td data-label="Pieces" className="num">{m.change > 0 ? `+${m.change}` : `−${-m.change}`}</td>
                <td data-label="By"><span>{m.by}{m.order && <>{m.by && ", "}{can(staff, "orders") ? <Link href={`/admin/orders/${m.order}`} className="text-link">{m.order}</Link> : m.order}</>}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
