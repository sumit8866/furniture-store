import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Badge, Empty, Head, Pager, Tabs } from "@/components/admin/parts";
import { ProductImage } from "@/components/product-image";
import { formatPaise } from "@/lib/money";
import { idOf, link, one, pageOf, pick, type Params } from "@/lib/query";
import { findProducts, getChoices, PRODUCT_VIEWS } from "@/server/admin/products";
import { Dropdown } from "@/components/pickers";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Products" };

const LABELS = { all: "All", live: "In the shop", hidden: "Hidden", low: "Low stock", out: "Sold out" };

export default async function ProductsPage({ searchParams }: { searchParams: Params }) {
  await needStaff("products", "/admin/products");
  const q = await searchParams;
  const filter = { view: pick(q.view, PRODUCT_VIEWS, "all"), search: one(q.q), categoryId: idOf(q.category), page: pageOf(q.page) };
  const [{ rows, total, pages }, { rooms }] = await Promise.all([findProducts(filter), getChoices()]);
  const params = { q: filter.search, category: filter.categoryId };
  return (
    <>
      <Head title="Products"><Link href="/admin/products/file" className="button button-line">Excel file</Link><Link href="/admin/products/new" className="button button-accent">Add a product</Link></Head>
      <Tabs label="Products" items={PRODUCT_VIEWS.map((v) => ({ href: link("/admin/products", { view: v === "all" ? null : v, ...params }), label: LABELS[v], on: v === filter.view }))} />
      <Form action="/admin/products" className="filters-row" key={JSON.stringify(filter)}>
        {filter.view !== "all" && <input type="hidden" name="view" value={filter.view} />}
        <label className="grow">Search<input name="q" type="search" defaultValue={filter.search} placeholder="Name, SKU, brand or colour" /></label>
        <label>Category<Dropdown name="category" defaultValue={filter.categoryId ?? ""}><option value="">All</option>{rooms.map((r) => <optgroup key={r.id} label={r.name}><option value={r.id}>All of {r.name}</option>{r.children.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}</Dropdown></label>
        <button type="submit" className="button">Show</button>
        {(filter.search || filter.categoryId) && <Link href={link("/admin/products", { view: filter.view === "all" ? null : filter.view })} className="text-link">Clear</Link>}
      </Form>
      {rows.length === 0 ? <Empty>No product matches this.</Empty> : (
        <table className="table">
          <thead><tr><th>Product</th><th>Category</th><th className="num">Price</th><th className="num">Stock</th><th>Shop</th></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td className="main-cell"><span className="with-pic">{p.image ? <ProductImage src={p.image} alt="" sizes="48px" /> : <i />}<span><Link href={`/admin/products/${p.id}`} className="row-link">{p.name}</Link><small>{p.sku}</small></span></span></td>
                <td data-label="Category">{p.category}</td>
                <td data-label="Price" className="num"><span>{formatPaise(p.pricePaise)}{p.mrpPaise > p.pricePaise && <small>MRP {formatPaise(p.mrpPaise)}</small>}</span></td>
                <td data-label="Stock" className="num"><span>{p.stock}{p.stock === 0 ? <small className="warn">Sold out</small> : p.isLow && <small className="warn">Low</small>}</span></td>
                <td data-label="Shop"><Badge tone={p.isActive ? "good" : "off"}>{p.isActive ? "Shown" : "Hidden"}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Pager page={filter.page} pages={pages} total={total} href={(page) => link("/admin/products", { view: filter.view, ...params, page })} />
    </>
  );
}
