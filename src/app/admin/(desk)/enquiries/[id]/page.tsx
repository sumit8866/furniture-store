import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { changeEnquiry, deleteEnquiry } from "@/actions/admin/content";
import { ActionForm } from "@/components/admin/action-form";
import { Head, Panel, Phone } from "@/components/admin/parts";
import { Select, TextArea } from "@/components/form";
import { formatTime } from "@/lib/dates";
import { ENQUIRIES, ENQUIRY_STATUS_TEXT, ENQUIRY_STATUSES } from "@/lib/enquiries";
import { idOf } from "@/lib/query";
import { can } from "@/lib/staff";
import { getEnquiry } from "@/server/admin/enquiries";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Enquiry" };

export default async function EnquiryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params;
  const staff = await needStaff("enquiries", `/admin/enquiries/${encodeURIComponent(raw)}`);
  const id = idOf(raw);
  const e = id ? await getEnquiry(id) : null;
  if (!e) notFound();
  const { label, fields } = ENQUIRIES[e.kind];
  return (
    <>
      <Head title={`${label} from ${e.name}`} back={["/admin/enquiries", "Enquiries"]} note={`${e.number}, sent on ${formatTime(e.createdAt)}`} />
      <div className="split">
        <div className="stack">
          <Panel title="Message"><p className="message-text">{e.message}</p></Panel>
          <Panel title="Details">
            <dl className="facts">
              <div><dt>Phone</dt><dd><Phone number={e.phone} /></dd></div>
              {e.email && <div><dt>Email</dt><dd><a href={`mailto:${e.email}`} className="text-link">{e.email}</a></dd></div>}
              {fields.filter((f) => e.details[f.name]).map((f) => (
                <div key={f.name}>
                  <dt>{f.label.replace(" (optional)", "")}</dt>
                  <dd>
                    {f.name === "order" && e.order && can(staff, "orders") ? <Link href={`/admin/orders/${e.order.number}`} className="text-link">{e.order.number}</Link> : e.details[f.name]}
                    {f.name === "order" && !e.order && <small>No order has this number.</small>}
                    {f.name === "order" && e.order && !e.order.isTheirs && <small>Check first that this person is the buyer. They were not logged in as the buyer.</small>}
                  </dd>
                </div>
              ))}
              <div><dt>Account</dt><dd>{e.customerId ? (can(staff, "customers") ? <Link href={`/admin/customers/${e.customerId}`} className="text-link">See the customer</Link> : "Logged in") : "Not logged in"}</dd></div>
            </dl>
          </Panel>
        </div>
        <aside className="stack">
          <Panel title="Your work">
            <ActionForm action={changeEnquiry} check="changeEnquiry" submit="Save" hidden={{ id: e.id }}>
              <Select label="Status" name="status" defaultValue={e.status}>{ENQUIRY_STATUSES.map((s) => <option key={s} value={s}>{ENQUIRY_STATUS_TEXT[s]}</option>)}</Select>
              <TextArea label="Notes for the team" name="note" rows={5} defaultValue={e.note} maxLength={2000} hint="The customer never sees this." />
            </ActionForm>
            <p className="soft">Call or write to the customer yourself. The store does not send the answer.</p>
          </Panel>
          <Panel><ActionForm action={deleteEnquiry} submit="Delete this message" tone="danger" hidden={{ id: e.id }} confirm={{ title: "Delete this message?", text: "Use this for spam, or when a person asks you to delete their data. You cannot get it back.", yes: "Delete" }} /></Panel>
        </aside>
      </div>
    </>
  );
}
