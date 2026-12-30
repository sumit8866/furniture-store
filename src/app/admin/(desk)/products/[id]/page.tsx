import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { copyProduct, deleteProduct, describePicture, movePicture, saveProduct } from "@/actions/admin/products";
import { ActionForm } from "@/components/admin/action-form";
import { BrandSelect, CategorySelect } from "@/components/admin/choices";
import { Badge, Head, Panel } from "@/components/admin/parts";
import { PictureUpload } from "@/components/admin/uploads";
import { Check, Field, GroupError, TextArea } from "@/components/form";
import { ProductImage } from "@/components/product-image";
import { discountPercent, plainRupees } from "@/lib/money";
import { idOf } from "@/lib/query";
import { can } from "@/lib/staff";
import { getChoices, getProductForStaff } from "@/server/admin/products";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Product" };

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await needStaff("products", `/admin/products/${encodeURIComponent(id)}`);
  const number = idOf(id);
  const [product, choices] = await Promise.all([number ? getProductForStaff(number) : null, getChoices()]);
  if (!product) notFound();
  const p = product;
  const others = p.siblings.filter((s) => s.id !== p.id);
  const off = discountPercent(p.pricePaise, p.mrpPaise);
  return (
    <>
      <Head title={p.name} back={["/admin/products", "Products"]} note={p.sku}>
        <Badge tone={p.isActive ? "good" : "off"}>{p.isActive ? "Shown in the shop" : "Hidden"}</Badge>
        {p.isActive && <a href={`/product/${p.slug}`} target="_blank" rel="noopener" className="button button-line">See it in the shop</a>}
      </Head>
      {!p.isActive && <p className="notice flat">Shoppers cannot see this product. {p.images.length === 0 ? "Add a picture, then tick “Show in the shop” and save." : "Tick “Show in the shop” and save when it is ready."}</p>}
      {p.stock === 0 && <p className="notice flat">There is no stock, so nobody can buy this. Lists in the shop leave it out until you add pieces under Stock.</p>}
      <div className="split">
        <ActionForm action={saveProduct} check="saveProduct" submit="Save changes" done="Product saved" hidden={{ id: p.id }} className="form stack long">
          <Panel title="Product">
            <Check label="Show in the shop" name="isActive" defaultChecked={p.isActive} />
            <Field label="Name" name="name" defaultValue={p.name} maxLength={140} />
            <div className="cols">
              <Field label="Price in rupees" name="pricePaise" inputMode="decimal" defaultValue={plainRupees(p.pricePaise)} hint="With GST." />
              <Field label="MRP in rupees" name="mrpPaise" inputMode="decimal" defaultValue={plainRupees(p.mrpPaise)} hint={off > 0 ? `Shoppers see ${off}% off.` : "No discount is shown."} />
              <Field label="SKU" name="sku" defaultValue={p.sku} maxLength={40} autoCapitalize="characters" spellCheck={false} />
            </div>
            <div className="cols">
              <Field label="Badge (optional)" name="badge" defaultValue={p.badge ?? ""} maxLength={20} placeholder="New" hint="A short word on the picture." />
              <Field label="Days to pack" name="packDays" inputMode="numeric" defaultValue={p.packDays} hint="Changes the delivery date." />
              <Field label="Colour for the colour button" name="swatch" type="color" defaultValue={p.swatch} />
            </div>
          </Panel>
          <Panel title="Text">
            <TextArea label="Description" name="description" defaultValue={p.description} rows={4} maxLength={3000} />
            <TextArea label="Highlights" name="highlights" defaultValue={p.highlights.join("\n")} rows={4} hint="One on each line. Shown as a short list." />
            <TextArea label="How to care for it" name="care" defaultValue={p.care} rows={3} />
          </Panel>
          <Panel title="Specifications">
            <p className="soft">Shoppers filter by these. Leave one empty when it does not fit this product.</p>
            <div className="cols">{choices.specs.map((s) => <Field key={s.key} label={s.unit ? `${s.label} (${s.unit})` : s.label} name={`spec-${s.key}`} defaultValue={p.specs[s.key] ?? ""} maxLength={80} />)}</div>
          </Panel>
          <Panel title="Tax">
            <div className="cols">
              <Field label="GST in percent" name="gstPercent" inputMode="numeric" defaultValue={p.gstPercent} hint="Already inside the price." />
              <Field label="HSN code" name="hsn" inputMode="numeric" defaultValue={p.hsn} hint="The tax code on the invoice. Ask your accountant." />
            </div>
          </Panel>
          <Panel title="Where it shows">
            <div className="cols">
              <CategorySelect rooms={choices.rooms} defaultValue={p.categoryId} hint={others.length ? "Also changes the other colours and sizes." : undefined} />
              <BrandSelect brands={choices.brands} defaultValue={p.brandId} hint={others.length ? "Also changes the other colours and sizes." : undefined} />
            </div>
            {choices.collections.length > 0 && <fieldset><legend>Collections</legend><div className="checks">{choices.collections.map((c) => <label key={c.id}><input type="checkbox" name="collections" value={c.id} defaultChecked={p.collections.includes(c.id)} />{c.name}</label>)}</div><GroupError name="collections" /></fieldset>}
            <fieldset>
              <legend>What shoppers choose on the product page</legend>
              <p className="soft">Tick up to 2 specifications that are different between the colours and sizes of {p.model.name}.</p>
              <div className="checks">{choices.specs.filter((s) => p.specs[s.key] || p.model.optionKeys.includes(s.key)).map((s) => <label key={s.key}><input type="checkbox" name="options" value={s.key} defaultChecked={p.model.optionKeys.includes(s.key)} />{s.label}</label>)}</div>
              <GroupError name="options" />
            </fieldset>
          </Panel>
        </ActionForm>

        <aside className="stack">
          <Panel title="Pictures">
            {p.images.length > 0 && (
              <ol className="pictures">
                {p.images.map((image, i) => (
                  <li key={image.id}>
                    <ProductImage src={image.url} alt={image.alt} sizes="120px" />
                    <div>
                      {i === 0 && <b>Main picture</b>}
                      <div className="picture-buttons">
                        {i > 0 && <ActionForm action={movePicture} submit="Make main" busy="Moving" done="Main picture changed" tone="text" hidden={{ id: image.id, to: "first" }} className="just-button" />}
                        {i > 1 && <ActionForm action={movePicture} submit="Up" busy="Moving" done="Picture moved" tone="text" hidden={{ id: image.id, to: "earlier" }} className="just-button" />}
                        {i > 0 && i < p.images.length - 1 && <ActionForm action={movePicture} submit="Down" busy="Moving" done="Picture moved" tone="text" hidden={{ id: image.id, to: "later" }} className="just-button" />}
                        <ActionForm action={movePicture} submit="Remove" busy="Removing" done="Picture removed" tone="text" hidden={{ id: image.id, to: "remove" }} className="just-button" confirm={{ title: "Remove this picture?", yes: "Remove" }} />
                      </div>
                      <details className="more"><summary>Description</summary><ActionForm action={describePicture} check="describePicture" submit="Save" done="Description saved" tone="line" hidden={{ id: image.id }}><Field label="What the picture shows" name="alt" defaultValue={image.alt} maxLength={160} hint="Read out to people who cannot see it, and used by Google." /></ActionForm></details>
                    </div>
                  </li>
                ))}
              </ol>
            )}
            <PictureUpload to="product" id={p.id} many label="Add photos" />
          </Panel>

          <Panel title="Stock">
            <p><b>{p.stock}</b> {p.stock === 1 ? "piece" : "pieces"} free to sell.</p>
            {can(staff, "stock") && <Link href={`/admin/stock/${p.id}`} className="text-link">Change the stock</Link>}
          </Panel>

          <Panel title="Colours and sizes">
            {others.length === 0 ? <p className="soft">This is the only one of {p.model.name}.</p> : (
              <ul className="links">{others.map((s) => <li key={s.id}><Link href={`/admin/products/${s.id}`} className="text-link">{s.name}</Link><small>{s.stock} in stock{!s.isActive && ", hidden"}</small></li>)}</ul>
            )}
            <details className="more">
              <summary>Add a colour or size</summary>
              <ActionForm action={copyProduct} check="copyProduct" submit="Make a copy" busy="Copying" tone="line" hidden={{ id: p.id }}>
                <p className="soft">Copies the text, price and specifications. Then you change what is different and add its own pictures.</p>
                <Field label="New name" name="name" defaultValue={p.name} maxLength={140} />
                <Field label="New SKU" name="sku" maxLength={40} autoCapitalize="characters" spellCheck={false} />
              </ActionForm>
            </details>
          </Panel>

          <Panel>
            {p.wasSold ? <p className="soft">Customers ordered this product, so it cannot be deleted. To stop selling it, hide it from the shop.</p> : (
              <ActionForm action={deleteProduct} submit="Delete this product" busy="Deleting" tone="danger" hidden={{ id: p.id }} confirm={{ title: `Delete ${p.name}?`, text: "Its pictures and stock numbers are deleted too. This cannot be undone.", yes: "Delete" }} />
            )}
          </Panel>
        </aside>
      </div>
    </>
  );
}
