import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { deleteGroup, saveCollection } from "@/actions/admin/products";
import { ActionForm } from "@/components/admin/action-form";
import { Head, Panel } from "@/components/admin/parts";
import { PictureUpload } from "@/components/admin/uploads";
import { Field, TextArea } from "@/components/form";
import { ProductImage } from "@/components/product-image";
import { idOf } from "@/lib/query";
import { getCollectionSkus, listGroups } from "@/server/admin/groups";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Collection" };

/** /admin/collections/new adds one. */
export default async function CollectionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await needStaff("products", `/admin/collections/${encodeURIComponent(id)}`);
  const c = (await listGroups()).collections.find((x) => x.id === idOf(id));
  if (!c && id !== "new") notFound();
  const skus = c ? await getCollectionSkus(c.id) : [];
  return (
    <>
      <Head title={c?.name ?? "Add a collection"} back={["/admin/categories?tab=collections", "Collections"]}>{c && <a href={`/collection/${c.slug}`} target="_blank" rel="noopener" className="button button-line">See it in the shop</a>}</Head>
      <div className="split">
        <Panel>
          <ActionForm action={saveCollection} check="saveCollection" submit={c ? "Save changes" : "Add collection"} done="Collection saved" hidden={{ id: c?.id ?? "" }}>
            <Field label="Name" name="name" defaultValue={c?.name} maxLength={40} placeholder="Diwali sale" />
            <Field label="Short text (optional)" name="blurb" defaultValue={c?.blurb} maxLength={160} />
            <TextArea label="Products" name="skus" defaultValue={skus.join("\n")} rows={Math.min(20, Math.max(8, skus.length + 1))} spellCheck={false} hint="One SKU on each line. They show in this order. You can also tick the collection on a product." />
          </ActionForm>
        </Panel>
        {c && (
          <aside className="stack">
            <Panel title="Picture">{c.imageUrl && <ProductImage src={c.imageUrl} alt="" sizes="280px" className="group-picture" />}<PictureUpload to="collection" id={c.id} label={c.imageUrl ? "Change photo" : "Add a photo"} /></Panel>
            <Panel><ActionForm action={deleteGroup} submit="Delete this collection" tone="danger" hidden={{ kind: "collection", id: c.id }} confirm={{ title: `Delete ${c.name}?`, text: "The products stay in the shop. Links to this collection stop working.", yes: "Delete" }} /></Panel>
          </aside>
        )}
      </div>
    </>
  );
}
