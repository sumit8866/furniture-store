import type { Metadata } from "next";
import Link from "next/link";
import { Empty, Head, Tabs } from "@/components/admin/parts";
import { formatTime } from "@/lib/dates";
import { formatPaise } from "@/lib/money";
import { idOf, link, one, type Params } from "@/lib/query";
import { AREAS, listActivity } from "@/server/admin/activity";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Activity" };

const LABELS: Record<(typeof AREAS)[number], string> = { orders: "Orders", returns: "Returns", refunds: "Refunds", products: "Products", stock: "Stock", offers: "Coupons", delivery: "Delivery", customers: "Customers", enquiries: "Enquiries", reviews: "Reviews", content: "Website", staff: "Staff", settings: "Settings" };

/** Makes a saved value short and readable. */
function show(key: string, value: unknown): string {
  if (value === null || value === "" || (Array.isArray(value) && value.length === 0)) return "empty";
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value === "number" && /paise$/i.test(key)) return formatPaise(value);
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > 70 ? `${text.slice(0, 70)}…` : text;
}
/** "minOrderPaise" becomes "min order". */
const words = (key: string) => key.replace(/Paise$/, "").replace(/([A-Z])/g, " $1").toLowerCase();

export default async function ActivityPage({ searchParams }: { searchParams: Params }) {
  await needStaff("activity", "/admin/activity");
  const q = await searchParams;
  const area = AREAS.find((a) => a === one(q.area));
  const before = idOf(q.before);
  const { rows, next } = await listActivity({ area, before: before ?? undefined });
  return (
    <>
      <Head title="Activity" note="Every change that staff made. Nobody can edit this list." />
      <Tabs label="Areas" items={[{ href: "/admin/activity", label: "All", on: !area }, ...AREAS.map((a) => ({ href: `/admin/activity?area=${a}`, label: LABELS[a], on: a === area }))]} />
      {rows.length === 0 ? <Empty>Nothing here yet.</Empty> : (
        <ul className="rows panel">
          {rows.map((r) => (
            <li key={r.id}>
              <span>
                <b>{r.staffName}</b> {r.text}{!/[.!?]$/.test(r.text) && "."} {r.href && <Link href={r.href} className="text-link">Open</Link>}
                <small>{formatTime(r.createdAt)}</small>
                {r.changes && Object.keys(r.changes).length > 0 && <details className="more"><summary>What changed</summary><ul className="report">{Object.entries(r.changes).map(([key, [from, to]]) => <li key={key}>{words(key)}: {show(key, from)} → {show(key, to)}</li>)}</ul></details>}
              </span>
            </li>
          ))}
        </ul>
      )}
      <nav className="pager-row" aria-label="Pages"><span />{before && <Link href={link("/admin/activity", { area })} className="button button-line">Newest</Link>}{next && <Link href={link("/admin/activity", { area, before: next })} className="button button-line">Older</Link>}</nav>
    </>
  );
}
