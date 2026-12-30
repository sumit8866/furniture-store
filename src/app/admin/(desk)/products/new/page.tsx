import type { Metadata } from "next";
import { addProduct } from "@/actions/admin/products";
import { ActionForm } from "@/components/admin/action-form";
import { BrandSelect, CategorySelect } from "@/components/admin/choices";
import { Head, Panel } from "@/components/admin/parts";
import { Field } from "@/components/form";
import { getChoices } from "@/server/admin/products";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Add a product" };

export default async function NewProductPage() {
  await needStaff("products", "/admin/products/new");
  const { rooms, brands } = await getChoices();
  return (
    <>
      <Head title="Add a product" back={["/admin/products", "Products"]} note="Start with the basics. Next you add pictures, sizes and stock, and then you show it in the shop." />
      <Panel className="medium">
        <ActionForm action={addProduct} check="addProduct" submit="Add and continue" busy="Adding">
          <Field label="Product name" name="name" maxLength={140} placeholder="Mira 3 Seater Fabric Sofa in Moss Green" hint="Name the design, size, type and colour, so shoppers can find it." />
          <div className="cols">
            <Field label="Design name" name="design" maxLength={60} placeholder="Mira" hint="All colours and sizes of a design share one page and its reviews." />
            <Field label="SKU" name="sku" maxLength={40} autoCapitalize="characters" spellCheck={false} placeholder="GG-SOF-MIRA-3-MOS" hint="Your own code. Each product needs a different one." />
          </div>
          <div className="cols"><CategorySelect rooms={rooms} defaultValue="" /><BrandSelect brands={brands} defaultValue="" /></div>
          <div className="cols">
            <Field label="Price in rupees" name="pricePaise" inputMode="decimal" hint="What the customer pays, with GST." />
            <Field label="MRP in rupees" name="mrpPaise" inputMode="decimal" hint="The printed price. Use the same number when there is no discount." />
          </div>
        </ActionForm>
      </Panel>
    </>
  );
}
