import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { deleteStore, saveStore } from "@/actions/admin/content";
import { ActionForm } from "@/components/admin/action-form";
import { Head, Panel } from "@/components/admin/parts";
import { PictureUpload } from "@/components/admin/uploads";
import { Check, Field, Select, TextArea } from "@/components/form";
import { ProductImage } from "@/components/product-image";
import { STATES } from "@/lib/forms";
import { idOf } from "@/lib/query";
import { getStoreForStaff } from "@/server/admin/stores";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Store" };

/** /admin/stores/new adds one. */
export default async function StoreEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params;
  await needStaff("content", `/admin/stores/${encodeURIComponent(raw)}`);
  const id = idOf(raw);
  const s = id ? await getStoreForStaff(id) : null;
  if (!s && raw !== "new") notFound();
  return (
    <>
      <Head title={s?.name ?? "Add a store"} back={["/admin/stores", "Stores"]}>{s?.isActive && <a href={`/stores/${s.slug}`} target="_blank" rel="noopener" className="button button-line">See it in the shop</a>}</Head>
      <div className="split">
        <Panel>
          <ActionForm action={saveStore} check="saveStore" submit={s ? "Save changes" : "Add store"} done="Store saved" hidden={{ id: s?.id ?? "" }}>
            <Field label="Name" name="name" defaultValue={s?.name} maxLength={80} placeholder="Pune store" />
            <Field label="Address" name="address" defaultValue={s?.address} maxLength={200} hint="Building, street and area." />
            <div className="cols">
              <Field label="City" name="city" defaultValue={s?.city} maxLength={60} />
              <Select label="State" name="state" defaultValue={s?.state ?? ""}><option value="" disabled>Choose</option>{STATES.map((x) => <option key={x}>{x}</option>)}</Select>
              <Field label="Pincode" name="pincode" inputMode="numeric" defaultValue={s?.pincode} maxLength={6} />
            </div>
            <div className="cols"><Field label="Opening times" name="hours" defaultValue={s?.hours} maxLength={120} placeholder="Every day, 11 am to 9 pm" /><Field label="Phone (optional)" name="phone" type="tel" defaultValue={s?.phone} /></div>
            <Field label="Map link (optional)" name="mapUrl" type="url" defaultValue={s?.mapUrl} maxLength={300} hint="Find your store in Google Maps, press Share and copy the link. If this is empty, the map opens at the address." />
            <TextArea label="About this store (optional)" name="about" defaultValue={s?.about} maxLength={500} hint="Parking, floor, or what people can see there." />
            <Check label="Show it in the shop" name="isActive" defaultChecked={s?.isActive ?? true} />
          </ActionForm>
        </Panel>
        {s && (
          <aside className="stack">
            <Panel title="Picture">{s.imageUrl && <ProductImage src={s.imageUrl} alt="" sizes="300px" className="group-picture" />}<PictureUpload to="store" id={s.id} label={s.imageUrl ? "Change photo" : "Add a photo"} /></Panel>
            <Panel><ActionForm action={deleteStore} submit="Delete this store" tone="danger" hidden={{ id: s.id }} confirm={{ title: `Delete ${s.name}?`, text: "Its page and picture are deleted.", yes: "Delete" }} /></Panel>
          </aside>
        )}
      </div>
    </>
  );
}
