import type { Metadata } from "next";
import Link from "next/link";
import { moveStore } from "@/actions/admin/content";
import { MoveButtons } from "@/components/admin/move-buttons";
import { Badge, Empty, Head, phoneText } from "@/components/admin/parts";
import { listStoresForStaff } from "@/server/admin/stores";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Stores" };

export default async function StoresAdminPage() {
  await needStaff("content", "/admin/stores");
  const stores = await listStoresForStaff();
  return (
    <>
      <Head title="Stores" note="Places that customers can visit. They show in the store finder in this order."><Link href="/admin/stores/new" className="button button-accent">Add a store</Link></Head>
      {stores.length === 0 ? <Empty>No stores yet.</Empty> : (
        <table className="table">
          <thead><tr><th>Store</th><th>Address</th><th>Open</th><th>Phone</th><th>Status</th><th>Order</th></tr></thead>
          <tbody>
            {stores.map((s, i) => (
              <tr key={s.id}>
                <td className="main-cell"><Link href={`/admin/stores/${s.id}`} className="row-link">{s.name}</Link></td>
                <td data-label="Address">{s.address}, {s.city} {s.pincode}</td>
                <td data-label="Open">{s.hours || "Not set"}</td>
                <td data-label="Phone">{s.phone ? phoneText(s.phone) : "Not set"}</td>
                <td data-label="Status"><Badge tone={s.isActive ? "good" : "off"}>{s.isActive ? "Shown" : "Hidden"}</Badge></td>
                <td data-label="Order"><MoveButtons action={moveStore} id={s.id} name={s.name} first={i === 0} last={i === stores.length - 1} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
