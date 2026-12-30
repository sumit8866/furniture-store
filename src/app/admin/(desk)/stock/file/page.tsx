import type { Metadata } from "next";
import { Head, Panel } from "@/components/admin/parts";
import { FileImport } from "@/components/admin/uploads";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Stock in Excel" };

export default async function StockFilePage() {
  await needStaff("stock", "/admin/stock/file");
  return (
    <>
      <Head title="Stock in Excel" back={["/admin/stock", "Stock"]} note="For a full count of the warehouse." />
      <div className="split-even">
        <Panel title="1. Download">
          <p>Get the stock of every product, with one column for each place.</p>
          <p><a className="button button-line" href="/admin/files/stock">Download stock</a></p>
          <ul className="report"><li>Write the number of pieces you counted.</li><li>Leave a cell empty to keep its number.</li><li>Do not count pieces that are already packed for an order.</li></ul>
        </Panel>
        <Panel title="2. Upload"><p>In Excel, choose “Save as” and then “CSV UTF-8”.</p><FileImport what="stock" /></Panel>
      </div>
    </>
  );
}
