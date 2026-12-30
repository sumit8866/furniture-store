import type { Metadata } from "next";
import { Head, Panel } from "@/components/admin/parts";
import { FileImport } from "@/components/admin/uploads";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Products in Excel" };

export default async function ProductFilePage() {
  await needStaff("products", "/admin/products/file");
  return (
    <>
      <Head title="Products in Excel" back={["/admin/products", "Products"]} note="Change many products at once, or add new ones from a list." />
      <div className="split-even">
        <Panel title="1. Download">
          <p>Get every product in one file. Open it in Excel or Google Sheets.</p>
          <p><a className="button button-line" href="/admin/files/products">Download products</a></p>
          <ul className="report">
            <li>A row with a known SKU changes that product. A new SKU adds a product.</li>
            <li>You can delete columns and rows you do not need. What is not in the file stays as it is.</li>
            <li>Rows with the same design name, category and brand share one product page.</li>
            <li>New products stay hidden until you add pictures in the admin.</li>
          </ul>
        </Panel>
        <Panel title="2. Upload">
          <p>In Excel, choose “Save as” and then “CSV UTF-8”.</p>
          <FileImport what="products" />
        </Panel>
      </div>
    </>
  );
}
