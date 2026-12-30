import "server-only";
import { getDb } from "@/server/db/client";
import { contains } from "@/server/db/store";
import { ENQUIRY_STATUS_TEXT, type EnquiryKind, type EnquiryStatus } from "@/lib/enquiries";
import { Problem } from "@/lib/problem";
import type { Staff } from "@/lib/staff";
import { diff, record } from "./activity";

const PAGE = 30;

export async function findEnquiries(f: { status: EnquiryStatus; kind: EnquiryKind | null; search: string; page: number }) {
  const db = getDb();
  const digits = f.search.replace(/\D/g, "").slice(-10);
  // A search looks at every status, because staff may not know where a message is now.
  const where = {
    ...(f.search ? { $or: [{ number: contains(f.search) }, { name: contains(f.search) }, { message: contains(f.search) }, ...(digits.length >= 4 ? [{ phone: contains(digits) }] : [])] } : { status: f.status }),
    ...(f.kind && { kind: f.kind }),
  };
  const [rows, total, counts] = await Promise.all([db.enquiries.find(where, { sort: { id: -1 }, limit: PAGE, skip: (f.page - 1) * PAGE }), db.enquiries.count(where), db.enquiries.tally("status")]);
  return { rows, total, pages: Math.max(1, Math.ceil(total / PAGE)), counts };
}

export async function getEnquiry(id: number) {
  const db = getDb();
  const row = await db.enquiries.one({ id });
  if (!row) return null;
  // The order number was typed by the visitor, so staff also see whether it is real and belongs to this phone.
  const order = row.details.order ? await db.orders.one({ number: row.details.order }, { pick: ["number", "customerId"] }) : null;
  return { ...row, order: order ? { number: order.number, isTheirs: row.customerId !== null && order.customerId === row.customerId } : null };
}

export async function changeEnquiry(by: Staff, input: { id: number; status: EnquiryStatus; note: string }, now = new Date()) {
  const { id, ...data } = input;
  await getDb().transaction(async (tx) => {
    const before = await tx.enquiries.lockOne({ id });
    if (!before) throw new Problem("This enquiry was deleted.");
    const changes = diff(before as Record<string, unknown>, data);
    if (Object.keys(changes).length === 0) return;
    await tx.enquiries.update({ id }, { ...data, updatedAt: now });
    await record(tx, by, { area: "enquiries", text: before.status === data.status ? `wrote a note on enquiry ${before.number}` : `moved enquiry ${before.number} to "${ENQUIRY_STATUS_TEXT[data.status]}"`, href: `/admin/enquiries/${id}`, changes: changes.status ? { status: changes.status } : {} });
  });
}

/** For spam, or when a person asks the store to remove their data. The activity list keeps only the number. */
export async function deleteEnquiry(by: Staff, id: number) {
  await getDb().transaction(async (tx) => {
    const [gone] = await tx.enquiries.remove({ id });
    if (!gone) throw new Problem("This enquiry was already deleted.");
    await record(tx, by, { area: "enquiries", text: `deleted enquiry ${gone.number}`, href: "/admin/enquiries" });
  });
}
