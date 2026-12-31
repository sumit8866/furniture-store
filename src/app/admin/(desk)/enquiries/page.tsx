import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Badge, Empty, Head, Pager, phoneText, Tabs, type Tone } from "@/components/admin/parts";
import { formatTime } from "@/lib/dates";
import { ENQUIRIES, ENQUIRY_KINDS, ENQUIRY_STATUS_TEXT, ENQUIRY_STATUSES, type EnquiryKind, type EnquiryStatus } from "@/lib/enquiries";
import { link, one, pageOf, pick, type Params } from "@/lib/query";
import { findEnquiries } from "@/server/admin/enquiries";
import { Dropdown } from "@/components/pickers";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Enquiries" };

const TONE: Record<EnquiryStatus, Tone> = { new: "wait", open: "go", closed: "good" };

export default async function EnquiriesPage({ searchParams }: { searchParams: Params }) {
  await needStaff("enquiries", "/admin/enquiries");
  const q = await searchParams;
  const kind = pick<EnquiryKind | "">(q.kind, ["", ...ENQUIRY_KINDS], "");
  const f = { status: pick(q.view, ENQUIRY_STATUSES, "new"), kind: kind || null, search: one(q.q), page: pageOf(q.page) };
  const { rows, total, pages, counts } = await findEnquiries(f);
  return (
    <>
      <Head title="Enquiries" note="Messages from the contact, business and repair forms." />
      <Tabs label="Status" items={ENQUIRY_STATUSES.map((s) => ({ href: link("/admin/enquiries", { view: s === "new" ? null : s, kind }), label: ENQUIRY_STATUS_TEXT[s], count: counts[s], on: !f.search && f.status === s }))} />
      <Form action="/admin/enquiries" className="filters-row" key={`${f.search} ${kind} ${f.status}`}>
        <input type="hidden" name="view" value={f.status} />
        <label className="grow">Search<input name="q" type="search" defaultValue={f.search} placeholder="Name, phone, number or words" /></label>
        <label>Form<Dropdown name="kind" defaultValue={kind}><option value="">All</option>{ENQUIRY_KINDS.map((k) => <option key={k} value={k}>{ENQUIRIES[k].label}</option>)}</Dropdown></label>
        <button type="submit" className="button">Show</button>
        {(f.search || kind) && <Link href={link("/admin/enquiries", { view: f.status })} className="text-link">Clear</Link>}
      </Form>
      {rows.length === 0 ? <Empty>{f.search ? "No message matches this search." : f.status === "new" ? "No new messages." : "No messages here."}</Empty> : (
        <table className="table">
          <thead><tr><th>From</th><th>Form</th><th>Message</th><th>Sent</th>{f.search && <th>Status</th>}</tr></thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id}>
                <td className="main-cell"><Link href={`/admin/enquiries/${e.id}`} className="row-link">{e.name}</Link><small>{phoneText(e.phone)}</small></td>
                <td data-label="Form">{ENQUIRIES[e.kind].label}</td>
                <td data-label="Message" className="cut">{e.message.length > 110 ? `${e.message.slice(0, 110)}…` : e.message}</td>
                <td data-label="Sent">{formatTime(e.createdAt)}</td>
                {f.search && <td data-label="Status"><Badge tone={TONE[e.status]}>{ENQUIRY_STATUS_TEXT[e.status]}</Badge></td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Pager page={f.page} pages={pages} total={total} href={(page) => link("/admin/enquiries", { view: f.status, kind, q: f.search, page })} />
    </>
  );
}
