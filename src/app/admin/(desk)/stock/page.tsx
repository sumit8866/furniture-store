import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Empty, Head, Pager, Tabs } from "@/components/admin/parts";
import { ProductImage } from "@/components/product-image";
import { link, one, pageOf, pick, type Params } from "@/lib/query";
import { listStock } from "@/server/admin/stock";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Stock" };

const VIEWS = ["all", "low", "out"] as const;
const LABELS = { all: "All", low: "Low stock", out: "Sold out" };

export default async function StockPage({ searchParams }: { searchParams: Params }) {
  await needStaff("stock", "/admin/stock");
  const q = await searchParams;
  const filter = { view: pick(q.view, VIEWS, "all"), search: one(q.q), categoryId: null, page: pageOf(q.page) };
  const { rows, total, pages, places } = await listStock(filter);
  return (
    <>
      <Head title="Stock" note="Pieces that are free to sell. Orders take their pieces out by themselves."><Link href="/admin/stock/file" className="button button-line">Excel file</Link></Head>
      <Tabs label="Stock" items={VIEWS.map((v) => ({ href: link("/admin/stock", { view: v === "all" ? null : v, q: filter.search }), label: LABELS[v], on: v === filter.view }))} />
      <Form action="/admin/stock" className="filters-row" key={JSON.stringify(filter)}>
        {filter.view !== "all" && <input type="hidden" name="view" value={filter.view} />}
        <label className="grow">Search<input name="q" type="search" defaultValue={filter.search} placeholder="Name or SKU" /></label>
        <button type="submit" className="button">Show</button>
        {filter.search && <Link href={link("/admin/stock", { view: filter.view === "all" ? null : filter.view })} className="text-link">Clear</Link>}
      </Form>
      {rows.length === 0 ? <Empty>{filter.view === "all" ? "No product matches this." : "Nothing here. That is good."}</Empty> : (
        <table className="table">
          <thead><tr><th>Product</th>{places.map((p) => <th key={p.id} className="num">{p.name}</th>)}<th className="num">Total</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="main-cell"><span className="with-pic">{r.image ? <ProductImage src={r.image} alt="" sizes="48px" /> : <i />}<span><Link href={`/admin/stock/${r.id}`} className="row-link">{r.name}</Link><small>{r.sku}</small></span></span></td>
                {places.map((p) => <td key={p.id} data-label={p.name} className="num">{r.shelves[p.id] ?? 0}</td>)}
                <td data-label="Total" className="num"><span><b>{r.stock}</b>{r.stock === 0 ? <small className="warn">Sold out</small> : r.isLow && <small className="warn">Low</small>}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Pager page={filter.page} pages={pages} total={total} href={(page) => link("/admin/stock", { view: filter.view, q: filter.search, page })} />
    </>
  );
}
