import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { deleteGroup, saveCategory } from "@/actions/admin/products";
import { ActionForm } from "@/components/admin/action-form";
import { Head, Panel } from "@/components/admin/parts";
import { PictureUpload } from "@/components/admin/uploads";
import { Field, GroupError, Select } from "@/components/form";
import { ProductImage } from "@/components/product-image";
import { idOf } from "@/lib/query";
import { listGroups } from "@/server/admin/groups";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Category" };

/** /admin/categories/new adds one. */
export default async function CategoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await needStaff("products", `/admin/categories/${encodeURIComponent(id)}`);
  const { categories, specs } = await listGroups();
  const c = categories.find((x) => x.id === idOf(id));
  if (!c && id !== "new") notFound();
  const children = categories.filter((x) => x.parentId === c?.id);
  const rooms = categories.filter((x) => x.parentId === null && x.id !== c?.id);
  return (
    <>
      <Head title={c?.name ?? "Add a category"} back={["/admin/categories", "Categories"]}>{c && <a href={`/collection/${c.slug}`} target="_blank" rel="noopener" className="button button-line">See it in the shop</a>}</Head>
      <div className="split">
        <Panel>
          <ActionForm action={saveCategory} check="saveCategory" submit={c ? "Save changes" : "Add category"} done="Category saved" hidden={{ id: c?.id ?? "" }}>
            <div className="cols"><Field label="Name" name="name" defaultValue={c?.name} maxLength={40} placeholder="Bar Cabinets" /><Field label="Name of one" name="singular" defaultValue={c?.singular} maxLength={40} placeholder="Bar cabinet" /></div>
            <div className="cols">
              {children.length > 0 ? <><input type="hidden" name="parentId" value="" /><p className="soft">This is a room with {children.length} {children.length === 1 ? "category" : "categories"}.</p></> : (
                <Select label="Room" name="parentId" defaultValue={c ? (c.parentId ?? "") : rooms[0]?.id}><option value="">None. This is a room in the main menu.</option>{rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select>
              )}
              <Field label="Place in the menu" name="sort" inputMode="numeric" defaultValue={c?.sort ?? 50} hint="Small numbers come first." />
            </div>
            <Field label="Short text (optional)" name="blurb" defaultValue={c?.blurb} maxLength={160} hint="Shown under the title of the category page." />
            <fieldset><legend>Filters</legend><p className="soft">What shoppers can filter by here. Price, brand and discount are always there.</p><div className="checks">{specs.map((s) => <label key={s.key}><input type="checkbox" name="filters" value={s.key} defaultChecked={c?.filters.includes(s.key)} />{s.label}</label>)}</div><GroupError name="filters" /></fieldset>
          </ActionForm>
        </Panel>
        {c && (
          <aside className="stack">
            <Panel title="Picture">{c.imageUrl && <ProductImage src={c.imageUrl} alt="" sizes="280px" className="group-picture" />}<PictureUpload to="category" id={c.id} label={c.imageUrl ? "Change photo" : "Add a photo"} /></Panel>
            <Panel>{c.products > 0 || children.length > 0 ? <p className="soft">To delete this, first move its {c.products > 0 ? "products" : "categories"} somewhere else.</p> : <ActionForm action={deleteGroup} submit="Delete this category" tone="danger" hidden={{ kind: "category", id: c.id }} confirm={{ title: `Delete ${c.name}?`, text: "This cannot be undone.", yes: "Delete" }} />}</Panel>
          </aside>
        )}
      </div>
    </>
  );
}
