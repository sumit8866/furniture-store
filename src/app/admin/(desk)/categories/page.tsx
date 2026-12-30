import type { Metadata } from "next";
import Link from "next/link";
import { deleteGroup, saveBrand, saveSpec } from "@/actions/admin/products";
import { ActionForm } from "@/components/admin/action-form";
import { Head, Panel, Tabs } from "@/components/admin/parts";
import { Check, Field } from "@/components/form";
import { pick, type Params } from "@/lib/query";
import { listGroups } from "@/server/admin/groups";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Categories" };

const TABS = ["categories", "collections", "brands", "specs"] as const;
const LABELS = { categories: "Categories", collections: "Collections", brands: "Brands", specs: "Specifications" };
const many = (n: number) => `${n} ${n === 1 ? "product" : "products"}`;

export default async function CategoriesPage({ searchParams }: { searchParams: Params }) {
  await needStaff("products", "/admin/categories");
  const tab = pick((await searchParams).tab, TABS, "categories");
  const groups = await listGroups();
  const rooms = groups.categories.filter((c) => c.parentId === null);
  return (
    <>
      <Head title={LABELS[tab]}>
        {tab === "categories" && <Link href="/admin/categories/new" className="button button-accent">Add a category</Link>}
        {tab === "collections" && <Link href="/admin/collections/new" className="button button-accent">Add a collection</Link>}
      </Head>
      <Tabs label="Groups" items={TABS.map((t) => ({ href: t === "categories" ? "/admin/categories" : `/admin/categories?tab=${t}`, label: LABELS[t], on: t === tab }))} />
      {tab === "categories" && (
        <div className="split-even">
          {rooms.map((room) => (
            <Panel key={room.id} title={room.name} action={<Link href={`/admin/categories/${room.id}`} className="text-link">Edit room</Link>}>
              <ul className="rows">{groups.categories.filter((c) => c.parentId === room.id).map((c) => <li key={c.id}><span><Link href={`/admin/categories/${c.id}`} className="row-link">{c.name}</Link></span><span className="soft">{many(c.products)}</span></li>)}</ul>
            </Panel>
          ))}
        </div>
      )}
      {tab === "collections" && (
        <Panel><p className="soft">Hand-picked groups, such as a festival sale. The home page and links can show them.</p><ul className="rows">{groups.collections.map((c) => <li key={c.id}><span><Link href={`/admin/collections/${c.id}`} className="row-link">{c.name}</Link><small>/collection/{c.slug}</small></span><span className="soft">{many(c.products)}</span></li>)}</ul></Panel>
      )}
      {tab === "brands" && (
        <div className="split-even">
          <Panel title="Brands">
            <ul className="rows">
              {groups.brands.map((b) => (
                <li key={b.id}>
                  <span>{b.name}<small>{many(b.products)}</small></span>
                  <details className="more wide" data-close><summary>Edit</summary>
                    <ActionForm action={saveBrand} check="saveBrand" submit="Save" done="Brand saved" tone="line" hidden={{ id: b.id }}><Field label="Name" name="name" defaultValue={b.name} maxLength={40} /></ActionForm>
                    {b.products === 0 && <ActionForm action={deleteGroup} submit="Delete" done="Brand deleted" tone="text" hidden={{ kind: "brand", id: b.id }} className="just-button" confirm={{ title: `Delete ${b.name}?`, yes: "Delete" }} />}
                  </details>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Add a brand"><ActionForm action={saveBrand} check="saveBrand" submit="Add brand" done="Brand added" hidden={{ id: "" }} reset><Field label="Name" name="name" maxLength={40} /></ActionForm></Panel>
        </div>
      )}
      {tab === "specs" && (
        <div className="split-even">
          <Panel title="Specifications">
            <p className="soft">The facts of a product, such as its width or material. Categories use them as filters.</p>
            <ul className="rows">
              {groups.specs.map((s) => (
                <li key={s.key}>
                  <span>{s.label}{s.unit && ` (${s.unit})`}<small>{many(s.products)}{s.isHighlight && ", in the short list"}</small></span>
                  <details className="more wide" data-close><summary>Edit</summary>
                    <ActionForm action={saveSpec} check="saveSpec" submit="Save" done="Specification saved" tone="line" hidden={{ key: s.key }}>
                      <div className="cols"><Field label="Name" name="label" defaultValue={s.label} maxLength={40} /><Field label="Unit (optional)" name="unit" defaultValue={s.unit ?? ""} maxLength={10} /><Field label="Place in the list" name="sort" inputMode="numeric" defaultValue={s.sort} /></div>
                      <Check label="Show in the short list at the top" name="isHighlight" defaultChecked={s.isHighlight} />
                    </ActionForm>
                    {s.products === 0 && <ActionForm action={deleteGroup} submit="Delete" done="Specification deleted" tone="text" hidden={{ kind: "spec", id: s.key }} className="just-button" confirm={{ title: `Delete ${s.label}?`, yes: "Delete" }} />}
                  </details>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Add a specification">
            <ActionForm action={saveSpec} check="saveSpec" submit="Add specification" done="Specification added" hidden={{ key: "" }} reset>
              <div className="cols"><Field label="Name" name="label" maxLength={40} placeholder="Seat height" /><Field label="Unit (optional)" name="unit" maxLength={10} placeholder="cm" /><Field label="Place in the list" name="sort" inputMode="numeric" defaultValue={groups.specs.length} /></div>
              <Check label="Show in the short list at the top" name="isHighlight" />
            </ActionForm>
          </Panel>
        </div>
      )}
    </>
  );
}
