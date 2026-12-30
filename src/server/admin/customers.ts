import "server-only";
import { getDb } from "@/server/db/client";
import { contains } from "@/server/db/store";
import { Problem } from "@/lib/problem";
import type { Staff } from "@/lib/staff";
import { record } from "./activity";

const PAGE = 30;

export async function findCustomers(f: { search: string; page: number }) {
  const db = getDb();
  const digits = f.search.replace(/\D/g, "").slice(-10);
  const where = f.search ? { $or: [{ name: contains(f.search) }, { email: contains(f.search) }, ...(digits.length >= 4 ? [{ phone: contains(digits) }] : [])] } : {};
  const [rows, total] = await Promise.all([db.customers.find(where, { sort: { id: -1 }, limit: PAGE, skip: (f.page - 1) * PAGE, pick: ["id", "name", "phone", "email", "blockedAt", "createdAt"] }), db.customers.count(where)]);
  const bought = await db.orders.aggregate<{ _id: number; orders: number; spentPaise: number }>([
    { $match: { customerId: { $in: rows.map((r) => r.id) }, status: { $nin: ["cancelled", "awaiting_payment"] } } },
    { $group: { _id: "$customerId", orders: { $sum: 1 }, spentPaise: { $sum: "$totalPaise" } } },
  ]);
  return { rows: rows.map((r) => ({ ...r, orders: bought.find((b) => b._id === r.id)?.orders ?? 0, spentPaise: bought.find((b) => b._id === r.id)?.spentPaise ?? 0 })), total, pages: Math.max(1, Math.ceil(total / PAGE)) };
}

export async function getCustomerForStaff(id: number) {
  const db = getDb();
  const customer = await db.customers.one({ id });
  if (!customer) return null;
  const [orderRows, addressRows] = await Promise.all([
    db.orders.find({ customerId: id }, { sort: { id: -1 }, limit: 100, pick: ["number", "status", "totalPaise", "createdAt"] }),
    db.addresses.find({ customerId: id }, { sort: { usedAt: -1, id: 1 } }),
  ]);
  return { ...customer, orders: orderRows, addresses: addressRows };
}

/** A blocked customer is logged out everywhere and cannot log in or order. Open orders are not changed. */
export async function setBlocked(by: Staff, id: number, blocked: boolean, now = new Date()) {
  await getDb().transaction(async (tx) => {
    const customer = await tx.customers.updateOne({ id }, { blockedAt: blocked ? now : null });
    if (!customer) throw new Problem("This customer was not found.");
    if (blocked) await tx.sessions.remove({ customerId: id });
    await record(tx, by, { area: "customers", text: `${blocked ? "blocked" : "unblocked"} ${customer.name || customer.email || `+91 ${customer.phone}`}`, href: `/admin/customers/${id}` });
  });
}
