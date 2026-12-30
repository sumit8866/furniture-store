import type { Metadata } from "next";
import Link from "next/link";
import { addPage } from "@/actions/admin/content";
import { ActionForm } from "@/components/admin/action-form";
import { Badge, Head, Panel } from "@/components/admin/parts";
import { Field } from "@/components/form";
import { formatDate } from "@/lib/dates";
import { ENQUIRIES } from "@/lib/enquiries";
import { listPagesForStaff } from "@/server/admin/content";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Pages" };

export default async function PagesPage() {
  await needStaff("content", "/admin/pages");
  const pages = await listPagesForStaff();
  return (
    <>
      <Head title="Pages" note="Pages with text, such as About us and the return rules. To show a link to a page, add it to a menu." />
      <Panel><ActionForm action={addPage} check="addPage" submit="Start a page" busy="Starting" className="form inline"><Field label="Title of the new page" name="title" maxLength={120} /></ActionForm></Panel>
      <table className="table">
        <thead><tr><th>Page</th><th>Address</th><th>Form</th><th>Last change</th><th>Status</th></tr></thead>
        <tbody>
          {pages.map((p) => (
            <tr key={p.id}>
              <td className="main-cell"><Link href={`/admin/pages/${p.id}`} className="row-link">{p.title}</Link></td>
              <td data-label="Address" className="cut">/pages/{p.slug}</td>
              <td data-label="Form">{p.form ? ENQUIRIES[p.form].label : "None"}</td>
              <td data-label="Last change">{formatDate(p.updatedAt)}</td>
              <td data-label="Status"><Badge tone={p.isActive ? "good" : "off"}>{p.isActive ? "Shown" : "Hidden"}</Badge></td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
